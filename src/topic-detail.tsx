import { Link } from "react-router-dom";
import { PlanFields } from "./ink-plan";
import { eligible, ActiveSession } from "./ink-revision";
import { InkSelect, InkPopover, options } from "./ink";
import type { Learning } from "./marks";
import { Play, Clock3, CalendarPlus, X } from "lucide-react";
import { TopicNotes } from "./topic-notes";
import { useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import {
  breadcrumb,
  coverageForTopic,
  learningOf,
  type Source,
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
  const { items, edit, removeRecord } = useWorkspace();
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
    <section className="sf-stack linkedRecords">
      {!readOnly && (
        <button className="secondary" onClick={() => open("note")}>
          Add note
        </button>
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
                    void removeRecord(note).catch((failure) =>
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
      <details>
        <summary>Things to practise ({mistakes.length})</summary>
        {!readOnly && (
          <button className="secondary" onClick={() => open("mistake")}>
            Add mistake
          </button>
        )}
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
              <p>
                {mistake.category}
                {mistake.question && " · " + mistake.question}
              </p>
              {mistake.description && <p>{mistake.description}</p>}
              {mistake.cause && <p>Why it happened · {mistake.cause}</p>}
              {mistake.approach && <p>Better approach · {mistake.approach}</p>}
              {mistake.date &&
                history[0]?.outcome !== "Solved independently" && (
                  <p>Next retest · {mistake.date}</p>
                )}
              {history.length > 0 && (
                <details>
                  <summary>Past attempts ({history.length})</summary>
                  {history.map((item) => (
                    <p key={item.id}>
                      {item.date} · {item.outcome}
                      {item.notes && " · " + item.notes}
                    </p>
                  ))}
                </details>
              )}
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
                    Try again
                  </button>
                </div>
              )}
            </details>
          );
        })}
      </details>
      <details>
        <summary>Assessments ({assessments.length})</summary>
        {!readOnly && (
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
        )}
        {assessments.map((assessment) => (
          <p key={assessment.id}>
            {assessment.title} · {assessment.score}/{assessment.maximum} ·{" "}
            {Math.round((100 * assessment.score) / assessment.maximum)}%{" "}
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
      </details>
    </section>
  );
}
export function TopicDetail({
  notebook,
  topic,
  close,
}: {
  notebook?: {
    state: Learning;
    revision: () => void;
    change: (state: Learning) => void;
    through: () => void;
    coverage: ReturnType<typeof coverageForTopic>;
    catchUp: (source: Source, lesson?: Item<"lesson">) => void;
    lesson: (source: Source) => void;
  };
  topic: Item<"topic">;
  close: () => void;
}) {
  const workspace = useWorkspace();
  const { items, topics, lessons, prefs, save, edit, useTimer } = workspace;
  const running = useTimer((state) =>
    Boolean(state.active || state.finish || state.recovered),
  );
  const today = useToday();
  const focus = useFocusLink();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const [planned, setPlanned] = useState<Item<"task">>();
  const [planBase, setPlanBase] = useState(makeBase);
  const [review, setReview] = useState<"normal" | "correct">();
  const operationId = useRef<string | undefined>(undefined);
  const studyDraft = useRef(topic);
  const expectedReview = useRef({
    sequence: topic.revisionSeq ?? 0,
    eventId: topic.schedule?.lastEventId,
  });
  const coverage =
    notebook?.coverage ?? coverageForTopic(topic, lessons, prefs);
  const schedule = topic.schedule;
  const [chosen, setChosen] = useState<Item<"task">["purpose"]>();
  const purpose =
    (chosen === "Revising" && !eligible(topic, today) ? undefined : chosen) ??
    (notebook?.state === "Confident" &&
    schedule &&
    schedule.due <= today &&
    eligible(topic, today)
      ? "Revising"
      : notebook?.state === "Practicing" || notebook?.state === "Confident"
        ? "Practicing"
        : "Learning");
  const purposes = options([
    "Learning",
    "Practicing",
    ...(eligible(topic, today) ? ["Revising"] : []),
  ]);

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
    const data = new FormData(event.currentTarget);
    const outcome = data.get("outcome") as (typeof REVIEW_OUTCOMES)[number];
    if (!outcome) {
      setError("Choose a review outcome.");
      event.currentTarget
        .querySelector<HTMLButtonElement>('[role="combobox"]')
        ?.focus();
      return;
    }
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
  const detail = (
    <div className="sf-stack">
      {!notebook && <p className="muted">{breadcrumb(topic.id, topics)}</p>}
      {topic.archived && (
        <p>Archived topic. Study history and saved references are retained.</p>
      )}
      {!inactive && (
        <>
          {notebook ? (
            <label className="inkStatus">
              Status
              <InkSelect
                label="Status"
                items={options(LEARNING)}
                value={notebook.state}
                onValue={(v) => notebook.change(v as Learning)}
              />
            </label>
          ) : (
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
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          )}
          {notebook && (
            <button
              className="nextReview"
              aria-haspopup="dialog"
              onClick={notebook.revision}
            >
              <Clock3 size={17} />
              {schedule ? (
                <>
                  Next revision <strong>{schedule.due}</strong>
                </>
              ) : (
                "Schedule revision"
              )}{" "}
              <span aria-hidden>›</span>
            </button>
          )}
          {notebook ? (
            <div className="studyActions">
              {running && <ActiveSession />}
              <div className="startAction">
                <button
                  className="primary"
                  onClick={() =>
                    focus(
                      running
                        ? undefined
                        : { subject: topic.subject, topic: topic.id, purpose },
                    )
                  }
                >
                  <Play size={17} />
                  {running
                    ? "Resume active session"
                    : purpose === "Revising"
                      ? "Revise"
                      : purpose === "Practicing"
                        ? "Practice"
                        : notebook.state === "Learning"
                          ? "Continue studying"
                          : "Study"}
                </button>
                {!running && (
                  <InkSelect
                    label="Study purpose"
                    value={purpose}
                    items={purposes}
                    display={<span className="visuallyHidden">{purpose}</span>}
                    onValue={(v) => setChosen(v as typeof purpose)}
                  />
                )}
              </div>
              <InkPopover
                label="Add to plan"
                button={
                  <>
                    <CalendarPlus size={17} />
                    Add to plan
                  </>
                }
              >
                {(dismiss) => (
                  <TopicPlan
                    key={topic.id}
                    topic={topic}
                    dismiss={dismiss}
                    initial={purpose}
                    base={planBase}
                    completed={(task) => {
                      setPlanned(task);
                      setPlanBase(makeBase());
                    }}
                  />
                )}
              </InkPopover>
              {planned && (
                <div role="status">
                  Added · {planned.date} · {planned.minutes} min ·{" "}
                  {planned.purpose} <Link to="/planner">View Planner</Link>
                </div>
              )}
            </div>
          ) : (
            <div className="actions">
              {running ? (
                <button
                  className="primary"
                  onClick={() => {
                    close();
                    focus();
                  }}
                >
                  Resume focus
                </button>
              ) : (
                (["Learning", "Practicing", "Revising"] as const).map(
                  (purpose, i) => (
                    <button
                      key={purpose}
                      className={i === 0 ? "primary" : "secondary"}
                      disabled={busy || (i === 2 && !schedule)}
                      onClick={() => {
                        close();
                        focus({
                          subject: topic.subject,
                          topic: topic.id,
                          purpose,
                        });
                      }}
                    >
                      {["Study", "Practice", "Revise"][i]}
                    </button>
                  ),
                )
              )}
            </div>
          )}

          {!notebook && (
            <div>
              {!notebook &&
                (schedule ? (
                  <p>
                    Next review <strong>{schedule.due}</strong>
                  </p>
                ) : (
                  <p>
                    Review schedule starts when you mark this topic as learned.
                  </p>
                ))}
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
          )}
          {notebook && <TopicNotes topic={topic} />}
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
                      notebook
                        ? notebook.catchUp(source)
                        : void run(() =>
                            workspace.markCatchUp(
                              coverage[source].missed.map(
                                (lesson) => lesson.id,
                              ),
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
                        notebook
                          ? notebook.catchUp(source, lesson)
                          : void run(() =>
                              workspace.markCatchUp(
                                [lesson.id],
                                topic.id,
                                false,
                              ),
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
              <label>
                Review outcome
                <select
                  name="outcome"
                  defaultValue={review === "correct" ? history[0]?.outcome : ""}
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
              {review === "normal" && (
                <>
                  <label>
                    Review minutes
                    <input type="number" min={1} max={1440} name="minutes" />
                  </label>
                  <label>
                    Review note
                    <textarea name="note" maxLength={500} />
                  </label>
                </>
              )}
              <div className="actions">
                <button className="primary" disabled={busy}>
                  {" "}
                  {review === "correct" ? "Save correction" : "Save review"}
                </button>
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
          {!notebook && (
            <details>
              <summary>Study note and practice reference</summary>
              <form
                className="sf-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  void run(async () => {
                    const updated = {
                      ...studyDraft.current,
                      studyNote:
                        String(data.get("studyNote") || "") || undefined,
                      practiceReference:
                        String(data.get("practiceReference") || "") ||
                        undefined,
                      reviewMinutes:
                        Number(data.get("reviewMinutes")) || undefined,
                    };
                    await save(updated, studyDraft.current);
                    studyDraft.current = updated;
                  }, "Topic details saved.");
                }}
              >
                <label>
                  Study note
                  <textarea
                    name="studyNote"
                    maxLength={2000}
                    defaultValue={studyDraft.current.studyNote}
                  />
                </label>
                <label>
                  Practice reference
                  <input
                    name="practiceReference"
                    maxLength={500}
                    defaultValue={studyDraft.current.practiceReference}
                  />
                </label>
                {topic.practiceReference &&
                  /^https?:\/\//i.test(topic.practiceReference) && (
                    <a
                      href={topic.practiceReference}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open practice reference
                    </a>
                  )}
                <label>
                  Review estimate in minutes
                  <input
                    type="number"
                    name="reviewMinutes"
                    min={1}
                    max={120}
                    defaultValue={studyDraft.current.reviewMinutes}
                  />
                </label>
                <button className="secondary" disabled={busy}>
                  Save topic details
                </button>
              </form>
            </details>
          )}
        </>
      )}
      {notebook ? (
        <ContextRecords subject={topic.subject} topic={topic.id} />
      ) : (
        <ContextRecords
          subject={topic.subject}
          topic={topic.id}
          close={close}
          readOnly={inactive}
        />
      )}
      {notebook && (
        <details>
          <summary>Lesson history</summary>
          {sources.map((source) => (
            <button
              key={source}
              className="secondary"
              onClick={() => notebook.lesson(source)}
            >
              {sourceLabels[source]} · {coverage[source].observations.length}{" "}
              records
            </button>
          ))}
        </details>
      )}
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
        {!notebook &&
          !inactive &&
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
      {notebook && (
        <button className="through" onClick={notebook.through}>
          Select through here
        </button>
      )}
      {!topic.archived && (
        <details>
          <summary>More topic actions</summary>
          <div className="actions">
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
            {!branch && (
              <p>
                Adding a subtopic makes this topic a group. Only its children
                can receive new marks. Topics with linked history may need a
                separate sibling instead.
              </p>
            )}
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
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </div>
  );
  if (notebook)
    return (
      <aside role="region" aria-label={topic.title} className="inkDetail">
        <header>
          <h2>{topic.title}</h2>
          <button aria-label="Close details" onClick={close}>
            <X size={17} />
          </button>
        </header>
        {detail}
      </aside>
    );
  return (
    <StudyDialog title={topic.title} close={close} busy={busy}>
      {detail}
    </StudyDialog>
  );
}

function TopicPlan({
  topic,
  dismiss,
  initial,
  base,
  completed,
}: {
  topic: Item<"topic">;
  dismiss: () => void;
  initial: string;
  base: ReturnType<typeof makeBase>;
  completed: (task: Item<"task">) => void;
}) {
  const { saveMarks } = useWorkspace();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="sf-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget);
        setBusy(true);
        try {
          const task: Item<"task"> = {
            ...base,
            kind: "task",
            subject: topic.subject,
            track: "al-2028",
            topic: topic.id,
            title: topic.title,
            priority: "Normal",
            date: String(data.get("date")),
            minutes: Number(data.get("minutes")),
            purpose: data.get("purpose") as Item<"task">["purpose"],
          };
          await saveMarks([task], [topic]);
          completed(task);
          dismiss();
        } catch (e) {
          setError(String(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <strong>{topic.title}</strong>
      <PlanFields initial={initial} minutes={topic.reviewMinutes ?? 30} />
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        Add study
      </button>
    </form>
  );
}
