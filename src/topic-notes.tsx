import { noteSession, type Draft } from "./note-drafts";
import {
  useLayoutEffect,
  useRef,
  useEffect,
  useSyncExternalStore,
} from "react";
import { useWorkspace } from "./workspace";
import type { Topic } from "./syllabus-view";
export function TopicNotes({ topic }: { topic: Topic }) {
  const { user, save, items } = useWorkspace();
  const key = "study-note:" + user.uid + ":" + topic.id;
  const session = noteSession(key);
  const { draft, busy, error, saved, storageWarning } = useSyncExternalStore(
    session.subscribe,
    session.read,
  );
  const writer = useRef(save);
  useLayoutEffect(() => {
    writer.current = save;
  }, [save]);
  useEffect(() => {
    if (!draft || busy || error) return;
    const timer = setTimeout(() => void session.flush(writer.current), 1200);
    return () => clearTimeout(timer);
  }, [session, draft, busy, error]);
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
    session.change({ ...value, ...fields });
  }
  const conflict =
    draft &&
    ((draft.baseline.studyNote !== topic.studyNote &&
      draft.note !== (topic.studyNote ?? "") &&
      draft.note !== (draft.baseline.studyNote ?? "")) ||
      (draft.baseline.practiceReference !== topic.practiceReference &&
        draft.reference !== (topic.practiceReference ?? "") &&
        draft.reference !== (draft.baseline.practiceReference ?? "")));
  return (
    <form
      className="studyNotes"
      onSubmit={(e) => {
        e.preventDefault();
        void session.flush(save);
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
        <summary>Resources & practice reference</summary>
        {items.map((i) =>
          i.kind === "note" &&
          i.topic === topic.id &&
          i.subject === topic.subject &&
          i.reference ? (
            <a key={i.id} href={i.reference} target="_blank" rel="noreferrer">
              {i.title} ↗
            </a>
          ) : null,
        )}
        <label>
          Practice reference
          <input
            maxLength={500}
            value={value.reference}
            onChange={(e) => change({ reference: e.target.value })}
          />
        </label>
      </details>
      <div className="noteState">
        <small role="status">
          {error
            ? "Couldn’t save"
            : busy
              ? "Saving…"
              : draft
                ? "Draft"
                : saved
                  ? "Saved"
                  : ""}
        </small>
        {draft && (
          <button className="secondary" disabled={busy}>
            {error ? "Retry" : "Save now"}
          </button>
        )}
      </div>
      {storageWarning && (
        <p role="alert">
          Browser draft storage unavailable. Save before reloading.
        </p>
      )}
      {error && (
        <div role="alert">
          {error}
          {conflict && (
            <>
              <p>Latest note · {topic.studyNote || "Empty"}</p>
              <p>Latest reference · {topic.practiceReference || "None"}</p>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  if (
                    confirm(
                      "Discard your draft and use the latest saved version?",
                    )
                  )
                    session.discard();
                }}
              >
                Use saved version
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  if (
                    !confirm(
                      "Apply your edited fields over the displayed version?",
                    )
                  )
                    return;
                  session.change({
                    ...draft,
                    baseline: topic,
                    note:
                      draft.note === (draft.baseline.studyNote ?? "")
                        ? (topic.studyNote ?? "")
                        : draft.note,
                    reference:
                      draft.reference ===
                      (draft.baseline.practiceReference ?? "")
                        ? (topic.practiceReference ?? "")
                        : draft.reference,
                    minutes: String(topic.reviewMinutes ?? ""),
                  });
                  void session.flush(save);
                }}
              >
                Keep my edits
              </button>
            </>
          )}
        </div>
      )}
    </form>
  );
}
