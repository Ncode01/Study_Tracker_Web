import { useState, type FormEvent } from "react";
import { TopicPicker, StudyDialog } from "./study-ui";
import { itemsOf, makeBase, type Item } from "./domain";
import { useWorkspace } from "./workspace";

type Props = { block: Item<"block"> & { subject: string }; lesson?: Item<"lesson">; close: () => void };
export function ScheduledAttendanceEditor({ block, lesson, close }: Props) {
  const { items, saveLesson, topics, sync } = useWorkspace();
  const [base] = useState(makeBase);
  const [selected, setSelected] = useState<string[]>(lesson?.topicIds ?? []);
  const [attendance, setAttendance] = useState<Item<"lesson">["attendance"]>(lesson?.attendance ?? "unknown");
  const [notes, setNotes] = useState(lesson?.notes ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const subjectTitle = itemsOf(items, "subject").find((entry) => entry.id === block.subject);
  const label = block.category === "school" ? "school" : "tuition";
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const updated: Item<"lesson"> = {
        ...(lesson ?? base), kind: "lesson", track: "al-2028", subject: block.subject,
        source: label, date: block.date, topicIds: selected, attendance,
        caughtUpTopicIds: (lesson?.caughtUpTopicIds ?? []).filter((id) => selected.includes(id)),
        notes: notes.trim() || undefined, blockId: block.id,
      };
      await saveLesson(updated, lesson);
      close();
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { setBusy(false); }
  }
  return <StudyDialog title={lesson ? "Review class attendance" : "Record class attendance"} close={close} busy={busy}>
    <form className="sf-form" onSubmit={submit}>
      <p>{block.date} · {label} · {subjectTitle?.title ?? "Subject unavailable"} · {block.title}</p>
      <label>Attendance<select value={attendance} onChange={(event) => setAttendance(event.target.value as Item<"lesson">["attendance"])}><option value="attended">Attended</option><option value="missed">Missed</option><option value="unknown">Unknown</option></select></label>
      <TopicPicker subject={block.subject} topics={topics} selected={selected} setSelected={setSelected} />
      <label>Notes (optional)<textarea maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      {sync !== "Synced" && <p role="status">Connect and sync before recording attendance.</p>}
      <div className="actions"><button type="button" className="secondary" disabled={busy} onClick={close}>Cancel</button><button className="primary" disabled={busy || sync !== "Synced" || !selected.length}>Save lesson attendance</button></div>
    </form>
  </StudyDialog>;
}
