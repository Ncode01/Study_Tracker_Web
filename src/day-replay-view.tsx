import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ACTIVITY_TYPE_LABELS } from "./domain";
import type { Item } from "./domain";
import { dayKey, shiftDay, formatDuration } from "./calculations";
import { deriveDayReplay } from "./day-replay";

const duration = (seconds: number) => formatDuration(Math.round(seconds));
const query = (date: string) => `/progress?date=${date}`;
export function DayReplayView({
  records,
  date,
}: {
  records: Item[];
  date: string;
}) {
  const today = dayKey();
  const replay = useMemo(() => deriveDayReplay(records, date), [records, date]);
  const [compareDate, setCompareDate] = useState("");
  const [copied, setCopied] = useState(false);
  const comparison =
    compareDate && compareDate !== date
      ? deriveDayReplay(records, compareDate)
      : undefined;
  const topicTitle = (id: string) =>
    records.find((x): x is Item<"topic"> => x.kind === "topic" && x.id === id)
      ?.title ?? "Archived or unavailable topic";
  const debrief = [
    `Day Replay · ${date}`,
    `Measured study: ${duration(replay.measuredSeconds)}. Independent study: ${duration(replay.independentSeconds)}.`,
    `Subjects: ${
      Object.entries(replay.groups)
        .filter(([, seconds]) => seconds > 0)
        .map(
          ([name, seconds]) =>
            `${name === "Maths" ? "Combined Mathematics" : name} ${duration(seconds)}`,
        )
        .join(", ") || "none recorded"
    }.`,
    `Recorded review outcomes: ${replay.reviews.map((x) => `${x.outcome} (${topicTitle(x.topic)})`).join(", ") || "none"}.`,
    `Assessments: ${replay.assessments.map((x) => `${x.title} ${x.score}/${x.maximum}`).join(", ") || "none"}. Retests: ${replay.retests.map((x) => `${x.outcome} (${x.mistake})`).join(", ") || "none"}.`,
    `Currently outstanding linked work: ${
      [
        ...replay.plan.filter((x) => !x.completed).map((x) => x.item),
        ...replay.unscheduledTasks.filter((x) => !x.completed),
      ]
        .map((item) => ("title" in item ? item.title : "Planned item"))
        .join(", ") || "none identified"
    }.`,
  ].join("\n");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(debrief);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <section className="dayReplay" aria-labelledby="day-replay-title">
      <header className="sf-row">
        <div>
          <Link to={`/progress?month=${date.slice(0, 7)}`}>
            ← Monthly overview
          </Link>
          <h2 id="day-replay-title">Day Replay · {date}</h2>
        </div>
        <nav aria-label="Day navigation" className="sf-row">
          <Link className="secondary" to={query(shiftDay(date, -1))}>
            Previous day
          </Link>
          <label>
            Select date{" "}
            <input
              aria-label="Select replay date"
              type="date"
              value={date}
              max={today}
              onChange={(e) =>
                e.target.value && (window.location.href = query(e.target.value))
              }
            />
          </label>
          <Link
            aria-disabled={date >= today}
            className="secondary"
            to={query(shiftDay(date, 1))}
            onClick={(e) => date >= today && e.preventDefault()}
          >
            Next day
          </Link>
          <Link className="secondary" to={query(today)}>
            Today
          </Link>
        </nav>
      </header>
      {!replay.hasEvidence ? (
        <p role="status">No recorded evidence for this date.</p>
      ) : (
        <>
          <p>
            <b>Measured study:</b> {duration(replay.measuredSeconds)} ·{" "}
            <b>Independent study:</b> {duration(replay.independentSeconds)} ·{" "}
            <b>Combined Mathematics:</b>{" "}
            {duration(replay.combinedMathematicsSeconds)}
          </p>
          <p>
            <b>Known attendance:</b> School {replay.attendance.schoolMinutes}{" "}
            min · Class {replay.attendance.classMinutes} min ·{" "}
            {replay.attendance.unknownRecords} attendance records with unknown
            duration. Attendance is separate from measured study.
          </p>
          <h3>Subjects</h3>
          <ul>
            {Object.entries(replay.groups)
              .filter(([, seconds]) => seconds > 0)
              .map(([group, seconds]) => (
                <li key={group}>
                  {group === "Maths" ? "Combined Mathematics" : group}:{" "}
                  {duration(seconds)}
                </li>
              ))}
          </ul>
          <h3>Activity types</h3>
          <ul>
            {Object.entries(replay.byActivity).map(([activity, seconds]) => (
              <li key={activity}>
                {ACTIVITY_TYPE_LABELS[
                  activity as keyof typeof ACTIVITY_TYPE_LABELS
                ] ?? activity}
                : {duration(seconds)}
              </li>
            ))}
          </ul>
          <p>
            Session-length profile:{" "}
            {replay.sessionLengthSeconds.length
              ? `${Math.min(...replay.sessionLengthSeconds).toFixed(0)}–${Math.max(...replay.sessionLengthSeconds).toFixed(0)} allocated seconds per overlapping session (selected-day allocation).`
              : "No sessions recorded."}
          </p>
          <details open>
            <summary>Chronological sessions ({replay.sessions.length})</summary>
            {replay.sessions.length ? (
              replay.sessions.map(
                ({
                  record,
                  seconds,
                  subjectName: subject,
                  topicNames,
                  activity,
                  relatedTask,
                  relatedRecording,
                  relatedPaper,
                }) => (
                  <article key={record.id}>
                    <h4>
                      {subject} ·{" "}
                      {ACTIVITY_TYPE_LABELS[
                        activity as keyof typeof ACTIVITY_TYPE_LABELS
                      ] ?? activity}
                      {record.paperStage && ` · ${record.paperStage}`}
                    </h4>
                    <p>
                      {new Date(record.started).toLocaleString("en-GB", {
                        timeZone: "Asia/Colombo",
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}{" "}
                      –{" "}
                      {new Date(record.ended).toLocaleString("en-GB", {
                        timeZone: "Asia/Colombo",
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}{" "}
                      Colombo · {duration(seconds)} measured for this date
                    </p>
                    <p>
                      Topics:{" "}
                      {topicNames.length
                        ? topicNames.join(", ")
                        : "Not recorded"}
                    </p>
                    {relatedTask && (
                      <p>
                        Task: {relatedTask.title}
                        {relatedTask.completed ? " · completed" : ""}
                      </p>
                    )}
                    {relatedRecording && (
                      <p>Recording: {relatedRecording.title}</p>
                    )}
                    {relatedPaper && <p>Paper: {relatedPaper.title}</p>}
                  </article>
                ),
              )
            ) : (
              <p>No sessions recorded.</p>
            )}
          </details>
          <h3>Academic evidence recorded this day</h3>
          {replay.reviews.map((x) => (
            <p key={x.id}>
              Review · {topicTitle(x.topic)}: {x.outcome}
            </p>
          ))}
          {replay.assessments.map((x) => (
            <p key={x.id}>
              Assessment · {x.title} · {x.score}/{x.maximum} · {x.date}
            </p>
          ))}
          {replay.mistakes.map((x) => (
            <p key={x.id}>
              Mistake · {x.title} · {x.category} · {x.date}
            </p>
          ))}
          {replay.retests.map((x) => (
            <p key={x.id}>
              Retest · {x.outcome} · {x.date}
            </p>
          ))}
          {replay.paperEvents.length > 0 && (
            <details>
              <summary>Paper evidence ({replay.paperEvents.length})</summary>
              {replay.paperEvents.map((x) => (
                <p key={x.record.id}>
                  {x.kind} ·{" "}
                  {"title" in x.record ? x.record.title : x.record.id}
                  {x.linkedMistake && (
                    <>
                      {" "}
                      ·{" "}
                      <Link to="/syllabus?context=mistakes">
                        Mistake: {x.linkedMistake.title}
                      </Link>
                    </>
                  )}
                  {x.linkedAssessment && (
                    <>
                      {" "}
                      ·{" "}
                      <Link to="/progress?tab=assessments">
                        Assessment: {x.linkedAssessment.title}
                      </Link>
                    </>
                  )}
                  {x.paper ? (
                    <>
                      {" "}
                      ·{" "}
                      <Link to="/progress?tab=assessments">
                        Paper: {x.paper.title}
                      </Link>
                    </>
                  ) : x.kind === "retest" && !x.linkedMistake ? (
                    " · linked mistake unavailable"
                  ) : x.kind === "retest" &&
                    x.linkedMistake &&
                    !x.linkedMistake.assessment ? (
                    " · no assessment recorded for linked mistake"
                  ) : x.kind === "mistake" &&
                    !("assessment" in x.record && x.record.assessment) ? (
                    " · no linked assessment recorded"
                  ) : x.linkedAssessment ? (
                    " · no paper record linked to assessment"
                  ) : (
                    " · linked assessment unavailable"
                  )}
                </p>
              ))}
            </details>
          )}
          {replay.reviewHistory.length > 0 && (
            <details>
              <summary>Revision history through {date}</summary>
              {replay.reviewHistory.map((x) => (
                <p key={x.id}>
                  {x.date} · {topicTitle(x.topic)} · {x.outcome}
                </p>
              ))}
            </details>
          )}
          <h3>Current recorded plan for this date</h3>
          <p>
            This is the plan currently recorded for this date, not a historical
            plan snapshot.
          </p>
          <p>
            Scheduled study:{" "}
            {replay.plan.length
              ? `${replay.plan.reduce((sum, x) => sum + (x.scheduledMinutes ?? 0), 0)} min recorded${replay.plan.some((x) => x.scheduledMinutes === undefined) ? ", with unknown slot duration" : ""}`
              : "no scheduled slots recorded"}{" "}
            · Measured study: {duration(replay.measuredSeconds)}.
          </p>
          {replay.plan.length ? (
            <ul>
              {replay.plan.map(
                ({
                  item,
                  scheduledMinutes,
                  taskEstimateMinutes,
                  completed,
                }) => (
                  <li key={item.id}>
                    {"title" in item ? item.title : "Planned item"} · scheduled
                    slot{" "}
                    {scheduledMinutes === undefined
                      ? "duration unknown"
                      : `${scheduledMinutes} min`}
                    {item.kind === "task"
                      ? ` · task estimate ${taskEstimateMinutes === undefined ? "unknown" : `${taskEstimateMinutes} min`}`
                      : ""}{" "}
                    · {completed ? "completed" : "currently outstanding"}
                  </li>
                ),
              )}
            </ul>
          ) : (
            <p>No scheduled study slots recorded for this date.</p>
          )}
          {replay.unscheduledTasks.length > 0 && (
            <>
              <h4>Other dated tasks (not included in scheduled totals)</h4>
              <ul>
                {replay.unscheduledTasks.map((task) => (
                  <li key={task.id}>
                    {task.title} · task estimate{" "}
                    {task.minutes === undefined
                      ? "unknown"
                      : `${task.minutes} min`}{" "}
                    · {task.completed ? "completed" : "currently outstanding"}
                  </li>
                ))}
              </ul>
            </>
          )}
          {replay.catchUps.length > 0 && (
            <p>
              Catch-up tasks recorded complete on this date:{" "}
              {replay.catchUps.map((x) => x.title).join(", ")}
            </p>
          )}
        </>
      )}
      <section>
        <h3>Compare dates</h3>
        <label>
          Second date{" "}
          <input
            type="date"
            aria-label="Second comparison date"
            max={today}
            value={compareDate}
            onChange={(e) => setCompareDate(e.target.value)}
          />
        </label>
        {comparison && (
          <div>
            <h4>
              {date} compared with {compareDate}
            </h4>
            {[replay, comparison].map((x) => (
              <article key={x.date}>
                <h5>{x.date}</h5>
                {!x.hasEvidence ? (
                  <p>No recorded evidence for this date.</p>
                ) : (
                  <>
                    <p>
                      Measured {duration(x.measuredSeconds)} · Independent{" "}
                      {duration(x.independentSeconds)}
                    </p>
                    <p>
                      {Object.entries(x.groups)
                        .filter(([, s]) => s > 0)
                        .map(
                          ([g, s]) =>
                            `${g === "Maths" ? "Combined Mathematics" : g}: ${duration(s)}`,
                        )
                        .join(" · ") || "No subject breakdown recorded"}
                    </p>
                    <p>
                      Review outcomes:{" "}
                      {x.reviews.map((r) => r.outcome).join(", ") ||
                        "none recorded"}{" "}
                      · Assessments: {x.assessments.length} · Retests:{" "}
                      {x.retests.length}
                    </p>
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
      <section>
        <h3>Private debrief</h3>
        <pre>{debrief}</pre>
        <button type="button" onClick={() => void copy()}>
          Copy debrief
        </button>
        {copied && <span role="status"> Copied.</span>}
      </section>
      <small>
        Times are apportioned across Colombo calendar days. Recorded wall-clock
        bounds do not identify pauses or focus segments.
      </small>
    </section>
  );
}
