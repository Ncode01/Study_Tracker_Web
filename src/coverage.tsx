import { InkSelect } from "./ink";
import { useRef, useState, type FormEvent } from "react";
import { sourceLabels, type Source } from "./al";
import { makeBase, type Item } from "./domain";
import { StudyDialog, TopicPicker, useToday } from "./study-ui";
import { useWorkspace } from "./workspace";

export function CoverageForm({
  subject,
  lesson,
  close,
}: {
  subject: Item<"subject">;
  lesson?: Item<"lesson">;
  close: () => void;
}) {
  const { username, topics, prefs, saveLesson, savePreferences } =
    useWorkspace();
  const today = useToday();
  const [attendance, setAttendance] = useState(
    lesson?.attendance ?? (username === "nadula" ? "unknown" : "attended"),
  );
  const [source, setSource] = useState<Source>(lesson?.source ?? "school");
  const [ids, setIds] = useState(lesson?.topicIds ?? []);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const base = useRef(lesson ?? makeBase());
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const attendance = String(
      data.get("attendance"),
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
          quickCoverage: undefined,
          kind: "lesson",
          track: "al-2028",
          subject: subject.id,
          source,
          date: String(data.get("date")),
          attendance,
          topicIds: ids,
          notes: String(data.get("notes") || "") || undefined,
          caughtUpTopicIds:
            attendance === "missed" && lesson?.source === source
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
        <TopicPicker
          subject={subject.id}
          topics={topics}
          selected={ids}
          setSelected={setIds}
        />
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
