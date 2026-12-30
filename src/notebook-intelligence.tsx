import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  ChartNoAxesColumnIncreasing,
  Compass,
  FileText,
  Layers,
  RotateCcw,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Results } from "./assessments";
import { reviewEstimate, type Preferences } from "./al";
import { dayKey, shiftDay, weekStart } from "./calculations";
import {
  curriculumScopes,
  selectCurriculum,
  subjectMatches,
} from "./curriculum-weights";
import { itemsOf, type Item } from "./domain";
import { journeyCatalog, journeySubjects } from "./journey-catalog";
import { Notebook } from "./notebook";
import { isNotebookDate } from "./notebook-day-detail";
import { Chart, Empty, ink, Panel, Stat, type Series } from "./notebook-charts";
import {
  baselineRecord,
  coverageRows,
  indexNotebook,
  notebookHistory,
  percent,
  periodsOf,
  rounded,
  subjectName,
  summarizeCoverage,
  targetsIn,
  type CoverageRow,
  type NotebookIndex,
} from "./notebook-analytics";
import { agendaForRange, sessionMatchesTask } from "./planning";
import { creditedSessions, occurrenceStudyCredits } from "./study-time";
import { dayStart } from "./notebook-analytics";
import {
  computeJournalRangeStats,
  computeTodayPace,
} from "./journal-analytics";
import { cap, elapsed } from "./timer";
import { useToday } from "./study-ui";
import { useWorkspace } from "./workspace";
import "./notebook-intelligence.css";

const CatchUp = lazy(() => import("./notebook-catch-up"));
const tabs = [
  ["journal", "Journal", BookOpen],
  ["coverage", "Coverage", Layers],
  ["catch-up", "Catch-up", Compass],
  ["performance", "Performance", ChartNoAxesColumnIncreasing],
  ["revision", "Revision", RotateCcw],
  ["papers", "Papers", FileText],
] as const;

const ranges = [
  ["7", "Last 7 days"],
  ["14", "Last 14 days"],
  ["30", "Last 30 days"],
  ["week", "Current week"],
  ["month", "Current month"],
  ["custom", "Custom"],
] as const;
const subjects = [
  ["all", "All subjects"],
  ...journeySubjects.map((row) => [row.id, row.title]),
  ["maths", "Combined Mathematics"],
];
const label = (n: number | null, unit = "") =>
  n === null ? "—" : `${rounded(n)}${unit}`;
const dimensions: Series[] = [
  { key: "independent", name: "Independent", color: ink.green },
  { key: "revision", name: "Revision round 1", color: ink.purple },
  { key: "school", name: "School", color: ink.blue },
  { key: "tuition", name: "Tuition", color: ink.amber },
];
const rounds: Series[] = [
  dimensions[0],
  dimensions[1],
  { key: "r2", name: "Round 2", color: ink.blue },
  { key: "r3", name: "Round 3", color: ink.amber },
];

function readRange(params: URLSearchParams, today: string) {
  const value =
    ranges.find(([key]) => key === params.get("range"))?.[0] ?? "30";
  const from = params.get("from");
  const to = params.get("to");
  const end =
    value === "custom" && isNotebookDate(to) && to < today ? to : today;
  const start =
    value === "custom" && isNotebookDate(from)
      ? [shiftDay(end, -365), from > end ? end : from].sort()[1]
      : value === "week"
        ? weekStart(today)
        : value === "month"
          ? today.slice(0, 7) + "-01"
          : shiftDay(end, -(value === "custom" ? 30 : Number(value)) + 1);
  return { value, from: start, to: end };
}

function GroupedRows(
  rows: CoverageRow[],
  prefs: Preferences,
  today: string,
  revisionRounds: number,
) {
  return journeySubjects.flatMap((subject) => {
    const scoped = rows.filter((row) => row.node.subject === subject.id);
    return scoped.length
      ? [
          {
            subject: subject.id,
            name: subject.title,
            ...summarizeCoverage(scoped, prefs, today, revisionRounds),
          },
        ]
      : [];
  });
}

function shortSubject(subject: string) {
  return subjectName(subject).replace("Mathematics", "Maths");
}

export function journeyLink(node: string) {
  return "/syllabus/journey?node=" + encodeURIComponent(node);
}

function TopicLink({ row }: { row: CoverageRow }) {
  return <Link to={journeyLink(row.node.id)}>{row.node.title}</Link>;
}

function BaselineAction({ index }: { index: NotebookIndex }) {
  const { save, sync } = useWorkspace();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  if (index.baselineDate)
    return (
      <div className="nb-baseline">
        <span>Learning baseline observed {index.baselineDate}</span>
        {index.historyMismatch.size > 0 && (
          <span>
            Some current learning states lack a complete transition history.
          </span>
        )}
      </div>
    );
  return (
    <div className="nb-baseline">
      <span>Start a learning baseline from the current workspace.</span>
      <button
        type="button"
        className="secondary"
        disabled={pending || sync !== "Synced"}
        onClick={async () => {
          setPending(true);
          setError("");
          try {
            await save(baselineRecord(index), null);
          } catch (error) {
            setError(error instanceof Error ? error.message : String(error));
          } finally {
            setPending(false);
          }
        }}
      >
        Record baseline
      </button>
      {error && <span role="alert">{error}</span>}
    </div>
  );
}

