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
import { dayKey, shiftDay, secondsForDay, percentage } from "./calculations";
import type { Item } from "./domain";
export function FocusChart({
  sessions,
  end = dayKey(),
  days = 7,
  recordedSeconds,
}: {
  sessions: Item<"session">[];
  end?: string;
  days?: number;
  recordedSeconds?: Readonly<Record<string, number>>;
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
      minutes:
        Math.round(
          (recordedSeconds?.[date] ?? secondsForDay(sessions, date)) / 6,
        ) / 10,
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
export function AssessmentChart({
  assessments,
}: {
  assessments: Item<"assessment">[];
}) {
  const data = assessments.filter((item) => item.score !== undefined && item.maximum !== undefined)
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
