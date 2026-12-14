import { useSyncExternalStore, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useWorkspace } from "./workspace";
import { scopeChange, type Operation } from "./marks";
import { itemsOf } from "./domain";
import { equal } from "./equal";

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
        <div className="syncNotice" role={failed ? "alert" : undefined}>
          {failed ? (
            <Failure key={failed.id} op={failed} perform={perform} />
          ) : slow && waiting ? (
            <span>Still waiting for confirmation. Keep this tab open.</span>
          ) : (
            marks.undoable && (
              <>
                {marks.undoable.topics.length} changed
                <button onClick={() => perform(() => marks.undo())}>
                  Undo
                </button>
                <button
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
  const { marks, topics, items } = useWorkspace(),
    i = op.intent;
  const current =
    i.kind === "exam"
      ? itemsOf(items, "exam").find((e) => e.id === i.before.id && !e.archived)
      : undefined;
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
      <p>{op.error}</p>
      <details>
        <summary>
          {i.topics.length === 1
            ? i.topics[0].title
            : i.topics.length + " topics"}
        </summary>
        {i.topics.map((t, n) => (
          <p key={t.id}>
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
                  : i.kind === "catchUp"
                    ? "Catch-up"
                    : "Attendance"}
          </p>
        ))}
      </details>
      {changed && (
        <p>
          Latest · {current.title} · {current.scopeStatus} ·{" "}
          {current.topicIds.length} topics · {current.date ?? "Date unknown"}
        </p>
      )}
      {changed && !op.undo && i.kind === "exam" ? (
        <button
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
        <button onClick={() => perform(() => marks.retry(op))}>Retry</button>
      )}
      <button onClick={() => perform(() => marks.discard(op))}>
        {changed ? "Discard" : "Dismiss"}
      </button>
    </div>
  );
}