function Coverage({
  index,
  rows,
  start,
  end,
  prefs,
}: {
  index: NotebookIndex;
  rows: CoverageRow[];
  start: string;
  end: string;
  prefs: Preferences;
}) {
  const [gapsOnly, setGapsOnly] = useState(false);
  const [page, setPage] = useState(0);
  const caps = summarizeCoverage(rows, prefs, index.today);
  const groups = GroupedRows(rows, prefs, index.today, 1);
  const daily = useMemo(
    () => notebookHistory(rows, index, start, end, "all", true, false),
    [rows, index, start, end],
  );
  const values = groups.map((row) => ({
    name: shortSubject(row.subject),
    independent: percent(row.independent, row.total),
    revision: percent(row.revised[0], row.total),
    school: percent(row.school, row.total),
    tuition: percent(row.tuition, row.total),
  }));
  const debt = rows.filter((row) => row.taught && !row.ready);
  const filtered = gapsOnly ? debt : rows;
  const shownPage = Math.min(
    page,
    Math.max(0, Math.ceil(filtered.length / 25) - 1),
  );
  return (
    <div className="nb-grid">
      <Panel
        title="Weighted coverage"
        note={`${label(caps.total)} teaching periods in this catalog scope${caps.unknown ? ` · ${caps.unknown} concepts with unknown allocation` : ""}`}
      >
        <div className="nb-tracks">
          {[
            [dimensions[0], caps.independent],
            [dimensions[1], caps.revised[0]],
            [dimensions[2], caps.school],
            [dimensions[3], caps.tuition],
          ].map(([series, value]) => {
            const entry = series as Series;
            const progress = percent(value as number, caps.total);
            return (
              <div key={entry.key}>
                <span>{entry.name}</span>
                <progress
                  aria-label={entry.name}
                  max={100}
                  value={progress ?? 0}
                  style={{ accentColor: entry.color }}
                />
                <b>{label(progress, "%")}</b>
              </div>
            );
          })}
        </div>
        <p className="nb-note">
          {label(caps.debt)} weighted periods taught and awaiting independent
          readiness · {new Set(debt.map((row) => row.lesson)).size} lessons
        </p>
      </Panel>
      <Panel title="Subject comparison">
        <Chart
          data={values}
          series={dimensions}
          category="name"
          unit="% of each subject’s eligible weighted scope"
          maximum={100}
        />
      </Panel>
      <Panel
        title="Coverage timeline"
        note="Weekly closing totals from dated lessons, recorded reviews and the learning baseline."
        wide
      >
        <Chart
          mode="line"
          data={daily.map((row) => ({
            date: row.to,
            independent:
              row.independent === null
                ? null
                : percent(row.independent, caps.total),
            school: rows.some((item) => item.school && item.school <= row.to)
              ? percent(row.school!, caps.total)
              : null,
            tuition: rows.some((item) => item.tuition && item.tuition <= row.to)
              ? percent(row.tuition!, caps.total)
              : null,
            revision: rows.some((item) => item.successful[0]?.date <= row.to)
              ? percent(row.revision!, caps.total)
              : null,
          }))}
          series={dimensions}
          unit="% of eligible weighted curriculum"
          maximum={100}
        />
        <BaselineAction index={index} />
      </Panel>
      <Panel
        title="Syllabus evidence"
        note="Open a concept for source evidence, prerequisites and study actions."
        wide
      >
        <div className="nb-table-actions">
          <label>
            <input
              type="checkbox"
              checked={gapsOnly}
              onChange={(event) => {
                setPage(0);
                setGapsOnly(event.target.checked);
              }}
            />{" "}
            Taught gaps only
          </label>
          <span>{filtered.length} concepts</span>
          <button
            type="button"
            className="secondary"
            disabled={shownPage === 0}
            onClick={() => setPage(shownPage - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            className="secondary"
            disabled={(shownPage + 1) * 25 >= filtered.length}
            onClick={() => setPage(shownPage + 1)}
          >
            Next
          </button>
        </div>
        <div className="nb-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Concept</th>
                <th>Periods</th>
                <th>Independent</th>
                <th>R1</th>
                <th>School</th>
                <th>Tuition</th>
              </tr>
            </thead>
            <tbody>
              {filtered
                .slice(shownPage * 25, (shownPage + 1) * 25)
                .map((row) => (
                  <tr key={row.key}>
                    <th scope="row">
                      <TopicLink row={row} />
                      <small>
                        {shortSubject(row.node.subject)} · {row.node.reference}
                      </small>
                    </th>
                    <td>
                      {row.source ? (
                        <a
                          href={row.source}
                          target="_blank"
                          rel="noreferrer"
                          title={row.method}
                        >
                          {label(row.periods)}
                        </a>
                      ) : (
                        label(row.periods)
                      )}
                    </td>
                    <td data-ready={row.ready}>
                      {row.learning ?? "Untracked"}
                    </td>
                    <td>{row.successful[0]?.date ?? "—"}</td>
                    <td>{row.school ?? "—"}</td>
                    <td>{row.tuition ?? "—"}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <Empty>No concepts match this selection.</Empty>
        )}
        <p className="nb-note">
          Concept shares use provisional equal allocation within the cited
          competency or unit. Attendance stays in the lesson record.
        </p>
      </Panel>
    </div>
  );
}

function Performance({
  index,
  rows,
  start,
  end,
  subject,
  target,
}: {
  index: NotebookIndex;
  rows: CoverageRow[];
  start: string;
  end: string;
  subject: string;
  target?: Item<"academicTarget">;
}) {
  const [inverse, setInverse] = useState(false);
  const [daily, setDaily] = useState(false);
  const [hours, setHours] = useState(false);
  const [workType, setWorkType] = useState("Learning");
  const history = useMemo(
    () => notebookHistory(rows, index, start, end, subject, !daily),
    [rows, index, start, end, subject, daily],
  );
  const debt = useMemo(
    () =>
      journeySubjects.map(({ id }) => ({
        id,
        rows: notebookHistory(
          rows.filter((row) => row.node.subject === id),
          index,
          start,
          end,
          id,
          !daily,
          false,
        ),
      })),
    [rows, index, start, end, daily],
  );
  const ratioRows = history;
  const debtSeries = journeySubjects
    .filter((row) => subjectMatches(row.id, subject))
    .map((row, i) => ({
      key: row.id,
      name: shortSubject(row.id),
      color: [ink.amber, ink.blue, ink.green, ink.purple][i],
    }));
  const { items } = useWorkspace();
  const scopedTopics = new Set(
    rows.flatMap((row) => (row.topic ? [row.topic.id] : [])),
  );
  const byTask = new Map<string, { minutes: number; date: string }>();
  const tasks = itemsOf(items, "task").filter(
    (task) =>
      !!task.minutes &&
      task.topic &&
      scopedTopics.has(task.topic) &&
      task.purpose === workType,
  );
  const candidates = new Map(tasks.map((task) => [task.id, task]));
  for (const { session, seconds, classification } of creditedSessions(
    index.sessions,
  )) {
    const task = candidates.get(session.task ?? session.planId ?? "");
    if (
      !task ||
      classification !== "independent-study" ||
      !sessionMatchesTask(task, session)
    )
      continue;
    const recorded = byTask.get(task.id);
    const date = dayKey(new Date(session.ended));
    byTask.set(task.id, {
      minutes: (recorded?.minutes ?? 0) + seconds / 60,
      date: !recorded || date > recorded.date ? date : recorded.date,
    });
  }
  const durations = new Map<
    string,
    { count: number; estimated: number; actual: number }
  >();
  for (const [id, actual] of byTask) {
    const task = candidates.get(id)!;
    if (actual.date < start || actual.date > end) continue;
    const totals = durations.get(task.subject ?? "") ?? {
      count: 0,
      estimated: 0,
      actual: 0,
    };
    totals.count++;
    totals.estimated += task.minutes!;
    totals.actual += actual.minutes;
    durations.set(task.subject ?? "", totals);
  }
  const targetWeights = target?.scope.filter((row) =>
    subjectMatches(row.subject, subject),
  );
  const pace =
    target && targetWeights?.length && target.deadline >= index.today
      ? (targetWeights.reduce((sum, row) => sum + periodsOf(row), 0) *
          Math.max(
            0,
            target.coverage / 100 -
              target.baselinePeriods /
                Math.max(
                  1,
                  target.scope.reduce((sum, row) => sum + periodsOf(row), 0),
                ),
          ) *
          7) /
        Math.max(
          1,
          (dayStart(target.deadline) - dayStart(target.start)) / 86400000 + 1,
        )
      : undefined;
  return (
    <div className="nb-grid">
      <Panel
        wide
        title="Study-to-progress ratio"
        note="Only single-concept learning sessions with credited independent time enter this calculation."
      >
        <div className="nb-table-actions">
          <label>
            <input
              type="checkbox"
              checked={inverse}
              onChange={(e) => setInverse(e.target.checked)}
            />{" "}
            Hours per period
          </label>
          <label>
            <input
              type="checkbox"
              checked={daily}
              onChange={(e) => setDaily(e.target.checked)}
            />{" "}
            Daily buckets
          </label>
        </div>
        <Chart
          mode="line"
          data={ratioRows}
          series={[
            {
              key: inverse ? "inverse" : "ratio",
              name: "Study-to-progress ratio",
              color: ink.purple,
            },
          ]}
          details={[
            { key: "sessions", name: "Attributed sessions", color: ink.muted },
          ]}
          unit={
            inverse
              ? "Independent learning hours per linked period"
              : "Linked weighted periods per independent learning hour"
          }
          empty="No reliable attributable progress in this date range."
        />
        <p className="nb-note">
          {history.reduce((sum, row) => sum + row.sessions, 0)} attributable
          session credits ·{" "}
          {label(
            history.reduce((sum, row) => sum + row.unmatchedHours, 0),
            " h",
          )}{" "}
          independent time outside this learning attribution
        </p>
        <BaselineAction index={index} />
      </Panel>
      <Panel title="Study effort and progress">
        <Chart
          mode="scatter"
          data={history.filter(
            (row) => row.hours >= 5 / 60 && row.newly !== null,
          )}
          unit="Weighted periods linked to study · one point per time bucket"
          series={[
            { key: "hours", name: "Independent hours", color: ink.green },
            { key: "matched", name: "Linked periods", color: ink.purple },
            { key: "sessions", name: "Session credits", color: ink.muted },
          ]}
        />
      </Panel>
      <Panel
        title="Learning velocity"
        note={
          pace
            ? "The selected target’s required pace is available in Catch-up."
            : "New coverage and net change after regressions."
        }
      >
        <Chart
          data={history}
          series={[
            { key: "newly", name: "First completion", color: ink.green },
            { key: "net", name: "Net readiness change", color: ink.purple },
          ]}
          reference={pace === undefined ? undefined : daily ? pace / 7 : pace}
          unit={
            daily ? "Weighted periods per day" : "Weighted periods per week"
          }
        />
      </Panel>
      <Panel title="Moving backlog">
        <Chart
          data={history.map((row) => ({
            ...row,
            balance:
              row.taught === null
                ? null
                : row.taught + row.recovery! + row.corrections!,
          }))}
          series={[
            {
              key: "taught",
              name: "Newly taught and unready",
              color: ink.amber,
            },
            {
              key: "recovery",
              name: "Previously taught and recovered",
              color: ink.green,
            },
            {
              key: "corrections",
              name: "Readiness regressions",
              color: ink.red,
            },
            { key: "balance", name: "Net backlog change", color: ink.purple },
          ]}
          unit="Weighted periods added or removed"
        />
      </Panel>
      <Panel title="Taught-material debt">
        <label className="nb-inline-option">
          <input
            type="checkbox"
            checked={hours}
            onChange={(e) => setHours(e.target.checked)}
          />{" "}
          Estimate in hours
        </label>
        <Chart
          mode="area"
          data={history.map((row, i) => ({
            date: row.date,
            ...Object.fromEntries(
              debt.map(({ id, rows: values }) => {
                const value = values[i]?.debt ?? null;
                return [
                  id,
                  value === null
                    ? null
                    : hours
                      ? value * (target?.learningHours ?? 0.75)
                      : value,
                ];
              }),
            ),
          }))}
          series={debtSeries}
          unit={
            hours
              ? "Estimated independent hours · selected target assumption or provisional default"
              : "Weighted taught periods awaiting readiness"
          }
        />
      </Panel>
      <Panel
        wide
        title="Estimate accuracy"
        note="Credited minutes compared with the estimate on the same linked Planner task."
      >
        <label className="nb-inline-option">
          Work type{" "}
          <select
            value={workType}
            onChange={(e) => setWorkType(e.target.value)}
          >
            <option>Learning</option>
            <option>Practicing</option>
            <option>Revising</option>
          </select>
        </label>
        <Chart
          data={[...durations].map(([id, row]) => ({
            name: `${shortSubject(id)} · ${row.count} sessions`,
            estimated: row.estimated / row.count,
            actual: row.actual / row.count,
          }))}
          category="name"
          series={[
            { key: "estimated", name: "Current estimate", color: ink.purple },
            { key: "actual", name: "Actual duration", color: ink.green },
          ]}
          unit="Mean minutes per linked task"
        />
      </Panel>
    </div>
  );
}

function ClassReadiness({
  items,
  index,
  rows,
}: {
  items: Item[];
  index: NotebookIndex;
  rows: CoverageRow[];
}) {
  const recent = shiftDay(index.today, -2);
  const upcoming = shiftDay(index.today, 10);
  const scoped = new Set(rows.map((row) => row.key));
  const known = new Map<string, Set<string>>();
  const include = (topicId: string) => {
    const key = index.keyForTopic.get(topicId);
    const topic = key ? index.state.get(key) : undefined;
    const node = index.graph.nodeByTopic.get(topicId);
    if (!topic || !node || !scoped.has(key!)) return;
    const subjects = known.get(topic.subject) ?? new Set<string>();
    subjects.add(node);
    known.set(topic.subject, subjects);
  };
  for (const lesson of itemsOf(items, "lesson")) {
    if (lesson.date >= recent && lesson.date <= upcoming)
      for (const topic of lesson.topicIds) include(topic);
  }
  const tuition = new Set(
    itemsOf(items, "commitment")
      .filter((row) => row.activity === "tuition")
      .map((row) => row.id),
  );
  for (const occurrence of itemsOf(items, "occurrence")) {
    const date = occurrence.placement?.date ?? occurrence.originalDate;
    if (
      !occurrence.cancelled &&
      tuition.has(occurrence.series) &&
      date >= index.today &&
      date <= upcoming
    )
      for (const topic of occurrence.topicIds ?? []) include(topic);
  }
  const data = [...known].map(([id, nodes]) => {
    const ready = new Set<string>(),
      missing = new Set<string>(),
      unresolved = new Set<string>();
    for (const node of nodes) {
      const evidence = index.graph.readiness(node);
      for (const scope of evidence.ready) ready.add(scope.id);
      for (const scope of evidence.missing) missing.add(scope.id);
      for (const scope of evidence.unverified) unresolved.add(scope.id);
      for (const scope of evidence.unresolvedResearch) unresolved.add(scope);
    }
    return {
      id,
      name: shortSubject(id),
      ready: ready.size,
      missing: missing.size,
      unresolved: unresolved.size,
      node: [...missing][0] ?? [...unresolved][0] ?? [...nodes][0],
    };
  });
  return (
    <Panel
      title="Classroom readiness"
      note="Known current and upcoming class scope. Research gaps remain visible."
    >
      <Chart
        horizontal
        data={data}
        category="name"
        unit="Distinct prerequisites or unresolved research entries"
        series={[
          { key: "ready", name: "Ready", color: ink.green },
          { key: "missing", name: "Missing readiness", color: ink.amber },
          {
            key: "unresolved",
            name: "Unverified or open research",
            color: ink.purple,
          },
        ]}
        empty="No recorded class scope in this window."
      />
      {!!data.length && (
        <ul className="nb-gap-list">
          {data.map((row) => (
            <li key={row.id}>
              <Link to={journeyLink(row.node)}>
                Inspect {row.name} in Journey
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Revision({
  index,
  rows,
  start,
  end,
  prefs,
  target,
}: {
  index: NotebookIndex;
  rows: CoverageRow[];
  start: string;
  end: string;
  prefs: Preferences;
  target?: Item<"academicTarget">;
}) {
  const [learned, setLearned] = useState(false);
  const { items } = useWorkspace();
  const roundsRequired = target?.rounds ?? 1;
  const totals = summarizeCoverage(rows, prefs, index.today, roundsRequired);
  const history = useMemo(
    () => notebookHistory(rows, index, start, end, "all", true, false),
    [rows, index, start, end],
  );
  const queue = rows
    .filter((row) => row.topic?.schedule)
    .sort((a, b) =>
      a.topic!.schedule!.due.localeCompare(b.topic!.schedule!.due),
    );
  const upcoming = new Map<string, number>();
  for (const row of queue) {
    const date = row.topic!.schedule!.due;
    if (date >= index.today && date <= shiftDay(index.today, 20))
      upcoming.set(
        date,
        (upcoming.get(date) ?? 0) + reviewEstimate(row.topic!, prefs),
      );
  }
  return (
    <div className="nb-grid">
      <Panel
        wide
        title="Revision rounds"
        note="Confident recall advances an analytical round. The current spaced-repetition interval follows the existing review schedule."
      >
        <label className="nb-inline-option">
          <input
            type="checkbox"
            checked={learned}
            onChange={(e) => setLearned(e.target.checked)}
          />{" "}
          Use independently ready scope as denominator
        </label>
        <Chart
          horizontal
          data={GroupedRows(rows, prefs, index.today, roundsRequired).map(
            (row) => {
              const den = learned ? row.independent : row.total;
              const values = learned ? row.revisedReady : row.revised;
              return {
                name: shortSubject(row.subject),
                independent: percent(row.independent, den),
                revision: percent(values[0], den),
                r2: percent(values[1], den),
                r3: percent(values[2], den),
              };
            },
          )}
          series={rounds}
          unit={
            learned
              ? "% of currently ready scope"
              : "% of eligible weighted curriculum"
          }
          maximum={100}
          category="name"
        />
      </Panel>
      <ClassReadiness items={items} index={index} rows={rows} />
      <Panel title="Revision debt">
        <div className="nb-stats nb-pair">
          <Stat
            label="First round pending"
            value={label(totals.revisionDebt, " p")}
            detail="Ready scope awaiting the first confident recall"
          />
          <Stat
            label="Later rounds pending"
            value={label(totals.laterDebt, " p")}
            detail={`Ready scope below target round ${roundsRequired}`}
          />
          <Stat
            label="Overdue"
            value={totals.overdue}
            detail={`${totals.overdueMinutes} estimated minutes`}
          />
          <Stat
            label="Due today"
            value={totals.dueToday}
            detail="From active revision schedules"
          />
        </div>
      </Panel>
      <Panel title="Recall outcome history">
        <Chart
          mode="stack"
          data={history}
          series={[
            { key: "Confident", name: "Confident", color: ink.green },
            { key: "Struggled", name: "Struggled", color: ink.amber },
            { key: "Forgot", name: "Forgot", color: ink.red },
          ]}
          unit="Recorded attempts per week"
        />
      </Panel>
      <Panel
        title="Upcoming revision work"
        note="Next 21 days. Overdue work is shown separately."
      >
        <Chart
          data={
            queue.length
              ? Array.from({ length: 21 }, (_, offset) => {
                  const date = shiftDay(index.today, offset);
                  return { date, minutes: upcoming.get(date) ?? 0 };
                })
              : []
          }
          unit="Estimated review minutes"
          series={[
            { key: "minutes", name: "Review workload", color: ink.purple },
          ]}
        />
      </Panel>
      <Panel title="Revision velocity">
        <Chart
          data={history}
          unit="Weighted successful rounds per week"
          series={[
            {
              key: "reviewPeriods",
              name: "Confident review weight",
              color: ink.green,
            },
          ]}
        />
      </Panel>
      <Panel title="Review queue" wide>
        {queue.length ? (
          <div className="nb-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Topic</th>
                  <th>Next review</th>
                  <th>Minutes</th>
                </tr>
              </thead>
              <tbody>
                {queue.slice(0, 15).map((row) => (
                  <tr key={row.key}>
                    <th scope="row">
                      <Link
                        to={`/syllabus/${encodeURIComponent(row.node.subject)}?topic=${encodeURIComponent(row.topic!.id)}`}
                      >
                        {row.node.title}
                      </Link>
                    </th>
                    <td>{row.topic!.schedule!.due}</td>
                    <td>{reviewEstimate(row.topic!, prefs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No scheduled reviews in this curriculum scope.</Empty>
        )}
      </Panel>
    </div>
  );
}

function PaperTrends({
  items,
  subject,
  start,
  end,
}: {
  items: Item[];
  subject: string;
  start: string;
  end: string;
}) {
  const assessments = itemsOf(items, "assessment")
    .filter(
      (row) =>
        subjectMatches(row.subject ?? "", subject) &&
        row.date >= start &&
        row.date <= end,
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const keys = journeySubjects
    .filter((row) => subjectMatches(row.id, subject))
    .map((row, i) => ({
      key: row.id,
      name: shortSubject(row.id),
      color: [ink.amber, ink.blue, ink.green, ink.purple][i],
    }));
  const exams = new Map(
    assessments.map((assessment) => [assessment.id, assessment]),
  );
  const mistakes = new Map(
    itemsOf(items, "mistake").map((mistake) => [mistake.id, mistake]),
  );
  const retests = itemsOf(items, "retest").filter((row) => {
    const mistake = mistakes.get(row.mistake);
    const paper = mistake?.assessment
      ? itemsOf(items, "assessment").find(
          (item) => item.id === mistake.assessment,
        )
      : undefined;
    return (
      !!paper &&
      subjectMatches(paper.subject ?? "", subject) &&
      row.date >= start &&
      row.date <= end
    );
  });
  const corrected = itemsOf(items, "assessment").filter(
    (row) =>
      row.correction?.completedOn &&
      row.correction.completedOn >= start &&
      row.correction.completedOn <= end &&
      subjectMatches(row.subject ?? "", subject),
  );
  return (
    <div className="nb-grid">
      <Panel
        title="Recorded paper scores"
        note="Marked papers in the selected date range. Scores are percentages of the saved maximum."
      >
        <Chart
          data={assessments
            .filter((row) => row.maximum && row.score !== undefined)
            .map((row) => ({
              date: row.date,
              [row.subject ?? "other"]: percent(row.score!, row.maximum!),
            }))}
          unit="% of maximum marks"
          maximum={100}
          series={keys}
        />
      </Panel>
      <Panel title="Paper evidence">
        <div className="nb-stats nb-pair">
          <Stat
            label="Marks pending"
            value={assessments.filter((row) => row.score === undefined).length}
            detail="Unmarked paper results"
          />
          <Stat
            label="Corrections complete"
            value={
              assessments.filter((row) => Boolean(row.correction?.completedOn))
                .length
            }
            detail="Selected papers with a completed correction"
          />
        </div>
      </Panel>
      <Panel title="Correction history">
        {corrected.length ? (
          <ul className="nb-gap-list">
            {corrected.map((row) => (
              <li key={row.id}>
                <Link to={`/progress?tab=assessments#assessment-${row.id}`}>
                  {row.title}
                </Link>
                <span>{row.correction?.completedOn}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No completed paper corrections in this range.</Empty>
        )}
      </Panel>
      <Panel title="Retest outcomes">
        {retests.length ? (
          <ul className="nb-gap-list">
            {retests.map((row) => (
              <li key={row.id}>
                <span>
                  {mistakes.get(row.mistake)?.title} ?{" "}
                  {exams.get(mistakes.get(row.mistake)?.assessment ?? "")
                    ?.title ?? row.date}
                </span>
                <b>{row.outcome}</b>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No linked retest outcomes in this range.</Empty>
        )}
      </Panel>
    </div>
  );
}

function JournalCharts({
  items,
  index,
  subject,
  from,
  to,
  prefs,
  selectedDate,
  selectDate,
}: {
  items: Item[];
  index: NotebookIndex;
  subject: string;
  from: string;
  to: string;
  prefs: Preferences;
  selectedDate: string;
  selectDate: (day: string) => void;
}) {
  const { useTimer } = useWorkspace();
  const activeTimer = useTimer((s) => s.active);
  const timerFinish = useTimer((s) => s.finish);
  const [, setLiveTick] = useState(0);
  const hasLiveTimer =
    selectedDate === index.today &&
    activeTimer?.track === "al-2028" &&
    !timerFinish &&
    subjectMatches(activeTimer.subject, subject);
  useEffect(() => {
    if (!hasLiveTimer && selectedDate !== index.today) return;
    const id = window.setInterval(() => setLiveTick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, [hasLiveTimer, selectedDate, index.today]);
  const liveActiveSeconds =
    hasLiveTimer && activeTimer
      ? Math.floor(
          (activeTimer.phase === "break"
            ? activeTimer.accumulated
            : cap(activeTimer, elapsed(activeTimer, performance.now()))) / 1000,
        )
      : 0;
  const aiOlympiadId = "al-2028-temp-ai-olympiad";
  const showAiOlympiad =
    subjectMatches(aiOlympiadId, subject) &&
    index.sessions.some((s) => s.subject === aiOlympiadId);
  const totals = useMemo(() => {
    const data: {
      date: string;
      actual: number;
      planned: number;
      [key: string]: string | number;
    }[] = [];
    const plans = agendaForRange(items, from, to, index.today);
    const credits = occurrenceStudyCredits(items);
    const subjects = journeySubjects.filter((row) =>
      subjectMatches(row.id, subject),
    );
    for (let date = from; date <= to; date = shiftDay(date, 1)) {
      const day: (typeof data)[number] = {
        date,
        actual: 0,
        planned: 0,
        ...Object.fromEntries(subjects.map(({ id }) => [id, 0])),
        ...(showAiOlympiad ? { [aiOlympiadId]: 0 } : {}),
      };
      for (const { session, classification, seconds } of creditedSessions(
        index.sessions,
        dayStart(date),
        dayStart(shiftDay(date, 1)),
      )) {
        if (
          session.track !== "al-2028" ||
          classification !== "independent-study" ||
          !subjectMatches(session.subject, subject)
        )
          continue;
        day.actual += seconds / 3600;
        day[session.subject] =
          Number(day[session.subject] ?? 0) + seconds / 3600;
      }
      for (const credit of credits) {
        if (
          credit.date !== date ||
          credit.classification !== "independent-study"
        )
          continue;
        if (credit.subject && subjectMatches(credit.subject, subject)) {
          day.actual += credit.seconds / 3600;
          day[credit.subject] =
            Number(day[credit.subject] ?? 0) + credit.seconds / 3600;
        }
        if (
          !credit.subject &&
          (subject === "all" ||
            (subject === "maths" && credit.subjectGroup === "combined-maths"))
        ) {
          day.actual += credit.seconds / 3600;
          day.unassigned = Number(day.unassigned ?? 0) + credit.seconds / 3600;
        }
      }
      for (const { item, slot, study } of plans.get(date) ?? []) {
        if (
          !study ||
          item.kind === "scheduled" ||
          !slot ||
          (!item.subject && subject !== "all") ||
          (item.subject && !subjectMatches(item.subject, subject))
        )
          continue;
        day.planned += (slot.end - slot.start) / 60;
      }
      data.push(day);
    }
    return data;
  }, [items, index, subject, from, to, showAiOlympiad]);
  const plannerDay = useMemo(
    () =>
      itemsOf(items, "plannerDay").find((item) => item.date === selectedDate),
    [items, selectedDate],
  );
  const pace = useMemo(
    () =>
      computeTodayPace({
        sessions: index.sessions.filter((s) =>
          subjectMatches(s.subject, subject),
        ),
        day: selectedDate,
        today: index.today,
        prefs,
        plannerDay,
        liveActiveSeconds,
      }),
    [index.sessions, index.today, subject, selectedDate, prefs, plannerDay, liveActiveSeconds],
  );
  const rangeStats = useMemo(
    () =>
      computeJournalRangeStats({
        items,
        from,
        to,
        today: index.today,
        prefs,
        matchesSubject: (id) => (id ? subjectMatches(id, subject) : subject === "all"),
      }),
    [items, from, to, index.today, prefs, subject],
  );
  const palette = [ink.amber, ink.blue, ink.green, ink.purple];
  const series: Series[] = journeySubjects.flatMap((row, i) =>
    subjectMatches(row.id, subject)
      ? [{ key: row.id, name: shortSubject(row.id), color: palette[i] }]
      : [],
  );
  if (
    showAiOlympiad &&
    totals.some((row) => Number(row[aiOlympiadId] ?? 0) > 0)
  ) {
    series.push({
      key: aiOlympiadId,
      name: "AI Olympiad",
      color: "#91AB91",
    });
  }
  if (totals.some((row) => Number(row.unassigned ?? 0) > 0))
    series.push({
      key: "unassigned",
      name: "Unassigned / combined",
      color: ink.muted,
    });
  const weeks = new Map<string, number>();
  for (const row of totals)
    weeks.set(
      weekStart(row.date),
      (weeks.get(weekStart(row.date)) ?? 0) + row.actual,
    );
  const paceSeries: Series[] = [
    { key: "actual", name: "Actual", color: ink.blue },
    ...(pace.bestDayHours && pace.bestDayHours > 0
      ? [{ key: "best", name: `Best ${pace.bestDayHours.toFixed(1)}h`, color: ink.amber }]
      : []),
    ...(pace.avgDayHours && pace.avgDayHours > 0
      ? [{ key: "avg", name: `Avg ${pace.avgDayHours.toFixed(1)}h`, color: "#0ea5e9" }]
      : []),
    ...(pace.isToday && pace.projectedEndHours !== null
      ? [{ key: "projected", name: "Current pace", color: ink.purple }]
      : []),
    ...(pace.targetHours > 0
      ? [{ key: "needed", name: "Needed pace", color: ink.green }]
      : []),
  ];
  const totalLoad = Math.max(0.001, rangeStats.totalAcademicHours);
  return (
    <div className="nb-grid nb-journal-charts">
      <Panel title="Personal stats" wide>
        <div className="nb-kpi-strip">
          <Stat
            label="Streak"
            value={`${rangeStats.currentStreakDays}d`}
            detail={`Best ${rangeStats.bestStreakDays}d`}
          />
          <Stat
            label="Target hit"
            value={
              rangeStats.eligibleTargetDays > 0
                ? `${rangeStats.targetHitDays}/${rangeStats.eligibleTargetDays}`
                : "—"
            }
            detail="Non-rest days"
          />
          <Stat
            label="Focus purity"
            value={
              rangeStats.focusPurityPct !== null
                ? `${Math.round(rangeStats.focusPurityPct)}%`
                : "—"
            }
            detail="Timed sessions"
          />
          <Stat
            label="Plan adherence"
            value={
              rangeStats.adherencePct !== null
                ? `${Math.round(rangeStats.adherencePct)}%`
                : "—"
            }
            detail={
              rangeStats.totalPlannedHours > 0
                ? `${rangeStats.totalActualHours.toFixed(1)}h / ${rangeStats.totalPlannedHours.toFixed(1)}h`
                : "No placed study"
            }
          />
        </div>
      </Panel>
      <Panel
        title={pace.isToday ? "Today's pace & projection" : `${selectedDate} pace`}
        note={
          hasLiveTimer
            ? "Live timer included · updates automatically"
            : pace.isToday
              ? "Cumulative independent study vs invariant Best & Avg day curves"
              : "Cumulative independent study vs invariant Best & Avg day curves"
        }
        wide
      >
        <div className="nb-pace-meta">
          <span
            className="nb-status-pill"
            data-tone={
              pace.statusLabel === "Target hit" || pace.statusLabel === "On pace"
                ? "good"
                : pace.statusLabel === "Behind pace" ||
                    pace.statusLabel === "Window ended"
                  ? "warn"
                  : "neutral"
            }
          >
            {hasLiveTimer && <i className="nb-live-dot" aria-hidden="true" />}
            {hasLiveTimer ? "STUDYING · " : pace.isToday ? "LIVE · " : ""}
            {pace.statusLabel}
          </span>
          <span>
            So far <strong>{pace.actualSoFarHours.toFixed(2)}h</strong>
          </span>
          {pace.projectedEndHours !== null && (
            <span>
              Projected <strong>{pace.projectedEndHours.toFixed(2)}h</strong>
            </span>
          )}
          {pace.currentPaceMinPerHr !== null && (
            <span>
              Current <strong>{Math.round(pace.currentPaceMinPerHr)}m/h</strong>
            </span>
          )}
          {pace.neededPaceMinPerHr !== null && (
            <span>
              Needed <strong>{Math.round(pace.neededPaceMinPerHr)}m/h</strong>
            </span>
          )}
          {pace.bestDayDate && pace.bestDayHours !== null && (
            <span>
              Best ({pace.bestDayDate.slice(5)}){" "}
              <strong>{pace.bestDayHours.toFixed(2)}h</strong>
            </span>
          )}
          {pace.avgDayHours !== null && (
            <span>
              Avg ({pace.activeDayCount}d){" "}
              <strong>{pace.avgDayHours.toFixed(2)}h</strong>
            </span>
          )}
        </div>
        <Chart
          mode="line"
          category="label"
          unit="Cumulative independent hours"
          data={pace.points}
          series={paceSeries}
        />
      </Panel>
      <Panel title="Daily study by subject" wide>
        <Chart
          mode="stack"
          unit="Credited independent hours"
          data={totals}
          series={series}
          onSelect={selectDate}
        />
      </Panel>
      <Panel title="Weekly study trend">
        <Chart
          mode="line"
          unit="Credited independent hours per week"
          data={[...weeks].map(([date, actual]) => ({ date, actual }))}
          series={[
            { key: "actual", name: "Independent study", color: ink.green },
          ]}
        />
      </Panel>
      <Panel
        title="Planned vs reality"
        note={
          rangeStats.adherencePct !== null
            ? `${rangeStats.totalActualHours.toFixed(1)}h actual / ${rangeStats.totalPlannedHours.toFixed(1)}h planned (${Math.round(rangeStats.adherencePct)}%)`
            : "Placed study blocks vs recorded independent study"
        }
      >
        <Chart
          unit="Independent hours per selected day"
          data={totals}
          series={[
            { key: "planned", name: "Placed study", color: ink.purple },
            { key: "actual", name: "Recorded study", color: ink.green },
          ]}
          onSelect={selectDate}
        />
      </Panel>
      <Panel
        title="Academic time breakdown"
        note={`${rangeStats.totalAcademicHours.toFixed(1)}h total recorded across independent, formal class, and supervised papers`}
        wide
      >
        {rangeStats.totalAcademicHours > 0 && (
          <div className="nb-load-split" aria-label="Academic time split">
            <div className="nb-load-bar">
              <span
                style={{
                  width: `${(100 * rangeStats.totalIndependentHours) / totalLoad}%`,
                  background: ink.blue,
                }}
              />
              <span
                style={{
                  width: `${(100 * rangeStats.totalFormalClassHours) / totalLoad}%`,
                  background: ink.amber,
                }}
              />
              <span
                style={{
                  width: `${(100 * rangeStats.totalSupervisedPaperHours) / totalLoad}%`,
                  background: ink.purple,
                }}
              />
            </div>
            <div className="nb-load-legend">
              <span>
                <i style={{ background: ink.blue }} /> Independent{" "}
                <strong>{rangeStats.totalIndependentHours.toFixed(1)}h</strong>
              </span>
              <span>
                <i style={{ background: ink.amber }} /> Formal class{" "}
                <strong>{rangeStats.totalFormalClassHours.toFixed(1)}h</strong>
              </span>
              <span>
                <i style={{ background: ink.purple }} /> Supervised papers{" "}
                <strong>{rangeStats.totalSupervisedPaperHours.toFixed(1)}h</strong>
              </span>
            </div>
          </div>
        )}
        <Chart
          mode="stack"
          unit="Credited hours by classification"
          data={rangeStats.breakdown}
          series={[
            { key: "independent", name: "Independent", color: ink.blue },
            { key: "formal", name: "Formal class", color: ink.amber },
            { key: "paper", name: "Supervised paper", color: ink.purple },
          ]}
          onSelect={selectDate}
        />
      </Panel>
      <Panel
        wide
        title="Study calendar"
        note="Select a day to inspect recorded sessions."
      >
        <div className="nb-heatmap" aria-label="Calendar study activity">
          {totals.slice(-98).map(({ date, actual }) => (
            <button
              key={date}
              type="button"
              title={`${date} · ${label(actual)} hours`}
              aria-label={`${date}, ${label(actual)} independent hours`}
              data-study={Math.min(4, Math.ceil(actual / 1.5))}
              onClick={() => selectDate(date)}
            >
              {date.slice(-2)}
            </button>
          ))}
        </div>
        <p className="nb-note">
          Recent {Math.min(98, totals.length)} days in the selected range —
          darker cells indicate more independent study.
        </p>
      </Panel>
    </div>
  );
}

export function NotebookIntelligence() {
  const { items, allRecords, topics, lessons, prefs } = useWorkspace();
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const view = params.get("tab");
  const tab =
    view === "assessments"
      ? "papers"
      : view === "insights"
        ? "performance"
        : (tabs.find(([key]) => key === view)?.[0] ?? "journal");
  const subject =
    subjects.find(([key]) => key === params.get("subject"))?.[0] ?? "all";
  const scope =
    curriculumScopes.find(([key]) => key === params.get("scope"))?.[0] ??
    "t1t2";
  const unit = params.get("unit") ?? "";
  const notes = params.get("tuition") ?? "all";
  const range = readRange(params, today);
  const set = (name: string, value: string) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (value) next.set(name, value);
      else next.delete(name);
      if (name === "subject" || name === "scope") next.delete("unit");
      return next;
    });
  const index = useMemo(
    () => indexNotebook(allRecords, topics, lessons, today),
    [allRecords, topics, lessons, today],
  );
  const weights = useMemo(
    () => selectCurriculum(subject, scope, unit),
    [subject, scope, unit],
  );
  const rows = useMemo(
    () => coverageRows(weights, index, notes),
    [weights, index, notes],
  );
  const available = useMemo(() => targetsIn(items), [items]);
  const targetId = params.get("target");
  const target =
    available.find((row) => row.target === targetId) ??
    available.find((row) => !row.archived);
  const units = useMemo(() => {
    const lessonIds = new Set(
      selectCurriculum(subject, scope).map((row) => row.lesson),
    );
    const unitIds = new Set(
      journeyCatalog
        .filter((row) => lessonIds.has(row.id))
        .map((row) => row.parent),
    );
    return journeyCatalog.filter(
      (row) => unitIds.has(row.id) || lessonIds.has(row.id),
    );
  }, [subject, scope]);
  return (
    <>
      <nav className="nb-nav" aria-label="Notebook views">
        {tabs.map(([key, name, Icon]) => {
          const next = new URLSearchParams(params);
          if (key === "journal") next.delete("tab");
          else next.set("tab", key);
          return (
            <Link
              key={key}
              aria-current={tab === key ? "page" : undefined}
              to={{ search: next.toString() }}
            >
              <Icon size={17} aria-hidden="true" /> {name}
            </Link>
          );
        })}
      </nav>
      <div className="nb-intelligence">
        <div className="nb-filter" aria-label="Notebook filters">
          {tab !== "catch-up" && (
            <label>
              Subject{" "}
              <select
                value={subject}
                onChange={(e) => set("subject", e.target.value)}
              >
                {subjects.map(([key, title]) => (
                  <option key={key} value={key}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tab !== "papers" && tab !== "catch-up" && tab !== "journal" && (
            <>
              <label>
                Curriculum{" "}
                <select
                  value={scope}
                  onChange={(e) => set("scope", e.target.value)}
                >
                  {curriculumScopes.map(([key, name]) => (
                    <option key={key} value={key}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {tab === "coverage" && (
                <label>
                  Unit or lesson{" "}
                  <select
                    value={unit}
                    onChange={(e) => set("unit", e.target.value)}
                  >
                    <option value="">All in scope</option>
                    {units.map((row) => (
                      <option value={row.id} key={row.id}>
                        {row.kind === "lesson" ? "↳ " : ""}
                        {row.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(tab === "coverage" || tab === "performance") && (
                <label>
                  Tuition{" "}
                  <select
                    value={notes}
                    onChange={(e) => set("tuition", e.target.value)}
                  >
                    <option value="all">All tuition classes</option>
                    {[...index.tuition].map(([key, name]) => (
                      <option value={key} key={key}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          )}
          <label>
            History{" "}
            <select
              value={range.value}
              onChange={(e) => set("range", e.target.value)}
            >
              {ranges.map(([key, name]) => (
                <option value={key} key={key}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {range.value === "custom" && (
            <>
              <label>
                From{" "}
                <input
                  type="date"
                  value={range.from}
                  max={range.to}
                  onChange={(e) => set("from", e.target.value)}
                />
              </label>
              <label>
                Through{" "}
                <input
                  type="date"
                  value={range.to}
                  max={today}
                  onChange={(e) => set("to", e.target.value)}
                />
              </label>
            </>
          )}
          {tab !== "papers" && tab !== "journal" && available.length > 0 && (
            <label>
              Target{" "}
              <select
                value={target?.target ?? ""}
                onChange={(e) => set("target", e.target.value)}
              >
                <option value="" disabled>
                  Choose target
                </option>
                {available.map((row) => (
                  <option value={row.target} key={row.id}>
                    {row.title}
                    {row.archived ? " · archived" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {tab === "journal" && (
          <>
            <div id="notebook-journal">
              <Notebook />
            </div>
            <JournalCharts
              items={items}
              index={index}
              subject={subject}
              from={range.from}
              to={range.to}
              prefs={prefs}
              selectedDate={params.get("date") ?? today}
              selectDate={(day) => {
                set("date", day);
                document
                  .getElementById("notebook-journal")
                  ?.scrollIntoView({ block: "start" });
              }}
            />
          </>
        )}
        {tab === "coverage" && (
          <Coverage
            key={subject + scope + unit + notes}
            index={index}
            rows={rows}
            start={range.from}
            end={range.to}
            prefs={prefs}
          />
        )}
        {tab === "performance" && (
          <Performance
            index={index}
            rows={rows}
            start={range.from}
            end={range.to}
            subject={subject}
            target={target}
          />
        )}
        {tab === "revision" && (
          <Revision
            index={index}
            rows={rows}
            start={range.from}
            end={range.to}
            prefs={prefs}
            target={target}
          />
        )}
        {tab === "catch-up" && (
          <Suspense fallback={<p role="status">Opening catch-up…</p>}>
            <CatchUp
              index={index}
              from={range.from}
              through={range.to}
              target={target}
              subject={subject}
              scope={scope}
              selectTarget={(id) => set("target", id)}
            />
          </Suspense>
        )}
        {tab === "papers" && (
          <>
            <PaperTrends
              items={items}
              subject={subject}
              start={range.from}
              end={range.to}
            />
            <Results />
          </>
        )}
      </div>
      {tab === "journal" && (
        <div className="nb-journal-footer">
          <Link to="/progress?tab=history">Open study history</Link>
        </div>
      )}
    </>
  );
}
