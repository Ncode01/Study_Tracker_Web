import { InkSelect } from "./ink";
import { useRef, useState, type FormEvent } from "react";
import { sourceLabels, type Source } from "./al";
import { makeBase, type Item } from "./domain";
import { StudyDialog, TopicPicker, useToday } from "./study-ui";
import { useWorkspace } from "./workspace";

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
  const { username, topics, prefs, items, saveLesson, savePreferences } =
    useWorkspace();
  const today = useToday();
  const linked =
    occurrence ??
    items.find(
      (entry): entry is Item<"occurrence"> =>
        entry.kind === "occurrence" && entry.id === lesson?.occurrence,
    );
  const [attendance, setAttendance] = useState(
    lesson?.attendance ?? (username === "nadula" ? "unknown" : "attended"),
  );
  const [source, setSource] = useState<Source>(
    lesson?.source ?? (linked ? "tuition" : "school"),
  );
  const [ids, setIds] = useState(lesson?.topicIds ?? (initialTopic ? [initialTopic] : []));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const base = useRef(lesson ?? makeBase());
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const attendance = (
      linked ? "unknown" : String(data.get("attendance"))
    ) as Item<"lesson">["attendance"];
    if (!ids.length) {
      setError("Select at least one topic.");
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
          ...base.current,
          id:
            !lesson && linked
              ? (grouped
                  ? subject.title.toLowerCase().startsWith("pure")
                    ? "lp-"
                    : "la-"
                  : "lesson-") + linked.id
              : base.current.id,
          quickCoverage: undefined,
          kind: "lesson",
          track: "al-2028",
          subject: subject.id,
          source,
          date: linked ? (lesson?.date ?? linked.outcomeOn ?? linked.placement?.date ?? linked.originalDate) : String(data.get("date")),
          occurrence: linked?.id,
          attendance,
          topicIds: ids,
          notes: String(data.get("notes") || "") || undefined,
          resource: String(data.get("resource") || "") || undefined,
          recoveryMinutes: Number(data.get("recoveryMinutes")) || undefined,
          recoveryDismissedOn: data.has("reopenRecovery") ? undefined : lesson?.recoveryDismissedOn,
          recoveryDismissalReason: data.has("reopenRecovery") ? undefined : lesson?.recoveryDismissalReason,
          caughtUpTopicIds:
            (attendance === "missed" || linked?.outcome === "missed") &&
            lesson?.source === source
              ? lesson.caughtUpTopicIds.filter((id) => ids.includes(id))
              : [],
        },
        lesson,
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
                  defaultValue={lesson?.attendance ?? "attended"}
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
          <button className="primary" disabled={busy}>
            Save lesson
          </button>
        </footer>
      </form>
    </StudyDialog>
  );
}
