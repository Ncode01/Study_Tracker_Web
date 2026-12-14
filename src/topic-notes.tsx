import { drafts, restore, type Draft } from "./note-drafts";
import { useLayoutEffect, useRef, useState } from "react";
import { useWorkspace } from "./workspace";
import type { Topic } from "./syllabus-view";
export function TopicNotes({ topic }: { topic: Topic }) {
  const { user, save } = useWorkspace();
  const key = "study-note:" + user.uid + ":" + topic.id;
  const [draft, setDraft] = useState(() => restore(key));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const value = draft ?? {
    note: topic.studyNote ?? "",
    reference: topic.practiceReference ?? "",
    minutes: String(topic.reviewMinutes ?? ""),
    baseline: topic,
  };
  const editor = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = editor.current!;
    let width = -1;
    const fit = () => {
      if (!el.clientWidth) return;
      width = el.clientWidth;
      const scroll = el.scrollTop;
      el.style.height = "auto";
      el.style.height = el.scrollHeight + 2 + "px";
      el.scrollTop = scroll;
    };
    fit();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      if (el.clientWidth !== width) frame = requestAnimationFrame(fit);
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [value.note]);
  function change(fields: Partial<Draft>) {
    const updated = { ...value, ...fields };
    setDraft(updated);
    drafts.set(key, updated);
    try {
      sessionStorage.setItem(key, JSON.stringify(updated));
    } catch {
      setError("Browser storage unavailable. Save before reloading.");
    }
  }
  return (
    <form
      className="studyNotes"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!draft || busy) return;
        setBusy(true);
        setError("");
        try {
          await save(
            {
              ...draft.baseline,
              studyNote: draft.note || undefined,
              practiceReference: draft.reference || undefined,
              reviewMinutes: Number(draft.minutes) || undefined,
            },
            draft.baseline,
          );
          if (drafts.get(key) === draft || !drafts.has(key)) {
            drafts.delete(key);
            setDraft(undefined);
            setSaved(true);
            try {
              sessionStorage.removeItem(key);
            } catch {
              setError("Note saved. Browser draft storage is unavailable.");
            }
          }
        } catch (e) {
          setError(String(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        <span className="tape">My notes ♡</span>
        <textarea
          aria-label="Study note"
          maxLength={2000}
          rows={3}
          ref={editor}
          placeholder="Write a note…"
          disabled={busy}
          value={value.note}
          onChange={(e) => change({ note: e.target.value })}
        />
      </label>
      {topic.practiceReference &&
        (/^https?:\/\//i.test(topic.practiceReference) ? (
          <a href={topic.practiceReference} target="_blank" rel="noreferrer">
            Open practice reference ↗
          </a>
        ) : (
          <p>{topic.practiceReference}</p>
        ))}
      {topic.reference && (
        <a href={topic.reference} target="_blank" rel="noreferrer">
          Topic reference ↗
        </a>
      )}
      <details>
        <summary>Practice reference & estimate</summary>
        <label>
          Practice reference
          <input
            maxLength={500}
            disabled={busy}
            value={value.reference}
            onChange={(e) => change({ reference: e.target.value })}
          />
        </label>
        <label>
          Review estimate in minutes
          <input
            type="number"
            min={1}
            max={120}
            disabled={busy}
            value={value.minutes}
            onChange={(e) => change({ minutes: e.target.value })}
          />
        </label>
      </details>
      {!draft && saved && <small role="status">Notes saved</small>}
      {draft && (
        <div className="sf-row">
          <em>{busy ? "Saving…" : "Unsaved"}</em>
          <button className="secondary" disabled={busy}>
            Save notes
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
