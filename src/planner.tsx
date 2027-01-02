import { SingleTopic } from "./topic-picker";
import { CoverageForm } from "./coverage";
import { useState, useEffect, useMemo, useRef, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Play,
  ArrowUp,
  ArrowDown,
  Pencil,
  RefreshCw,
} from "lucide-react";
import {
  isSubjectActiveOn,
  isTemporarySubjectId,
  itemSchema,
  itemsOf,
  makeBase,
  categories,
  PURPOSES,
  type Item,
  type DayType,
} from "./domain";
import {
  canonicalPlannerTaskIdentity,
  currentPlannerRevisionCycle,
  plannerIdentityLocked,
} from "./planner-work-identity";
import { defaultPreferences, movePlan, upcomingExams } from "./al";
import {
  weekStart,
  colomboTime,
  shiftDay,
  independentSecondsForDay,
  formatDuration,
} from "./calculations";
import {
  agendaForDay,
  agendaForRange,
  dayAvailability,
  clock,
  minute,
  proposeReplan,
  planBaselines,
  remainingTaskMinutes,
  overlaps,
  DEFAULT_PERSONAL_ROUTINE,
  dayTypeLabels,
  routineAvailability,
  routineDayType,
  taskCompleted,
  availableSlots,
  pendingTravelMinutes,
} from "./planning";
import { StudyDialog, TopicPicker, useFocusLink, useToday } from "./study-ui";
import { studySpans, secondsWithin, classifyStudyTime } from "./study-time";
import { useWorkspace } from "./workspace";
import { subjectGroup, monthDays } from "./notebook-data";
import { palette } from "./pilot";
import {
  rankAcademicWork,
  pendingAcademicWork,
  type AcademicWork,
  suggestedCorrectionMinutes,
} from "./academic-workload";
import {
  activityLabels,
  occurrenceStatus,
  OccurrenceEditor,
  SeriesEditor,
} from "./commitment-editor";
import { assessmentMistakeContext, CorrectionEditor } from "./assessments";
import type { ScheduledActivity } from "./schedule";
import { PendingMarksPanel } from "./pending-marks-panel";
import { recordingFocusEvidence } from "./recording-focus-status";
import { initialTimer } from "./timer";

type Entry = Item<"task" | "block" | "milestone" | "plannerDay">;
type Draft = {
  kind: Entry["kind"];
  entry?: Entry;
  context?: Item<"topic">;
  purpose?: Item<"task">["purpose"];
  estimate?: number;
  seed?: Item<"milestone">;
  assessment?: Item<"assessment">;
  retestOf?: Item<"assessment">;
  work?: Item<"task">["work"];
  revisionCycle?: number;
  topic?: string;
  startMinute?: number;
  subject?: string;
  title?: string;
  suggestedAvailability?: {
    startMinute: number;
    endMinute: number;
    focusBudgetMinutes?: number;
  };
};
const labels = {
  task: "study",
  block: "commitment",
  milestone: "milestone",
  plannerDay: "availability",
};
const duration = (m: number) => formatDuration(60 * m).replace("h 0m", "h");
const pretty = (
  date: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: "long",
    day: "numeric",
    month: "long",
  },
) =>
  new Date(date).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
