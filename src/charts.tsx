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
    <div className="chart" role="region" aria-label="Daily focus minutes chart">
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
            tick={{ fill: "var(--muted)", fontSize: 11, fontFamily: "var(--mono)" }}
          />
          <YAxis
            domain={[0, Math.max(60, ...data.map((x) => x.minutes))]}
            tickFormatter={(v) => v + "m"}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11, fontFamily: "var(--mono)" }}
          />
          <Tooltip
            cursor={{ fill: "color-mix(in oklab, var(--accent) 10%, transparent)" }}
            contentStyle={{
              background: "var(--panel)",
              color: "var(--text)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              boxShadow:
                "0 4px 0 var(--lip-card), 0 12px 24px -8px var(--shadow-ambient)",
              fontFamily: "var(--sans)",
              fontSize: 13,
            }}
            labelStyle={{
              fontFamily: "var(--mono)",
              fontSize: 11,
              color: "var(--muted)",
              marginBottom: 4,
            }}
            itemStyle={{
              color: "var(--text)",
              fontWeight: 600,
            }}
            formatter={(value) => [`${value} min`, "Focus"]}
          />
          <Bar
            dataKey="minutes"
            name="Focus minutes"
            fill="var(--accent)"
            radius={[6, 6, 0, 0]}
            maxBarSize={32}
            isAnimationActive={false}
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
  if (!data.length)
    return (
      <div className="empty">
        <p>Score trends appear after you record marks.</p>
      </div>
    );
  return (
    <div className="chart" role="region" aria-label="Assessment score trend chart">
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
          <XAxis
            dataKey="date"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11, fontFamily: "var(--mono)" }}
          />
          <YAxis
            domain={[0, 100]}
            tickFormatter={(v) => v + "%"}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11, fontFamily: "var(--mono)" }}
          />
          <Tooltip
            contentStyle={{
              background: "var(--panel)",
              color: "var(--text)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)",
              boxShadow:
                "0 4px 0 var(--lip-card), 0 12px 24px -8px var(--shadow-ambient)",
              fontFamily: "var(--sans)",
              fontSize: 13,
            }}
            labelStyle={{
              fontFamily: "var(--mono)",
              fontSize: 11,
              color: "var(--muted)",
              marginBottom: 4,
            }}
            itemStyle={{
              color: "var(--text)",
              fontWeight: 600,
            }}
            labelFormatter={(label, payload) => {
              const title = payload?.[0]?.payload?.title;
              return title ? `${title} (${label})` : String(label);
            }}
            formatter={(value) => [`${value}%`, "Score"]}
          />
          <Line
            type="monotone"
            dataKey="score"
            name="Score %"
            stroke="var(--accent)"
            strokeWidth={2.5}
            isAnimationActive={false}
            dot={{
              r: 4,
              fill: "var(--panel)",
              stroke: "var(--accent)",
              strokeWidth: 2,
            }}
            activeDot={{
              r: 6,
              fill: "var(--accent)",
              stroke: "var(--panel)",
              strokeWidth: 2,
            }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
