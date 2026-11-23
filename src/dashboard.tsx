import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Atom,
  BookOpen,
  CalendarDays,
  CheckSquare,
  Clock3,
  Flame,
  Layers3,
  Play,
  Plus,
  Target,
  Timer,
  Zap,
} from "lucide-react";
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
  attemptStats,
  dayKey,
  formatDuration,
  percentage,
  secondsForDay,
  shiftDay,
  streak,
  totalSeconds,
  weekStart,
} from "./calculations";
import { itemsOf, tracks, type Item } from "./domain";
import { useWorkspace } from "./workspace";

export const dateHeading = () =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Colombo",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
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
export function Heatmap({ sessions }: { sessions: Item<"session">[] }) {
  const today = dayKey(),
    start = shiftDay(weekStart(today), -77);
  return (
    <div className="heatmap" aria-label="Study consistency">
      {Array.from({ length: 84 }, (_, i) => {
        const day = shiftDay(start, i),
          seconds = secondsForDay(sessions, day);
        return (
          <span
            key={day}
            title={day + " · " + formatDuration(seconds)}
            style={{
              opacity: day > today ? 0.35 : 1,
              background: seconds
                ? "color-mix(in srgb, var(--accent) " +
                  Math.min(100, 25 + seconds / 72) +
                  "%, var(--soft))"
                : undefined,
            }}
          />
        );
      })}
    </div>
  );
}
export function Dashboard() {
  const { items, edit } = useWorkspace();
  const today = dayKey(),
    sessions = itemsOf(items, "session");
  const todaySeconds = secondsForDay(sessions, today);
  const monday = weekStart(today);
  const week = Array.from({ length: 7 }, (_, i) =>
    secondsForDay(sessions, shiftDay(monday, i)),
  ).reduce((a, b) => a + b, 0);
  const goal = itemsOf(items, "goal").find(
    (x) => x.metric === "Daily study minutes",
  );
  const daily = goal
    ? secondsForDay(
        sessions.filter(
          (x) =>
            x.track === goal.track &&
            (!goal.subject || x.subject === goal.subject) &&
            (!goal.topic || x.topic === goal.topic),
        ),
        today,
      )
    : todaySeconds;
  const target = goal?.target ?? 60;
  const tasks = itemsOf(items, "task")
    .filter((x) => !x.completed)
    .slice(0, 4);
  const blocks = itemsOf(items, "block")
    .filter((x) => x.date === today)
    .sort((a, b) => a.time.localeCompare(b.time));
  const upcoming = itemsOf(items, "event")
    .filter((x) => x.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);
  const recent = [...sessions]
    .sort((a, b) => b.ended.localeCompare(a.ended))
    .slice(0, 4);
  const stats = [
    {
      icon: Clock3,
      label: "Today's focus",
      value: formatDuration(todaySeconds),
      note: "of " + target + "m daily goal",
      goal: true,
    },
    {
      icon: CalendarDays,
      label: "This week",
      value: formatDuration(week),
      note: "Focus time since Monday",
    },
    {
      icon: Flame,
      label: "Study streak",
      value: streak(sessions, today) + " days",
      note: "Consecutive study days",
    },
    {
      icon: Layers3,
      label: "Total sessions",
      value: String(sessions.length),
      note: "Across both tracks",
    },
  ];
  return (
    <>
      <PageHeader
        eyebrow={dateHeading()}
        title="Overview"
        description="Your personal study lab, one session at a time."
      >
        <button className="secondary" onClick={() => edit("task")}>
          <Plus size={16} /> New task
        </button>
        <Link className="primary" to="/timer">
          <Play size={15} /> Start focus
        </Link>
      </PageHeader>
      <section className="hero">
        <div className="hero-art" />
        <div className="hero-copy">
          <div className="hero-label">
            <span /> THE FOCUS LAB
          </div>
          <h2>Forge your focus.</h2>
          <p>
            Make time for deep work and watch your
            <br className="desktop" /> understanding take shape.
          </p>
          <Link to="/timer" className="primary">
            <Play size={15} /> Start a session <ArrowRight size={16} />
          </Link>
        </div>
      </section>
      <div className="stat-grid">
        {stats.map(({ icon: Icon, label, value, note, goal }) => (
          <div className="panel stat" key={label}>
            <div className="stat-top">
              <span>
                <Icon size={17} />
              </span>
              {label}
            </div>
            <strong>{value}</strong>
            <small>{note}</small>
            {goal && (
              <div className="progress">
                <i
                  style={{
                    width: Math.min(100, (daily / (target * 60)) * 100) + "%",
                  }}
                />
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel chart-panel">
          <div className="section-head">
            <div>
              <h2>Focus activity</h2>
              <p>Study minutes across the last seven days</p>
            </div>
            <Link
              className="icon-button"
              aria-label="Open analytics"
              to="/analytics"
            >
              <ArrowUpRight size={18} />
            </Link>
          </div>
          <FocusChart sessions={sessions} />
        </section>
        <section className="panel track-panel">
          <div className="section-head">
            <div>
              <h2>Academic tracks</h2>
              <p>Two paths, one workspace</p>
            </div>
            <Layers3 size={18} />
          </div>
          {Object.entries(tracks).map(([id, title]) => {
            const Icon = id === "al-2028" ? BookOpen : Atom;
            return (
              <Link className="track-tile" key={id} to={"/track/" + id}>
                <span
                  className={"track-icon " + (id === "al-2028" ? "" : "violet")}
                >
                  <Icon size={19} />
                </span>
                <span>
                  <strong>{title}</strong>
                  <small>
                    {id === "al-2028" ? "Physical Science" : "Competition prep"}
                  </small>
                </span>
                <span className="track-time">
                  {formatDuration(
                    totalSeconds(sessions.filter((s) => s.track === id)),
                  )}{" "}
                  <ArrowUpRight size={15} />
                </span>
              </Link>
            );
          })}
        </section>
      </div>
      <div className="dashboard-grid">
        <section className="panel inset">
          <div className="section-head">
            <div>
              <h2>Study consistency</h2>
              <p>Focus history over twelve weeks</p>
            </div>
            <Flame size={18} />
          </div>
          <Heatmap sessions={sessions} />
        </section>
        <section className="panel inset">
          <div className="section-head">
            <h2>Today's agenda</h2>
            <Link to="/planner" className="text-link">
              Planner <ArrowRight size={14} />
            </Link>
          </div>
          {blocks.length ? (
            blocks.map((x) => (
              <div className="mini-row" key={x.id}>
                {x.time} · {x.title}
              </div>
            ))
          ) : (
            <Empty
              icon={CalendarDays}
              text="No study blocks scheduled today."
            />
          )}
        </section>
      </div>
      <div className="three-grid">
        {[
          {
            title: "Pending tasks",
            icon: CheckSquare,
            items: tasks.map((x) => x.title),
            to: "/tasks",
          },
          {
            title: "Upcoming events",
            icon: Target,
            items: upcoming.map((x) => x.date + " · " + x.title),
            to: "/events",
          },
          {
            title: "Recent sessions",
            icon: Timer,
            items: recent.map(
              (x) =>
                (itemsOf(items, "subject").find((i) => i.id === x.subject)
                  ?.title ?? tracks[x.track]) +
                " · " +
                formatDuration(x.seconds),
            ),
            to: "/history",
          },
        ].map(({ title, icon, items, to }) => (
          <section className="panel inset" key={title}>
            <div className="section-head">
              <h2>{title}</h2>
              <Link className="icon-button" aria-label={title} to={to}>
                <ArrowUpRight size={16} />
              </Link>
            </div>
            {items.length ? (
              items.map((x, i) => (
                <div className="mini-row" key={i}>
                  {x}
                </div>
              ))
            ) : (
              <Empty icon={icon} text="Nothing here yet." />
            )}
          </section>
        ))}
      </div>
    </>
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
  const { items } = useWorkspace();
  const [days, setDays] = useState(7);
  const [track, setTrack] = useState("");
  const end = dayKey(),
    start = shiftDay(end, 1 - days);
  const sessions = itemsOf(items, "session").filter(
    (x) => !track || x.track === track,
  );
  const rangeSeconds = (list: Item<"session">[]) =>
    Array.from({ length: days }, (_, i) =>
      secondsForDay(list, shiftDay(start, i)),
    ).reduce((a, b) => a + b, 0);
  const focus = rangeSeconds(sessions);
  const within = (date: string) => date >= start && date <= end;
  const attempts = itemsOf(items, "attempt").filter(
    (x) => (!track || x.track === track) && within(x.date),
  );
  const practice = attemptStats(attempts);
  const assessment = itemsOf(items, "assessment").filter(
    (x) => (!track || x.track === track) && within(x.date),
  );
  const planned = itemsOf(items, "block")
    .filter(
      (x) => x.date >= start && x.date <= end && (!track || x.track === track),
    )
    .reduce((a, b) => a + b.minutes * 60, 0);
  return (
    <>
      <PageHeader
        eyebrow="STUDY INSIGHTS"
        title="Analytics"
        description="See how your focus time adds up."
      >
        <select
          aria-label="Track"
          value={track}
          onChange={(e) => setTrack(e.target.value)}
        >
          <option value="">All tracks</option>
          {Object.entries(tracks).map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
        <select
          aria-label="Date range"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
        </select>
      </PageHeader>
      <div className="three-grid">
        {[
          ["Focus time", formatDuration(focus)],
          ["Planned time", formatDuration(planned)],
          ["Study streak", streak(sessions, end) + " days"],
        ].map(([name, value]) => (
          <section key={name} className="panel stat">
            <small>{name}</small>
            <strong>{value}</strong>
          </section>
        ))}
      </div>
      <section className="panel chart-panel">
        <div className="section-head">
          <h2>Daily focus minutes</h2>
        </div>
        <FocusChart sessions={sessions} days={days} />
      </section>
      <div className="dashboard-grid">
        <section className="panel inset">
          <div className="section-head">
            <h2>Time by subject</h2>
          </div>
          {itemsOf(items, "subject")
            .filter((x) => !track || x.track === track)
            .map((s) => (
              <div className="mini-row split" key={s.id}>
                <span>{s.title}</span>
                <strong>
                  {formatDuration(
                    rangeSeconds(sessions.filter((x) => x.subject === s.id)),
                  )}
                </strong>
              </div>
            ))}
        </section>
        <section className="panel inset">
          <h2>Study consistency</h2>
          <Heatmap sessions={sessions} />
        </section>
      </div>
      <div className="dashboard-grid">
        <section className="panel inset">
          <div className="section-head">
            <h2>Assessment scores</h2>
          </div>
          <AssessmentChart assessments={assessment} />
        </section>
        <section className="panel inset">
          <div className="section-head">
            <h2>Problem practice</h2>
          </div>
          {[
            ["Unique problems attempted", practice.attempted],
            ["Unique problems solved", practice.solved],
            ["Successful attempts", practice.successful],
            ["Attempt success rate", practice.rate + "%"],
          ].map(([name, value]) => (
            <div className="mini-row split" key={name}>
              <span>{name}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
