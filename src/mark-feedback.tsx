import { createPortal } from "react-dom";
import { useLayoutEffect, type ReactNode } from "react";
import { useSyncExternalStore, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useWorkspace } from "./workspace";
import {
  learningChange,
  matchesMark,
  scopeChange,
  type Operation,
} from "./marks";
import { itemsOf } from "./domain";
import { learningOf } from "./al";
import { equal } from "./equal";

export function InkFeedback({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setHost(document.getElementById("ink-notices")), []);
  return host ? createPortal(children, host) : null;
}
export function MarkFeedback() {
  const { marks, sync } = useWorkspace();
  const ops = useSyncExternalStore(marks.subscribe, marks.snapshot);
  const failed = ops.find((o) => o.state === "failed");
  const [message, setMessage] = useState("");
  const [slow, setSlow] = useState(false);
  const waiting = ops.length > 0;
  useEffect(() => {
    if (!waiting) {
      setSlow(false);
      return;
    }
    const t = setTimeout(() => setSlow(true), 4500);
    return () => clearTimeout(t);
  }, [waiting]);
  useEffect(() => {
    setMessage("");
  }, [failed?.id, marks.undoable]);
  const status =
    sync === "Offline" || sync === "Cached"
      ? "Offline"
      : failed || sync === "Error"
        ? "Needs attention"
        : waiting
          ? "Syncing " + ops.length + " change" + (ops.length === 1 ? "" : "s")
          : sync === "Saving"
            ? "Syncing"
            : sync;
  function perform(fn: () => void) {
    try {
      setMessage("");
      fn();
    } catch (e) {
      setMessage(String(e));
    }
  }
  return (
    <>
      <Link className="inkSync" to="/settings">
        {status}
      </Link>
      <span className="visuallyHidden" aria-live="polite">
        {failed ? "A change needs attention" : slow ? status : ""}
      </span>
      {(failed || message || slow || marks.undoable) && (
        <InkFeedback>
          <div className="syncNotice" role={failed ? "alert" : "status"}>
            {failed ? (
              <Failure key={failed.id} op={failed} perform={perform} />
            ) : slow && waiting ? (
              <span>
                {status === "Offline"
                  ? "Reconnect to finish syncing."
                  : "Still waiting for confirmation."}{" "}
                Keep this tab open.
              </span>
            ) : (
              marks.undoable && (
                <>
                  {marks.undoable.topics.length}{" "}
                  {marks.undoable.kind === "coverage"
                    ? "coverage"
                    : marks.undoable.kind === "learning"
                      ? "learning"
                      : marks.undoable.kind === "exam"
                        ? "exam"
                        : "catch-up"}{" "}
                  {marks.undoable.topics.length === 1 ? "change" : "changes"}
                  <button
                    type="button"
                    className="secondary compact"
                    onClick={() => perform(() => marks.undo())}
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    className="secondary compact"
                    aria-label="Dismiss undo"
                    onClick={() => {
                      marks.dismissUndo();
                      setMessage("");
                    }}
                  >
                    ×
                  </button>
                </>
              )
            )}
            {message.trim() && <span>{message}</span>}
          </div>
        </InkFeedback>
      )}
    </>
  );
}
function Failure({
  op,
  perform,
}: {
  op: Operation;
  perform: (fn: () => void) => void;
}) {
  const { marks, topics, items, lessons } = useWorkspace(),
    i = op.intent;
  const current =
    i.kind === "exam"
      ? itemsOf(items, "exam").find((e) => e.id === i.before.id && !e.archived)
      : undefined;
  const staleLearning =
    i.kind === "learning" &&
    i.before.some((t) => !matchesMark(topics.byId.get(t.id), t));
  const changed =
    current &&
    i.kind === "exam" &&
    !equal(current, i.before) &&
    !equal(current, i.after);
  return (
    <div>
      <strong>
        Not synced ·{" "}
        {"source" in i
          ? i.source === "school"
            ? "School"
            : "Class"
          : i.kind === "exam"
            ? i.before.title
            : "My learning"}
      </strong>
      <p>
        {op.undo && "Undo couldn’t be confirmed. "}
        {op.error}
      </p>
      <details>
        <summary>
          {i.topics.length === 1
            ? i.topics[0].title
            : i.topics.length + " topics"}
        </summary>
        {i.topics.map((t, n) => (
          <div key={t.id}>
            {t.title} ·{" "}
            {i.kind === "exam"
              ? i.after.topicIds.includes(t.id)
                ? "Include"
                : "Remove"
              : i.kind === "coverage"
                ? i.add
                  ? "Cover"
                  : "Unmark"
                : i.kind === "learning"
                  ? (i.after[n].learning ?? i.after[n].status)
                  : i.after
                      .filter((l) => l.topicIds.includes(t.id))
                      .map((l) =>
                        [
                          l.date,
                          l.attendance,
                          l.caughtUpTopicIds.includes(t.id) ? "caught up" : "",
                          l.notes,
                        ]
                          .filter(Boolean)
                          .join(" · "),
                      )
                      .join(", ")}
            {i.kind === "learning" && (
              <p>
                Latest ·{" "}
                {topics.byId.has(t.id)
                  ? learningOf(topics.byId.get(t.id)!)
                  : "Topic unavailable"}
              </p>
            )}
            {"source" in i && (
              <p>
                Latest ·{" "}
                {lessons.forTopic(t)
                  .filter((l) => l.source === i.source)
                  .map((l) =>
                    [
                      l.date,
                      l.quickCoverage ? "quick mark" : l.attendance,
                      l.caughtUpTopicIds.includes(t.id) ? "caught up" : "",
                      l.notes,
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  )
                  .join(", ") || "No lesson"}
              </p>
            )}
          </div>
        ))}
      </details>
      {changed && (
        <p>
          Latest · {current.title} · {current.scopeStatus} ·{" "}
          {current.topicIds.length} topics · {current.date ?? "Date unknown"}
        </p>
      )}
      {staleLearning && !op.undo && i.kind === "learning" ? (
        <button
          type="button"
          className="secondary compact"
          onClick={() =>
            perform(() => {
              const live = i.topics.map((t) => {
                const topic = topics.byId.get(t.id);
                if (
                  !topic ||
                  !topics.leafIds.has(t.id) ||
                  topic.subject !== t.subject
                )
                  throw Error(
                    "The topic selection changed. Discard this change and review the topics.",
                  );
                return topic;
              });
              const state = learningOf(i.after[0]);
              if (
                confirm(
                  "Set " +
                    live.length +
                    " topics to " +
                    state +
                    " using their latest records?",
                )
              )
                marks.reapply(op, learningChange(live, state));
            })
          }
        >
          Reapply
        </button>
      ) : changed && !op.undo && i.kind === "exam" ? (
        <button
          type="button"
          className="secondary compact"
          onClick={() =>
            perform(() => {
              if (current.scopeStatus === "unknown")
                throw Error(
                  "Discard and choose certainty on the updated exam first.",
                );
              const add = i.topics.filter((t) =>
                i.after.topicIds.includes(t.id),
              );
              const remove = i.topics.filter(
                (t) => !i.after.topicIds.includes(t.id),
              );
              const next = scopeChange(current, add, true, topics);
              if (next.kind !== "exam") return;
              const result = scopeChange(next.after, remove, false, topics);
              if (
                result.kind !== "exam" ||
                (!result.after.topicIds.length &&
                  !confirm("Clear the updated scope and return to Unknown?"))
              )
                return;
              marks.reapply(op, {
                ...result,
                before: current,
                topics: i.topics,
              });
            })
          }
        >
          Reapply
        </button>
      ) : (
        <button
          type="button"
          className="secondary compact"
          onClick={() => perform(() => marks.retry(op))}
        >
          Retry
        </button>
      )}
      <button
        type="button"
        className="secondary compact"
        onClick={() => perform(() => marks.discard(op))}
      >
        Discard
      </button>
    </div>
  );
}
