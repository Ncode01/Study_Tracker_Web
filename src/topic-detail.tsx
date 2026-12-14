import { useLeaveGuard } from "./use-leave-guard";
import { profileFor } from "./pilot";

import { useEffect, useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import {
  breadcrumb,
  coverageForTopic,
  learningOf,
  sourceLabels,
  sources,
} from "./al";
import { formatDuration } from "./calculations";
import {
  itemsOf,
  LEARNING,
  makeBase,
  REVIEW_OUTCOMES,
  type Item,
} from "./domain";
import { StudyDialog, useFocusLink, useToday } from "./study-ui";
import { useWorkspace } from "./workspace";

export function ContextRecords({
  subject,
  topic,
  close,
  readOnly = false,
}: {
  subject: string;
  topic?: string;
  close?: () => void;
  readOnly?: boolean;
}) {
  const { items, edit, remove } = useWorkspace();
  const [error, setError] = useState("");
  const context = { track: "al-2028", subject, topic };
  const notes = itemsOf(items, "note").filter(
    (item) => item.subject === subject && item.topic === topic,
  );
  const mistakes = itemsOf(items, "mistake").filter(
    (item) => item.subject === subject && item.topic === topic,
  );
  const assessments = itemsOf(items, "assessment").filter(
    (item) =>
      item.subject === subject &&
      (topic
        ? item.topic === topic || item.topicIds?.includes(topic)
        : !item.topic && !item.topicIds?.length),
  );
  const retests = itemsOf(items, "retest").sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      b.created.localeCompare(a.created) ||
      b.id.localeCompare(a.id),
  );
  function open(
    kind: "note" | "mistake" | "retest" | "assessment",
    record?: Item,
    extra?: Record<string, unknown>,
  ) {
    close?.();
    edit(kind, { ...context, ...extra }, record);
  }
  return (
    <section className="sf-stack">
      {!readOnly && (
        <div className="actions">
          <button className="secondary" onClick={() => open("note")}>
            Add note
          </button>
          <button className="secondary" onClick={() => open("mistake")}>
            Add mistake
          </button>
          <button
            className="secondary"
            onClick={() =>
              open(
                "assessment",
                undefined,
                topic ? { topicIds: [topic] } : undefined,
              )
            }
          >
            Add assessment
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {notes.map((note) => (
        <details key={note.id}>
          <summary>Note · {note.title}</summary>
          <ReactMarkdown disallowedElements={["img"]}>
            {note.content}
          </ReactMarkdown>
          {note.reference && (
            <a href={note.reference} rel="noreferrer" target="_blank">
              Reference
            </a>
          )}
          {!readOnly && (
            <div className="actions">
              <button className="secondary" onClick={() => open("note", note)}>
                Edit note
              </button>
              <button
                className="secondary"
                onClick={() => {
                  if (confirm("Delete this note?"))
                    void remove([note.id]).catch((failure) =>
                      setError(String(failure)),
                    );
                }}
              >
                Delete note
              </button>
            </div>
          )}
        </details>
      ))}
      {mistakes.map((mistake) => {
        const history = retests.filter((item) => item.mistake === mistake.id);
        return (
          <details key={mistake.id}>
            <summary>
              Mistake · {mistake.title} ·{" "}
              {history[0]?.outcome === "Solved independently"
                ? "Resolved"
                : "Open"}
            </summary>
            {[
              mistake.question,
              mistake.description,
              mistake.cause,
              mistake.approach,
            ]
              .filter(Boolean)
              .map((text, i) => (
                <p key={i}>{text}</p>
              ))}
            {history.map((item) => (
              <p key={item.id}>
                {item.date} · {item.outcome}
                {item.notes && " · " + item.notes}
              </p>
            ))}
            {!readOnly && (
              <div className="actions">
                <button
                  className="secondary"
                  onClick={() => open("mistake", mistake)}
                >
                  Edit mistake
                </button>
                <button
                  className="secondary"
                  onClick={() =>
                    open("retest", undefined, { mistake: mistake.id })
                  }
                >
                  Log retest
                </button>
              </div>
            )}
          </details>
        );
      })}
      {assessments.map((assessment) => (
        <p key={assessment.id}>
          {assessment.title} · {assessment.score}/{assessment.maximum}{" "}
          {!readOnly && (
            <button
              className="secondary"
              onClick={() => open("assessment", assessment)}
            >
              Edit assessment
            </button>
          )}
        </p>
      ))}
    </section>
  );
}
export function TopicDetail({
  topic,
  close: dismiss,
  actions,
}: {
  actions?: React.ReactNode;
  topic: Item<"topic">;
  close: () => void;
}) {
  const workspace = useWorkspace();
  const pilot = profileFor(workspace.username);
  const [dirty, setDirty] = useState(false);
  useLeaveGuard(dirty);
  function close() {
    if (!dirty || confirm("Discard unsaved topic details?")) dismiss();
  }
  const { items, topics, lessons, prefs, save, edit, useTimer } = workspace;
  const running = useTimer((state) => Boolean(state.active));
  const today = useToday();
  const focus = useFocusLink();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const [review, setReview] = useState<"normal" | "correct">();
  const operationId = useRef<string | undefined>(undefined);
  const studyDraft = useRef(topic);
  const [noteVersion, setNoteVersion] = useState(0);
  // A transaction can resolve before its listener publishes the new note.
  const [pendingNote, waitForNote] = useState<Item<"topic">>();
  useEffect(() => {
    if (!pilot || dirty || busy) return;
    if (
      pendingNote &&
      (pendingNote.studyNote !== topic.studyNote ||
        pendingNote.practiceReference !== topic.practiceReference ||
        pendingNote.reviewMinutes !== topic.reviewMinutes)
    )
      return;
    if (pendingNote) waitForNote(undefined);
    if (studyDraft.current !== topic) {
      studyDraft.current = topic;
      setNoteVersion((v) => v + 1);
    }
  }, [topic, pilot, busy, dirty, pendingNote]);
  const expectedReview = useRef({
    sequence: topic.revisionSeq ?? 0,
    eventId: topic.schedule?.lastEventId,
  });
  const coverage = coverageForTopic(topic, lessons, prefs);
  const schedule = topic.schedule;
  const history = itemsOf(items, "topicReview")
    .filter((event) => event.topic === topic.id)
    .sort((a, b) => b.sequence - a.sequence);
  const sessions = itemsOf(items, "session")
    .filter((session) => session.topic === topic.id)
    .sort((a, b) => b.started.localeCompare(a.started))
    .slice(0, 5);
  const branch = topics.children.has(topic.id);
  const inactive = branch || topic.archived;
  const defaults = { track: "al-2028", subject: topic.subject };
  async function run(action: () => Promise<void>, status?: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      if (status) setMessage(status);
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  }
  function setupReview(mode: typeof review) {
    operationId.current = undefined;
    expectedReview.current = {
      sequence: topic.revisionSeq ?? 0,
      eventId: topic.schedule?.lastEventId,
    };
    setReview(mode);
  }
  function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(
      event.currentTarget,
      (event.nativeEvent as SubmitEvent).submitter,
    );
    const outcome = data.get("outcome") as (typeof REVIEW_OUTCOMES)[number];
    const id = (operationId.current ??= makeBase().id);
    const { sequence: expected, eventId } = expectedReview.current;
    if (review === "correct" && eventId) {
      void run(async () => {
        await workspace.correctTopicReview({
          topicId: topic.id,
          eventId,
          correctionId: id,
          outcome,
          expected,
        });
        setupReview(undefined);
      }, "Review corrected. You can adjust your learning status above.");
    } else {
      void run(async () => {
        await workspace.submitTopicReview({
          topicId: topic.id,
          eventId: id,
          expected,
          outcome,
          date: today,
          intervals: prefs.intervals,
          note: String(data.get("note") || "") || undefined,
          minutes: Number(data.get("minutes")) || undefined,
        });
        setupReview(undefined);
      }, "Review saved.");
    }
  }
  function archiveOrDelete() {
    const descendants = (id: string): string[] => [
      id,
      ...(topics.children.get(id) ?? []).flatMap((child) =>
        descendants(child.id),
      ),
    ];
    const ids = descendants(topic.id);
    const set = new Set(ids);
    const tracked = items.some(
      (item) =>
        ("topic" in item && item.topic && set.has(item.topic)) ||
        ("topicIds" in item && item.topicIds?.some((id) => set.has(id))) ||
        (item.kind === "topic" && set.has(item.id) && item.schedule),
    );
    if (
      confirm(
        (tracked ? "Archive" : "Delete") +
          " this " +
          (branch ? "chapter and its descendants?" : "topic?"),
      )
    ) {
      void run(async () => {
        if (tracked) await workspace.archiveTopics(ids);
        else await workspace.remove(ids);
        close();
      });
    }
  }
  const advanced = (
    <>
      <label>
        Practice reference
        <input
          disabled={busy}
          name="practiceReference"
          maxLength={500}
          defaultValue={studyDraft.current.practiceReference}
        />
      </label>
      {topic.practiceReference &&
        /^https?:\/\//i.test(topic.practiceReference) && (
          <a href={topic.practiceReference} target="_blank" rel="noreferrer">
            Open practice reference
          </a>
        )}
      <label>
        Review estimate in minutes
        <input
          type="number"
          disabled={busy}
          name="reviewMinutes"
          min={1}
          max={120}
          defaultValue={studyDraft.current.reviewMinutes}
        />
      </label>
    </>
  );
  const studyForm = (
    <details open={pilot ? true : undefined}>
      <summary>Study note and practice reference</summary>
      <form
        key={noteVersion}
        className="sf-form"
        onChange={() => {
          if (pilot) {
            setDirty(true);
            setMessage("");
            setError("");
          }
        }}
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void run(async () => {
            const original = studyDraft.current;
            const base =
              pilot &&
              topic.studyNote === original.studyNote &&
              topic.practiceReference === original.practiceReference &&
              topic.reviewMinutes === original.reviewMinutes
                ? topic
                : original;
            const updated = {
              ...base,
              studyNote: String(data.get("studyNote") || "") || undefined,
              practiceReference:
                String(data.get("practiceReference") || "") || undefined,
              reviewMinutes: Number(data.get("reviewMinutes")) || undefined,
            };
            await save(updated, base);
            if (pilot) waitForNote(updated);
            setDirty(false);
            studyDraft.current = updated;
          }, "Topic details saved.");
        }}
      >
        <label>
          Study note
          <textarea
            disabled={busy}
            rows={pilot ? 2 : undefined}
            name="studyNote"
            maxLength={2000}
            defaultValue={studyDraft.current.studyNote}
          />
        </label>
        {pilot ? (
          <details>
            <summary>Practice &amp; review estimate</summary>
            {advanced}
          </details>
        ) : (
          advanced
        )}
        <button className="secondary" disabled={busy || (!!pilot && !dirty)}>
          {pilot ? (dirty ? "Save note" : "Saved") : "Save topic details"}
        </button>
        {dirty && error && <p role="alert">{error}</p>}
        {pilot && dirty && (
          <small role="status">{busy ? "Saving…" : "Not saved"}</small>
        )}
      </form>
    </details>
  );
  const reviewFields = (
    <>
      {" "}
      <label>
        Review minutes
        <input
          type="number"
          min={1}
          max={1440}
          name="minutes"
          onKeyDown={(e) => {
            if (pilot && e.key === "Enter") e.preventDefault();
          }}
        />
      </label>
      <label>
        Review note
        <textarea name="note" maxLength={500} />
      </label>
    </>
  );
  const detail = (
    <div className="sf-stack">
      <p className="muted">{breadcrumb(topic.id, topics)}</p>
      {topic.archived && (
        <p>Archived topic. Study history and saved references are retained.</p>
      )}
      {!inactive && (
        <>
          <label>
            My learning
            <select
              value={learningOf(topic)}
              disabled={busy}
              onChange={(event) => {
                const learning = event.target
                  .value as (typeof LEARNING)[number];
                void run(() => workspace.saveTopicLearning(topic, learning));
              }}
            >
              {LEARNING.map((value) => (
                <option key={value} value={value}>
                  {pilot && value === "Practicing" ? "Practising" : value}
                </option>
              ))}
            </select>
          </label>
          <div className="actions">
            {running ? (
              <button
                className="primary"
                disabled={busy || dirty}
                onClick={() => {
                  close();
                  focus();
                }}
              >
                {pilot ? "View timer" : "Resume focus"}
              </button>
            ) : (
              (["Learning", "Practicing", "Revising"] as const).map(
                (purpose, i) => (
                  <button
                    key={purpose}
                    className={i === 0 ? "primary" : "secondary"}
                    disabled={dirty || busy || (i === 2 && !schedule)}
                    onClick={() => {
                      close();
                      focus({
                        subject: topic.subject,
                        topic: topic.id,
                        purpose,
                      });
                    }}
                  >
                    {[pilot ? "Start" : "Study", "Practice", "Revise"][i]}
                  </button>
                ),
              )
            )}
          </div>
          {actions && (
            <fieldset className="topicActions" disabled={dirty || busy}>
              {actions}
            </fieldset>
          )}
          {pilot && studyForm}
          <div>
            {schedule ? (
              <p>
                Next review <strong>{schedule.due}</strong>
              </p>
            ) : (
              <p>
                {pilot
                  ? "Mark as learned to start revision tomorrow."
                  : "Review schedule starts when you mark this topic as learned."}
              </p>
            )}
            <div className="actions">
              {!schedule && (
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    const eventId = (operationId.current ??= makeBase().id);
                    void run(
                      () =>
                        workspace.enrollTopic({
                          topicId: topic.id,
                          expected: topic.revisionSeq ?? 0,
                          eventId,
                          date: today,
                          intervals: prefs.intervals,
                        }),
                      "Enrolled for review.",
                    );
                  }}
                >
                  Mark as learned
                </button>
              )}
              {schedule && (
                <button
                  className="secondary"
                  disabled={
                    busy ||
                    today <= (schedule.lastReviewed ?? schedule.enrolled)
                  }
                  onClick={() => setupReview("normal")}
                >
                  Log review
                </button>
              )}
              {schedule && history[0]?.outcome === "Learned" && (
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Undo enrollment and remove the initial schedule?",
                      )
                    )
                      void run(() => workspace.undoEnrollment(topic));
                  }}
                >
                  Undo enrollment
                </button>
              )}
            </div>
          </div>
          {sources.map((source) => (
            <div key={source}>
              {coverage[source].missed.length > 0 && (
                <p>
                  {sourceLabels[source]} · {coverage[source].missed.length}{" "}
                  outstanding missed lesson(s){" "}
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(() =>
                        workspace.markCatchUp(
                          coverage[source].missed.map((lesson) => lesson.id),
                          topic.id,
                          true,
                        ),
                      )
                    }
                  >
                    Mark {sourceLabels[source]} caught up
                  </button>
                </p>
              )}
              {coverage[source].observations
                .filter((lesson) => lesson.caughtUpTopicIds.includes(topic.id))
                .map((lesson) => (
                  <p key={lesson.id}>
                    {sourceLabels[source]} · {lesson.date} · Caught up{" "}
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(() =>
                          workspace.markCatchUp([lesson.id], topic.id, false),
                        )
                      }
                    >
                      Clear catch-up
                    </button>
                  </p>
                ))}
            </div>
          ))}
          {review && (
            <form className="sf-form sf-box" onSubmit={submitReview}>
              {pilot && review === "normal" ? (
                <div className="actions">
                  {REVIEW_OUTCOMES.map((o) => (
                    <button
                      key={o}
                      name="outcome"
                      value={o}
                      disabled={busy}
                      className="secondary"
                    >
                      {o}
                    </button>
                  ))}
                </div>
              ) : (
                <label>
                  Review outcome
                  <select
                    name="outcome"
                    defaultValue={
                      review === "correct" ? history[0]?.outcome : ""
                    }
                    required
                  >
                    <option value="" disabled>
                      Choose outcome
                    </option>
                    {REVIEW_OUTCOMES.map((result) => (
                      <option key={result}>{result}</option>
                    ))}
                  </select>
                </label>
              )}
              {review === "normal" && (
                <>
                  {pilot ? (
                    <details>
                      <summary>Minutes &amp; note (optional)</summary>
                      {reviewFields}
                    </details>
                  ) : (
                    reviewFields
                  )}{" "}
                </>
              )}
              <div className="actions">
                {(!pilot || review === "correct") && (
                  <button className="primary" disabled={busy}>
                    {" "}
                    {review === "correct" ? "Save correction" : "Save review"}
                  </button>
                )}
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => setupReview(undefined)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
          {!pilot && studyForm}
        </>
      )}
      <div inert={dirty || busy}>
        <ContextRecords
          subject={topic.subject}
          topic={topic.id}
          close={close}
          readOnly={inactive}
        />
      </div>
      <details>
        <summary>Recent study and review history</summary>
        {!history.length && !sessions.length && <p>No history yet.</p>}
        {sessions.map((session) => (
          <p key={session.id}>
            {session.started.slice(0, 10)} · {formatDuration(session.seconds)} ·{" "}
            {session.purpose ?? "Focus"}
            {session.notes && " · " + session.notes}
          </p>
        ))}
        {history.map((event) => (
          <p key={event.id}>
            {event.date} · {event.outcome} · Next {event.after.due}
            {event.note && " · " + event.note}
          </p>
        ))}
        {!inactive &&
          history.length > 0 &&
          history[0].outcome !== "Learned" && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => setupReview("correct")}
            >
              Correct latest review
            </button>
          )}
      </details>
      {!topic.archived && (
        <details>
          <summary>More topic actions</summary>
          <div className="actions" inert={dirty}>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                close();
                edit("topic", defaults, topic);
              }}
            >
              Edit topic
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                close();
                edit("topic", { ...defaults, parent: topic.id });
              }}
            >
              Add subtopic
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={archiveOrDelete}
            >
              Archive or delete topic
            </button>
          </div>
        </details>
      )}
      {!dirty && error && <p role="alert">{error}</p>}
      {!dirty && message && <p role="status">{message}</p>}
    </div>
  );
  return (
    <StudyDialog title={topic.title} close={close} busy={busy}>
      {detail}
    </StudyDialog>
  );
}
