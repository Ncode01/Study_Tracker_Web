import { useId, useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TodayPaceResult } from "./journal-analytics";

type SeriesKey = "actual" | "best" | "avg" | "projected" | "needed";

type SeriesMeta = {
  key: SeriesKey;
  label: string;
  color: string;
  strokeWidth: number;
  dash?: string;
  description: string;
};

const formatHoursFriendly = (hours: number) => {
  const totalMins = Math.round(hours * 60);
  if (totalMins <= 0) return "0m";
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
};

const formatShortDay = (isoDate: string) => {
  const parsed = Date.parse(`${isoDate}T12:00:00+05:30`);
  if (!Number.isFinite(parsed)) return isoDate;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Colombo",
  }).format(parsed);
};

function LineSwatch({ color, dash }: { color: string; dash?: string }) {
  return (
    <svg width="20" height="8" viewBox="0 0 20 8" aria-hidden="true">
      <line
        x1="1"
        y1="4"
        x2="19"
        y2="4"
        stroke={color}
        strokeWidth={dash ? 2.2 : 2.8}
        strokeLinecap="round"
        strokeDasharray={dash}
      />
    </svg>
  );
}

export function TodayPaceChart({
  pace,
  hasLiveTimer,
}: {
  pace: TodayPaceResult;
  hasLiveTimer: boolean;
}) {
  const gradientId = useId().replace(/:/g, "");
  const [hidden, setHidden] = useState<Set<SeriesKey>>(() => new Set());

  const toggle = (key: SeriesKey) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const seriesList = useMemo<SeriesMeta[]>(() => {
    const items: SeriesMeta[] = [
      {
        key: "actual",
        label: "Actual",
        color: "var(--accent)",
        strokeWidth: 3,
        description: "Recorded independent study so far",
      },
    ];
    if (pace.bestDayHours !== null && pace.bestDayHours > 0) {
      items.push({
        key: "best",
        label: `Best ${pace.bestDayHours.toFixed(1)}h`,
        color: "#d97706",
        strokeWidth: 2,
        dash: "6 4",
        description: pace.bestDayDate
          ? `Peak day (${formatShortDay(pace.bestDayDate)})`
          : "All-time best day",
      });
    }
    if (pace.avgDayHours !== null && pace.avgDayHours > 0) {
      items.push({
        key: "avg",
        label: `Avg ${pace.avgDayHours.toFixed(1)}h`,
        color: "#0ea5e9",
        strokeWidth: 2,
        dash: "2 4",
        description: `Average across ${pace.activeDayCount} completed active day${pace.activeDayCount === 1 ? "" : "s"}`,
      });
    }
    if (pace.isToday && pace.projectedEndHours !== null) {
      items.push({
        key: "projected",
        label: "Current pace",
        color: "#7c3aed",
        strokeWidth: 2.5,
        dash: "2 4",
        description: "Where your current rate finishes",
      });
    }
    if (pace.targetHours > 0) {
      items.push({
        key: "needed",
        label: "Needed pace",
        color: "var(--nb-green)",
        strokeWidth: 2.3,
        dash: "7 4",
        description: "Linear pace to hit your daily goal",
      });
    }
    return items;
  }, [pace]);

  const seriesMap = useMemo(
    () => new Map(seriesList.map((s) => [s.key, s])),
    [seriesList],
  );

  const yMax = useMemo(() => {
    let peak = pace.targetHours;
    if (!hidden.has("actual")) peak = Math.max(peak, pace.actualSoFarHours);
    if (!hidden.has("best") && pace.bestDayHours)
      peak = Math.max(peak, pace.bestDayHours);
    if (!hidden.has("avg") && pace.avgDayHours)
      peak = Math.max(peak, pace.avgDayHours);
    if (!hidden.has("projected") && pace.projectedEndHours)
      peak = Math.max(peak, pace.projectedEndHours);
    for (const p of pace.points) {
      if (!hidden.has("actual") && p.actual !== null)
        peak = Math.max(peak, p.actual);
      if (!hidden.has("best") && p.best !== null) peak = Math.max(peak, p.best);
      if (!hidden.has("avg") && p.avg !== null) peak = Math.max(peak, p.avg);
      if (!hidden.has("projected") && p.projected !== null)
        peak = Math.max(peak, p.projected);
      if (!hidden.has("needed") && p.needed !== null)
        peak = Math.max(peak, p.needed);
    }
    if (peak <= 0) return 2;
    return Math.ceil((peak * 1.15) * 2) / 2;
  }, [pace, hidden]);

  const tone =
    pace.statusLabel === "Target hit" || pace.statusLabel === "On pace"
      ? "good"
      : pace.statusLabel === "Behind pace" || pace.statusLabel === "Window ended"
        ? "warn"
        : "neutral";

  const goalPct =
    pace.targetHours > 0
      ? Math.min(100, Math.round((pace.actualSoFarHours / pace.targetHours) * 100))
      : null;

  const title = pace.isToday
    ? "Today's pace & projection"
    : `${formatShortDay(pace.day)} pace`;
  const subtitle = hasLiveTimer
    ? "Live timer included · updates automatically every minute"
    : "Cumulative independent study vs hour-fitted Best & Average day";

  const headingId = useId();

  return (
    <section className="nb-panel nb-wide nb-pace-card" aria-labelledby={headingId}>
      <div className="nb-pace-header">
        <div>
          <h2 id={headingId}>{title}</h2>
          <p className="nb-note">{subtitle}</p>
        </div>
        <div className="nb-pace-badges">
          {pace.isToday && (
            <span className="nb-live-chip" data-studying={hasLiveTimer || undefined}>
              <i className="nb-live-dot" aria-hidden="true" />
              {hasLiveTimer ? "STUDYING" : "LIVE"}
            </span>
          )}
          <span className="nb-status-pill" data-tone={tone}>
            {pace.statusLabel}
          </span>
        </div>
      </div>

      <div className="nb-pace-kpis">
        <div className="nb-pace-kpi">
          <span>So far</span>
          <strong>{formatHoursFriendly(pace.actualSoFarHours)}</strong>
          {goalPct !== null ? (
            <>
              <div className="nb-pace-progress" aria-hidden="true">
                <i style={{ width: `${goalPct}%` }} data-tone={tone} />
              </div>
              <small>
                {goalPct}% of {formatHoursFriendly(pace.targetHours)} goal
              </small>
            </>
          ) : (
            <small>{pace.actualSoFarHours.toFixed(2)}h logged</small>
          )}
        </div>

        <div className="nb-pace-kpi">
          <span>{pace.isToday ? "Projected finish" : "Daily target"}</span>
          <strong>
            {pace.isToday
              ? pace.projectedEndHours !== null
                ? formatHoursFriendly(pace.projectedEndHours)
                : "—"
              : pace.targetHours > 0
                ? formatHoursFriendly(pace.targetHours)
                : "—"}
          </strong>
          <small>
            {pace.isToday
              ? pace.currentPaceMinPerHr !== null
                ? `${Math.round(pace.currentPaceMinPerHr)}m/h current rate`
                : "Keep studying to project"
              : pace.targetHours > 0
                ? pace.actualSoFarHours >= pace.targetHours
                  ? "Goal achieved"
                  : `${formatHoursFriendly(pace.targetHours - pace.actualSoFarHours)} short`
                : "No goal set"}
          </small>
        </div>

        <div className="nb-pace-kpi">
          <span>Needed pace</span>
          <strong>
            {pace.neededPaceMinPerHr !== null
              ? `${Math.round(pace.neededPaceMinPerHr)}m/h`
              : pace.targetHours > 0 && pace.actualSoFarHours >= pace.targetHours
                ? "Done"
                : "—"}
          </strong>
          <small>
            {pace.targetHours > 0
              ? pace.actualSoFarHours >= pace.targetHours
                ? "Target reached"
                : `${formatHoursFriendly(Math.max(0, pace.targetHours - pace.actualSoFarHours))} remaining`
              : "Set daily target in Settings"}
          </small>
        </div>

        <div className="nb-pace-kpi">
          <span>
            {pace.bestDayDate
              ? `Best (${formatShortDay(pace.bestDayDate)})`
              : "Best day"}
          </span>
          <strong>
            {pace.bestDayHours !== null
              ? formatHoursFriendly(pace.bestDayHours)
              : "—"}
          </strong>
          <small>
            {pace.avgDayHours !== null
              ? `Avg ${formatHoursFriendly(pace.avgDayHours)} (${pace.activeDayCount}d)`
              : "No completed days yet"}
          </small>
        </div>
      </div>

      <div className="nb-pace-chart-wrap">
        <ResponsiveContainer width="100%" height={240}>
          <ComposedChart
            data={pace.points}
            margin={{ top: 18, right: 20, left: -10, bottom: 6 }}
          >
            <defs>
              <linearGradient id={`paceFill-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.26} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} />
              </linearGradient>
            </defs>

            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="3 4"
              strokeOpacity={0.85}
            />

            <XAxis
              dataKey="label"
              tick={{ fill: "var(--muted)", fontSize: 11, fontFamily: "var(--mono)" }}
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              minTickGap={26}
            />
            <YAxis
              domain={[0, yMax]}
              tick={{ fill: "var(--muted)", fontSize: 11, fontFamily: "var(--mono)" }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v: number) => `${v % 1 === 0 ? v : v.toFixed(1)}h`}
              width={48}
            />

            {pace.targetHours > 0 && (
              <ReferenceLine
                y={pace.targetHours}
                stroke="var(--nb-green)"
                strokeDasharray="6 4"
                strokeWidth={1.5}
                strokeOpacity={0.85}
                label={{
                  value: `Goal ${formatHoursFriendly(pace.targetHours)}`,
                  position: "insideTopRight",
                  fill: "var(--nb-green)",
                  fontSize: 11,
                  fontWeight: 700,
                  fontFamily: "var(--mono)",
                }}
              />
            )}

            {pace.isToday && pace.nowLabel && (
              <ReferenceLine
                x={pace.nowLabel}
                stroke="var(--muted)"
                strokeDasharray="3 3"
                strokeWidth={1.4}
                label={{
                  value: "Now",
                  position: "top",
                  fill: "var(--text)",
                  fontSize: 11,
                  fontWeight: 700,
                  fontFamily: "var(--mono)",
                }}
              />
            )}

            <Tooltip
              cursor={{
                stroke: "var(--muted)",
                strokeWidth: 1,
                strokeDasharray: "3 3",
              }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const seen = new Set<string>();
                const rows = payload.filter((entry) => {
                  const k = String(entry.dataKey ?? "");
                  if (seen.has(k) || entry.value == null) return false;
                  seen.add(k);
                  return true;
                });
                if (!rows.length) return null;
                return (
                  <div className="nb-pace-tooltip">
                    <div className="nb-pace-tooltip-time">{label} Colombo</div>
                    {rows.map((entry) => {
                      const k = String(entry.dataKey) as SeriesKey;
                      const meta = seriesMap.get(k);
                      const val = Number(entry.value);
                      return (
                        <div key={k} className="nb-pace-tooltip-row">
                          <LineSwatch
                            color={meta?.color ?? String(entry.color ?? "var(--text)")}
                            dash={meta?.dash}
                          />
                          <span className="nb-pace-tooltip-name">
                            {meta?.label ?? entry.name}
                          </span>
                          <strong>
                            {formatHoursFriendly(val)}{" "}
                            <small>({val.toFixed(2)}h)</small>
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                );
              }}
            />

            {!hidden.has("best") && seriesMap.has("best") && (
              <Line
                type="monotone"
                dataKey="best"
                name="Best"
                stroke="#d97706"
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0, fill: "#d97706" }}
                isAnimationActive={false}
                connectNulls
              />
            )}

            {!hidden.has("avg") && seriesMap.has("avg") && (
              <Line
                type="monotone"
                dataKey="avg"
                name="Average"
                stroke="#0ea5e9"
                strokeWidth={2}
                strokeDasharray="2 4"
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0, fill: "#0ea5e9" }}
                isAnimationActive={false}
                connectNulls
              />
            )}

            {!hidden.has("needed") && seriesMap.has("needed") && (
              <Line
                type="linear"
                dataKey="needed"
                name="Needed pace"
                stroke="var(--nb-green)"
                strokeWidth={2.3}
                strokeDasharray="7 4"
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0, fill: "var(--nb-green)" }}
                isAnimationActive={false}
                connectNulls
              />
            )}

            {!hidden.has("projected") && seriesMap.has("projected") && (
              <Line
                type="linear"
                dataKey="projected"
                name="Current pace"
                stroke="#7c3aed"
                strokeWidth={2.5}
                strokeDasharray="2 4"
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0, fill: "#7c3aed" }}
                isAnimationActive={false}
                connectNulls
              />
            )}

            {!hidden.has("actual") && (
              <Area
                type="monotone"
                dataKey="actual"
                name="Actual"
                stroke="var(--accent)"
                strokeWidth={3}
                fill={`url(#paceFill-${gradientId})`}
                dot={false}
                activeDot={{
                  r: 5,
                  stroke: "var(--panel)",
                  strokeWidth: 2,
                  fill: "var(--accent)",
                }}
                isAnimationActive={false}
                connectNulls
              />
            )}

            {!hidden.has("actual") && pace.isToday && pace.nowLabel && (
              <ReferenceDot
                x={pace.nowLabel}
                y={pace.actualSoFarHours}
                r={5.5}
                fill="var(--accent)"
                stroke="var(--panel)"
                strokeWidth={2.5}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="nb-pace-legend" role="group" aria-label="Toggle pace chart lines">
        {seriesList.map((s) => {
          const isHidden = hidden.has(s.key);
          return (
            <button
              key={s.key}
              type="button"
              className="nb-pace-pill"
              aria-pressed={!isHidden}
              title={s.description}
              onClick={() => toggle(s.key)}
            >
              <LineSwatch color={isHidden ? "var(--muted)" : s.color} dash={s.dash} />
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>

      {pace.isToday && pace.actualSoFarHours <= 0 && !hasLiveTimer && (
        <p className="nb-pace-hint">
          Start a Focus session to watch your actual curve climb against your goal, Best day, and Average day.
        </p>
      )}

      <details className="nb-pace-details">
        <summary>Exact values by time</summary>
        <div className="nb-table-scroll">
          <table className="nb-table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                {seriesList.map((s) => (
                  <th scope="col" key={s.key}>
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pace.points.map((p) => (
                <tr key={p.minute}>
                  <td className="mono">{p.label}</td>
                  {seriesList.map((s) => {
                    const val = p[s.key];
                    return (
                      <td key={s.key} className="mono">
                        {typeof val === "number" ? `${val.toFixed(2)}h` : "—"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
