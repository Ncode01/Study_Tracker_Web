import { lazy, Suspense, useState } from "react";
import { Zap } from "lucide-react";
import {
  formatDuration,
  secondsForDay,
  shiftDay,
  streak,
  weekStart,
} from "./calculations";
import { itemsOf, LEARNING, REVIEW_OUTCOMES, type Item } from "./domain";
import { coverageForTopic, learningOf } from "./al";
import { useToday } from "./study-ui";
import { useWorkspace } from "./workspace";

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
  const matching = (item: { subject?: string }) =>
    !subject || item.subject === subject;
  const sessions = allSessions.filter(matching);
  const leaves = topics.leaves.filter(matching);
  const rangeSeconds = (list: Item<"session">[], first = start) =>
    Array.from({ length: days }, (_, i) => shiftDay(first, i))
      .filter((date) => date <= end)
      .reduce((sum, date) => sum + secondsForDay(list, date), 0);
  const within = (date?: string) => !!date && date >= start && date <= end;
  const assessments = itemsOf(items, "assessment").filter(
    (item) => matching(item) && within(item.date),
  );
  const reviews = itemsOf(items, "topicReview").filter(
    (item) => matching(item) && within(item.date),
  );
  const planned = [...itemsOf(items, "block"), ...itemsOf(items, "task")]
    .filter((item) => matching(item) && within(item.date))
    .reduce((sum, item) => sum + (item.minutes ?? 0) * 60, 0);
  const math = new Set(["al-2028-subject-0", "al-2028-subject-1"]);
  const weekSeconds = Array.from({ length: 7 }, (_, i) =>
    shiftDay(weekStart(end), i),
  )
    .filter((date) => date <= end)
    .reduce((sum, date) => sum + secondsForDay(sessions, date), 0);
  return (
    <>
      <PageHeader title="Progress">
        <label>
          Subject
          <select
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          >
            <option value="">All subjects</option>
            {subjects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
        <label>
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
          ["Focus today", secondsForDay(sessions, end)],
          ["Focus this week", weekSeconds],
          ["Actual in range", rangeSeconds(sessions)],
          ["Planned in range", planned],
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
        <FocusChart sessions={sessions} days={days} end={end} />
      </section>
      <div className="sf-layout">
        <section className="panel inset sf-stack">
          <h2>Study consistency</h2>
          <p>
            {streak(sessions, end)} consecutive days ·{" "}
            {
              Array.from({ length: days }, (_, i) =>
                secondsForDay(sessions, shiftDay(start, i)),
              ).filter((seconds) => seconds > 0).length
            }
            /{days} days with focus
          </p>
          <h3>Time by subject</h3>
          {subjects
            .filter((entry) => !subject || entry.id === subject)
            .map((entry) => (
              <div className="sf-row" key={entry.id}>
                {entry.title}
                <strong>
                  {formatDuration(
                    rangeSeconds(
                      sessions.filter(
                        (session) => session.subject === entry.id,
                      ),
                    ),
                  )}
                </strong>
              </div>
            ))}
          {!subject && (
            <div className="sf-row">
              <span>
                Combined Mathematics <small>Pure + Applied</small>
              </span>
              <strong>
                {formatDuration(
                  rangeSeconds(
                    sessions.filter((session) => math.has(session.subject)),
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
