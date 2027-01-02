import { InkSelect } from "./ink";
import { useRef, useState, type FormEvent } from "react";
import { sourceLabels, type Source } from "./al";
import { itemsOf, makeBase, type Item } from "./domain";
import { StudyDialog, TopicPicker, useToday } from "./study-ui";
import { useWorkspace } from "./workspace";
import { manualCatchUpForSave, rawLessonForEdit } from "./coverage-evidence";

export function CoverageForm({
  subject,
  lesson,
  occurrence,
  grouped,
  initialTopic,
  close,
}: {
  subject: Item<"subject">;
  lesson?: Item<"lesson">;
  occurrence?: Item<"occurrence">;
  grouped?: boolean;
  initialTopic?: string;
  close: () => void;
}) {
  const { username, topics, prefs, allRecords, saveLesson, savePreferences } =
    useWorkspace();
  const today = useToday();
  const rawLesson = rawLessonForEdit(lesson, allRecords);
  const linkedRecord = rawLesson?.occurrence
    ? itemsOf(allRecords, "occurrence").find((entry) => entry.id === rawLesson.occurrence)
    : undefined;
  const linked = occurrence ?? linkedRecord;
  const missingLinkedOccurrence = Boolean(
    rawLesson?.occurrence && (!linkedRecord || linked?.id !== rawLesson.occurrence),
  );
  const [attendance, setAttendance] = useState(lesson?.attendance ?? "unknown");
  const [source, setSource] = useState<Source>(
    lesson?.source ?? (linked ? "tuition" : "school"),
  );
  const [ids, setIds] = useState(lesson?.topicIds ?? (initialTopic ? [initialTopic] : []));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(
      lesson && !rawLesson
        ? "This lesson record is unavailable. Close and refresh before editing."
        : missingLinkedOccurrence
          ? "The linked class occurrence is unavailable. Close and refresh before editing."
        : "",
    );
  const base = useRef(lesson ? rawLesson ?? null : makeBase());
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const baseline = base.current;
    if (!baseline || (lesson && !("kind" in baseline && baseline.kind === "lesson"))) {
      setError("This lesson record is unavailable. Close and refresh before editing.");
      return;
    }
    const baselineLesson = "kind" in baseline && baseline.kind === "lesson"
      ? baseline
      : undefined;
    if (
      baselineLesson?.occurrence &&
      (!linkedRecord || linked?.id !== baselineLesson.occurrence)
    ) {
      setError("The linked class occurrence is unavailable. Close and refresh before editing.");
      return;
    }
    const data = new FormData(event.currentTarget);
    const attendance = (
      linked ? "unknown" : String(data.get("attendance"))
    ) as Item<"lesson">["attendance"];
    if (!ids.length && (linked || attendance === "attended" || !data.has("unknownScope"))) {
      setError("Choose the taught topics or explicitly save the attendance with scope unknown.");
      return;
    }
    if (
      !lesson &&
      source === "tuition" &&
      prefs.tuitionEnabled[subject.id] === false &&
      !confirm("Enable Class tracking for " + subject.title + "?")
    )
      return;
    setBusy(true);
    setError("");
    try {
      if (
        !lesson &&
        source === "tuition" &&
        prefs.tuitionEnabled[subject.id] === false
      )
        await savePreferences({
          ...prefs,
          tuitionEnabled: { ...prefs.tuitionEnabled, [subject.id]: true },
        });
      await saveLesson(
        {
          ...baseline,
          id:
            !lesson && linked
              ? (grouped
                  ? subject.title.toLowerCase().startsWith("pure")
                    ? "lp-"
                    : "la-"
                  : "lesson-") + linked.id
              : baseline.id,
          quickCoverage: undefined,
          kind: "lesson",
          track: "al-2028",
          subject: subject.id,
          source,
          date: linked ? (baselineLesson?.date ?? linked.outcomeOn ?? linked.placement?.date ?? linked.originalDate) : String(data.get("date")),
          occurrence: linked?.id,
          attendance,
          topicIds: ids,
          notes: String(data.get("notes") || "") || undefined,
          resource: String(data.get("resource") || "") || undefined,
          recoveryMinutes: Number(data.get("recoveryMinutes")) || undefined,
          recoveryDismissedOn: data.has("reopenRecovery") ? undefined : baselineLesson?.recoveryDismissedOn,
          recoveryDismissalReason: data.has("reopenRecovery") ? undefined : baselineLesson?.recoveryDismissalReason,
          caughtUpTopicIds: manualCatchUpForSave(
            baselineLesson, source, attendance, linked?.outcome, ids,
          ),
        },
        baselineLesson,
      );
      close();
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <StudyDialog
      title={lesson ? "Edit lesson" : "Update coverage"}
      close={close}
      busy={busy}
    >
      <form className="sf-form" onSubmit={submit}>
        {linked ? (
          <p>
            Class coverage · {lesson?.date ?? linked.outcomeOn ?? linked.placement?.date ?? linked.originalDate} · {linked.outcome ?? "Attendance unreported"}
          </p>
        ) : (
          <div className="sf-fields">
            <label>
              Source
              {username === "nadula" ? (
                <InkSelect
                  label="Source"
                  items={Object.entries(sourceLabels).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                  value={source}
                  onValue={(v) => setSource(v as Source)}
                />
              ) : (
                <select
                  value={source}
                  onChange={(event) => setSource(event.target.value as Source)}
                >
                  {Object.entries(sourceLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              )}
            </label>
            <label>
              Date
              <input
                type="date"
                name="date"
                defaultValue={lesson?.date ?? today}
                max={today}
                required
              />
            </label>
            <label>
              Attendance
              {username === "nadula" ? (
                <InkSelect
                  label="Attendance"
                  name="attendance"
                  items={[
                    { value: "unknown", label: "Unknown" },
                    { value: "attended", label: "Attended" },
                    { value: "missed", label: "Missed" },
                  ]}
                  value={attendance}
                  onValue={(v) => setAttendance(v as typeof attendance)}
                />
              ) : (
                <select
                  name="attendance"
                  value={attendance}
                  onChange={(event) => setAttendance(event.target.value as typeof attendance)}
                >
                  <option value="attended">Attended</option>
                  <option value="missed">Missed</option>
                  <option value="unknown">Unknown</option>
                </select>
              )}
            </label>
          </div>
        )}
        <TopicPicker
          subject={subject.id}
          topics={topics}
          selected={ids}
          setSelected={setIds}
        />
        {!linked && !ids.length && attendance !== "attended" && (
          <label className="sf-inline">
            <input type="checkbox" name="unknownScope" defaultChecked={!!lesson && !lesson.topicIds.length} />
            Taught scope unknown
          </label>
        )}
        {lesson?.recoveryDismissedOn && <label className="sf-inline">
          <input type="checkbox" name="reopenRecovery" /> Reopen dismissed recovery
        </label>}
        <details>
          <summary>Recovery resource and estimate</summary>
          <label>Recording or resource URL
            <input type="url" name="resource" defaultValue={lesson?.resource} />
          </label>
          <label>Estimated recovery minutes
            <input type="number" name="recoveryMinutes" min={1} max={1440} defaultValue={lesson?.recoveryMinutes} />
          </label>
        </details>
        <label>
          Lesson notes
          <textarea name="notes" maxLength={500} defaultValue={lesson?.notes} />
        </label>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            Save lesson
          </button>
        </footer>
      </form>
    </StudyDialog>
  );
}
