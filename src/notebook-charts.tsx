import { useId, useState, type ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  ReferenceLine,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  Area,
  AreaChart,
} from "recharts";
import { rounded } from "./notebook-analytics";

export const ink = {
  green: "var(--nb-green)",
  purple: "var(--nb-purple)",
  blue: "var(--nb-blue)",
  amber: "var(--nb-amber)",
  red: "var(--nb-red)",
  muted: "var(--muted)",
};

type Point = Record<string, string | number | null>;
export type Series = {
  key: string;
  name: string;
  color: string;
  connect?: boolean;
};

export function Panel({
  title,
  note,
  wide,
  children,
}: {
  title: string;
  note?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      className={`nb-panel${wide ? " nb-wide" : ""}`}
      aria-labelledby={id}
    >
      <h2 id={id}>{title}</h2>
      {note && <p className="nb-note">{note}</p>}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="nb-empty">{children}</div>;
}

export function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: ReactNode;
  detail: string;
}) {
  return (
    <div className="nb-stat">
      <span>{label}</span>
      <strong className="mono">{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

export function Chart({
  data,
  series,
  unit,
  mode = "bar",
  category = "date",
  maximum,
  deadline,
  reference,
  empty = "No evidence in this range.",
  horizontal = false,
  details = [],
  onSelect,
}: {
  data: Point[];
  series: Series[];
  unit: string;
  mode?: "bar" | "line" | "stack" | "scatter" | "area";
  details?: Series[];
  onSelect?: (key: string) => void;
  category?: string;
  maximum?: number;
  deadline?: string;
  reference?: number;
  empty?: string;
  horizontal?: boolean;
}) {
  const [hidden, setHidden] = useState<string[]>([]);
  const visible = series.filter(({ key }) => !hidden.includes(key));
  const hasData = data.some((point) =>
    series.some(({ key }) => typeof point[key] === "number"),
  );
  if (!hasData) return <Empty>{empty}</Empty>;
  const chronological =
    mode === "line" &&
    category === "date" &&
    data.every(
      (row) =>
        typeof row.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.date),
    );
  const timestamp = (date: string) => Date.parse(date + "T00:00:00Z");
  const dateLabel = new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const plotted = chronological
    ? data.map((row) => ({ ...row, chartTime: timestamp(String(row.date)) }))
    : data;
  const axis = { fill: "var(--muted)", fontSize: 11, fontFamily: "var(--mono)" };
  const grid = (
    <CartesianGrid
      stroke="var(--border)"
      strokeDasharray="3 4"
      vertical={horizontal}
      horizontal={!horizontal}
    />
  );
  const tooltip = (
    <Tooltip
      formatter={(value, name) => [
        typeof value === "number" ? rounded(value) : value,
        name,
      ]}
      cursor={{ fill: "var(--soft)", fillOpacity: 0.35 }}
      labelFormatter={(value) =>
        chronological && typeof value === "number"
          ? dateLabel.format(value)
          : value
      }
      contentStyle={{
        background: "var(--panel)",
        color: "var(--text)",
        borderColor: "var(--border)",
        borderRadius: "var(--radius-md, 12px)",
        fontFamily: "var(--sans)",
        fontSize: "0.82rem",
        boxShadow:
          "0 4px 0 var(--lip-card, transparent), 0 10px 24px -6px var(--shadow-ambient, rgba(0, 0, 0, 0.16))",
      }}
      labelStyle={{ color: "var(--text)" }}
      itemStyle={{ color: "var(--text)" }}
    />
  );
  const xAxis = chronological ? (
    <XAxis
      dataKey="chartTime"
      type="number"
      scale="time"
      domain={["dataMin", "dataMax"]}
      tickFormatter={(value: number) => dateLabel.format(value)}
      tick={axis}
      tickLine={false}
      minTickGap={16}
    />
  ) : (
    <XAxis dataKey={category} tick={axis} tickLine={false} minTickGap={16} />
  );
  const yAxis = (
    <YAxis
      domain={maximum === undefined ? [0, "auto"] : [0, maximum]}
      tick={axis}
      width={37}
      tickLine={false}
    />
  );
  const diverging = data.some((point) =>
    series.some(({ key }) => Number(point[key]) < 0),
  );
  const range = diverging
    ? (["auto", "auto"] as const)
    : ([0, maximum ?? "auto"] as const);
  const columns = [...series, ...details];
  const marks = visible.map(({ key, name, color, connect }) =>
    mode === "line" ? (
      <Line
        key={key}
        type="linear"
        dataKey={key}
        name={name}
        stroke={color}
        strokeWidth={2.5}
        dot={data.length < 32}
        isAnimationActive={false}
        connectNulls={Boolean(connect)}
        strokeDasharray={
          ["target", "scenario"].includes(key) ? "5 4" : undefined
        }
      />
    ) : mode === "area" ? (
      <Area
        key={key}
        type="linear"
        dataKey={key}
        name={name}
        stroke={color}
        fill={color}
        fillOpacity={0.38}
        stackId="debt"
        isAnimationActive={false}
        connectNulls={false}
      />
    ) : (
      <Bar
        key={key}
        dataKey={key}
        name={name}
        fill={color}
        radius={[3, 3, 0, 0]}
        cursor={onSelect ? "pointer" : undefined}
        onClick={
          onSelect
            ? (point) => onSelect(String(point.payload[category]))
            : undefined
        }
        stackId={mode === "stack" ? "stack" : undefined}
        maxBarSize={28}
        isAnimationActive={false}
      />
    ),
  );
  const margin = { top: 8, right: 12, left: 1, bottom: 4 };
  return (
    <>
      <p className="nb-unit">{unit}</p>
      <div
        className="nb-chart"
        style={
          horizontal
            ? {
                height: Math.max(
                  124,
                  data.length * (visible.length >= 3 ? 61 : 49),
                ),
              }
            : undefined
        }
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          {mode === "scatter" ? (
            <ScatterChart margin={{ ...margin, bottom: 27 }}>
              {grid}
              {tooltip}
              <XAxis
                type="number"
                dataKey="hours"
                name="Independent hours"
                tick={axis}
                tickLine={false}
                label={{
                  value: "Independent hours",
                  position: "bottom",
                  fill: "var(--muted)",
                  fontSize: 11,
                  fontFamily: "var(--mono)",
                }}
              />
              <YAxis
                dataKey="matched"
                type="number"
                name="Linked periods"
                tick={axis}
                tickLine={false}
                width={37}
              />
              <Scatter
                data={data}
                fill={ink.purple}
                isAnimationActive={false}
              />
            </ScatterChart>
          ) : mode === "line" ? (
            <LineChart data={plotted} margin={margin}>
              {grid}
              {tooltip}
              {xAxis}
              {diverging ? (
                <YAxis domain={range} tick={axis} width={37} />
              ) : (
                yAxis
              )}
              {marks}
              {deadline && (
                <ReferenceLine
                  x={chronological ? timestamp(deadline) : deadline}
                  stroke={ink.red}
                  strokeDasharray="3 3"
                />
              )}
              {reference !== undefined && (
                <ReferenceLine
                  y={reference}
                  stroke={ink.muted}
                  strokeDasharray="5 4"
                />
              )}
            </LineChart>
          ) : mode === "area" ? (
            <AreaChart data={data} margin={margin}>
              {grid}
              {tooltip}
              {xAxis}
              {yAxis}
              {marks}
            </AreaChart>
          ) : (
            <BarChart
              data={data}
              margin={margin}
              layout={horizontal ? "vertical" : "horizontal"}
              stackOffset="sign"
            >
              {grid}
              {tooltip}
              {horizontal ? (
                <XAxis type="number" domain={range} tick={axis} />
              ) : (
                xAxis
              )}
              {horizontal ? (
                <YAxis
                  type="category"
                  dataKey={category}
                  tick={axis}
                  width={94}
                />
              ) : (
                <YAxis domain={range} tick={axis} width={37} />
              )}
              {diverging && <ReferenceLine y={0} stroke={ink.muted} />}
              {reference !== undefined && (
                <ReferenceLine
                  {...(horizontal ? { x: reference } : { y: reference })}
                  stroke={ink.muted}
                  strokeDasharray="5 4"
                />
              )}
              {marks}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      {mode !== "scatter" && (
        <div className="nb-legend" role="group" aria-label="Chart series">
          {series.map(({ key, name, color }) => (
            <button
              key={key}
              type="button"
              aria-pressed={!hidden.includes(key)}
              onClick={() =>
                setHidden((current) =>
                  current.includes(key)
                    ? current.filter((item) => item !== key)
                    : [...current, key],
                )
              }
            >
              <span style={{ background: color }} aria-hidden="true" />
              {name}
            </button>
          ))}
        </div>
      )}
      <details className="nb-details">
        <summary>Chart data</summary>
        <div className="nb-table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Period or group</th>
                {columns.map(({ key, name }) => (
                  <th scope="col" key={key}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((point, i) => (
                <tr key={i}>
                  <th scope="row">
                    {onSelect ? (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => onSelect(String(point[category]))}
                      >
                        {point[category]}
                      </button>
                    ) : (
                      point[category]
                    )}
                  </th>
                  {columns.map(({ key }) => (
                    <td key={key} className="mono">
                      {typeof point[key] === "number"
                        ? rounded(point[key])
                        : "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
