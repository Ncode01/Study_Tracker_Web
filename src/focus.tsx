import { profileFor } from "./pilot";
import { useEffect, useState } from "react";
import { PageHeader } from "./dashboard";
import { breadcrumb, learningOf } from "./al";
import { dayKey } from "./calculations";
import {
  itemsOf,
  LEARNING,
  PURPOSES,
  REVIEW_OUTCOMES,
  type Item,
} from "./domain";
import { cap, elapsed } from "./timer";
import { useWorkspace } from "./workspace";

export function TimerDriver() {
  const { useTimer } = useWorkspace();
  useEffect(() => {
    const update = () => useTimer.getState().transition();
    const checkpoint = () => {
      update();
      useTimer.getState().checkpoint();
    };
    const timer = window.setInterval(update, 250);
    document.addEventListener("visibilitychange", checkpoint);
    window.addEventListener("pagehide", checkpoint);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkpoint);
      window.removeEventListener("pagehide", checkpoint);
    };
  }, [useTimer]);
  return null;
}

export function Focus() {
  const workspace = useWorkspace();
  const { items, topics, prefs, save, user, useTimer, sync } = workspace;
  const pilot = profileFor(workspace.username);
  const timer = useTimer();
  const { active, config, recovered, finish } = timer;
  const [clock, setClock] = useState(0),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [message, setMessage] = useState("");
  useEffect(() => {
    if (!active || finish || recovered || active.runMono === null) return;
    const id = window.setInterval(() => setClock(performance.now()), 200);
    return () => window.clearInterval(id);
  }, [active, finish, recovered]);
  const subjects = itemsOf(items, "subject").sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  const subject =
    subjects.find((item) => item.id === config.subject) ?? subjects[0];
  const selected = topics.byId.get(config.topic ?? "");
  const leaf =
    selected &&
    subject?.id === selected.subject &&
    !selected.archived &&
    !topics.children.has(selected.id)
      ? selected
      : undefined;
  const purpose =
    config.track === "al-2028" ? (config.purpose ?? "Learning") : "Learning";
  const activeTopic = topics.byId.get(active?.topic ?? "");
  const archived = active?.track === "ai-olympiads";
  const focusMs = active
    ? active.phase === "focus" && !recovered
      ? cap(active, elapsed(active, clock))
      : active.accumulated
    : 0;
  const seconds =
    finish?.seconds ??
    Math.floor(
      (active?.phase === "break"
        ? Math.max(0, active.rest * 60000 - (clock - (active.runMono ?? clock)))
        : active && active.mode !== "Stopwatch"
          ? Math.max(0, active.focus * 60000 - (focusMs - active.roundStart))
          : focusMs) / 1000,
    );
  const time = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
  const topicCanChange =
    activeTopic &&
    !activeTopic.archived &&
    !topics.children.has(activeTopic.id);
  const revising =
    !archived && active?.purpose === "Revising" && !finish?.practice;
  const reviewError =
    revising &&
    (!topicCanChange ||
      !activeTopic?.schedule ||
      dayKey() <=
        (activeTopic.schedule.lastReviewed ?? activeTopic.schedule.enrolled) ||
      (active?.revisionExpected !== undefined &&
        active.revisionExpected !== (activeTopic.revisionSeq ?? 0)));
  const plan = itemsOf(items, "task").find(
    (task) => task.id === (active?.planId ?? active?.task),
  );
  const activeSubject = subjects.find((item) => item.id === active?.subject);
  const activePath = activeTopic && breadcrumb(activeTopic.id, topics);
  function start() {
    setMessage("");
    setError("");
    if (
      purpose === "Revising" &&
      (!leaf?.schedule ||
        dayKey() <= (leaf.schedule.lastReviewed ?? leaf.schedule.enrolled))
    ) {
      setError(
        "Choose an enrolled topic that has not been reviewed or enrolled today.",
      );
      return;
    }
    if (!subject) return;
    const usable = config.track === "al-2028" && config.subject === subject.id;
    timer.setConfig({
      track: "al-2028",
      subject: subject.id,
      topic: leaf?.id,
      purpose,
      mode: "Stopwatch",
      revisionExpected: leaf?.revisionSeq ?? 0,
      task: usable ? config.task : undefined,
      planId: usable ? config.planId : undefined,
      block: usable ? config.block : undefined,
      goal: pilot ? config.goal : "",
    });
    setClock(performance.now());
    timer.start(user.uid);
  }
  async function saveFinish() {
    if (!active || !finish || busy) return;
    setBusy(true);
    setError("");
    const draft = {
      ...finish,
      saveStarted: true,
      reviewDate: finish.reviewDate ?? dayKey(),
      intervals: finish.intervals ?? prefs.intervals,
    };
    timer.updateFinish(draft);
    try {
      const started = new Date(active.started).toISOString();
      const session: Item<"session"> = {
        id: active.id,
        created: started,
        kind: "session",
        track: active.track,
        subject: active.subject,
        topic: archived || activeTopic ? active.topic : undefined,
        task: active.task,
        block: active.block,
        planId: active.planId,
        purpose: archived
          ? undefined
          : draft.practice
            ? "Practicing"
            : active.purpose,
        started,
        ended: draft.ended,
        seconds: draft.seconds,
        paused: draft.paused,
        mode: active.mode,
        notes:
          [active.goal, draft.notes].filter(Boolean).join("\n") || undefined,
      };
      if (revising) {
        if (!draft.outcome || !active.topic)
          throw new Error("Choose a review outcome or save as practice.");
        await workspace.submitTopicReview({
          topicId: active.topic,
          eventId: active.id + "-review",
          expected: active.revisionExpected ?? activeTopic?.revisionSeq ?? 0,
          outcome: draft.outcome,
          date: draft.reviewDate,
          intervals: draft.intervals,
          session,
          note: draft.notes,
        });
      } else {
        await save(session, null);
        try {
          if (topicCanChange && !archived) {
            if (draft.learned && !activeTopic.schedule)
              await workspace.enrollTopic({
                topicId: activeTopic.id,
                eventId: active.id + "-learned",
                expected: activeTopic.revisionSeq ?? 0,
                date: dayKey(),
                intervals: draft.intervals,
              });
            else if (
              !draft.learned &&
              draft.learning &&
              learningOf(activeTopic) !== draft.learning
            )
              await workspace.saveTopicLearning(activeTopic, draft.learning);
          }
        } catch (failure) {
          throw new Error(
            "Focus saved. Retry the topic update. " + String(failure),
          );
        }
      }
      if (draft.completePlan && plan && !plan.completed) {
        try {
          await save({ ...plan, completed: draft.ended }, plan);
        } catch (failure) {
          throw new Error(
            "Focus saved. Retry completing the plan. " + String(failure),
          );
        }
      }
      timer.clear();
      if (pilot) timer.setConfig({ goal: "" });
      setMessage(
        archived ? "Session saved in the legacy archive." : "Session saved.",
      );
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeader title="Focus" />
      <section className="panel inset sf-focus sf-stack">
        {active && (
          <div>
            {pilot && active.goal && <p className="scribble">{active.goal}</p>}
            <strong>
              {archived
                ? "Legacy timer"
                : (activeSubject?.title ?? "Focus session")}
            </strong>
            <p>
              {activePath ||
                active.purpose ||
                (active.mode === "Stopwatch" ? "Study session" : active.mode)}
            </p>
          </div>
        )}
        <div className="sf-clock" aria-label="Focus time">
          {time}
        </div>
        {!active && (
          <>
            <div className="sf-fields">
              <label>
                Subject
                <select
                  value={subject?.id ?? ""}
                  onChange={(event) =>
                    timer.setConfig({
                      subject: event.target.value,
                      topic: undefined,
                      planId: undefined,
                      task: undefined,
                      block: undefined,
                    })
                  }
                >
                  {!subjects.length && (
                    <option value="">No subject available</option>
                  )}
                  {subjects.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Topic
                <select
                  value={leaf?.id ?? ""}
                  onChange={(event) =>
                    timer.setConfig({ topic: event.target.value || undefined })
                  }
                >
                  <option value="">General subject study</option>
                  {(subject ? topics.under(subject.id) : []).map((topic) => (
                    <option value={topic.id} key={topic.id}>
                      {breadcrumb(topic.id, topics)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Purpose
                <select
                  value={purpose}
                  onChange={(event) =>
                    timer.setConfig({
                      track: "al-2028",
                      purpose: event.target.value as typeof purpose,
                    })
                  }
                >
                  {PURPOSES.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
            </div>
            {pilot && (
              <label>
                Intention (optional)
                <input
                  maxLength={160}
                  placeholder="What would you like to work on?"
                  value={config.goal}
                  onChange={(e) => timer.setConfig({ goal: e.target.value })}
                />
              </label>
            )}
            <button className="primary" onClick={start} disabled={!subject}>
              Start focus
            </button>
          </>
        )}
        {active && recovered && (
          <div className="recovery sf-stack">
            <p>
              The timer was interrupted. Count the elapsed time since the last
              checkpoint?
            </p>
            <div className="actions">
              <button className="secondary" onClick={() => timer.resolve(true)}>
                Count elapsed time
              </button>
              <button
                className="secondary"
                onClick={() => timer.resolve(false)}
              >
                Keep previous time
              </button>
            </div>
          </div>
        )}
        {active && !finish && !recovered && (
          <div className="actions">
            <button
              className="secondary"
              onClick={() => {
                setClock(performance.now());
                if (active.runMono === null) timer.resume();
                else timer.pause();
              }}
            >
              {active.runMono === null ? "Resume" : "Pause"}
            </button>
            <button
              className="primary"
              onClick={() => {
                setError("");
                try {
                  timer.freeze();
                } catch (failure) {
                  setError(String(failure));
                }
              }}
            >
              Finish
            </button>
          </div>
        )}
        {finish && (
          <div className="sf-form">
            {revising && !reviewError && (
              <label>
                Review outcome
                <select
                  value={finish.outcome ?? ""}
                  disabled={busy || finish.saveStarted}
                  onChange={(event) =>
                    timer.updateFinish({
                      outcome: event.target.value as typeof finish.outcome,
                    })
                  }
                >
                  <option value="" disabled>
                    Choose outcome
                  </option>
                  {REVIEW_OUTCOMES.map((outcome) => (
                    <option key={outcome}>{outcome}</option>
                  ))}
                </select>
              </label>
            )}
            {reviewError && (
              <p>
                Review is unavailable because this topic changed, was reviewed
                today, or is no longer active.
              </p>
            )}
            {revising &&
              !workspace.allRecords.some((item) => item.id === active?.id) && (
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    timer.updateFinish({ practice: true, saveStarted: false });
                    setError("");
                  }}
                >
                  Save as practice instead
                </button>
              )}
            <label>
              Session note
              <textarea
                maxLength={500}
                value={finish.notes ?? ""}
                disabled={busy || finish.saveStarted}
                onChange={(event) =>
                  timer.updateFinish({ notes: event.target.value })
                }
              />
            </label>
            {!revising && !archived && topicCanChange && (
              <>
                {!activeTopic.schedule && (
                  <label className="sf-inline">
                    <input
                      type="checkbox"
                      checked={!!finish.learned}
                      disabled={busy}
                      onChange={(event) =>
                        timer.updateFinish({
                          learned: event.target.checked,
                          learning: undefined,
                        })
                      }
                    />{" "}
                    Mark as learned
                  </label>
                )}
                {!finish.learned && (
                  <label>
                    Update learning
                    <select
                      value={finish.learning ?? ""}
                      disabled={busy}
                      onChange={(event) =>
                        timer.updateFinish({
                          learning: (event.target.value ||
                            undefined) as typeof finish.learning,
                        })
                      }
                    >
                      <option value="">Keep current status</option>
                      {LEARNING.map((status) => (
                        <option key={status}>{status}</option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
            {plan && !plan.completed && (
              <label className="sf-inline">
                <input
                  type="checkbox"
                  checked={!!finish.completePlan}
                  disabled={busy}
                  onChange={(event) =>
                    timer.updateFinish({ completePlan: event.target.checked })
                  }
                />{" "}
                Mark plan entry done
              </label>
            )}
            {(sync === "Offline" || sync === "Cached") && (
              <p>Timer saved on this device. Connect to save the session.</p>
            )}
            <button
              className="primary"
              disabled={
                busy ||
                (revising && !finish.outcome) ||
                sync === "Offline" ||
                sync === "Cached"
              }
              onClick={() => void saveFinish()}
            >
              {busy ? "Saving…" : "Save session"}
            </button>
          </div>
        )}
        {active && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  finish?.saveStarted
                    ? "Clear this local timer draft? Any saved session will remain."
                    : "Discard this timer?",
                )
              ) {
                timer.clear();
                if (pilot) timer.setConfig({ goal: "" });
                setError("");
              }
            }}
          >
            {finish?.saveStarted ? "Clear timer draft" : "Discard timer"}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
      </section>
    </>
  );
}
