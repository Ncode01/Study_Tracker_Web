import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Printer } from "lucide-react";
import { itemsOf } from "./domain";
import { useToday } from "./study-ui";
import { useWorkspace } from "./workspace";
import { formatDuration } from "./calculations";
import { occurrenceStudyCredits } from "./study-time";
import {
  clearDateSearch,
  dateSearch,
  isNotebookDate,
  notebookDayEvidence,
} from "./notebook-day-detail";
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
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);
  const hasDate = searchParams.has("date");
  const rawDate = searchParams.get("date");
  const selectedDate = isNotebookDate(rawDate) ? rawDate : undefined;
  const [month, setMonth] = useState(
    selectedDate?.slice(0, 7) ?? today.slice(0, 7),
  );
  const [unit, setUnit] = useState(30);
  useEffect(() => {
    if (hasDate && !selectedDate) {
      const search = clearDateSearch(location.search);
      navigate(
        { pathname: location.pathname, search: search ? `?${search}` : "" },
        { replace: true },
      );
    } else if (selectedDate) {
      setMonth(selectedDate.slice(0, 7));
    }
  }, [
    hasDate,
    location.pathname,
    location.search,
    navigate,
    rawDate,
    selectedDate,
  ]);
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
    .filter((a) => a.track === "al-2028" && a.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date));
  const goals = itemsOf(items, "milestone").filter((g) =>
    g.date.startsWith(month),
  );
  const evidence = selectedDate
    ? notebookDayEvidence(items, selectedDate, today)
    : undefined;
  const dateHref = (date: string) => {
    const search = dateSearch(location.search, date);
    return `${location.pathname}${search ? `?${search}` : ""}${location.hash}`;
  };
  const chooseMonth = (value: string) => {
    if (!/^\d{4}-(0[1-9]|1[012])$/.test(value)) return;
    setMonth(value);
    if (selectedDate && selectedDate.slice(0, 7) !== value) {
      const search = clearDateSearch(location.search);
      navigate(
        { pathname: location.pathname, search: search ? `?${search}` : "" },
        { replace: false },
      );
    }
  };
  const stamp = (value: string) =>
    new Date(value).toLocaleString("en-GB", {
      timeZone: "Asia/Colombo",
      dateStyle: "medium",
      timeStyle: "short",
    });
  const className = (value: string) =>
    value === "independent-study"
      ? "Independent study"
      : value === "formal-class"
        ? "Formal instruction"
        : value === "supervised-paper"
          ? "Supervised paper"
          : "Logistics";
  return (
    <div className="notebook">
      <div className="sf-row tools">
        <label>
          Month{" "}
          <input
            type="month"
            value={month}
            onChange={(e) => chooseMonth(e.target.value)}
          />
        </label>
        <div className="switcher" role="group" aria-label="Minutes per square">
          {[15, 30, 60].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={unit === n}
              onClick={() => setUnit(n)}
            >
              {n} min
            </button>
          ))}
        </div>
        <button
          type="button"
          className="secondary"
          onClick={() => window.print()}
        >
          <Printer size={16} aria-hidden="true" />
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
                        : "") +
                    (row.date === selectedDate ? " selected" : "")
                  }
                >
                  <Link
                    className="graphDay"
                    to={dateHref(row.date)}
                    aria-label={`Show recorded evidence for ${stamp(row.date + "T12:00:00Z").replace(/,.*$/, "")}`}
                    aria-current={
                      row.date === selectedDate
                        ? "location"
                        : row.date === today
                          ? "date"
                          : undefined
                    }
                  >
                    {Number(row.date.slice(-2))}
                  </Link>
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
            Independent study only. Saved active intervals are used when
            available; legacy sessions without them are allocated proportionally
            across their recorded start and end. Times display whole minutes, or
            seconds below one minute.
          </small>
          <section className="dayEvidence" aria-live="polite">
            <h2>Daily evidence</h2>
            {evidence ? (
              evidence.future ? (
                <p>No completed evidence shown for this future date.</p>
              ) : (
                <>
                  <p className="dayEvidenceTotals">
                    <b>{evidence.date}</b>
                    <span>
                      Independent study:{" "}
                      {timeText(
                        evidence.row.byClassification["independent-study"],
                      )}
                    </span>
                    <span>
                      Formal instruction:{" "}
                      {timeText(evidence.row.byClassification["formal-class"])}
                    </span>
                    <span>
                      Supervised papers:{" "}
                      {timeText(
                        evidence.row.byClassification["supervised-paper"],
                      )}
                    </span>
                    {groups.map((g) => (
                      <span key={g}>
                        {g === "Maths" ? "Combined Maths" : g}:{" "}
                        {timeText(evidence.row.values[g])}
                      </span>
                    ))}
                  </p>
                  {evidence.sessionCredits.length ? (
                    <div>
                      <h3>Recorded sessions credited to this day</h3>
                      {evidence.sessionCredits.map(
                        ({ session, classification, seconds }) => {
                          const subject = evidence.subjects.find(
                            (item) => item.id === session.subject,
                          );
                          const topicIds = [
                            ...new Set([
                              ...(session.topic ? [session.topic] : []),
                              ...(session.topicIds ?? []),
                            ]),
                          ];
                          const topics = topicIds.flatMap((id) => {
                            const topic = evidence.topics.find(
                              (item) => item.id === id,
                            );
                            return topic ? [topic.title] : [];
                          });
                          return (
                            <article
                              className="dayEvidenceSession"
                              key={session.id}
                            >
                              <div className="sf-row">
                                <b>{className(classification)}</b>
                                <b>{timeText(seconds)} credited</b>
                              </div>
                              <p>
                                {subject?.title ?? session.subject}
                                {topics.length ? ` · ${topics.join(", ")}` : ""}
                              </p>
                              <small>
                                Recorded interval: {stamp(session.started)} –{" "}
                                {stamp(session.ended)}.
                                {session.intervals
                                  ? ` ${session.intervals.length} saved active interval${session.intervals.length === 1 ? "" : "s"}.`
                                  : " Estimated day allocation: no active intervals were saved."}
                              </small>
                            </article>
                          );
                        },
                      )}
                    </div>
                  ) : null}
                  {Object.entries(
                    evidence.occurrenceBalanceByClassification,
                  ).some(([, seconds]) => seconds > 0) ? (
                    <div className="dayEvidenceCredits">
                      <h3>Occurrence balance outside linked session records</h3>
                      {Object.entries(
                        evidence.occurrenceBalanceByClassification,
                      ).map(([classification, seconds]) =>
                        seconds > 0 ? (
                          <p className="sf-row" key={classification}>
                            {className(classification)}{" "}
                            <b>{timeText(seconds)}</b>
                          </p>
                        ) : null,
                      )}
                      <small>
                        These remaining credits are included in the daily total;
                        no individual timed session is inferred.
                      </small>
                    </div>
                  ) : null}
                  <div>
                    <h3>Recorded topic review outcomes</h3>
                    {evidence.topicReviewEvents.length ? (
                      evidence.topicReviewEvents.map((review) => {
                        const topic = evidence.topics.find(
                          (item) =>
                            item.id === review.topic &&
                            item.track === review.track &&
                            item.subject === review.subject,
                        );
                        const linkedSession = review.sessionId
                          ? evidence.sessionRecords.find(
                              (item) =>
                                item.id === review.sessionId &&
                                item.reviewId === review.id,
                            )
                          : undefined;
                        const subject = evidence.subjects.find(
                          (item) =>
                            item.id === review.subject &&
                            item.track === review.track,
                        );
                        return (
                          <p className="sf-row" key={review.id}>
                            <span>
                              {topic ? (
                                <Link
                                  to={`/syllabus/${encodeURIComponent(review.subject)}?topic=${encodeURIComponent(review.topic)}`}
                                >
                                  {topic.title}
                                </Link>
                              ) : (
                                review.topic
                              )}
                              {` · ${review.outcome} · Recorded ${review.date}`}
                              {linkedSession
                                ? ` · Linked session ${stamp(linkedSession.started)}`
                                : ""}
                            </span>
                            <b>{subject?.title ?? review.subject}</b>
                          </p>
                        );
                      })
                    ) : (
                      <p>No topic review outcome recorded on this date.</p>
                    )}
                  </div>
                  <div>
                    <h3>Assessments on this date</h3>
                    {evidence.assessments.length ? (
                      evidence.assessments.map((assessment) => (
                        <p className="sf-row" key={assessment.id}>
                          <span>
                            <Link
                              to={`/progress?tab=assessments#assessment-${assessment.id}`}
                            >
                              {assessment.title}
                            </Link>
                            {assessment.score === undefined ||
                            assessment.maximum === undefined
                              ? " · Marks pending"
                              : ` · ${assessment.score}/${assessment.maximum}`}
                          </span>
                          <b>{assessment.date}</b>
                        </p>
                      ))
                    ) : (
                      <p>No assessment recorded for this date.</p>
                    )}
                  </div>
                </>
              )
            ) : (
              <p>
                Select a calendar day to inspect its recorded totals and related
                dated evidence.
              </p>
            )}
            {evidence ? (
              <Link
                className="secondary dayPlannerLink"
                to={`/planner?date=${evidence.date}`}
              >
                Open this date in Planner
              </Link>
            ) : null}
            <details className="tools dailyBreakdown">
              <summary>Daily breakdown</summary>
              {data.rows.map((row) => (
                <p key={row.date}>{describe(row)}</p>
              ))}
            </details>
          </section>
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
                  <b>{a.title}</b> ·{" "}
                  {a.score === undefined || a.maximum === undefined
                    ? "Marks pending"
                    : a.score +
                      "/" +
                      a.maximum +
                      " (" +
                      Math.round((100 * a.score) / a.maximum) +
                      "%)"}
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
