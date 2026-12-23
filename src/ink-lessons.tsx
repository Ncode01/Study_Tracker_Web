import { useState } from "react";
import { Link } from "react-router-dom";
import { sourceLabels, type Source } from "./al";
import { InkSelect } from "./ink";
import {
  attendanceChange,
  catchUpChange,
  matchingLessons,
  type Lesson,
} from "./lesson-marks";
import { StudyDialog, useToday } from "./study-ui";
import { isQuick, type Topic } from "./syllabus-view";
import { useWorkspace } from "./workspace";

export type LessonPanel = {
  mode: "history" | "record" | "missed" | "catch" | "reverse";
  source: Source;
  rows: Topic[];
  lessons: Lesson[];
  outstanding: Map<string, string[]>;
  anchor: HTMLElement | null;
  hidden: number;
  skipped: number;
};

export function InkLessons({
  panel,
  close,
}: {
  panel: LessonPanel;
  close: () => void;
}) {
  const { marks } = useWorkspace(),
    today = useToday();
  const { source, rows, lessons, outstanding, anchor, hidden, skipped } = panel;
  const [mode, setMode] = useState(panel.mode);
  const [target, setTarget] = useState<Lesson>();
  const [date, setDate] = useState(today),
    [note, setNote] = useState("");
  const [attendance, setAttendance] = useState<Lesson["attendance"]>(
    mode === "missed" ? "missed" : "unknown",
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [excluded, setExcluded] = useState<string[]>([]);
  const bulk = rows.length > 1;
  const matching = matchingLessons(rows, source, date, lessons);
  const ambiguous =
    !target && [...matching.values()].some((list) => list.length > 1);
  const existing = target
    ? [target]
    : [...new Set([...matching.values()].flat())];
  const already = target
    ? 0
    : [...matching.values()].filter(
        (list) => list[0]?.attendance === attendance,
      ).length;
  const corrections = existing.filter(
    (l) => target || l.attendance !== attendance,
  );
  const shared = corrections.some((l) =>
    l.topicIds.some((id) => !rows.some((t) => t.id === id)),
  );
  function edit(l?: Lesson) {
    setTarget(l);
    setMode("record");
    setAttendance(l?.attendance ?? "unknown");
    setNote(l?.notes ?? "");
    setDate(l?.date ?? today);
    setError("");
  }
  const reverse = mode === "reverse";
  const candidates = lessons.filter(
    (l) =>
      l.attendance === "missed" &&
      (reverse
        ? rows.some((t) => l.caughtUpTopicIds.includes(t.id))
        : outstanding.has(l.id)),
  );
  const chosen = candidates.filter((l) => !excluded.includes(l.id));
  function catchUp(list: Lesson[], done: boolean) {
    try {
      const change = catchUpChange(
        rows,
        source,
        list,
        done,
        done ? outstanding : undefined,
      );
      if (!change.topics.length) throw Error("Choose an eligible lesson.");
      marks.enqueue(change, bulk);
      close();
    } catch (e) {
      setError(String(e));
    }
  }
  const catchLabel = reverse ? "Undo catch-up" : "Mark caught up";
  const title =
    mode === "missed"
      ? "Mark missed"
      : mode === "history"
        ? "Lesson history"
        : mode === "record"
          ? target
            ? "Correct lesson"
            : "Record lesson"
          : catchLabel;
  return (
    <StudyDialog title={title} close={close} busy={busy} anchor={anchor}>
      <div className="lessonInk">
        <strong>
          {sourceLabels[source]} ·{" "}
          {bulk ? rows.length + " selected" : rows[0].title}
        </strong>
        {bulk && (
          <details>
            <summary>
              {hidden} hidden · {skipped} excluded
            </summary>
            <ol>
              {rows.map((t) => (
                <li key={t.id}>{t.title}</li>
              ))}
            </ol>
          </details>
        )}
        {mode === "history" ? (
          <>
            {candidates.length === 1 && (
              <button
                className="primary"
                onClick={() => catchUp(candidates, true)}
              >
                Mark caught up
              </button>
            )}
            {!lessons.length && <p>No lessons recorded.</p>}
            {lessons.map((l) => {
              const caught = l.caughtUpTopicIds.includes(rows[0].id);
              return (
                <section key={l.id}>
                  <b>
                    {isQuick(l) ? "Quick observation as of " : "Lesson · "}
                    {l.date}
                  </b>
                  <p>
                    {l.attendance} ·{" "}
                    {l.topicIds.length === 1
                      ? "1 topic"
                      : l.topicIds.length + " topics"}
                    {l.attendance === "missed" &&
                      (caught
                        ? " · Caught up"
                        : outstanding.has(l.id)
                          ? " · Outstanding"
                          : " · Attended later")}
                  </p>
                  {l.notes && <p>{l.notes}</p>}
                  {caught && (
                    <button
                      className="secondary"
                      onClick={() => catchUp([l], false)}
                    >
                      Undo catch-up
                    </button>
                  )}
                  {l.attendance === "missed" && !caught && (
                    <Link to={"/planner?" + new URLSearchParams({ work: l.id }).toString()}>
                      Recover missed lesson
                    </Link>
                  )}
                  {l.occurrence ? (
                    <Link
                      to={
                        "/planner?date=" +
                        l.date +
                        "&occurrence=" +
                        l.occurrence
                      }
                    >
                      Open class in Planner
                    </Link>
                  ) : (
                    !isQuick(l) && (
                      <button className="secondary" onClick={() => edit(l)}>
                        Correct lesson
                      </button>
                    )
                  )}
                </section>
              );
            })}
            {candidates.length > 1 && (
              <button className="primary" onClick={() => setMode("catch")}>
                Mark caught up
              </button>
            )}
            <button className="secondary" onClick={() => edit()}>
              Record lesson details
            </button>
          </>
        ) : mode === "catch" || reverse ? (
          <>
            <p>
              Choose missed lessons. The original absences stay in lesson
              history.
            </p>
            {candidates.map((l) => (
              <label key={l.id}>
                <input
                  type="checkbox"
                  checked={!excluded.includes(l.id)}
                  onChange={(e) =>
                    setExcluded(
                      e.target.checked
                        ? excluded.filter((id) => id !== l.id)
                        : [...excluded, l.id],
                    )
                  }
                />
                {l.date} ·{" "}
                {rows
                  .filter((t) =>
                    reverse
                      ? l.caughtUpTopicIds.includes(t.id)
                      : outstanding.get(l.id)?.includes(t.id),
                  )
                  .map((t) => t.title)
                  .join(", ")}{" "}
                {l.notes && " · " + l.notes}
              </label>
            ))}
            <p>
              {chosen.length} lessons ·{" "}
              {
                catchUpChange(
                  rows,
                  source,
                  chosen,
                  !reverse,
                  reverse ? undefined : outstanding,
                ).topics.length
              }{" "}
              of {rows.length} topics will change
            </p>
            <button
              className="primary"
              disabled={!chosen.length}
              onClick={() => catchUp(chosen, !reverse)}
            >
              {catchLabel}
            </button>
          </>
        ) : (
          <form
            className="sf-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              setError("");
              try {
                const change = await attendanceChange(
                  rows,
                  source,
                  lessons,
                  date,
                  attendance,
                  note,
                  target,
                );
                marks.enqueue(change, bulk);
                close();
              } catch (e) {
                setError(String(e));
                setBusy(false);
              }
            }}
          >
            <label>
              Lesson date
              <input
                type="date"
                required
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            {mode === "record" && (
              <label>
                Attendance
                <InkSelect
                  label="Attendance"
                  value={attendance}
                  onValue={(v) => setAttendance(v as Lesson["attendance"])}
                  items={[
                    { label: "Unknown", value: "unknown" },
                    { label: "Attended", value: "attended" },
                    { label: "Missed", value: "missed" },
                  ]}
                />
              </label>
            )}
            <label>
              {target ? "Lesson note" : "Optional note"}
              <textarea
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            {ambiguous ? (
              <p role="alert">
                Multiple matching lessons. Choose the specific record in lesson
                history.
                {!bulk && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setMode("history")}
                  >
                    Lesson history
                  </button>
                )}
              </p>
            ) : (
              <>
                {(bulk || already > 0) && (
                  <p>
                    {rows.length - already} to change · {already} already{" "}
                    {attendance}
                  </p>
                )}
                {!!corrections.length && (
                  <div>
                    <strong>
                      Correct {corrections.length} existing{" "}
                      {corrections.length === 1 ? "lesson" : "lessons"}?
                    </strong>
                    {corrections.map((l) => (
                      <p key={l.id}>
                        {l.date} · {l.attendance} → {attendance}{" "}
                        {l.notes && " · " + l.notes}
                      </p>
                    ))}
                    {shared && (
                      <p>
                        Only selected topics will move to a separate record.
                        Other topics keep their attendance and notes.
                      </p>
                    )}
                    {corrections.some((l) =>
                      l.caughtUpTopicIds.some((id) =>
                        rows.some((t) => t.id === id),
                      ),
                    ) &&
                      attendance !== "missed" && (
                        <p>This clears catch-up for the corrected topics.</p>
                      )}
                  </div>
                )}
                <button
                  className="primary"
                  disabled={busy || already === rows.length}
                >
                  {corrections.length
                    ? "Confirm correction"
                    : mode === "missed"
                      ? "Mark as missed"
                      : "Save lesson"}
                </button>
              </>
            )}
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </StudyDialog>
  );
}
