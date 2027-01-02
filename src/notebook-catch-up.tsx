import { useId, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { dayDistance } from "./al";
import { dayKey, shiftDay } from "./calculations";
import {
  curriculumScopes,
  selectCurriculum,
  weightVersion,
} from "./curriculum-weights";
import { itemSchema, itemsOf, revisionCycleOf, type Item } from "./domain";
import { curriculumVersion, journeySubjects } from "./journey-catalog";
import {
  draftJourneyTasks,
  journeyPlanSourceBaselines,
  type JourneyTaskRequest,
  type JourneyWorkIntent,
} from "./journey-planning";
import { Chart, Empty, ink, Panel, Stat } from "./notebook-charts";
import {
  baselineRecord,
  coverageRows,
  notebookHistory,
  periodsOf,
  rounded,
  subjectName,
  type NotebookIndex,
} from "./notebook-analytics";
import {
  defaultAssumptions,
  forecastTarget,
  targetCapacity,
  targetWorkload,
  type TargetWorkload,
} from "./notebook-targets";
import { recoveryRemaining } from "./planning";
import { useWorkspace } from "./workspace";

type Target = Item<"academicTarget">;
const p = (amount: number, unit: string) => `${rounded(amount)} ${unit}`;
const toJourney = (id: string) =>
  `/syllabus/journey?node=${encodeURIComponent(id)}`;
const maxDeadline = (today: string) => shiftDay(today, 366);

function TargetEditor({
  target,
  index,
  subject,
  scope,
  close,
  selectTarget,
}: {
  target?: Target;
  index: NotebookIndex;
  subject: string;
  scope: string;
  close: () => void;
  selectTarget: (id: string) => void;
}) {
  const { allRecords, items, prefs, saveAcademic, sync } = useWorkspace();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [newScope, setNewScope] = useState(!target);
  const targetSubject = target?.subjectScope ?? subject;
  const targetScope = target?.curriculumScope ?? scope;
  async function persist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? "");
    const subjectScope = newScope ? field("subjects") : targetSubject;
    const curriculumScope = newScope ? field("curriculum") : targetScope;
    const archived = field("archived") === "on";
    const start = archived && target ? target.start : index.today;
    const deadline = field("deadline");
    if (deadline < start || deadline > maxDeadline(index.today)) {
      setError("Choose a deadline within one year of today.");
      return;
    }
    const selected = newScope
      ? selectCurriculum(subjectScope, curriculumScope)
      : [];
    const currentRows = newScope
      ? coverageRows(selected, index, "all")
      : targetWorkload(target!, index, items, prefs).rows;
    const baselineSubjects: Record<string, number> = {};
    for (const row of currentRows)
      if (row.ready)
        baselineSubjects[row.node.subject] =
          (baselineSubjects[row.node.subject] ?? 0) + periodsOf(row);
    const rounds = Number(field("rounds"));
    const frozen = newScope
      ? selected.map((row) => ({
          key: row.key,
          subject: row.node.subject,
          periods: row.periods,
        }))
      : target!.scope;
    const ready =
      archived && target
        ? target.baselinePeriods
        : Object.values(baselineSubjects).reduce(
            (sum, weight) => sum + weight,
            0,
          );
    const baselineRevision =
      archived && target
        ? target.baselineRevision
        : currentRows.reduce(
            (sum, row) =>
              sum +
              (rounds > 0 && row.successful.length >= rounds
                ? periodsOf(row)
                : 0),
            0,
          );
    const ownerTarget = target?.target ?? crypto.randomUUID();
    const revision =
      itemsOf(allRecords, "academicTarget").filter(
        (row) => row.target === ownerTarget,
      ).length + 1;
    const candidate = itemSchema.safeParse({
      kind: "academicTarget",
      track: "al-2028",
      id: `target-${ownerTarget}-${revision}`,
      target: ownerTarget,
      previous: target?.id,
      title: field("title"),
      created: new Date().toISOString(),
      start,
      deadline,
      subjectScope,
      curriculumScope,
      curriculumVersion: newScope
        ? curriculumVersion
        : target!.curriculumVersion,
      weightVersion: newScope ? weightVersion : target!.weightVersion,
      scope: frozen,
      baselinePeriods: ready,
      baselineSubjects,
      baselineRevision,
      coverage: Number(field("coverage")),
      rounds: Number(field("rounds")),
      learningHours: Number(field("learningHours")),
      revisionHours: Number(field("revisionHours")),
      buffer: Number(field("buffer")),
      observationDays: Number(field("observationDays")),
      overrides: field("overrides") === "on",
      archived,
    });
    if (!candidate.success) {
      setError(
        candidate.error.issues[0]?.message ?? "Check the target settings.",
      );
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (candidate.data.kind !== "academicTarget")
        throw Error("Invalid target.");
      const plan = candidate.data;
      const plannedCapacity = archived
        ? target?.plannedCapacity
        : targetCapacity(
            items,
            index,
            targetWorkload(plan, index, items, prefs),
            new Date(),
            deadline,
          ).map((row) => ({ date: row.date, minutes: row.available }));
      await saveAcademic(
        [
          { ...plan, plannedCapacity },
          ...(!index.baseline ? [baselineRecord(index)] : []),
        ],
        target ? [target] : [],
      );
      selectTarget(ownerTarget);
      close();
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  }
  return (
    <Panel
      wide
      title={target ? "Revise target" : "Set a catch-up target"}
      note={
        target
          ? "Saving keeps the previous definition in target history."
          : "Pick the curriculum, deadline and kind of progress you want to achieve."
      }
    >
      <form className="nb-form" onSubmit={persist}>
        <label>
          Title{" "}
          <input
            name="title"
            required
            maxLength={160}
            defaultValue={target?.title ?? ""}
          />
        </label>
        <label>
          Deadline{" "}
          <input
            type="date"
            name="deadline"
            required
            max={maxDeadline(index.today)}
            defaultValue={target?.deadline ?? shiftDay(index.today, 30)}
          />
        </label>
        {target && (
          <label className="nb-inline-option">
            <input
              type="checkbox"
              checked={newScope}
              onChange={(event) => setNewScope(event.target.checked)}
            />{" "}
            Reconcile scope against current curriculum
          </label>
        )}
        {newScope && (
          <>
            <label>
              Subjects{" "}
              <select name="subjects" defaultValue={targetSubject}>
                <option value="all">All subjects</option>
                <option value="maths">Combined Mathematics</option>
                {journeySubjects.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Curriculum{" "}
              <select name="curriculum" defaultValue={targetScope}>
                {curriculumScopes.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label>
          Independent coverage (%){" "}
          <input
            type="number"
            name="coverage"
            min={1}
            max={100}
            required
            defaultValue={target?.coverage ?? 100}
          />
        </label>
        <label>
          Successful revision rounds{" "}
          <select name="rounds" defaultValue={target?.rounds ?? 1}>
            {[0, 1, 2, 3].map((round) => (
              <option value={round} key={round}>
                {round}
              </option>
            ))}
          </select>
        </label>
        <label>
          Learning hours per period{" "}
          <input
            type="number"
            name="learningHours"
            step=".01"
            min=".01"
            max={24}
            required
            defaultValue={
              target?.learningHours ?? defaultAssumptions.learningHours
            }
          />
        </label>
        <label>
          Revision hours per period{" "}
          <input
            type="number"
            name="revisionHours"
            step=".01"
            min=".01"
            max={24}
            required
            defaultValue={
              target?.revisionHours ?? defaultAssumptions.revisionHours
            }
          />
        </label>
        <label>
          Workload buffer (%){" "}
          <input
            type="number"
            name="buffer"
            min={0}
            max={100}
            required
            defaultValue={target?.buffer ?? defaultAssumptions.buffer}
          />
        </label>
        <label>
          Observation window (days){" "}
          <input
            type="number"
            name="observationDays"
            min={7}
            max={90}
            required
            defaultValue={
              target?.observationDays ?? defaultAssumptions.observationDays
            }
          />
        </label>
        <label className="nb-inline-option">
          <input
            type="checkbox"
            name="overrides"
            defaultChecked={target?.overrides}
          />{" "}
          Use my rates even when measurements are available
        </label>
        {target && (
          <label className="nb-inline-option">
            <input
              type="checkbox"
              name="archived"
              defaultChecked={target.archived}
            />{" "}
            Archive target
          </label>
        )}
        <div className="nb-table-actions">
          <button
            type="submit"
            className="primary"
            disabled={saving || sync !== "Synced"}
          >
            Save target
          </button>
          <button type="button" className="secondary" onClick={close}>
            Cancel
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
    </Panel>
  );
}

function PlannerProposal({
  target,
  work,
  index,
  days,
}: {
  target: Target;
  work: TargetWorkload;
  index: NotebookIndex;
  days: ReturnType<typeof targetCapacity>;
}) {
  const { allRecords, items, saveJourneyPlan } = useWorkspace();
  const candidates = useMemo(() => {
    const indexOfKey = new Map(work.rows.map((row) => [row.key, row]));
    const revisions = work.rows.filter(
      (row) =>
        work.learnedScope.has(row.key) &&
        row.successful.length < target.rounds &&
        row.topic?.schedule &&
        row.ready,
    );
    const learning = [...work.missingPrerequisites.keys()]
      .map(
        (key) =>
          indexOfKey.get(key) ??
          (index.state.has(key)
            ? { key, topic: index.state.get(key)! }
            : undefined),
      )
      .concat(work.chosen)
      .filter((row) => row?.topic);
    return [
      ...learning.map((row) => ({
        key: row!.key,
        topic: row!.topic!,
        revision: false,
      })),
      ...revisions.map((row) => ({
        key: row.key,
        topic: row.topic!,
        revision: true,
      })),
    ].slice(0, 24);
  }, [work, index, target]);
  const suggested =
    days.find(
      (day) => day.date <= target.deadline && day.available > day.reusable,
    )?.date ?? index.today;
  const [date, setDate] = useState(suggested);
  const [checked, setChecked] = useState<string[]>([]);
  const [preview, setPreview] = useState<{
    draft: Awaited<ReturnType<typeof draftJourneyTasks>>;
    intent: JourneyWorkIntent;
    baselines: Item[];
  }>();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const daysLeft = Math.max(1, dayDistance(index.today, target.deadline) + 1);
  async function prepare() {
    setPending(true);
    setMessage("");
    try {
      const requests: JourneyTaskRequest[] = [];
      const activeWork: NonNullable<JourneyWorkIntent["activeWork"]> = [];
      const recoveries = itemsOf(items, "lesson").map((lesson) => ({
        lesson,
        remaining: recoveryRemaining(lesson, items),
      }));
      const selected = candidates.filter(({ key }) => checked.includes(key));
      for (const { topic, revision } of selected) {
        const recovery =
          !revision &&
          recoveries.find(({ remaining }) => remaining.includes(topic.id));
        if (recovery) {
          const selectedTopicIds = selected
            .filter(
              (entry) =>
                !entry.revision && recovery.remaining.includes(entry.topic.id),
            )
            .map((entry) => entry.topic.id);
          if (
            activeWork.some(
              (row) =>
                row.kind === "recovery" && row.lessonId === recovery.lesson.id,
            )
          )
            continue;
          requests.push({
            kind: "recovery",
            lessonId: recovery.lesson.id,
            selectedTopicIds,
            date,
          });
          activeWork.push({
            kind: "recovery",
            lessonId: recovery.lesson.id,
            selectedTopicIds,
            date,
          });
        } else if (revision) {
          const revisionCycle = revisionCycleOf(topic);
          requests.push({
            kind: "revision",
            topicId: topic.id,
            revisionCycle,
            date,
          });
          activeWork.push({
            kind: "revision",
            topicId: topic.id,
            revisionCycle,
            date,
          });
        } else {
          const rate =
            work.remaining.find((row) => row.subject === topic.subject)
              ?.learningHours ?? target.learningHours;
          const row = work.rows.find((entry) => entry.topic?.id === topic.id);
          const estimate =
            topic.minutes ??
            Math.max(5, Math.ceil(rate * (row?.periods ?? 1 / 2) * 60));
          requests.push({
            kind: "generic",
            purpose: "Learning",
            topicId: topic.id,
            date,
            minutes: estimate,
          });
        }
      }
      const draft = await draftJourneyTasks(requests, allRecords);
      const intent: JourneyWorkIntent = {
        selectedTopicIds: [...new Set(selected.map(({ topic }) => topic.id))],
        independentGeneric: true,
        independentPurposes: ["Learning"],
        activeWork,
      };
      setPreview({
        draft,
        intent,
        baselines: journeyPlanSourceBaselines(
          allRecords,
          intent,
          draft.baselines,
        ),
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setPending(false);
    }
  }
  return (
    <Panel
      title="Planner proposal"
      note={`Weekly allocation · ${p((work.learning * 7) / daysLeft, "h learning")} · ${p((work.revision * 7) / daysLeft, "h revision")}`}
      wide
    >
      <details className="nb-details">
        <summary>Review proposed study allocation</summary>
        {!candidates.length ? (
          <Empty>
            Open a gap in Journey to track its concept before drafting work.
          </Empty>
        ) : (
          <>
            <div className="nb-table-actions">
              <label>
                Plan date{" "}
                <input
                  type="date"
                  value={date}
                  min={index.today}
                  max={target.deadline}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setPreview(undefined);
                  }}
                />
              </label>
              <span>
                {p(
                  (days.find((row) => row.date === date)?.available ?? 0) / 60,
                  "h usable capacity that day",
                )}
              </span>
            </div>
            <div className="nb-plan-list">
              {candidates.map(({ key, topic, revision }) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={checked.includes(key)}
                    onChange={(e) => {
                      setChecked((value) =>
                        e.target.checked
                          ? [...value, key]
                          : value.filter((entry) => entry !== key),
                      );
                      setPreview(undefined);
                    }}
                  />{" "}
                  {topic.title}{" "}
                  <small>
                    {subjectName(topic.subject)} ·{" "}
                    {revision ? "Revision" : "Learning"}
                  </small>
                </label>
              ))}
            </div>
            <button
              type="button"
              className="secondary"
              disabled={
                pending ||
                !checked.length ||
                date < index.today ||
                date > target.deadline
              }
              onClick={() => void prepare()}
            >
              Preview selected work
            </button>
            {preview && (
              <div className="nb-plan-preview">
                <p>
                  {preview.draft.changes.length} entries to add or date ·{" "}
                  {
                    preview.draft.receipts.filter(
                      (row) => row.status === "placed",
                    ).length
                  }{" "}
                  already placed
                </p>
                <ul>
                  {preview.draft.changes.map((row) => (
                    <li key={row.id}>
                      {row.title} · {row.date} · {row.minutes} min
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="primary"
                  disabled={pending || !preview.draft.changes.length}
                  onClick={async () => {
                    setPending(true);
                    setMessage("");
                    try {
                      await saveJourneyPlan(
                        preview.draft.changes,
                        preview.baselines,
                        preview.intent,
                      );
                      setPreview(undefined);
                      setMessage(
                        "Study entries added to Planner. Open the day to review time slots.",
                      );
                    } catch (error) {
                      setMessage(
                        error instanceof Error ? error.message : String(error),
                      );
                    } finally {
                      setPending(false);
                    }
                  }}
                >
                  Apply to Planner
                </button>
              </div>
            )}
            {message && <p role="status">{message}</p>}
          </>
        )}
        <p>
          <Link to={`/planner?date=${encodeURIComponent(date)}`}>
            Open date in Planner
          </Link>
        </p>
      </details>
    </Panel>
  );
}

function TargetDashboard({
  target,
  original,
  index,
  from,
  through,
}: {
  target: Target;
  original: Target;
  index: NotebookIndex;
  from: string;
  through: string;
}) {
  const { items, prefs } = useWorkspace();
  const sliderLabelId = useId();
  const [extra, setExtra] = useState(30);
  const [revision, setRevision] = useState(false);
  const minuteKey = Math.floor(Date.now() / 60000);
  const work = useMemo(
    () => targetWorkload(target, index, items, prefs),
    [target, index, items, prefs],
  );
  const horizon = shiftDay(
    target.deadline > index.today ? target.deadline : index.today,
    60,
  );
  const days = useMemo(
    () =>
      targetCapacity(items, index, work, new Date(minuteKey * 60000), horizon),
    [items, index, work, minuteKey, horizon],
  );
  const forecast = forecastTarget(target, work, days, index.today, extra);
  const actual = useMemo(
    () => notebookHistory(work.rows, index, from, through, "all", true, false),
    [work.rows, index, from, through],
  );
  const selectedRound = target.rounds;
  const actualByDate = new Map(
    actual.map((row) => [
      row.to,
      revision
        ? work.rows.reduce(
            (sum, item) =>
              sum +
              (selectedRound > 0 &&
              item.successful[selectedRound - 1]?.date <= row.to
                ? periodsOf(item)
                : 0),
            0,
          )
        : row.independent,
    ]),
  );
  const needed = work.required;
  const todayValue = revision ? work.revised : work.ready;
  const end = [
    forecast.completion ?? target.deadline,
    forecast.scenario ?? target.deadline,
    target.deadline,
    index.today,
  ]
    .sort()
    .at(-1)!;
  const dates = new Set([
    ...actualByDate.keys(),
    original.start,
    original.deadline,
    target.start,
    target.deadline,
    index.today,
    end,
  ]);
  for (let date = index.today; date <= end; date = shiftDay(date, 7))
    dates.add(date);
  for (const plan of [original, target]) {
    const schedule = plan.plannedCapacity ?? [];
    for (const [i, day] of schedule.entries()) {
      if (schedule[i - 1]?.minutes !== day.minutes) {
        dates.add(day.date);
        if (i > 0) dates.add(schedule[i - 1].date);
      }
    }
  }
  const timeline = new Map(forecast.trajectory.map((row) => [row.date, row]));
  const trajectory = (plan: Target, date: string) => {
    if (date < plan.start || date > plan.deadline) return null;
    const saved = plan.plannedCapacity ?? [];
    const sum = saved.reduce((total, day) => total + day.minutes, 0);
    if (!sum) return null;
    const initial = revision
      ? (plan.baselineRevision ?? 0)
      : plan.baselinePeriods;
    const goal =
      (plan.scope.reduce((total, row) => total + periodsOf(row), 0) *
        plan.coverage) /
      100;
    const share =
      date === plan.start && date !== plan.deadline
        ? 0
        : saved.reduce(
            (total, day) => total + (day.date <= date ? day.minutes : 0),
            0,
          ) / sum;
    return initial + Math.max(0, goal - initial) * share;
  };
  const comparable =
    original.id !== target.id &&
    original.scope.length === target.scope.length &&
    original.scope.every(
      (row, i) =>
        row.key === target.scope[i].key &&
        row.periods === target.scope[i].periods,
    ) &&
    (!revision || original.rounds === target.rounds);
  const curve = [...dates].sort().map((date) => {
    const modeled = timeline.get(date);
    const estimated = (left: number | null | undefined) => {
      if (left === null || left === undefined) return null;
      const elapsed = work.total - left;
      const learningFirst =
        (work.learning + work.additional) * (1 + target.buffer / 100);
      const done =
        work.total <= 0
          ? 1
          : revision
            ? Math.min(
                1,
                Math.max(0, elapsed - learningFirst) /
                  Math.max(0.000001, work.total - learningFirst),
              )
            : Math.min(1, elapsed / Math.max(0.000001, learningFirst));
      return todayValue + Math.max(0, needed - todayValue) * done;
    };
    return {
      date,
      actual:
        actualByDate.get(date) ?? (date === index.today ? todayValue : null),
      target: trajectory(target, date),
      original: comparable ? trajectory(original, date) : null,
      forecast:
        date === index.today && forecast.completion
          ? todayValue
          : estimated(modeled?.forecast),
      scenario:
        date === index.today ? todayValue : estimated(modeled?.scenario),
    };
  });
  return (
    <>
      <Panel
        wide
        title={target.title}
        note={`${target.archived ? "Archived · " : ""}Deadline ${target.deadline} · ${curriculumScopes.find(([key]) => key === target.curriculumScope)?.[1] ?? target.curriculumScope} · ${target.coverage}% independent · R${target.rounds}`}
      >
        <div className="nb-stats">
          <Stat
            label="Deadline feasibility"
            value={forecast.feasibility}
            detail={`${forecast.futureDays} calendar days through deadline`}
          />
          <Stat
            label="Remaining initial learning"
            value={p(
              work.remaining.reduce((sum, row) => sum + row.periods, 0),
              "p",
            )}
            detail={p(work.learning, "estimated hours")}
          />
          <Stat
            label="Required pace"
            value={
              forecast.requiredPace === null
                ? "—"
                : p(forecast.requiredPace, "p / week")
            }
            detail="Initial learning within the saved scope"
          />
          <Stat
            label="Observed completion"
            value={forecast.completion ?? "—"}
            detail={`${work.observed.sample} qualifying learning days in the observation window`}
          />
        </div>
        {(work.unknown > 0 ||
          target.weightVersion !== weightVersion ||
          target.curriculumVersion !== curriculumVersion) && (
          <p role="status">
            This target keeps its saved weights. {work.unknown} saved concepts
            have missing allocations or catalog entries. Edit the target to
            review reconciliation.
          </p>
        )}
      </Panel>
      <Panel
        wide
        title="Target trajectory"
        note="Recorded progress, the saved target path and a capacity-constrained projection."
      >
        <label className="nb-inline-option">
          <input
            type="checkbox"
            disabled={!selectedRound}
            checked={revision}
            onChange={(e) => setRevision(e.target.checked)}
          />{" "}
          Show successful revision round {selectedRound || ""}
        </label>
        <Chart
          data={curve}
          mode="line"
          deadline={target.deadline}
          unit={
            revision
              ? "Weighted curriculum periods with the target round completed"
              : "Weighted independently ready curriculum periods"
          }
          series={[
            {
              key: "actual",
              name: "Recorded progress",
              color: ink.green,
              connect: index.historyMismatch.size === 0,
            },
            {
              key: "target",
              name: comparable ? "Revised target path" : "Saved target path",
              color: ink.amber,
            },
            ...(comparable
              ? [
                  {
                    key: "original",
                    name: "Original target path",
                    color: ink.red,
                  },
                ]
              : []),
            { key: "forecast", name: "Observed pace", color: ink.purple },
            { key: "scenario", name: "Time scenario", color: ink.blue },
          ]}
        />
      </Panel>
      <Panel
        title="Capacity and workload"
        note={`${p(forecast.confirmed, "h confirmed")} · ${p(forecast.planned, "h already reserved for target work")} · ${forecast.unknownDays} days with unknown capacity`}
      >
        <Chart
          horizontal
          data={[
            { name: "Potential capacity", capacity: forecast.potential },
            { name: "Usable capacity", capacity: forecast.available },
            { name: "Learning", work: work.learning },
            { name: "Revision", work: work.revision },
            { name: "Other work", work: work.additional },
            { name: "Total + buffer", work: work.total },
          ]}
          category="name"
          unit="Hours through the target deadline"
          series={[
            { key: "capacity", name: "Capacity", color: ink.green },
            { key: "work", name: "Estimated work", color: ink.purple },
          ]}
        />
        <p className="nb-note">
          {p(Math.abs(forecast.available - work.total), "h")}{" "}
          {forecast.available >= work.total ? "surplus" : "shortfall"} across
          known capacity.{" "}
          {!forecast.unknownDays &&
          forecast.studyDays > 0 &&
          forecast.available < work.total
            ? `${p((work.total - forecast.available) / forecast.studyDays, "additional h per study day")}.`
            : ""}
        </p>
      </Panel>
      <Panel title="Remaining work by subject">
        <Chart
          mode="stack"
          data={work.remaining.map((row) => ({
            name: subjectName(row.subject).replace("Mathematics", "Maths"),
            learning: row.learning,
            revision: row.revision,
          }))}
          category="name"
          horizontal
          unit="Estimated independent hours"
          series={[
            { key: "learning", name: "Initial learning", color: ink.green },
            { key: "revision", name: "Revision", color: ink.purple },
          ]}
        />
      </Panel>
      <Panel title="Required and observed learning pace">
        <Chart
          horizontal
          data={work.remaining.map((row) => ({
            name: subjectName(row.subject).replace("Mathematics", "Maths"),
            actual: row.actualPace,
            needed:
              forecast.futureDays > 0
                ? (row.periods * 7) / forecast.futureDays
                : null,
          }))}
          category="name"
          unit="Weighted periods per calendar week"
          series={[
            { key: "needed", name: "Required pace", color: ink.amber },
            { key: "actual", name: "Observed pace", color: ink.green },
          ]}
        />
      </Panel>
      <Panel title="Subject gaps against the saved plan">
        <Chart
          horizontal
          data={work.remaining.map((row) => {
            const planned = target.plannedCapacity ?? [];
            const total = planned.reduce((sum, day) => sum + day.minutes, 0);
            const elapsed = planned.reduce(
              (sum, day) => sum + (day.date < index.today ? day.minutes : 0),
              0,
            );
            const scoped = work.rows.filter(
              (entry) => entry.node.subject === row.subject,
            );
            const goal =
              (scoped.reduce((sum, entry) => sum + periodsOf(entry), 0) *
                target.coverage) /
              100;
            const baseline = target.baselineSubjects?.[row.subject] ?? 0;
            return {
              name: subjectName(row.subject).replace("Mathematics", "Maths"),
              actual: scoped.reduce(
                (sum, entry) => sum + (entry.ready ? periodsOf(entry) : 0),
                0,
              ),
              expected:
                total > 0
                  ? baseline + (Math.max(0, goal - baseline) * elapsed) / total
                  : null,
            };
          })}
          category="name"
          unit="Weighted periods ready by today"
          series={[
            { key: "expected", name: "Expected by today", color: ink.amber },
            { key: "actual", name: "Recorded readiness", color: ink.green },
          ]}
        />
      </Panel>
      <Panel
        title="Completion scenarios"
        note="Extra study time uses available slack inside known Planner windows."
      >
        <div className="nb-slider-row">
          <span id={sliderLabelId}>
            Extra minutes per eligible day: <strong className="mono">+{extra}m/day</strong>
          </span>
          <input
            type="range"
            min={0}
            max={180}
            step={15}
            aria-labelledby={sliderLabelId}
            value={Math.min(180, extra)}
            onChange={(event) => {
              const next = Number(event.target.value);
              setExtra(
                Number.isFinite(next) ? Math.min(240, Math.max(0, next)) : 0,
              );
            }}
          />
          <input
            type="number"
            min={0}
            max={240}
            step={5}
            aria-label="Extra minutes per eligible day"
            value={extra}
            onChange={(event) => {
              const next = Number(event.target.value);
              setExtra(
                Number.isFinite(next) ? Math.min(240, Math.max(0, next)) : 0,
              );
            }}
          />
        </div>
        {(() => {
          const datedCaughtUp = itemsOf(items, "lesson").reduce((count, lesson) => {
            if (!lesson.caughtUpTopicIds.length) return count;
            return (
              count +
              lesson.caughtUpTopicIds.filter((tid) => {
                const d = lesson.caughtUpDates?.[tid] ?? index.today;
                return d >= from && d <= through;
              }).length
            );
          }, 0);
          return datedCaughtUp > 0 ? (
            <p className="nb-note">
              Caught up in selected range:{" "}
              <strong>{datedCaughtUp} topic mark{datedCaughtUp === 1 ? "" : "s"}</strong>{" "}
              (dated via <code>caughtUpDates</code>).
            </p>
          ) : null;
        })()}
        <Chart
          horizontal
          data={[
            {
              name: "Observed pace",
              days: forecast.completion
                ? dayDistance(index.today, forecast.completion)
                : null,
            },
            {
              name: "Confirmed budget",
              days: forecast.confirmedCompletion
                ? dayDistance(index.today, forecast.confirmedCompletion)
                : null,
            },
            {
              name: "+30 min/day",
              days: forecast.plusThirty
                ? dayDistance(index.today, forecast.plusThirty)
                : null,
            },
            {
              name: "+60 min/day",
              days: forecast.plusHour
                ? dayDistance(index.today, forecast.plusHour)
                : null,
            },
            {
              name: "Custom time",
              days: forecast.scenario
                ? dayDistance(index.today, forecast.scenario)
                : null,
            },
          ]}
          category="name"
          unit="Days from today · reference marks the deadline"
          reference={Math.max(0, dayDistance(index.today, target.deadline))}
          series={[
            { key: "days", name: "Time to completion", color: ink.purple },
          ]}
          empty="No completion date within the forecast window."
        />
        <p className="nb-note">
          Scenario completion {forecast.scenario ?? "unavailable"} ·{" "}
          {work.observed.periodRate === undefined
            ? "capacity planning estimate"
            : "based on observed pace"}
        </p>
      </Panel>
      <Panel title="Duration assumptions and evidence">
        <div className="nb-table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Subject</th>
                <th scope="col">Learning h / p</th>
                <th scope="col">Revision h / p</th>
              </tr>
            </thead>
            <tbody>
              {work.remaining.map((row) => (
                <tr key={row.subject}>
                  <th scope="row">{subjectName(row.subject)}</th>
                  <td>
                    {p(row.learningHours, "h")} ·{" "}
                    {row.measured
                      ? `Observed · ${row.sample} days`
                      : target.overrides
                        ? "User-defined"
                        : "Provisional"}
                  </td>
                  <td>
                    {p(row.revisionHours, "h")} ·{" "}
                    {row.revisionMeasured
                      ? `Observed · ${row.revisionSamples} reviews`
                      : target.overrides
                        ? "User-defined"
                        : "Provisional"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="nb-note">
          {target.buffer}% workload buffer · {target.observationDays}-day
          observation window
        </p>
      </Panel>
      <Panel
        title="Priority gaps"
        note="Taught concepts first, with known prerequisite work included in the workload."
      >
        {work.chosen.length ? (
          <ul className="nb-gap-list">
            {work.chosen.slice(0, 8).map((row) => (
              <li key={row.key}>
                <Link to={toJourney(row.node.id)}>{row.node.title}</Link>
                <span>{p(periodsOf(row), "p")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No initial learning gap in the saved weighted target.</Empty>
        )}
        <p className="nb-note">
          {work.missingPrerequisites.size} additional known prerequisites ·{" "}
          {work.obligations.length} remaining related obligations
        </p>
      </Panel>
      {!target.archived && target.deadline >= index.today && (
        <PlannerProposal
          target={target}
          work={work}
          index={index}
          days={days}
        />
      )}
    </>
  );
}

export default function CatchUp({
  target,
  index,
  subject,
  scope,
  from,
  through,
  selectTarget,
}: {
  target?: Target;
  index: NotebookIndex;
  subject: string;
  scope: string;
  from: string;
  through: string;
  selectTarget: (id: string) => void;
}) {
  const [editor, setEditor] = useState<"new" | "edit">();
  const { allRecords } = useWorkspace();
  const history = itemsOf(allRecords, "academicTarget")
    .filter((row) => row.target === target?.target)
    .sort((a, b) => b.created.localeCompare(a.created));
  return (
    <div className="nb-grid">
      <div className="nb-table-actions nb-wide">
        <button
          type="button"
          className="primary"
          onClick={() => setEditor("new")}
        >
          New target
        </button>
        {target && (
          <button
            type="button"
            className="secondary"
            onClick={() => setEditor("edit")}
          >
            Edit selected target
          </button>
        )}
      </div>
      {editor && (
        <TargetEditor
          key={editor + target?.id}
          index={index}
          subject={subject}
          scope={scope}
          target={editor === "edit" ? target : undefined}
          close={() => setEditor(undefined)}
          selectTarget={selectTarget}
        />
      )}
      {target ? (
        <TargetDashboard
          key={target.id}
          target={target}
          original={history.at(-1) ?? target}
          index={index}
          from={from}
          through={through}
        />
      ) : (
        <Panel wide title="Plan a deadline">
          <Empty>
            Set a target to compare remaining work with the time available in
            Planner.
          </Empty>
        </Panel>
      )}
      {history.length > 1 && (
        <Panel wide title="Target history">
          <details className="nb-details">
            <summary>{history.length} saved definitions</summary>
            <div className="nb-table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Saved</th>
                    <th scope="col">Title</th>
                    <th scope="col">Deadline</th>
                    <th scope="col">Weighted scope</th>
                    <th scope="col">Required</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((row) => (
                    <tr key={row.id}>
                      <th scope="row">{dayKey(new Date(row.created))}</th>
                      <td>{row.title}</td>
                      <td>{row.deadline}</td>
                      <td>
                        {p(
                          row.scope.reduce(
                            (sum, item) => sum + periodsOf(item),
                            0,
                          ),
                          "p",
                        )}
                      </td>
                      <td>
                        {row.coverage}% · R{row.rounds}
                        {row.archived ? " · archived" : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </Panel>
      )}
    </div>
  );
}
