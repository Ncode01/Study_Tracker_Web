import { useState, type FormEvent } from "react";
import { TopicPicker, StudyDialog } from "./study-ui";
import { itemsOf, makeBase, type Item } from "./domain";
import { useWorkspace } from "./workspace";

type Props = { block: Item<"block"> & { subject: string }; lesson?: Item<"lesson">; close: () => void };
export function ScheduledAttendanceEditor({ block, lesson, close }: Props) {
  const { items, saveLesson, topics, sync } = useWorkspace();
  const linkedLesson = lesson ?? items.find((item): item is Item<"lesson"> => item.kind === "lesson" && item.blockId === block.id);
  const [base] = useState(makeBase);
  const [selected, setSelected] = useState<string[]>(linkedLesson?.topicIds ?? []);
  const [attendance, setAttendance] = useState<Item<"lesson">["attendance"]>(linkedLesson?.attendance ?? "unknown");
  const [attendanceMinutes, setAttendanceMinutes] = useState(linkedLesson?.attendanceMinutes?.toString() ?? "");
  const [notes, setNotes] = useState(linkedLesson?.notes ?? "");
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
        ...(linkedLesson ?? base), kind: "lesson", track: "al-2028", subject: block.subject,
        source: label, date: block.date, topicIds: selected, attendance,
        attendanceMinutes: attendance === "attended" && attendanceMinutes ? Number(attendanceMinutes) : undefined,
        caughtUpTopicIds: (lesson?.caughtUpTopicIds ?? []).filter((id) => selected.includes(id)),
        notes: notes.trim() || undefined, blockId: block.id,
      };
      await saveLesson(updated, linkedLesson);
      close();
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { setBusy(false); }
  }
  return <StudyDialog title={linkedLesson ? "Review class attendance" : "Record class attendance"} close={close} busy={busy}>
    <form className="sf-form" onSubmit={submit}>
      <p>{block.date} · {label} · {subjectTitle?.title ?? "Subject unavailable"} · {block.title}</p>
      <label>Attendance<select value={attendance} onChange={(event) => { const value = event.target.value as Item<"lesson">["attendance"]; setAttendance(value); if (value !== "attended") setAttendanceMinutes(""); }}><option value="attended">Attended</option><option value="missed">Missed</option><option value="unknown">Unknown</option></select></label>
      {attendance === "attended" && <label>Actual attendance minutes (optional)<input type="number" min={1} max={1440} value={attendanceMinutes} onChange={(event) => setAttendanceMinutes(event.target.value)} /></label>}
      <TopicPicker subject={block.subject} topics={topics} selected={selected} setSelected={setSelected} />
      <label>Notes (optional)<textarea maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      {sync !== "Synced" && <p role="status">Connect and sync before recording attendance.</p>}
      <div className="actions"><button type="button" className="secondary" disabled={busy} onClick={close}>Cancel</button><button className="primary" disabled={busy || sync !== "Synced" || !selected.length}>Save lesson attendance</button></div>
    </form>
  </StudyDialog>;
}