export function focusPlan(item: Item<"task" | "block">, items: Item[]) {
  const task =
    item.kind === "task"
      ? item
      : itemsOf(items, "task").find((t) => t.id === item.task);
  return {
    subject: item.subject ?? task?.subject,
    topic: item.topic ?? task?.topic,
    planId: task?.id,
    task: task?.id,
    block: item.kind === "block" ? item.id : undefined,
    purpose: isTemporarySubjectId(item.subject ?? task?.subject)
      ? undefined
      : (task?.purpose ?? ("Learning" as const)),
    work: task?.work,
    reviewCycle: task?.revisionCycle,
  };
}
export function EntryForm({
  draft,
  date,
  close,
}: {
  draft: Draft;
  date: string;
  close: () => void;
}) {
  const { items, save, remove, prefs, topics } = useWorkspace();
  const { entry, kind, seed, assessment, retestOf } = draft;
  const day = entry?.kind === "plannerDay" ? entry : undefined;
  const task = entry?.kind === "task" ? entry : undefined;
  const goal = entry?.kind === "milestone" ? entry : undefined;
  const block = entry?.kind === "block" ? entry : undefined;
  const correctionId = task?.assessment ?? assessment?.id;
  const canonicalIdentity = canonicalPlannerTaskIdentity(task);
  const explicitDraftIdentity = Boolean(
    draft.work || draft.revisionCycle !== undefined ||
    (!task && (draft.assessment || draft.retestOf)),
  );
  const [topic, setTopic] = useState(draft.topic ?? draft.context?.id ?? task?.topic ?? "");
  const [studyTitle, setTitle] = useState(
    draft.title ?? draft.context?.title ??
      task?.title ??
      (retestOf ? ("Retest " + retestOf.title).slice(0, 200) : undefined) ??
      (assessment ? ("Correct " + assessment.title).slice(0, 200) : ""),
  );
  const [estimate, setEstimate] = useState(
    String(
      task?.minutes ?? draft.estimate ??
        (assessment
          ? suggestedCorrectionMinutes(assessment, itemsOf(items, "mistake"))
          : ""),
    ),
  );
  const [subject, setSubject] = useState(
    day?.prioritySubject ??
      canonicalIdentity?.subject ??
      (explicitDraftIdentity ? draft.subject ?? draft.context?.subject : task?.subject) ??
      goal?.subject ??
      draft.context?.subject ??
      draft.subject ?? seed?.subject ??
      assessment?.subject ?? retestOf?.subject ??
      "",
  );
  const [selected, setSelected] = useState(goal?.topicIds ?? []);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [base] = useState(makeBase);
  // The transaction can resolve before the shared listener publishes its snapshot.
  const [receipt, setReceipt] = useState<Item>();
  useEffect(() => {
    if (!receipt) return;
    const current = items.find((item) => item.id === receipt.id);
    if (current && JSON.stringify(current) === JSON.stringify(receipt)) close();
  }, [receipt, items, close]);

  const [copy, setCopy] = useState(day);
  const [suggestion, setSuggestion] = useState(draft.suggestedAvailability);
  const previous = dayAvailability(items, shiftDay(date, -1));
  const [chosen, setChosen] = useState(entry ? (entry.date ?? "") : date);
  const moved = task && chosen !== (task.date ?? "");
  const linked =
    task && itemsOf(items, "block").some((b) => b.task === task.id);
  const lockedIdentity = plannerIdentityLocked(task, explicitDraftIdentity);
  const isTempSubject = isTemporarySubjectId(subject);
  const explicitWorkSource = draft.work
    ? items.find((row) => row.id === draft.work?.id)
    : undefined;
  const explicitTopic = draft.topic ? topics.byId.get(draft.topic) : draft.context;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const str = (key: string) => String(data.get(key) ?? "").trim();
    const num = (key: string) => Number(str(key));
    const common = {
      ...base,
      id:
        !entry && assessment && assessment.id.length <= 96
          ? "fix-" + assessment.id
          : base.id,
      track: "al-2028" as const,
    };
    const title = str("title");
    const start = str("start");
    setBusy(true);
    setError("");
    try {
      let item: Entry;
      if (kind === "plannerDay") {
        const window = minute(str("end")) - minute(start);
        if (window <= 0 || num("budget") > window)
          throw Error(
            "End must follow start and the budget must fit inside your available hours.",
          );
        item = {
          ...common,
          ...day,
          kind,
          id: "planner-day-" + date,
          date,
          startMinute: minute(start),
          endMinute: str("end") === "24:00" ? 1440 : minute(str("end")),
          focusBudgetMinutes: num("budget"),
          blockMinutes: num("length"),
          breakMinutes: num("break"),
          prioritySubject: subject || undefined,
        };
      } else if (kind === "block") {
        const end = minute(str("end"));
        if (end <= minute(start))
          throw Error("Choose an end after the start. Use 24:00 for midnight.");
        item = {
          ...common,
          ...block,
          title,
          kind,
          date: chosen,
          time: start,
          minutes: end - minute(start),
          category: str("category") as Item<"block">["category"],
        };
      } else if (kind === "milestone") {
        item = {
          ...common,
          ...goal,
          title,
          kind,
          date: chosen,
          subject: subject || undefined,
          topicIds: selected,
          notes: str("notes") || undefined,
        };
      } else {
        if (
          moved &&
          !confirm("Move this task and clear its old time and lock?")
        )
          return;
        if (start && (!chosen || minute(start) + num("slot") > 1440))
          throw Error("Choose a date and a slot ending by midnight.");
        if (data.has("locked") && !start)
          throw Error("Set a time before locking a task.");
        if (Boolean(start) !== Boolean(str("slot")))
          throw Error("Enter both start and slot minutes or leave both blank.");
        const selectedTopicId = draft.revisionCycle !== undefined
          ? draft.topic ?? draft.context?.id ?? ""
          : topic;
        const topicRecord = topics.byId.get(selectedTopicId);
        const revisionCycle = canonicalIdentity?.revisionCycle !== undefined
          ? canonicalIdentity.revisionCycle
          : draft.revisionCycle !== undefined
            ? currentPlannerRevisionCycle(
                topicRecord,
                draft.revisionCycle,
                Boolean(topicRecord && topics.leafIds.has(topicRecord.id)),
              )
            : str("purpose") === "Revising" && topicRecord?.schedule
              ? currentPlannerRevisionCycle(
                  topicRecord,
                  undefined,
                  topics.leafIds.has(topicRecord.id),
                )
              : undefined;
        const explicitWorkIdentity = !task && (draft.work || draft.revisionCycle !== undefined)
          ? {
              track: "al-2028" as const,
              purpose: draft.revisionCycle !== undefined ? "Revising" as const : (draft.purpose ?? "Learning" as const),
              subject: draft.subject ?? draft.context?.subject,
              topic: draft.topic ?? draft.context?.id,
              work: draft.work,
              revisionCycle: draft.revisionCycle,
            }
          : undefined;
        item = {
          ...common,
          ...(task && moved ? movePlan(task, chosen) : task),
          title,
          kind,
          date: chosen || undefined,
          subject: subject || undefined,
          topic: isTempSubject ? undefined : topic || undefined,
          priority: str("priority") as Item<"task">["priority"],
          minutes: num("estimate") || undefined,
          purpose: isTempSubject
            ? undefined
            : correctionId || retestOf || task?.retestOf
              ? "Practicing"
              : draft.revisionCycle !== undefined
                ? "Revising"
                : (str("purpose") as Item<"task">["purpose"]),
          startMinute: start ? minute(start) : undefined,
          slotMinutes: num("slot") || undefined,
          locked: data.has("locked"),
          assessment: correctionId,
          work: task?.work ?? draft.work,
          retestOf: task?.retestOf ?? retestOf?.id,
          revisionCycle,
          ...(explicitWorkIdentity ?? {}),
          ...(canonicalIdentity ?? {}),
        };
      }
      await save(item, entry ?? null);
      setReceipt(itemSchema.parse(item));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  const endField = (end?: number) => (
    <label>
      End (HH:mm)
      <input
        name="end"
        required
        pattern="([01][0-9]|2[0-3]):[0-5][0-9]|24:00"
        placeholder="24:00"
        defaultValue={end ? clock(end) : ""}
      />
    </label>
  );
  return (
    <StudyDialog
      title={(entry ? "Edit " : "Add ") + labels[kind]}
      close={close}
      busy={busy}
    >
      {receipt ? (
        <p role="status">Saved. Waiting for the updated agenda…</p>
      ) : (
        <form className="sf-form" onSubmit={submit}>
          {kind !== "plannerDay" && (
            <>
              <label>
                {kind === "task" ? "Study title" : "Title"}
                <input
                  name="title"
                  required
                  maxLength={200}
                  {...(kind === "task"
                    ? {
                        value: studyTitle,
                        onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                          setTitle(e.target.value),
                      }
                    : {
                        defaultValue:
                          block?.title ?? goal?.title ?? seed?.title,
                      })}
                />
              </label>
              {kind === "task" ? (
                <small>{chosen ? pretty(chosen) : "Undated"}</small>
              ) : (
                <label>
                  Date
                  <input
                    type="date"
                    required
                    value={chosen}
                    disabled={!!linked}
                    onChange={(e) => setChosen(e.target.value)}
                  />
                </label>
              )}{" "}
            </>
          )}
          {kind === "plannerDay" && (
            <>
              <p>
                {pretty(date)} · Set a window and a focus budget. Use zero for a
                rest day.
              </p>
              {previous && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setCopy(previous);
                    setSuggestion(undefined);
                    setSubject(previous.prioritySubject ?? "");
                  }}
                >
                  Copy previous day's availability
                </button>
              )}
              <div className="sf-fields" key={copy?.id}>
                <label>
                  Start
                  <input
                    type="time"
                    name="start"
                    required
                    defaultValue={clock(
                      suggestion?.startMinute ?? copy?.startMinute ?? 360,
                    )}
                  />
                </label>
                {endField(suggestion?.endMinute ?? copy?.endMinute ?? 1350)}
                <label>
                  Focus budget (min)
                  <input
                    type="number"
                    name="budget"
                    required
                    min={0}
                    max={1440}
                    defaultValue={
                      suggestion?.focusBudgetMinutes ??
                      copy?.focusBudgetMinutes ??
                      (suggestion
                        ? ""
                        : Math.min(prefs.dailyTargetMinutes, 990) || "")
                    }
                  />
                </label>
                <label>
                  Block length (min)
                  <input
                    type="number"
                    name="length"
                    required
                    min={15}
                    max={120}
                    defaultValue={copy?.blockMinutes ?? 60}
                  />
                </label>
                <label>
                  Break (min)
                  <input
                    type="number"
                    name="break"
                    required
                    min={0}
                    max={30}
                    defaultValue={copy?.breakMinutes ?? 5}
                  />
                </label>
              </div>
            </>
          )}
          {kind !== "block" && (
            <label>
              {kind === "plannerDay" ? "Priority subject" : "Subject"}
              <select
                value={subject}
                disabled={!!correctionId || lockedIdentity}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setSelected([]);
                  setTopic("");
                }}
              >
                <option value="">None</option>
                {itemsOf(items, "subject")
                  .filter(
                    (s) =>
                      !isTemporarySubjectId(s.id) ||
                      (kind === "task" &&
                        (isSubjectActiveOn(s, chosen || date) ||
                          task?.subject === s.id)),
                  )
                  .sort(
                    (a, b) =>
                      Number(isTemporarySubjectId(a.id)) -
                        Number(isTemporarySubjectId(b.id)) ||
                      a.id.localeCompare(b.id),
                  )
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {isTemporarySubjectId(s.id)
                        ? `${s.title} (until ${s.until ?? "2027-01-24"})`
                        : s.title}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {kind === "milestone" && (
            <>
              {subject && (
                <TopicPicker
                  subject={subject}
                  topics={topics}
                  selected={selected}
                  setSelected={setSelected}
                />
              )}
              <label>
                Notes
                <textarea
                  name="notes"
                  maxLength={500}
                  defaultValue={goal?.notes}
                />
              </label>
            </>
          )}
          {kind === "block" && (
            <div className="sf-fields">
              <label>
                Category
                <select
                  name="category"
                  defaultValue={block?.category ?? (block ? "study" : "school")}
                >
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Start
                <input
                  type="time"
                  name="start"
                  required
                  defaultValue={block?.time}
                />
              </label>
              {endField(block ? minute(block.time) + block.minutes : undefined)}
            </div>
          )}
          {kind === "task" && (
            <>
              {subject && !isTempSubject && !correctionId && !lockedIdentity && (
                <SingleTopic
                  key={subject}
                  subject={subject}
                  topics={topics}
                  value={topic}
                  onChange={(id) => {
                    setTopic(id);
                    if (!studyTitle.trim())
                      setTitle(topics.byId.get(id)?.title ?? "");
                  }}
                />
              )}
              <div className="actions">
                {[30, 60, 90, 120].map((m) => (
                  <button
                    key={m}
                    type="button"
                    className="secondary"
                    aria-pressed={estimate === String(m)}
                    onClick={() =>
                      setEstimate(estimate === String(m) ? "" : String(m))
                    }
                  >
                    {m} min
                  </button>
                ))}
                <label>
                  Estimate (min)
                  <input
                    type="number"
                    name="estimate"
                    min={1}
                    max={1440}
                    placeholder="Optional"
                    value={estimate}
                    onChange={(e) => setEstimate(e.target.value)}
                  />
                </label>
              </div>
              <details open={explicitDraftIdentity || !!task || !!assessment || !!retestOf || !!draft.purpose || undefined}>
                <summary>Advanced · purpose, priority, date & time</summary>{" "}
                {explicitDraftIdentity && (
                  <p>
                    {draft.revisionCycle !== undefined
                      ? `Revision cycle ${draft.revisionCycle}`
                      : draft.work?.kind === "recovery"
                        ? `Lesson recovery · ${explicitWorkSource?.kind === "lesson" ? `${explicitWorkSource.source} lesson ${explicitWorkSource.date}` : "source lesson"}`
                        : draft.assessment
                          ? `Paper correction · ${draft.assessment.title}`
                          : draft.retestOf
                            ? `Paper retest · ${draft.retestOf.title}`
                            : "Linked academic work"}
                    {explicitTopic ? ` · ${explicitTopic.title}` : ""}
                    {draft.subject ? ` · ${itemsOf(items, "subject").find((row) => row.id === draft.subject)?.title ?? "subject"}` : ""}
                    {" · identity fixed; edit placement details only"}
                  </p>
                )}
                <label>
                  Date (optional)
                  <input
                    type="date"

                    value={chosen}
                    disabled={!!linked}
                    onChange={(e) => setChosen(e.target.value)}
                  />
                </label>
                <p>
                  Estimate is the work expected. A slot reserves time in your
                  day.
                </p>
                <div className="sf-fields">
                  {!correctionId && !isTempSubject && (
                    <label>
                      Purpose
                      <select
                        name="purpose"
                        disabled={lockedIdentity}
                        defaultValue={
                          task?.purpose ?? draft.purpose ??
                          (assessment ? "Practicing" : undefined)
                        }
                      >
                        {PURPOSES.map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    Priority
                    <select
                      name="priority"
                      defaultValue={task?.priority ?? "Normal"}
                    >
                      {["High", "Normal", "Low"].map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {linked ? (
                  <p>Time is set by the linked commitment.</p>
                ) : (
                  <div className="sf-fields" key={String(moved)}>
                    <label>
                      Start (optional)
                      <input
                        type="time"
                        name="start"
                        defaultValue={
                          !moved && task?.startMinute !== undefined
                            ? clock(task.startMinute)
                            : !task && draft.startMinute !== undefined ? clock(draft.startMinute) : ""
                        }
                      />
                    </label>
                    <label>
                      Slot minutes
                      <input
                        name="slot"
                        type="number"
                        min={1}
                        max={1440}
                        defaultValue={moved ? "" : task?.slotMinutes ?? (!task && draft.startMinute !== undefined ? draft.estimate : "")}
                      />
                    </label>
                    <label className="sf-inline">
                      <input
                        name="locked"
                        type="checkbox"
                        defaultChecked={!moved && task?.locked}
                      />
                      Lock time
                    </label>
                  </div>
                )}
              </details>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button type="button" className="secondary" disabled={busy} onClick={close}>
              Cancel
            </button>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? "Saving…" : "Save " + labels[kind]}
            </button>
            {task?.startMinute !== undefined && !linked && (
              <button type="button" className="secondary" disabled={busy} onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await save({ ...task, startMinute: undefined, slotMinutes: undefined, locked: undefined }, task);
                  close();
                } catch (failure) {
                  setError(String(failure));
                } finally {
                  setBusy(false);
                }
              }}>Clear scheduled time</button>
            )}
            {entry && (
              <button
                type="button"
                disabled={busy || !!linked}
                className="secondary"
                onClick={async () => {
                  if (!confirm("Remove this " + labels[kind] + "?")) return;
                  setBusy(true);
                  try {
                    await remove([entry.id]);
                    close();
                  } catch (e) {
                    setError(String(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {task && !task.work && task.revisionCycle === undefined && !task.assessment ? "Delete work" : "Remove"}
              </button>
            )}
          </div>
        </form>
      )}
    </StudyDialog>
  );
}
function Preview({ date, close }: { date: string; close: () => void }) {
  const { items, applyPlan, topics, lessons, prefs, sync, useTimer } =
    useWorkspace();
  const active = useTimer((s) => s.active);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [include, setInclude] = useState(true);
  const [excluded, setExcluded] = useState<string[]>([]);
  function generate(suggest: boolean, skip: string[]) {
    const ranked = suggest
      ? rankAcademicWork(items, topics, lessons, prefs, date)
      : [];
    const proposal = proposeReplan({
      date,
      now: new Date(),
      items,
      ranked,
      excluded: skip,
      activeId: active?.planId ?? active?.task,
    });
    return {
      ...proposal,
      changes: proposal.rows.map((r) =>
        r.reason ? { ...r.task, ...makeBase() } : r.task,
      ),
      baselines: planBaselines(
        items,
        date,
        proposal.rows.map((r) => r.task),
      ),
    };
  }
  const [plan, setPlan] = useState(() => generate(true, []));
  function refresh(suggest = include, skip = excluded) {
    try {
      setPlan(generate(suggest, skip));
      setError("");
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <StudyDialog title="Preview your day" close={close} busy={busy}>
      <div className="sf-stack">
        <p>
          {plan.actual} min studied · {plan.protectedMinutes} min fixed study ·{" "}
          {plan.capacity} min free
        </p>
        <label className="sf-inline">
          <input
            type="checkbox"
            checked={include}
            onChange={(e) => {
              setInclude(e.target.checked);
              setExcluded([]);
              refresh(e.target.checked, []);
            }}
          />
          Include suggested study
        </label>
        {plan.warnings.map((w, i) => (
          <p key={i}>{w}</p>
        ))}
        {plan.rows.map(({ task, reason, before, partial }) => (
          <div className="sf-row ruled" key={task.id}>
            <div>
              <strong>{task.title}</strong>
              <p>
                {reason ??
                  (before === undefined ? "Unscheduled" : clock(before))}{" "}
                →{" "}
                {task.startMinute === undefined
                  ? "Unscheduled"
                  : clock(task.startMinute) + " · " + task.slotMinutes + " min"}
                {partial && " · Partial"}
              </p>
            </div>
            {reason && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  const next = [...excluded, task.id];
                  setExcluded(next);
                  refresh(include, next);
                }}
              >
                Exclude
              </button>
            )}
          </div>
        ))}
        <p>
          {plan.changes.length} changes ·{" "}
          {plan.changes.reduce((n, c) => n + (c.slotMinutes ?? 0), 0)} min in
          changed slots · {plan.budget} min budget left
        </p>
        {plan.unscheduled.length > 0 && (
          <details>
            <summary>
              Unscheduled or unchanged ({plan.unscheduled.length})
            </summary>
            {plan.unscheduled.map((s, i) => (
              <p key={i}>{s}</p>
            ))}
          </details>
        )}
        {active && (
          <Link to="/timer">Finish your current session before applying</Link>
        )}
        {sync !== "Synced" && <p>Preview only until your workspace syncs.</p>}
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="secondary" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => refresh()}
          >
            Regenerate
          </button>
          <button
            type="button"
            className="primary"
            disabled={
              busy || !!active || !plan.changes.length || sync !== "Synced"
            }
            onClick={async () => {
              setBusy(true);
              try {
                await applyPlan(plan.changes, plan.baselines);
                close();
              } catch (e) {
                setError(String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Apply plan
          </button>
        </div>
      </div>
    </StudyDialog>
  );
}
function useClock(enabled: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [enabled]);
  return now;
}

export function Agenda({
  linkedTask,
  linkedOccurrence,
  linkedWork,
  topicRequest,
  purposeRequest,
  correction,
  retestOf,
  clearCorrection,
  date,
  compact = false,
}: {
  linkedTask?: string;
  linkedOccurrence?: string;
  linkedWork?: string;
  topicRequest?: string;
  purposeRequest?: Item<"task">["purpose"];
  correction?: Item<"assessment">;
  retestOf?: Item<"assessment">;
  clearCorrection?: () => void;
  date: string;
  compact?: boolean;
}) {
  const {
    items,
    save,
    orderPlan,
    topics,
    savePreferences,
    prefs,
    useTimer,
    edit: editRecord,
  } = useWorkspace();
  const live = useTimer((s) => s.recovered || s.finish ? null : s.active);
  const active = useTimer((s) => !!s.active);
  const now = useClock(!!live);

  const today = useToday();
  const focus = useFocusLink();
  const navigate = useNavigate();
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!addMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(event.target as Node)) {
        setAddMenuOpen(false);
      }
    };
    const onFocusIn = (event: FocusEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(event.target as Node)) {
        setAddMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setAddMenuOpen(false);
        addMenuRef.current?.querySelector<HTMLElement>("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [addMenuOpen]);
  const [draft, edit] = useState<Draft | undefined>(() => {
    const context = topicRequest ? topics.byId.get(topicRequest) : undefined;
    return context ? { kind: "task", context, purpose: purposeRequest } : undefined;
  }),
    [preview, setPreview] = useState(false),
    [error, setError] = useState("");
  const [commitment, editCommitment] = useState<{
    activity?: ScheduledActivity & {
      occurrence: NonNullable<ScheduledActivity["occurrence"]>;
    };
    series: boolean;
  }>();
  const [scopeLesson, setScopeLesson] = useState<Item<"lesson">>();
  const [showAllWork, setShowAllWork] = useState(false);
  const [finishCorrection, setFinishCorrection] =
    useState<Item<"assessment">>();
  const [queuedMistake, setQueuedMistake] = useState<{
    assessment: Item<"assessment">;
    mistake?: Item<"mistake">;
  }>();
  const handledQueuedMistake = useRef(false);
  useEffect(() => {
    if (finishCorrection || !queuedMistake || handledQueuedMistake.current) return;
    handledQueuedMistake.current = true;
    const next = queuedMistake;
    setQueuedMistake(undefined);
    const context = assessmentMistakeContext(next.assessment);
    if (context) editRecord("mistake", context, next.mistake);
  }, [finishCorrection, queuedMistake, editRecord]);
  const preferences = itemsOf(items, "preferences")[0];
  const routine = preferences?.personalRoutine ?? DEFAULT_PERSONAL_ROUTINE;
  const storedDayType = routineDayType(
    date,
    routine,
    preferences?.dayOverrides,
  );
  const [routineDraft, setRoutineDraft] = useState<{
    date: string;
    type: DayType;
  }>();
  const selectedDayType =
    routineDraft?.date === date ? routineDraft.type : storedDayType;
  const [routineBusy, setRoutineBusy] = useState(false);
  const [routineMessage, setRoutineMessage] = useState("");
  const [routineError, setRoutineError] = useState("");
  useEffect(() => setRoutineDraft(undefined), [date]);
  const routineView = routineAvailability(items, date, today, selectedDayType);
  const rows = useMemo(() => agendaForDay(items, date, today), [items, date, today]);
  const occurrenceRow = rows.find(
    ({ item }) => item.kind === "scheduled" && item.id === linkedOccurrence,
  )?.item;
  const requestedCommitment =
    occurrenceRow?.kind === "scheduled" && occurrenceRow.occurrence
      ? {
          activity: { ...occurrenceRow, occurrence: occurrenceRow.occurrence },
          series: false,
        }
      : undefined;
  const commitmentDraft = commitment ?? requestedCommitment;
  function closeCommitment() {
    editCommitment(undefined);
    if (linkedOccurrence) clearCorrection?.();
  }
  const linkedRow =
    linkedTask &&
    rows.find(
      ({ item }) =>
        (item.kind === "task"
          ? item.id
          : item.kind === "block"
            ? item.task
            : undefined) === linkedTask,
    )?.item.id;
  useEffect(() => {
    if (!linkedRow) return;
    const target = document.getElementById("linked-study");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center" });
  }, [linkedRow]);
  const tasks = itemsOf(items, "task");
  const correctionTask = tasks.find(
    (task) => task.assessment === correction?.id && task.assessment,
  );
  const assessments = itemsOf(items, "assessment");
  const sessions = itemsOf(items, "session");
  const dayStart = Date.parse(colomboTime(date));
  const dayEnd = dayStart + 86400000;
  const timeline = rows.filter((entry) => entry.slot).map((entry) => ({
    key: entry.item.id, start: entry.slot!.start, entry,
  }));
  const actualRows = sessions.flatMap((session) =>
    studySpans(session).flatMap(({ start, end }, index) => {
      const from = Math.max(start, dayStart);
      const to = Math.min(end, dayEnd);
      if (!(to > from)) return [];
      const exact = Boolean(session.intervals) || (session.paused === 0 &&
        Math.abs((end - start) / 1000 - session.seconds) < 1);
      return [{
        key: session.id + "-" + index,
        start: (from - dayStart) / 60000,
        end: (to - dayStart) / 60000,
        session, exact,
        seconds: Math.round(secondsWithin(session, from, to)),
      }];
    }),
  );
  const actualBySession = new Map<string, typeof actualRows>();
  for (const entry of actualRows) {
    const group = actualBySession.get(entry.session.id) ?? [];
    group.push(entry);
    actualBySession.set(entry.session.id, group);
  }
  const showTime = (value: number, precise: boolean) => clock(Math.floor(value)) +
    (precise ? ":" + String(Math.floor(value * 60) % 60).padStart(2, "0") : "");
  const firstMinute = Math.max(0, Math.floor(Math.min(360, ...timeline.map(({ start }) => start), ...actualRows.map(({ start }) => start)) / 60) * 60);
  const lastMinute = Math.min(1440, Math.ceil(Math.max(1320, ...timeline.map(({ entry }) => entry.slot!.end), ...actualRows.map(({ end }) => end)) / 60) * 60);
  const railStyle = (start: number, end: number, subject?: string) => ({
    left: (100 * (start - firstMinute)) / (lastMinute - firstMinute) + "%",
    width: (100 * (end - start)) / (lastMinute - firstMinute) + "%",
    "--marker": palette[subjectGroup(subject)],
  } as React.CSSProperties);
  const liveStart = live?.phase === "focus" ? live.runWall : null;
  const liveMinute = liveStart != null && now >= dayStart && now < dayEnd
    ? (Math.max(liveStart, dayStart) - dayStart) / 60000
    : undefined;
  const availability = dayAvailability(items, date);
  const hasDayOverride = preferences?.dayOverrides?.[date] !== undefined;
  async function saveDayType(
    change: { type: "clear" } | { type: "set"; dayType: DayType },
  ) {
    if (routineBusy) return;
    setRoutineBusy(true);
    setRoutineMessage("");
    setRoutineError("");
    const latest = preferences;
    const base = latest ?? defaultPreferences(items);
    const defaultDay = routineDayType(
      date,
      latest?.personalRoutine ?? DEFAULT_PERSONAL_ROUTINE,
    );
    const dayOverrides = { ...(latest?.dayOverrides ?? {}) };
    const next = change.type === "clear" ? defaultDay : change.dayType;
    const clearing = change.type === "clear" || next === defaultDay;
    if (clearing) delete dayOverrides[date];
    else dayOverrides[date] = next;
    try {
      const updated = {
        ...base,
        created: latest?.created ?? new Date().toISOString(),
        dayOverrides:
          Object.keys(dayOverrides).length > 0 ? dayOverrides : undefined,
      };
      await savePreferences(updated, latest ?? null);
      setRoutineDraft((draft) => (draft?.date === date ? undefined : draft));
      setRoutineMessage(
        clearing
          ? "Day override cleared. Confirmed availability and scheduled activities were kept."
          : "Day type saved. Confirmed availability and scheduled activities were kept.",
      );
    } catch (failure) {
      setRoutineError(
        failure instanceof Error ? failure.message : String(failure),
      );
    } finally {
      setRoutineBusy(false);
    }
  }
  const planned = rows.reduce(
    (n, r) => n + (r.study && r.slot ? r.slot.end - r.slot.start : 0),
    0,
  );
  const actual = independentSecondsForDay(items, date);
  const workload = useMemo(() => compact ? [] : pendingAcademicWork(items, today, prefs), [compact, items, today, prefs]);
  const scopeSubject = scopeLesson && itemsOf(items, "subject").find(({ id }) => id === scopeLesson.subject);
  const outstanding = workload.filter((item) =>
    item.id === linkedWork || !item.placed || item.placed < date);
  const visibleWork = [
    ...outstanding.filter(({ id }) => id === linkedWork),
    ...outstanding.filter(({ id }) => id !== linkedWork),
  ];
  const window = availability
    ? { start: availability.startMinute, end: availability.endMinute }
    : routineView.window;
  const openMinutes = window ? Math.max(0, availableSlots(window, rows.flatMap(({ slot, study }) =>
    slot && !study ? [slot] : [],
  )).reduce((sum, slot) => sum + slot.end - slot.start, 0) - pendingTravelMinutes(rows, window)) : undefined;
  const freeSlots = window ? availableSlots(window, rows.flatMap(({ slot }) => slot ? [slot] : [])) : [];
  async function dismissRecovery(item: AcademicWork, reason: string) {
    const lesson = itemsOf(items, "lesson").find(({ id }) => id === item.work?.id);
    if (!lesson) return;
    if (!reason) return;
    try {
      await save({ ...lesson, recoveryDismissedOn: today, recoveryDismissalReason: reason }, lesson);
    } catch (failure) {
      setError(String(failure));
    }
  }
  function scheduleWork(item: AcademicWork) {
    if (item.scopeLesson) {
      setScopeLesson(item.scopeLesson);
      return;
    }
    if (item.occurrence) {
      editCommitment({ activity: item.occurrence, series: false });
      return;
    }
    const assessment = assessments.find(({ id }) => id === item.assessment);
    edit({
      kind: "task", entry: item.task, assessment, work: item.work, title: item.task?.title ?? item.title,
      estimate: item.minutes || 15, purpose: item.purpose, subject: item.subject,
      context: item.topic ? topics.byId.get(item.topic) : undefined, topic: item.topic,
      revisionCycle: item.revisionCycle,
      startMinute: freeSlots.find((slot) => slot.end - slot.start >= item.minutes)?.start,
    });
  }
  async function startWork(item: AcademicWork, subject = item.subject) {
    const occurrence = item.occurrence?.occurrence;
    if (item.work?.kind === "recording" && occurrence && !occurrence.change) {
      try {
        await save({ ...makeBase(), id: item.id, kind: "occurrence", track: "al-2028",
          originalDate: occurrence.originalDate, series: occurrence.series.id }, null);
      } catch (failure) {
        setError(String(failure));
        return;
      }
    }
    focus({
      subject, topic: item.topic, purpose: item.purpose,
      work: item.work, goal: item.title, task: item.task?.id, planId: item.task?.id,
      reviewCycle: item.revisionCycle,
    });
  }
  function recordingSubjects(item: AcademicWork) {
    if (item.occurrence?.occurrence.series.subjectGroup !== "combined-maths") return [];
    return itemsOf(items, "subject").filter(({ title }) => /^(Pure|Applied) Mathematics$/i.test(title));
  }
  const untimed = rows.flatMap((r) =>
    r.item.kind === "task" && !r.slot ? [r.item] : [],
  );
  function reorder(index: number, step: number) {
    const ordered = [...untimed];
    ordered.splice(index + step, 0, ...ordered.splice(index, 1));
    orderPlan(ordered).catch((e) => setError(String(e)));
  }
  function row({ item, slot, study }: (typeof rows)[number]) {
    const timeConflict =
      slot &&
      (slot.end > 1440 ||
        rows.some((r) => r.item !== item && r.slot && overlaps(slot, r.slot)));
    if (item.kind === "scheduled") {
      const occurrence = item.occurrence;
      const focusEvidence = occurrence && recordingFocusEvidence(
        item.id,
        occurrence.change,
        occurrence.series,
        itemsOf(items, "session"),
        itemsOf(items, "subject"),
        itemsOf(items, "topic"),
      );
      const recording = item.activity.endsWith("-recording") ? workload.find((entry) => entry.id === item.id) : undefined;
      const assessment = assessments.find(
        (entry) => entry.occurrence === item.id,
      );
      return (
        <article
          className="agendaLine"
          id={`planner-row-${item.id}`}
          key={item.id}
          style={
            {
              "--marker": palette[subjectGroup(item.subject)],
            } as React.CSSProperties
          }
        >
          <span>
            {item.activity === "revision"
              ? "Due " + pretty(item.date, { month: "short", day: "numeric" })
              : slot
                ? clock(slot.start) + " – " + clock(slot.end)
                : item.startMinute !== undefined
                  ? clock(item.startMinute) + " · duration unknown"
                  : item.durationMinutes
                    ? duration(item.durationMinutes)
                    : "Time unknown"}
          </span>
          <div className="highlight">
            <div>
              <strong>{activityLabels[item.activity]}</strong>
              <p>{item.title}</p>
              {occurrence && (
                <small>{occurrenceStatus(item, assessment, focusEvidence)}</small>
              )}
              {item.hint && (
                <p>
                  <small>{item.hint}</small>
                </p>
              )}
              {item.note && (
                <p>
                  <small>{item.note}</small>
                </p>
              )}
              {timeConflict && (
                <p>
                  <small>Check conflicting time</small>
                </p>
              )}
            </div>
            {recording?.subject && <button type="button" className="secondary" onClick={() => void startWork(recording)}>
              Start recording
            </button>}
            {recording && recordingSubjects(recording).map((subject) => (
              <button type="button" className="secondary" key={subject.id} onClick={() => void startWork(recording, subject.id)}>
                Start · {subject.title}
              </button>
            ))}
            {!compact && occurrence && (
              <button
                type="button"
                aria-label={"Edit " + item.title}
                onClick={() =>
                  editCommitment({
                    activity: { ...item, occurrence },
                    series: false,
                  })
                }
              >
                <Pencil size={16} />
              </button>
            )}
            {!compact && item.source?.kind === "event" && (
              <button
                type="button"
                aria-label={"Edit " + item.title}
                onClick={() => editRecord("event", {}, item.source)}
              >
                <Pencil size={16} />
              </button>
            )}
            {!compact && item.source?.kind === "exam" && (
              <Link
                to={
                  "/syllabus/" + item.source.subject + "?exam=" + item.source.id
                }
              >
                Exam scope
              </Link>
            )}
            {item.source?.kind === "topic" && (
              <Link
                to={
                  "/syllabus/" +
                  item.source.subject +
                  "?topic=" +
                  item.source.id
                }
              >
                Open topic
              </Link>
            )}
          </div>
        </article>
      );
    }
    const task =
      item.kind === "task" ? item : tasks.find((t) => t.id === item.task);
    const subject = itemsOf(items, "subject").find(
      (s) => s.id === (item.subject ?? task?.subject),
    );
    const color = study ? palette[subjectGroup(subject?.id)] : "#4CA888";
    const conflict =
      timeConflict ||
      (item.kind === "block" && item.task && task?.date !== date);
    const linkedAssessment = task?.assessment
      ? assessments.find((entry) => entry.id === task.assessment)
      : undefined;
    const completed = task && taskCompleted(task, items);
    const index = task ? untimed.indexOf(task) : -1;
    const remaining = task && remainingTaskMinutes(task, sessions);
    return (
      <article
        className={study ? "agendaLine plannerPlanned" + (completed ? " plannerResolved" : "") : "agendaLine"}
        id={item.id === linkedRow ? "linked-study" : `planner-row-${item.id}`}
        tabIndex={item.id === linkedRow ? -1 : undefined}
        aria-label={item.id === linkedRow ? task?.title : undefined}
        key={item.id}
        style={{ "--marker": color } as React.CSSProperties}
      >
        <span>
          {slot
            ? clock(slot.start) + " – " + clock(slot.end)
            : task?.minutes
              ? duration(task.minutes)
              : "Any time"}
        </span>
        <div className="highlight">
          {task && !linkedAssessment && !task.work && task.revisionCycle === undefined && (
            <input
              aria-label={task.title}
              type="checkbox"
              checked={!!task.completed}
              onChange={() =>
                save(
                  {
                    ...task,
                    completed: task.completed
                      ? undefined
                      : new Date().toISOString(),
                  },
                  task,
                ).catch((e) => setError(String(e)))
              }
            />
          )}
          <div>
            <strong>
              {subject?.title ??
                (study
                  ? (task?.purpose ?? "Study")
                  : item.kind === "block"
                    ? item.category
                    : "")}
            </strong>
            <p className={completed ? "line-through" : ""}>{item.title}</p>
            {conflict && <small>Check conflicting time or link</small>}
            {completed && task?.revisionCycle !== undefined && <small>Review resolved</small>}
            {task?.locked && <small>Locked · </small>}
            {task?.purpose === "Revising" && subject && (
              <small>Revision · </small>
            )}
            {remaining === 0 && !completed && (
              <small>Estimate reached · review task</small>
            )}
            {task?.carriedFrom && <small>From {task.carriedFrom}</small>}
            {linkedAssessment && (
              <p>
                <Link
                  to={
                    "/progress?tab=assessments#assessment-" +
                    linkedAssessment.id
                  }
                >
                  Paper result
                </Link>
              </p>
            )}
          </div>
          {study && !completed && (
            <button
              type="button"
              aria-label={
                (active
                  ? "View timer · "
                  : item.subject || task?.subject
                    ? "Study "
                    : "Choose subject · ") + item.title
              }
              onClick={() => {
                const plan = focusPlan(item, items);
                if (!active && !plan.subject) {
                  const timer = useTimer.getState();
                  if (!timer.timerWritable || timer.finish) {
                    void navigate("/timer");
                    return;
                  }
                  const defaultSubject =
                    items.find(
                      (entry) =>
                        entry.kind === "subject" &&
                        entry.id === initialTimer.subject,
                    )?.id ?? initialTimer.subject;
                  timer.setConfig({
                    ...initialTimer,
                    topic: plan.topic,
                    task: plan.task,
                    block: plan.block,
                    planId: plan.planId,
                    work: plan.work,
                    reviewCycle: plan.reviewCycle,
                    purpose: plan.purpose ?? "Learning",
                    subject: defaultSubject,
                  });
                  void navigate("/timer", { state: { openSubjectPicker: true } });
                  return;
                }
                focus(plan);
              }}
            >
              <Play size={16} />
            </button>
          )}
          {linkedAssessment && !completed && (
            <button
              type="button"
              className="secondary"
              onClick={() => setFinishCorrection(linkedAssessment)}
            >
              Finish correction
            </button>
          )}
          {!compact && (
            <button
              type="button"
              aria-label={"Edit " + item.title}
              onClick={() => edit({ kind: item.kind, entry: item })}
            >
              <Pencil size={16} />
            </button>
          )}
          {!compact && index >= 0 && untimed.length > 1 && (
            <div>
              <button
                type="button"
                aria-label="Move up"
                disabled={!index}
                onClick={() => reorder(index, -1)}
              >
                <ArrowUp size={15} />
              </button>
              <button
                type="button"
                aria-label="Move down"
                disabled={index === untimed.length - 1}
                onClick={() => reorder(index, 1)}
              >
                <ArrowDown size={15} />
              </button>
            </div>
          )}
        </div>
      </article>
    );
  }
  return (
    <div id="plan" className={compact ? "" : "planColumns"}>
      {!compact && <div className="plannerSummary">
        <span><b>{window ? duration(window.end - window.start) : "—"}</b> Study window</span>
        <span><b>{openMinutes === undefined ? "—" : duration(openMinutes)}</b> Free after commitments</span>
        <span><b>{availability ? duration(availability.focusBudgetMinutes) : "—"}</b> Budget</span>
        <span><b>{duration(planned)}</b> Planned</span>
        <span><b>{formatDuration(Math.round(actual))}</b> Independent study</span>
      </div>}
      <section className="sf-stack">
        <div className="sf-row">
          <h2>{compact ? "Today’s agenda" : "Timeline"}</h2>
          {compact ? (
            <Link to={"/planner?date=" + date}>Edit plan</Link>
          ) : (
            <div className="actions">
              <a href="#planner-outstanding">Outstanding work</a>
              <a href="#planner-day-controls" onClick={() => {
                const controls = document.querySelector<HTMLDetailsElement>("#planner-day-controls");
                if (controls) controls.open = true;
              }}>Availability</a>
            </div>
          )}
        </div>
        {compact && (
          <small>
            {
              tasks.filter((t) => t.date === date && taskCompleted(t, items))
                .length
            }{" "}
            completed ·{" "}
            {
              tasks.filter((t) => t.date === date && !taskCompleted(t, items))
                .length
            }{" "}
            remaining
          </small>
        )}
        {compact ? timeline.map(({ entry }) => row(entry)) : (
          <div className="plannerTimeline" aria-label="Daily timeline">
            {(timeline.length > 0 || actualRows.length > 0) && (
              <div className="plannerTimeRail" aria-hidden="true">
                <div className="plannerTimeTicks">
                  {[firstMinute, Math.round((firstMinute + lastMinute) / 120) * 60, lastMinute]
                    .map((value) => <span key={value}>{clock(value)}</span>)}
                </div>
                <div className="plannerTimeTrack">
                  {timeline.map(({ key, start, entry }) => (
                    <i className={entry.study ? "planned" : "commitment"} key={key}
                      style={railStyle(start, entry.slot!.end, entry.item.subject)} />
                  ))}
                  {actualRows.map(({ key, start, end, session, exact }) => (
                    <i className={exact ? "actual" : "estimated"} key={key} style={railStyle(start, end, session.subject)} />
                  ))}
                  {date === today && (() => {
                    const p = new Intl.DateTimeFormat("en-GB", {
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: false,
                      timeZone: "Asia/Colombo",
                    }).formatToParts(new Date());
                    const nowMin =
                      (Number(p.find((x) => x.type === "hour")?.value ?? 0) % 24) * 60 +
                      Number(p.find((x) => x.type === "minute")?.value ?? 0);
                    if (nowMin < firstMinute || nowMin > lastMinute) return null;
                    const nowPct =
                      ((nowMin - firstMinute) / Math.max(1, lastMinute - firstMinute)) * 100;
                    return (
                      <i
                        className="plannerNowLine"
                        title={`Now · ${clock(nowMin)}`}
                        style={{ left: `${nowPct}%` }}
                      />
                    );
                  })()}
                </div>
              </div>
            )}

            {[
              ...timeline.map(({ key, start, entry }) => ({ key, start, view: row(entry) })),
              ...[...actualBySession.values()].map((segments) => {
                const { session, start, exact } = segments[0];
                const end = segments.at(-1)!.end;
                const seconds = segments.reduce((sum, segment) => sum + segment.seconds, 0);
                const subject = itemsOf(items, "subject").find((item) => item.id === session.subject);
                const topic = itemsOf(items, "topic").find((item) => item.id === session.topic);
                const plan = items.find((item) => item.id === (session.block ?? session.planId ?? session.task));
                const conflict = actualRows.some((other) => other.session.id !== session.id &&
                  segments.some((segment) => other.start < segment.end && segment.start < other.end));
                return { key: session.id, start, view: (
                  <article className="agendaLine plannerActual" style={{
                    "--marker": palette[subjectGroup(session.subject)],
                  } as React.CSSProperties}>
                    <span>{showTime(start, seconds < 60)}{exact && " – " + showTime(end, seconds < 60)}</span>
                    <div className="highlight">
                      <div>
                        <strong>{topic?.title ?? subject?.title ?? "Study"}</strong>
                        <p>{session.work?.kind === "recording" ? "Recording" : session.work?.kind === "recovery" ? "Lesson recovery" : session.paperStudy?.activity === "correction" ? "Paper correction" : session.paperStudy?.activity === "retest" ? "Paper retest" : session.purpose ?? "Study"} · {formatDuration(seconds)} active</p>
                        {segments.length > 1 && <small>{segments.length} active intervals</small>}
                        {!exact && <small>Recorded duration · active intervals unavailable</small>}
                        {plan && "title" in plan && <small>Planned as {plan.title}</small>}
                        {conflict && <small>Overlapping history · <Link to="/progress?tab=history">Review sessions</Link></small>}
                        {classifyStudyTime(session) !== "independent-study" && <small>{classifyStudyTime(session) === "formal-class" ? "Formal instruction" : classifyStudyTime(session) === "supervised-paper" ? "Supervised paper" : "Non-study time"}</small>}
                      </div>
                    </div>
                  </article>
                ) };
              }),
              ...(live && liveMinute !== undefined ? [{
                key: "live", start: liveMinute, view: (
                  <article className="agendaLine plannerLive">
                    <span>{clock(Math.floor(liveMinute))}</span>
                    <div className="highlight"><Link to="/timer">Focus in progress</Link></div>
                  </article>
                ),
              }] : []),
            ].sort((a, b) => a.start - b.start).map(({ key, view }) => (
              <div key={key}>{view}</div>
            ))}
          </div>
        )}
        {!compact && !timeline.length && !actualRows.length && liveMinute === undefined && (
          <p>No timed plans yet. Add study or reserve time for a break.</p>
        )}
        {compact && rows.filter((entry) => !entry.slot).map(row)}
        <details className="plannerAddMenu" ref={addMenuRef} open={addMenuOpen}>
          <summary
            className="secondary"
            aria-expanded={addMenuOpen}
            aria-haspopup="menu"
            onClick={(event) => {
              event.preventDefault();
              setAddMenuOpen((open) => !open);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setAddMenuOpen(true);
                globalThis.requestAnimationFrame(() => {
                  addMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
                });
              }
            }}
          >
            Add <span aria-hidden="true">＋</span>
          </summary>
          <div
            role="menu"
            aria-label="Add to planner"
            onKeyDown={(event) => {
              const items = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'),
              );
              const idx = items.indexOf(document.activeElement as HTMLButtonElement);
              if (!items.length) return;
              if (event.key === "ArrowDown") {
                event.preventDefault();
                items[(idx + 1) % items.length].focus();
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                items[(idx - 1 + items.length) % items.length].focus();
              } else if (event.key === "Home") {
                event.preventDefault();
                items[0].focus();
              } else if (event.key === "End") {
                event.preventDefault();
                items[items.length - 1].focus();
              }
            }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setAddMenuOpen(false);
                edit({ kind: "task" });
              }}
            >
              Study
            </button>
            {!compact && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAddMenuOpen(false);
                    edit({ kind: "block" });
                  }}
                >
                  Commitment
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAddMenuOpen(false);
                    editCommitment({ series: true });
                  }}
                >
                  Recurring academic commitment
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAddMenuOpen(false);
                    edit({ kind: "milestone" });
                  }}
                >
                  Milestone
                </button>
              </>
            )}
          </div>
        </details>
      </section>
      {!compact && <aside id="planner-outstanding" className="plannerWork sf-stack">
        <h2>Outstanding work</h2>
        <PendingMarksPanel />
        {!visibleWork.length && <p>No outstanding study work.</p>}
        {visibleWork.slice(0, showAllWork ? undefined : 5).map((item) => (
          <article className="plannerWorkItem" key={item.id}>
            <strong>{item.title}</strong>
            <small>{item.reason} · {pretty(item.date, { month: "short", day: "numeric" })}{item.minutes > 0 ? " · " + duration(item.minutes) + " left" : ""}</small>
            <div className="actions">
              {item.subject && !item.scopeLesson && (!item.occurrence || item.work?.kind === "recording") && (!item.assessment || item.task) &&
                <button type="button" className="secondary" onClick={() => void startWork(item)}>Start</button>}
              <button type="button" className="secondary" onClick={() => scheduleWork(item)}>
                {item.occurrence?.activity === "paper" ? "Open paper" : item.scopeLesson || item.occurrence?.activity === "tuition" ? "Add scope" : item.placed ? "Move" : "Schedule"}
              </button>
              {item.work?.kind === "recording" && recordingSubjects(item).map((subject) => (
                <button type="button" className="secondary" key={subject.id} onClick={() => void startWork(item, subject.id)}>
                  Start · {subject.title}
                </button>
              ))}
              {item.work?.kind === "recovery" && <details>
                <summary>Dismiss</summary>
                <form className="sf-form" onSubmit={(event) => {
                  event.preventDefault();
                  void dismissRecovery(item, String(new FormData(event.currentTarget).get("reason")).trim());
                }}>
                  <label>Reason <input name="reason" required maxLength={500} /></label>
                  <button className="secondary">Dismiss recovery</button>
                </form>
              </details>}
              {item.resource && <a href={item.resource} target="_blank" rel="noreferrer">Resource</a>}
            </div>
          </article>
        ))}
        {visibleWork.length > 5 && <button type="button" className="secondary" onClick={() => setShowAllWork(!showAllWork)}>
          {showAllWork ? "Show fewer" : "Show all " + visibleWork.length}
        </button>}
      </aside>}
      {scopeLesson && scopeSubject && <CoverageForm
        lesson={scopeLesson} subject={scopeSubject} close={() => setScopeLesson(undefined)}
      />}
      {!compact && (
        <details id="planner-day-controls" className="budget plannerAvailability"><summary>Availability and replan</summary>
          <div className="sf-stack">
          <h2 id="planner-availability">
            {compact ? "Today’s focus budget" : "Study time"}
          </h2>
          <p>
            {duration(planned)} planned · {formatDuration(Math.round(actual))}{" "}
            studied
          </p>
          {availability ? (
            <>
              <strong>
                {availability.focusBudgetMinutes
                  ? duration(availability.focusBudgetMinutes) + " budget"
                  : "Rest day · 0 min available"}{" "}
                · {clock(availability.startMinute)} –{" "}
                {clock(availability.endMinute)}
              </strong>
              {availability.focusBudgetMinutes > 0 && (
                <progress
                  value={Math.min(actual, availability.focusBudgetMinutes * 60)}
                  max={availability.focusBudgetMinutes * 60}
                />
              )}
              <small>
                {availability.blockMinutes} min blocks ·{" "}
                {availability.breakMinutes} min breaks
              </small>
            </>
          ) : (
            <p>
              Replan needs your available hours. You can add study without them.
            </p>
          )}
          <div className="actions">
            <button
              type="button"
              className="secondary"
              onClick={() => edit({ kind: "plannerDay", entry: availability })}
            >
              {availability ? "Edit availability" : "Set availability"}
            </button>
            {date >= today && (
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  availability ? setPreview(true) : edit({ kind: "plannerDay" })
                }
              >
                <RefreshCw size={15} />
                Replan {date === today ? "today" : "day"}
              </button>
            )}
          </div>
          {!compact && (
            <section
              className="panel inset sf-stack"
              aria-label="Routine availability"
            >
              <h2>{pretty(date)} · Personal routine</h2>
              <label>
                Day type
                <select
                  value={selectedDayType}
                  disabled={date < today || routineBusy}
                  onChange={(event) => {
                    setRoutineDraft({
                      date,
                      type: event.target.value as DayType,
                    });
                    setRoutineMessage("");
                  }}
                >
                  {Object.entries(dayTypeLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {date < today ? (
                <p>Past dates are not inferred from today’s routine.</p>
              ) : (
                <div className="actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={routineBusy || selectedDayType === storedDayType}
                    onClick={() =>
                      void saveDayType({
                        type: "set",
                        dayType: selectedDayType,
                      })
                    }
                  >
                    {routineBusy ? "Saving…" : "Save day type"}
                  </button>
                  {hasDayOverride && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={routineBusy}
                      onClick={() => void saveDayType({ type: "clear" })}
                    >
                      Use routine default
                    </button>
                  )}
                </div>
              )}
              {routineMessage && <p role="status">{routineMessage}</p>}
              {routineError && <p role="alert">{routineError}</p>}
              {routineView.historical ? (
                <p>
                  Historical availability and attendance remain as recorded.
                </p>
              ) : routineView.window ? (
                <>
                  <p>
                    Potential study window: {clock(routineView.window.start)} –{" "}
                    {clock(routineView.window.end)}
                  </p>
                  <p>
                    Available after commitments:{" "}
                    {duration(routineView.freeMinutes ?? 0)}
                  </p>
                  <p>
                    {availability
                      ? `Confirmed daily study budget: ${duration(availability.focusBudgetMinutes)}`
                      : routineView.budgetSuggestion === 0
                        ? "Suggested daily study budget: 0 min"
                        : "Daily study budget: Not yet confirmed"}
                  </p>
                  {availability && (
                    <p>
                      Current confirmed availability remains{" "}
                      {clock(availability.startMinute)} –{" "}
                      {clock(availability.endMinute)}. Applying the routine
                      suggestion requires a separate save.
                    </p>
                  )}
                  {routineView.dayType === "rest" && (
                    <p>Existing scheduled activities stay in the agenda.</p>
                  )}
                  <button
                    type="button"
                    className="secondary"
                    disabled={
                      date < today ||
                      routineBusy ||
                      selectedDayType !== storedDayType
                    }
                    onClick={() =>
                      edit({
                        kind: "plannerDay",
                        entry: availability,
                        suggestedAvailability: {
                          startMinute: routineView.window!.start,
                          endMinute: routineView.window!.end,
                          focusBudgetMinutes: routineView.budgetSuggestion,
                        },
                      })
                    }
                  >
                    {availability
                      ? "Apply updated suggestion"
                      : "Use suggested availability"}
                  </button>
                </>
              ) : (
                <>
                  {routineView.dayType === "rest" ? (
                    <p>
                      Rest day · 0 min study budget suggested. No non-school
                      window is assumed.
                    </p>
                  ) : routineView.dayType === "custom" ? (
                    <p>
                      Use the existing manual availability controls for this
                      date.
                    </p>
                  ) : (
                    <p>
                      Availability requires confirmation. Set a non-school study
                      window in Settings or use manual availability.
                    </p>
                  )}
                  {availability && (
                    <p>
                      Current confirmed availability remains{" "}
                      {clock(availability.startMinute)} –{" "}
                      {clock(availability.endMinute)} and is unchanged.
                    </p>
                  )}
                  <button
                    type="button"
                    className="secondary"
                    disabled={routineBusy || selectedDayType !== storedDayType}
                    onClick={() =>
                      edit({ kind: "plannerDay", entry: availability })
                    }
                  >
                    {availability
                      ? "Edit availability"
                      : "Set availability manually"}
                  </button>
                </>
              )}
            </section>
          )}
          {!compact && (
            <>
              {upcomingExams(itemsOf(items, "exam"), today)
                .filter((exam) => !exam.date)
                .map((e) => (
                  <Link
                    key={e.id}
                    to={"/syllabus/" + e.subject + "?exam=" + e.id}
                  >
                    {e.title} · {e.date ?? "Date unknown"}
                  </Link>
                ))}
              <Link to="/syllabus">Manage exam scope</Link>
            </>
          )}
        </div></details>
      )}
      {error && <p role="alert">{error}</p>}
      {draft && (
        <EntryForm draft={draft} date={date} close={() => edit(undefined)} />
      )}
      {retestOf && (
        <EntryForm draft={{ kind: "task", retestOf, purpose: "Practicing" }} date={date} close={() => clearCorrection?.()} />
      )}
      {correction && !correction.correction?.completedOn && (
        <EntryForm
          draft={{
            kind: "task",
            entry: correctionTask,
            assessment: correction,
          }}
          date={date}
          close={() => clearCorrection?.()}
        />
      )}
      {commitmentDraft?.series && (
        <SeriesEditor
          date={commitmentDraft.activity?.occurrence.originalDate ?? date}
          occurrence={commitmentDraft.activity?.occurrence}
          close={closeCommitment}
        />
      )}
      {commitmentDraft?.activity && !commitmentDraft.series && (
        <OccurrenceEditor
          activity={commitmentDraft.activity}
          editSeries={() =>
            editCommitment({ ...commitmentDraft, series: true })
          }
          close={closeCommitment}
        />
      )}
      {finishCorrection && (
        <CorrectionEditor
          assessment={finishCorrection}
          close={() => setFinishCorrection(undefined)}
          captureMistake={(mistake) => {
            handledQueuedMistake.current = false;
            setQueuedMistake({ assessment: finishCorrection, mistake });
            setFinishCorrection(undefined);
          }}
        />
      )}
      {preview && <Preview date={date} close={() => setPreview(false)} />}
    </div>
  );
}
function Milestones({ date, days }: { date: string; days?: string[] }) {
  const { items, save, topics } = useWorkspace();
  const [draft, edit] = useState<Draft>(),
    [error, setError] = useState("");
  const goals = itemsOf(items, "milestone")
    .filter((g) => !days || days.includes(g.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <section className="sf-stack ruled">
      <div className="sf-row">
        <h2>Milestones</h2>
        <button
          type="button"
          className="secondary"
          onClick={() => edit({ kind: "milestone" })}
        >
          Add milestone
        </button>
      </div>
      {!goals.length && <p>No milestones {days ? "in this period" : "yet"}.</p>}
      {goals.map((g) => (
        <div key={g.id} className="sf-row ruled">
          <div>
            <strong>{g.title}</strong> · {g.date}
            <p>{g.notes}</p>
            {g.topicIds.map((id) => (
              <small key={id}>
                {topics.byId.get(id)?.title ?? id}
                {!topics.leafIds.has(id)
                  ? " (archived or unavailable)"
                  : ""}{" "}
                ·{" "}
              </small>
            ))}
          </div>
          <div className="actions">
            <button
              type="button"
              className="secondary"
              onClick={() =>
                save(
                  {
                    ...g,
                    completed: g.completed
                      ? undefined
                      : new Date().toISOString(),
                  },
                  g,
                ).catch((e) => setError(String(e)))
              }
            >
              {g.completed ? "Reopen" : "Complete"}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => edit({ kind: "milestone", entry: g })}
            >
              Edit
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => edit({ kind: "task", seed: g })}
            >
              Plan study
            </button>
          </div>
        </div>
      ))}
      {!days &&
        itemsOf(items, "goal").map((g) => (
          <p key={g.id}>
            Previous goal · {g.metric} · {g.target}
          </p>
        ))}
      {error && <p role="alert">{error}</p>}
      {draft && (
        <EntryForm draft={draft} date={date} close={() => edit(undefined)} />
      )}
    </section>
  );
}
export function Planner() {
  const today = useToday(),
    { items } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const requestedView = params.get("view");
  const view =
    requestedView &&
    ["day", "week", "ribbon", "month", "goals"].includes(requestedView)
      ? requestedView
      : "day";
  const [selected, setDate] = useState<string>();
  const requestedTask = params.get("task");
  const linkedOccurrence = params.get("occurrence") ?? undefined;
  const recordedOccurrence = itemsOf(items, "occurrence").find(
    (entry) => entry.id === linkedOccurrence,
  );
  const requestedDate = params.get("date");
  const correction = itemsOf(items, "assessment").find(
    (entry) => entry.id === params.get("correction"),
  );
  const retestOf = itemsOf(items, "assessment").find((entry) => entry.id === params.get("retest"));
  const linkedDay = requestedTask
    ? itemsOf(items, "task").find((task) => task.id === requestedTask)?.date
    : undefined;
  const date =
    selected ??
    linkedDay ??
    recordedOccurrence?.placement?.date ??
    recordedOccurrence?.originalDate ??
    (requestedDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) &&
    !Number.isNaN(Date.parse(requestedDate))
      ? requestedDate
      : today);
  const month = view === "month";
  const days = month
    ? monthDays(date.slice(0, 7))
    : Array.from({ length: 7 }, (_, i) => shiftDay(weekStart(date), i));
  const rowsByDate = agendaForRange(items, days[0], days.at(-1)!, today);
  const jump = (n: number) =>
    setDate(
      view === "month"
        ? shiftDay(n < 0 ? days[0] : days.at(-1)!, n)
        : shiftDay(date, (view === "day" ? 1 : 7) * n),
    );
  function changeView(nextView: string) {
    const next = new URLSearchParams(params);
    if (nextView === "day") next.delete("view");
    else next.set("view", nextView);
    setParams(next);
  }
  const dayName = (d: string) =>
    pretty(d, { weekday: "long", day: "numeric", month: "long" });
  return (
    <div className={`plannerExperience planner-${view}`}>
      <h1 className="plannerHeading">Planner</h1>
      <div className="plannerToolbar">
        <div className="switcher" role="group" aria-label="Planner view">
          {(
            [
              ["day", "Day"],
              ["week", "Week"],
              ["ribbon", "Ribbon"],
              ["month", "Month"],
              ["goals", "Milestones"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => changeView(v)}
            >
              {label}
            </button>
          ))}
        </div>
        {view !== "goals" && (
          <div className="plannerDateNav">
            <button
              type="button"
              className="secondary"
              aria-label="Previous"
              onClick={() => jump(-1)}
            >
              <ChevronLeft size={17} />
            </button>
            <b>
              {view === "day"
                ? dayName(date)
                : `${pretty(days[0], { month: "short", day: "numeric" })} – ${pretty(days.at(-1)!, { month: "short", day: "numeric", year: "numeric" })}`}
            </b>
            <label className="plannerDatePicker">
              Choose date
              <input
                aria-label="Choose date"
                type="date"
                value={date}
                onChange={(event) =>
                  event.target.value && setDate(event.target.value)
                }
              />
            </label>
            <button
              type="button"
              className="secondary"
              aria-label="Next"
              onClick={() => jump(1)}
            >
              <ChevronRight size={17} />
            </button>
            <button type="button" className="secondary" onClick={() => setDate(today)}>
              Today
            </button>
          </div>
        )}
      </div>
      {view !== "goals" && (
        <>
          {view === "day" && (
            <div className="plannerDayLayout">
              <aside className="plannerOverview">
                <section className="plannerPaper">
                  <h2>This week</h2>
                  <div className="plannerWeekList">
                    {days.map((d) => {
                      const dayRows = rowsByDate.get(d) ?? [];
                      const mins = dayRows.reduce(
                        (n, r) =>
                          n +
                          (r.study && r.slot ? r.slot.end - r.slot.start : 0),
                        0,
                      );
                      const budget = dayAvailability(
                        items,
                        d,
                      )?.focusBudgetMinutes;
                      const ratio =
                        budget === undefined
                          ? undefined
                          : budget > 0
                            ? Math.min(100, (mins / budget) * 100)
                            : 0;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDate(d)}
                          aria-pressed={date === d}
                          aria-label={`${dayName(d)}${budget === undefined ? ", availability unconfirmed" : `, ${duration(mins)} planned of ${duration(budget)} available`}`}
                        >
                          <span>{pretty(d, { weekday: "short" })}</span>
                          <strong>{+d.slice(-2)}</strong>
                          <i aria-hidden="true">
                            <i style={{ width: `${ratio ?? 0}%` }} />
                          </i>
                          <small>
                            {ratio === undefined
                              ? "Unconfirmed"
                              : `${duration(mins)} / ${duration(budget!)}`}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </aside>
              <div className="plannerMain">
                {requestedTask && !linkedDay && !selected && (
                  <p role="status">
                    The linked study has no date or is unavailable. Showing
                    today’s agenda.
                  </p>
                )}
                <Agenda
                  key={date}
                  date={date}
                  correction={correction}
                  retestOf={retestOf}
                  linkedOccurrence={selected ? undefined : linkedOccurrence}
                  linkedWork={params.get("work") ?? undefined}
                  topicRequest={params.get("topic") ?? undefined}
                  purposeRequest={PURPOSES.find((purpose) => purpose === params.get("purpose"))}
                  clearCorrection={() => {
                    const next = new URLSearchParams(params);
                    next.delete("correction");
                    next.delete("retest");
                    next.delete("occurrence");
                    setParams(next, { replace: true });
                  }}
                  linkedTask={
                    selected ? undefined : (requestedTask ?? undefined)
                  }
                />
              </div>
            </div>
          )}
          {(view === "week" || view === "ribbon") && (
            <section
              className={`plannerWeekView ${view}`}
              aria-label={
                view === "week" ? "Week schedule" : "Weekly time ribbon"
              }
            >
              {days.map((d) => {
                const dayRows = rowsByDate.get(d) ?? [];
                const budget = dayAvailability(items, d);
                const work = dayRows.filter((row) => row.slot);
                const busy = work.filter((row) => !row.study);
                const planned = work.filter((row) => row.study);
                const free = budget
                  ? availableSlots(
                      { start: budget.startMinute, end: budget.endMinute },
                      busy.flatMap((row) => (row.slot ? [row.slot] : [])),
                    )
                  : [];
                return (
                  <article key={d} className={date === d ? "is-selected" : ""}>
                    <button
                      type="button"
                      className="plannerWeekHeading"
                      onClick={() => {
                        setDate(d);
                        changeView("day");
                      }}
                    >
                      <strong>{pretty(d, { weekday: "short" })}</strong>
                      <span>{+d.slice(-2)}</span>
                    </button>
                    <p className="plannerCapacity">
                      {budget
                        ? `${duration(dayRows.reduce((n, r) => n + (r.study && r.slot ? r.slot.end - r.slot.start : 0), 0))} / ${duration(budget.focusBudgetMinutes)}`
                        : "Availability unconfirmed"}
                    </p>
                    {view === "ribbon" ? (
                      <div
                        className="plannerRibbon"
                        aria-label={`${dayName(d)} time allocation`}
                      >
                        {budget &&
                          free.map((slot, i) => (
                            <span
                              key={i}
                              className="plannerRemaining"
                              title={`Potential availability ${clock(slot.start)} to ${clock(slot.end)}`}
                              style={{
                                left: `${(slot.start / 1440) * 100}%`,
                                width: `${((slot.end - slot.start) / 1440) * 100}%`,
                              }}
                            />
                          ))}
                        {!budget && (
                          <span className="plannerUnknown">
                            Availability unconfirmed
                          </span>
                        )}
                        {busy.map(({ item, slot }) => (
                          <button
                            key={item.id}
                            type="button"
                            title={`${clock(slot!.start)}–${clock(slot!.end)} ${item.title}`}
                            style={{
                              left: `${Math.max(0, (slot!.start / 1440) * 100)}%`,
                              width: `${Math.min(100, Math.max(0.7, ((slot!.end - slot!.start) / 1440) * 100))}%`,
                            }}
                            onClick={() => {
                              setDate(d);
                              changeView("day");
                            }}
                          >
                            {item.title}
                          </button>
                        ))}
                        {planned.map(({ item, slot }) => (
                          <button
                            key={item.id}
                            type="button"
                            className="planned"
                            title={`${clock(slot!.start)}–${clock(slot!.end)} ${item.title}`}
                            style={{
                              left: `${Math.max(0, (slot!.start / 1440) * 100)}%`,
                              width: `${Math.min(100, Math.max(0.7, ((slot!.end - slot!.start) / 1440) * 100))}%`,
                            }}
                            onClick={() => {
                              setDate(d);
                              changeView("day");
                            }}
                          >
                            {item.title}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="plannerWeekItems">
                        {dayRows.slice(0, 5).map(({ item, slot }) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setDate(d);
                              changeView("day");
                            }}
                          >
                            <small>
                              {slot ? clock(slot.start) : "Plan time"}
                            </small>
                            <span>{item.title}</span>
                          </button>
                        ))}
                        {dayRows.length > 5 && (
                          <small>+{dayRows.length - 5} more</small>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}
          {month && (
            <div className="dates month">
              {days.map((d, i) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setDate(d);
                    changeView("day");
                  }}
                  aria-pressed={date === d}
                  style={
                    !i
                      ? {
                          gridColumnStart:
                            1 + ((new Date(d).getUTCDay() + 6) % 7),
                        }
                      : undefined
                  }
                >
                  <span>{pretty(d, { weekday: "short" })}</span>
                  <strong>{+d.slice(-2)}</strong>
                  <small>{(rowsByDate.get(d) ?? []).length} items</small>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {view === "goals" && <Milestones date={date} />}
      {view !== "goals" && (
        <details className="plannerMilestones">
          <summary>Milestones {days.length === 7 ? "this week" : ""}</summary>
          <Milestones date={date} days={days} />
        </details>
      )}
    </div>
  );
}
