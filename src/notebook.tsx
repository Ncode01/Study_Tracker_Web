import { useState } from "react";
import { Link } from "react-router-dom";
import { Printer } from "lucide-react";
import { itemsOf } from "./domain";
import { useToday } from "./study-ui";
import { useWorkspace } from "./workspace";
import { formatDuration } from "./calculations";
import { occurrenceStudyCredits } from "./study-time";
import {
  groups,
  monthStudyData,
  squareSegments,
  subjectGroup,
  type dayStudy,
} from "./notebook-data";
import { palette } from "./pilot";
export const timeText = (n: number) =>
  formatDuration(Math.round(n)).replace("h 0m", "h");
type Day = ReturnType<typeof dayStudy>;
function describe(row: Day) {
  return (
    row.date +
    " · " +
    timeText(row.total) +
    " · " +
    groups.map((g) => g + " " + timeText(row.values[g])).join(", ")
  );
}
export function Squares({
  row,
  unit,
  count,
}: {
  row: Day;
  unit: number;
  count: number;
}) {
  return (
    <div
      className="squares"
      role="img"
      title={describe(row)}
      aria-label={describe(row)}
      style={{ "--cell": 100 / count + "%" } as React.CSSProperties}
    >
      {squareSegments(row.values, unit).map(({ group, squares }) => (
        <i
          key={group}
          style={{
            background: palette[group],
            width: (100 * squares) / count + "%",
          }}
        />
      ))}
    </div>
  );
}
export function Legend({ unit }: { unit: number }) {
  return (
    <div className="legend">
      {groups.map((g) => (
        <span key={g}>
          <i style={{ background: palette[g] }} />
          {g === "Maths" ? "Combined Maths" : g}
        </span>
      ))}
      <span>{unit} min per square</span>
    </div>
  );
}
export function Notebook() {
  const { items: recorded, prefs, allRecords } = useWorkspace();
  const items = [
    ...recorded.filter((i) => i.kind !== "session"),
    ...itemsOf(allRecords, "session"),
  ];
  const today = useToday();
  const [month, setMonth] = useState(today.slice(0, 7)),
    [unit, setUnit] = useState(30);
  const data = monthStudyData(
    itemsOf(items, "session"),
    month,
    {},
    occurrenceStudyCredits(items),
  );
  const count = Math.max(
    1,
    Math.ceil(Math.max(data.max / 60, prefs.dailyTargetMinutes) / unit),
  );
  const title = new Date(month + "-01").toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const marks = itemsOf(items, "assessment")
    .filter((a) => a.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date));
  const goals = itemsOf(items, "milestone").filter((g) =>
    g.date.startsWith(month),
  );
  return (
    <div className="notebook">
      <div className="sf-row tools">
        <label>
          Month{" "}
          <input
            type="month"
            value={month}
            onChange={(e) => {
              if (/^\d{4}-(0[1-9]|1[012])$/.test(e.target.value))
                setMonth(e.target.value);
            }}
          />
        </label>
        <div className="switcher">
          {[15, 30, 60].map((n) => (
            <button
              key={n}
              aria-pressed={unit === n}
              onClick={() => setUnit(n)}
            >
              {n} min
            </button>
          ))}
        </div>
        <button className="secondary" onClick={() => window.print()}>
          <Printer size={16} />
          Print month
        </button>
      </div>
      <div className="ledger">
        <section>
          <h2 className="monthTitle">{title}</h2>
          <div
            className="graphScroll"
            tabIndex={0}
            aria-label="Monthly study time"
          >
            <div style={{ minWidth: Math.max(360, count * 14) }}>
              <div className="scale">
                {Array.from({ length: count + 1 }, (_, i) =>
                  (i * unit) % 120 === 0 ? (
                    <span key={i} style={{ left: (i / count) * 100 + "%" }}>
                      {(i * unit) / 60}h
                    </span>
                  ) : null,
                )}
              </div>
              {data.rows.map((row) => (
                <div
                  key={row.date}
                  className={
                    "graphRow" +
                    (row.date > today
                      ? " future"
                      : row.date === today
                        ? " current"
                        : "")
                  }
                >
                  <span aria-current={row.date === today ? "date" : undefined}>
                    {Number(row.date.slice(-2))}
                  </span>
                  <Squares row={row} count={count} unit={unit} />
                </div>
              ))}
            </div>
          </div>
          <Legend unit={unit} />
          <small>
            Today is outlined. Shaded dates are ahead. Scroll sideways for
            longer days.{" "}
          </small>
          <small>
            Independent study only. Focus sessions crossing Colombo midnight are
            split proportionally. Times display whole minutes, or seconds below
            one minute.
          </small>
          <details className="tools">
            <summary>Daily breakdown</summary>
            {data.rows.map((r) => (
              <p key={r.date}>{describe(r)}</p>
            ))}
          </details>
        </section>
        <aside>
          <h2>Monthly summary</h2>
          {[
            [
              "Independent study",
              timeText(data.classificationTotals["independent-study"]),
            ],
            ["Recorded study total", timeText(data.recordedStudyTotal)],
            [
              "Formal instruction recorded",
              timeText(data.classificationTotals["formal-class"]),
            ],
            [
              "Supervised papers recorded",
              timeText(data.classificationTotals["supervised-paper"]),
            ],
            ["Independent study days", data.days + " / " + data.rows.length],
            ["Independent study per studied day", timeText(data.average)],
          ].map(([k, v]) => (
            <p className="sf-row" key={k}>
              {k}
              <b>{v}</b>
            </p>
          ))}
          <h2>Subject totals · independent study</h2>
          {groups.map((g) => (
            <p className="sf-row" key={g}>
              <span>
                <i style={{ background: palette[g] }} />
                {g === "Maths" ? "Combined Maths" : g}
              </span>
              <b>{timeText(data.totals[g])}</b>
            </p>
          ))}
          <div className="tools">
            <h2>Assessment history</h2>
            {marks.length ? (
              marks.slice(0, 4).map((a) => (
                <p key={a.id}>
                  <b>{a.title}</b> · {a.score === undefined || a.maximum === undefined
                    ? "Marks pending" : a.score + "/" + a.maximum + " (" + Math.round(100 * a.score / a.maximum) + "%)"}
                  <br />
                  {a.date} ·{" "}
                  {itemsOf(items, "subject").find((s) => s.id === a.subject)
                    ?.title ?? subjectGroup(a.subject)}{" "}
                  · {a.source ?? "Source unknown"}
                </p>
              ))
            ) : (
              <p>No assessments this month.</p>
            )}
            <Link to="/progress?tab=assessments">All assessments</Link>
            <h2>Milestones</h2>
            {goals.map((g) => (
              <p key={g.id}>
                {g.title} · {g.completed ? "Complete" : g.date}
              </p>
            ))}
            <Link to="/planner?view=goals">View milestones</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
