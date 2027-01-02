import { lazy, Suspense, useState } from "react";
import { Zap } from "lucide-react";
import {
  formatDuration,
  secondsForDay,
  shiftDay,
  weekStart,
} from "./calculations";
import { itemsOf, LEARNING, REVIEW_OUTCOMES, type Item } from "./domain";
import { coverageForTopic, learningOf } from "./al";
import { useToday } from "./study-ui";
import { useWorkspace } from "./workspace";
import {
  occurrenceStudyCredits,
  type StudyTimeClassification,
} from "./study-time";

export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      <div className="actions">{children}</div>
    </header>
  );
}
export function Empty({
  icon: Icon = Zap,
  text,
}: {
  icon?: typeof Zap;
  text: string;
}) {
  return (
    <div className="empty">
      <span>
        <Icon size={20} />
      </span>
      <p>{text}</p>
    </div>
  );
}
// Keep Recharts off the critical path for Studies. A stale or offline
// chunk must not take the surrounding notebook down with it.
function UnavailableChart() {
  return <p>Chart unavailable. Reconnect and reload to view it.</p>;
}
const FocusPlot = lazy(() =>
  import("./charts").then(
    (c) => ({ default: c.FocusChart }),
    () => ({ default: UnavailableChart }),
  ),
);
const AssessmentPlot = lazy(() =>
  import("./charts").then(
    (c) => ({ default: c.AssessmentChart }),
    () => ({ default: UnavailableChart }),
  ),
);
const loading = (
  <div className="chart" aria-busy="true">
    Loading chart…
  </div>
);
export function FocusChart(props: React.ComponentProps<typeof FocusPlot>) {
  return (
    <Suspense fallback={loading}>
      <FocusPlot {...props} />
    </Suspense>
  );
}
export function AssessmentChart({
  assessments,
}: {
  assessments: Item<"assessment">[];
}) {
  if (!assessments.length)
    return <Empty text="Score trends appear after you record an assessment." />;
  return (
    <Suspense fallback={loading}>
      <AssessmentPlot assessments={assessments} />
    </Suspense>
  );
}
export function Analytics() {
  const { items, topics, lessons, prefs } = useWorkspace();
  const [days, setDays] = useState(7),
    [subject, setSubject] = useState("");
  const end = useToday(),
    start = shiftDay(end, 1 - days);
  const allSessions = itemsOf(items, "session"),
    subjects = itemsOf(items, "subject").sort((a, b) =>
      a.id.localeCompare(b.id),
    );
  const math = new Set(["al-2028-subject-0", "al-2028-subject-1"]);
  const subjectMatches = (id?: string, group?: string) =>
    !subject ||
    id === subject ||
    (subject === "combined-maths" &&
      (math.has(id ?? "") || group === "combined-maths"));
  const matching = (item: { subject?: string }) => subjectMatches(item.subject);
  const sessions = allSessions.filter((session) =>
    subjectMatches(session.subject),
  );
  const credits = occurrenceStudyCredits(items).filter((credit) =>
    subjectMatches(credit.subject, credit.subjectGroup),
  );
  const leaves = topics.leaves.filter(matching);
  const dates = Array.from({ length: days }, (_, i) => shiftDay(start, i));
  const recorded = (
    date: string,
    classification: StudyTimeClassification = "independent-study",
    owner: (id?: string, group?: string) => boolean = () => true,
  ) =>
    secondsForDay(
      sessions.filter((session) => owner(session.subject)),
      date,
      classification,
    ) +
    credits.reduce(
      (sum, credit) =>
        sum +
        (credit.date === date &&
        credit.classification === classification &&
        owner(credit.subject, credit.subjectGroup)
          ? credit.seconds
          : 0),
      0,
    );
  const rangeSeconds = (
    classification: StudyTimeClassification = "independent-study",
    owner?: (id?: string, group?: string) => boolean,
  ) =>
    dates.reduce((sum, date) => sum + recorded(date, classification, owner), 0);
  const within = (date?: string) => !!date && date >= start && date <= end;
  const assessments = itemsOf(items, "assessment").filter(
    (item) => matching(item) && within(item.date),
  );
  const reviews = itemsOf(items, "topicReview").filter(
    (item) => matching(item) && within(item.date),
  );
  const weekSeconds = Array.from({ length: 7 }, (_, i) =>
    shiftDay(weekStart(end), i),
  )
    .filter((date) => date <= end)
    .reduce((sum, date) => sum + recorded(date), 0);
  const independent = rangeSeconds();
  const formal = rangeSeconds("formal-class");
  const papers = rangeSeconds("supervised-paper");
  return (
    <>
      <PageHeader title="Progress">
        <label className="sf-inline">
          Subject
          <select
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          >
            <option value="">All subjects</option>
            {subjects.some((entry) => math.has(entry.id)) && (
              <option value="combined-maths">Combined Mathematics</option>
            )}
            {subjects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
        <label className="sf-inline">
          Date range
          <select
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
          </select>
        </label>
      </PageHeader>
      <div className="sf-summary panel inset">
        {[
          ["Independent study today", recorded(end)],
          ["Independent study this week", weekSeconds],
          ["Independent study in range", independent],
          ["Formal instruction in range", formal],
          ["Supervised papers in range", papers],
          ["Total academic time in range", independent + formal + papers],
        ].map(([label, value]) => (
          <div key={label}>
            <strong>{formatDuration(Number(value))}</strong>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <section className="panel chart-panel">
        <div className="section-head">
          <h2>Daily focus minutes</h2>
        </div>
        <FocusChart
          sessions={sessions}
          days={days}
          end={end}
          recordedSeconds={Object.fromEntries(
            dates.map((date) => [date, recorded(date)]),
          )}
        />
      </section>
      <div className="sf-layout">
        <section className="panel inset sf-stack">
          <h2>Study consistency</h2>
          <p>
            {dates.filter((date) => recorded(date) > 0).length}/{days} days with
            focus
          </p>
          <h3>Time by subject</h3>
          {subjects
            .filter((entry) => !subject || entry.id === subject)
            .map((entry) => (
              <div className="sf-row" key={entry.id}>
                {entry.title}
                <strong>
                  {formatDuration(
                    rangeSeconds("independent-study", (id) => id === entry.id),
                  )}
                </strong>
              </div>
            ))}
          {(!subject || subject === "combined-maths") && (
            <div className="sf-row">
              <span>
                Combined Mathematics <small>Pure + Applied</small>
              </span>
              <strong>
                {formatDuration(
                  rangeSeconds(
                    "independent-study",
                    (id, group) =>
                      math.has(id ?? "") || group === "combined-maths",
                  ),
                )}
              </strong>
            </div>
          )}
        </section>
        <section className="panel inset sf-stack">
          <h2>Topic learning and review</h2>
          {LEARNING.map((status) => (
            <div className="sf-row" key={status}>
              {status}
              <strong>
                {leaves.filter((topic) => learningOf(topic) === status).length}
              </strong>
            </div>
          ))}
          <p>
            School coverage{" "}
            {
              leaves.filter(
                (topic) =>
                  coverageForTopic(topic, lessons, prefs).school.status ===
                  "covered",
              ).length
            }{" "}
            · Class coverage{" "}
            {
              leaves.filter(
                (topic) =>
                  coverageForTopic(topic, lessons, prefs).tuition.status ===
                  "covered",
              ).length
            }
          </p>
          <h3>Review outcomes in range</h3>
          {REVIEW_OUTCOMES.map((outcome) => (
            <div className="sf-row" key={outcome}>
              {outcome}
              <strong>
                {reviews.filter((review) => review.outcome === outcome).length}
              </strong>
            </div>
          ))}
        </section>
      </div>
      <section className="panel inset sf-stack">
        <h2>Assessment scores</h2>
        <AssessmentChart assessments={assessments} />
      </section>
    </>
  );
}
