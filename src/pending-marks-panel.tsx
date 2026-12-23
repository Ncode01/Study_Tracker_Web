import { useState } from "react";
import { useToday } from "./study-ui";
import { profileFor } from "./pilot";
import { useWorkspace } from "./workspace";
import { pendingMarks } from "./pending-marks";

export function PendingMarksPanel() {
  const { allRecords, edit, username } = useWorkspace();
  const today = useToday();
  const [showAll, setShowAll] = useState(false);
  if (!profileFor(username)?.planner) return null;

  const marks = pendingMarks(allRecords, today);
  if (!marks.length) return null;
  const subjects = new Map(
    allRecords.flatMap((item) =>
      item.kind === "subject" ? [[item.id, item.title] as const] : [],
    ),
  );
  const subjectName = (subject?: string, subjectGroup?: "combined-maths") =>
    subjectGroup === "combined-maths"
      ? "Combined Mathematics"
      : subject
        ? subjects.get(subject) ?? "Subject unrecorded"
        : "Subject unrecorded";
  const visible = showAll ? marks : marks.slice(0, 4);

  return (
    <section className="pendingMarks sf-stack" aria-labelledby="pending-marks-heading">
      <header className="sf-row">
        <h3 id="pending-marks-heading">Pending paper marks</h3>
        <span aria-label={`${marks.length} pending marks`}>{marks.length}</span>
      </header>
      {!marks.length ? (
        <p>No pending paper marks.</p>
      ) : (
        <>
          <ul className="pendingMarksList">
            {visible.map((mark) => (
              <li className="plannerWorkItem" key={mark.id}>
                <strong>{mark.title}</strong>
                <small>
                  {mark.date} · {subjectName(mark.subject, mark.subjectGroup)}
                </small>
                {mark.kind === "assessment" ? (
                  <button
                    type="button"
                    className="secondary"
                    aria-label={`Record marks ${mark.title}`}
                    onClick={() => edit("assessment", {}, mark.assessment)}
                  >
                    Record marks
                  </button>
                ) : (
                  <button
                    type="button"
                    className="secondary"
                    aria-label={`Record marks ${mark.title}`}
                    onClick={() =>
                      edit("assessment", {
                        occurrence: mark.occurrence.id,
                        subject: mark.series.subject,
                        date: mark.occurrence.outcomeOn,
                        subjectGroup: mark.series.subjectGroup,
                      })
                    }
                  >
                    Record marks
                  </button>
                )}
              </li>
            ))}
          </ul>
          {marks.length > 4 && (
            <button
              type="button"
              className="secondary"
              onClick={() => setShowAll((value) => !value)}
            >
              {showAll ? "Show fewer" : `Show all ${marks.length}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
