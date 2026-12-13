import { useState } from "react";
import { Zap } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  dayKey,
  formatDuration,
  percentage,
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
export function FocusChart({
  sessions,
  end = dayKey(),
  days = 7,
}: {
  sessions: Item<"session">[];
  end?: string;
  days?: number;
}) {
  const data = Array.from({ length: days }, (_, i) => {
    const date = shiftDay(end, i - days + 1);
    return {
      name: new Intl.DateTimeFormat("en-GB", {
        weekday: days === 7 ? "short" : undefined,
        day: days === 7 ? undefined : "numeric",
        month: days === 7 ? undefined : "short",
        timeZone: "UTC",
      }).format(new Date(date)),
      minutes: Math.round(secondsForDay(sessions, date) / 6) / 10,
    };
  });
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 12, right: 3, left: -20, bottom: 0 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="4 5"
          />
          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
          />
          <YAxis
            domain={[0, Math.max(60, ...data.map((x) => x.minutes))]}
            tickFormatter={(v) => v + "m"}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
          />
          <Tooltip
            cursor={{ fill: "var(--soft)" }}
            contentStyle={{
              background: "var(--panel)",
              border: "1px solid var(--border)",
              borderRadius: 10,
            }}
          />
          <Bar
            dataKey="minutes"
            name="Focus minutes"
            fill="var(--accent)"
            radius={[4, 4, 0, 0]}
            maxBarSize={32}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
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
export function AssessmentChart({
  assessments,
}: {
  assessments: Item<"assessment">[];
}) {
  if (!assessments.length)
    return <Empty text="Score trends appear after you record an assessment." />;
  const data = [...assessments]
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.created.localeCompare(b.created),
    )
    .map((x) => ({
      date: x.date.slice(5),
      score: percentage(x.score, x.maximum),
      title: x.title,
    }));
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 9, right: 12, left: -18, bottom: 0 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="4 5"
          />
          <XAxis dataKey="date" axisLine={false} tickLine={false} />
          <YAxis
            domain={[0, 100]}
            tickFormatter={(v) => v + "%"}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              background: "var(--panel)",
              border: "1px solid var(--border)",
            }}
          />
          <Line
            dataKey="score"
            name="Score %"
            stroke="var(--accent)"
            strokeWidth={2}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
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
