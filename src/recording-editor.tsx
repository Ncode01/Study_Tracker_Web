import { useState, type FormEvent } from "react";
import { itemSchema, itemsOf, makeBase, type Item } from "./domain";
import { estimatedStudyMinutes, remainingStudyMinutes, playbackProgress } from "./recordings";
import { StudyDialog } from "./study-ui";
import { useWorkspace } from "./workspace";

type Props = { lesson: Item<"lesson">; recording?: Item<"recording">; close: () => void };
const rates = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export function RecordingEditor({ lesson, recording, close }: Props) {
  const { items, save, sync } = useWorkspace();
  const subjectTitle = itemsOf(items, "subject").find((entry) => entry.id === lesson.subject)?.title ?? "Subject unavailable";
  const [base] = useState(makeBase);
  const [title, setTitle] = useState(recording?.title ?? "");
  const [url, setUrl] = useState(recording?.url ?? "");
  const [hours, setHours] = useState(String(Math.floor((recording?.durationSeconds ?? 0) / 3600)));
  const [minutes, setMinutes] = useState(String(Math.floor(((recording?.durationSeconds ?? 0) % 3600) / 60)));
  const [seconds, setSeconds] = useState(String((recording?.durationSeconds ?? 0) % 60));
  const [rate, setRate] = useState<Item<"recording">["playbackRate"]>(recording?.playbackRate ?? 1);
  const [extra, setExtra] = useState(String(recording?.extraLearningMinutes ?? 0));
  const [watched, setWatched] = useState(String(recording?.watchedSeconds ?? 0));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const durationSeconds = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
  const value: Item<"recording"> = {
    ...(recording ?? base), kind: "recording", track: "al-2028", lessonId: lesson.id,
    subject: lesson.subject, title: title.trim(), ...(url.trim() ? { url: url.trim() } : {}),
    durationSeconds, playbackRate: rate, extraLearningMinutes: Number(extra), watchedSeconds: Number(watched),
  };
  const parsed = itemSchema.safeParse(value);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const next = itemSchema.parse(value);
      if (next.kind !== "recording") throw new Error("Invalid recording details.");
      const duplicate = items.find((item) => item.kind === "recording" && item.lessonId === lesson.id && item.id !== recording?.id);
      if (duplicate) throw new Error("This lesson already has a recording configuration. Open that record to edit it.");
      await save(next, recording ?? null);
      close();
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { setBusy(false); }
  }
  return <StudyDialog title={recording ? "Edit recording" : "Add lesson recording"} close={close} busy={busy}>
    <form className="sf-form" onSubmit={submit}>
      <p>{lesson.source === "school" ? "School" : "Tuition"} · {lesson.date} · {subjectTitle}</p>
      <label>Recording title<input autoFocus required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      <label>Recording link (optional)<input type="url" placeholder="https://…" value={url} onChange={(event) => setUrl(event.target.value)} /></label>
      <div className="sf-fields"><label>Video hours<input type="number" min={0} max={24} value={hours} onChange={(event) => setHours(event.target.value)} /></label><label>Video minutes<input type="number" min={0} max={59} value={minutes} onChange={(event) => setMinutes(event.target.value)} /></label><label>Video seconds<input type="number" min={0} max={59} value={seconds} onChange={(event) => setSeconds(event.target.value)} /></label></div>
      <div className="sf-fields"><label>Playback speed<select value={rate} onChange={(event) => setRate(Number(event.target.value) as typeof rate)}>{rates.map((value) => <option key={value} value={value}>{value}×</option>)}</select></label><label>Additional learning estimate (minutes)<input type="number" min={0} max={1440} value={extra} onChange={(event) => setExtra(event.target.value)} /></label></div>
      <p>Estimated total study time: {parsed.success ? `${estimatedStudyMinutes(parsed.data as Item<"recording">)} min` : "Enter a valid video duration."}</p>
      {recording && <><label>Playback watched (seconds)<input type="number" min={0} max={durationSeconds || 86400} value={watched} onChange={(event) => setWatched(event.target.value)} /></label><p>{parsed.success ? `${Math.round(playbackProgress(parsed.data as Item<"recording">) * 100)}% playback complete · ${remainingStudyMinutes(parsed.data as Item<"recording">)} min remaining estimate` : "Playback progress must fit the video duration."}</p>{recording.url && <a href={recording.url} target="_blank" rel="noopener noreferrer">Open recording in a new tab</a>}</>}
      {error && <p role="alert">{error}</p>}
      {sync !== "Synced" && <p role="status">Connect and sync before saving recording details.</p>}
      <div className="actions"><button className="secondary" type="button" disabled={busy} onClick={close}>Cancel</button><button className="primary" disabled={busy || sync !== "Synced" || !parsed.success}>Save recording</button></div>
    </form>
  </StudyDialog>;
}
