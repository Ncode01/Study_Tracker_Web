import { useLeaveGuard } from "./use-leave-guard";
import { useStartFocus } from "./study-ui";
import { useLocation } from "react-router-dom";
import type { FinishDraft } from "./timer";
import { freezeOrdinaryFinish, inspectFrozenFinish } from "./focus-finish";
import { SingleTopic } from "./topic-picker";
import { profileFor } from "./pilot";
import { useEffect, useState } from "react";
import { PageHeader } from "./dashboard";
import {
  breadcrumb,
  learningOf,
  nextTopicSchedule,
  reviewEstimate,
} from "./al";
import { dayKey, formatDuration, shiftDay } from "./calculations";
import {
  itemsOf,
  LEARNING,
  MAX_REVIEW_INTERVAL_DAYS,
  PURPOSES,
  REVIEW_OUTCOMES,
  validApprovedReviewDue,
  type Item,
} from "./domain";
import { cap, elapsed } from "./timer";
import { useWorkspace } from "./workspace";
import { recoveryRemaining, taskCompleted } from "./planning";

const approvedDueError =
  "Choose a next revision date within 365 days after the review.";

export function TimerDriver() {
  const { useTimer } = useWorkspace();
  useEffect(() => {
    const update = () => {
      const timer = useTimer.getState();
      if (timer.timerWritable) timer.transition();
    };
    const checkpoint = () => {
      update();
      const timer = useTimer.getState();
      if (timer.timerWritable) timer.checkpoint();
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
  const {
    items,
    topics,
    prefs,
    saveAcademic,
    useTimer,
    sync,
    edit,
    timerOwnership,
    retryTimerOwnership,
  } = workspace;
  const pilot = profileFor(workspace.username);
  const timer = useTimer();
  const { active, config, recovered, finish } = timer;
  const [clock, setClock] = useState(0),
    [busy, setBusy] = useState(false);
  const begin = useStartFocus();
  const [details, update] = useState<Partial<FinishDraft>>({});
  useLeaveGuard(
    !!pilot && !!active && !finish && Object.values(details).some(Boolean),
  );
  const [error, setError] = useState<string>(useLocation().state?.error ?? ""),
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
    !archived && active?.purpose === "Revising" && !finish?.practice && !finish?.partialReview;
  const lesson = active?.work?.kind === "recovery"
    ? itemsOf(items, "lesson").find(({ id }) => id === active.work?.id)
    : undefined;
  const recording = active?.work?.kind === "recording"
    ? itemsOf(items, "occurrence").find(({ id }) => id === active.work?.id)
    : undefined;
  const recordingSeries = recording && itemsOf(items, "commitment").find(({ id }) => id === recording.series);
  const pendingScope = lesson ? recoveryRemaining(lesson, items) : [];
  const resource = lesson?.resource ?? recording?.resource;
  const today = finish?.reviewDate ?? (finish ? dayKey(new Date(finish.ended)) : dayKey());
  const enrolling = !revising && topicCanChange && !activeTopic.schedule && finish?.learned;
  const invalidApprovedDue =
    (revising || enrolling) &&
    finish?.approvedDue !== undefined &&
    !validApprovedReviewDue(today, finish.approvedDue);
  const reviewError =
    revising &&
    (!topicCanChange ||
      !activeTopic?.schedule ||
      today <=
        (activeTopic.schedule.lastReviewed ?? activeTopic.schedule.enrolled) ||
      (active?.revisionExpected !== undefined &&
        active.revisionExpected !== (activeTopic.revisionSeq ?? 0)));
  const plan = itemsOf(items, "task").find(
    (task) => task.id === (active?.planId ?? active?.task),
  );
  const unfinishedPlan = plan && !taskCompleted(plan, items) ? plan : undefined;
  const activeSubject = subjects.find((item) => item.id === active?.subject);
  const activePath = activeTopic && breadcrumb(activeTopic.id, topics);
  const requireTimerOwner = () => {
    if (!useTimer.getState().timerWritable)
      throw new Error("Timer ownership was lost. The draft was not changed; reacquire timer control to continue.");
  };
  function start() {
    setMessage("");
    if (!subject) return;
    const usable = config.track === "al-2028" && config.subject === subject.id;
    setError(
      begin({
        ...config,
        subject: subject.id,
        topic: pilot ? config.topic : leaf?.id,
        reviewCycle: usable ? config.reviewCycle : undefined,
        purpose,
        task: usable ? config.task : undefined,
        planId: usable ? config.planId : undefined,
        block: usable ? config.block : undefined,
      }),
    );
    setClock(performance.now());
  }
  async function saveFinish() {
    if (!useTimer.getState().timerWritable) {
      setError("Timer ownership was lost. The draft was not changed; reacquire timer control to continue.");
      return;
    }
    const finish = useTimer.getState().finish;
    if (
      !active ||
      !finish ||
      finish.sessionId !== active.id ||
      busy ||
      (pilot && (sync === "Offline" || sync === "Cached"))
    )
      return;
    const reviewDate = finish.reviewDate ?? dayKey(new Date(finish.ended));
    if (
      !finish.commitBundle &&
      (revising || enrolling) &&
      !finish.practice &&
      finish.approvedDue !== undefined &&
      !validApprovedReviewDue(reviewDate, finish.approvedDue)
    ) {
      setError(approvedDueError);
      return;
    }
    setBusy(true);
    setError("");
    const draft = {
      ...finish,
      saveStarted: true,
      reviewDate,
      intervals: finish.intervals ?? prefs.intervals,
    };
    timer.updateFinish(draft);
    try {
      requireTimerOwner();
      const legacySession = workspace.allRecords.find(
        (item) => item.id === active.id && item.kind === "session",
      );
      if (
        !draft.commitBundle &&
        legacySession &&
        sync === "Synced" &&
        !revising
      ) {
        throw new Error(
          "This session was already saved by an older timer draft. It was not changed. Use the separate topic action below if you still want to apply the selected learning status.",
        );
      }
      const started = new Date(active.started).toISOString();
      const session: Item<"session"> = {
        id: active.id,
        created: started,
        kind: "session",
        classification: recordingSeries?.activity === "required-recording" ? "formal-class" : "independent-study",
        work: active.work,
        paperStudy: plan?.assessment ? { assessment: plan.assessment, activity: "correction" }
          : plan?.retestOf ? { assessment: plan.retestOf, activity: "retest" } : undefined,
        recoveredTopicIds: draft.recoveredTopicIds,
        topicIds: (lesson?.topicIds ?? recording?.topicIds)?.filter((id) =>
          topics.leafIds.has(id) && topics.byId.get(id)?.subject === active.subject),
        resolved: recording && draft.completePlan ? true : undefined,
        revisionCycle: active.purpose === "Revising" && !draft.practice ? (active.reviewCycle ?? active.revisionExpected) : undefined,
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
        intervals: draft.studyIntervals,
        mode: active.mode,
        notes:
          [active.goal, draft.notes].filter(Boolean).join("\n") || undefined,
      };
      if (draft.commitBundle) {
        if (draft.commitBundle.blockedOptional)
          throw new Error(draft.commitBundle.blockedOptional + " Save measured time only to leave that optional choice unapplied.");
        requireTimerOwner();
        await saveAcademic(draft.commitBundle.changes, draft.commitBundle.baselines);
        requireTimerOwner();
      } else if (revising && !draft.practice) {
        if (!draft.outcome || !active.topic)
          throw new Error("Choose a review outcome or save as practice.");
        requireTimerOwner();
        await workspace.submitTopicReview({
          topicId: active.topic,
          eventId: active.id + "-review",
          expected: active.revisionExpected ?? activeTopic?.revisionSeq ?? 0,
          outcome: draft.outcome,
          date: draft.reviewDate,
          intervals: draft.intervals,
          approvedDue: draft.approvedDue,
          session,
          note: draft.notes,
        });
        requireTimerOwner();
      } else if (draft.learned && topicCanChange && !activeTopic.schedule && !archived) {
        requireTimerOwner();
        await workspace.enrollTopic({
          topicId: activeTopic.id,
          eventId: active.id + "-learned",
          expected: active.revisionExpected ?? activeTopic.revisionSeq ?? 0,
          date: draft.reviewDate,
          intervals: draft.intervals,
          approvedDue: draft.approvedDue,
          session,
        });
        requireTimerOwner();
      } else {
        if (!draft.commitBundle) {
          if (sync !== "Synced")
            throw new Error("Wait for records to finish syncing before freezing this save.");
          const bundle = freezeOrdinaryFinish({
            active,
            draft,
            goal: active.goal,
            archived,
            leafTopicIds: topics.leafIds,
            allRecords: workspace.allRecords,
          });
          timer.updateFinish({ commitBundle: bundle, saveStarted: true });
          draft.commitBundle = bundle;
          if (bundle.blockedOptional)
            throw new Error(bundle.blockedOptional + " Save measured time only to leave that optional choice unapplied.");
        }
        requireTimerOwner();
        await saveAcademic(draft.commitBundle.changes, draft.commitBundle.baselines);
        requireTimerOwner();
      }
      update({});
      timer.clear();
      if (pilot)
        timer.setConfig({
          goal: "",
          planId: undefined,
          block: undefined,
          task: undefined,
          work: undefined,
          revisionExpected: undefined,
          reviewCycle: undefined,
          purpose: "Learning",
        });
      setMessage(
        archived
          ? "Session saved in the legacy archive."
          : pilot
            ? "Session saved. " +
              (draft.seconds >= 60
                ? formatDuration(draft.seconds) +
                  " " +
                  (draft.seconds % 60) +
                  "s"
                : formatDuration(draft.seconds))
            : "Session saved.",
      );
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  }
  const values = finish ?? details;
  const legacySavedSession = Boolean(
    finish?.saveStarted &&
    !finish.commitBundle &&
    sync === "Synced" &&
    workspace.allRecords.some((item) => item.id === active?.id && item.kind === "session") &&
    !revising,
  );
  const measuredOnlyDisposition = finish?.commitBundle
    ? inspectFrozenFinish(finish.commitBundle, workspace.allRecords)
    : undefined;
  async function saveMeasuredOnly() {
    if (!useTimer.getState().timerWritable) {
      setError("Timer ownership was lost. The draft was not changed; reacquire timer control to continue.");
      return;
    }
    const currentFinish = useTimer.getState().finish;
    const bundle = currentFinish?.commitBundle;
    if (!active || !bundle || busy || sync !== "Synced") return;
    setBusy(true);
    setError("");
    try {
      const result = inspectFrozenFinish(bundle, workspace.allRecords);
      if (result === "all-saved") {
        update({});
        timer.clear();
        if (pilot)
          timer.setConfig({
            goal: "",
            planId: undefined,
            block: undefined,
            task: undefined,
            work: undefined,
            revisionExpected: undefined,
            reviewCycle: undefined,
            purpose: "Learning",
          });
        setMessage("The measured session and selected updates are already saved.");
        return;
      }
      if (result === "session-conflict")
        throw new Error("A different session now uses this ID. No records were changed; reload the workspace to resolve it.");
      if (result === "session-saved-optional-diff") {
        update({});
        timer.clear();
        if (pilot)
          timer.setConfig({
            goal: "",
            planId: undefined,
            block: undefined,
            task: undefined,
            work: undefined,
            revisionExpected: undefined,
            reviewCycle: undefined,
            purpose: "Learning",
          });
        setMessage("The measured session is already saved. Current topic or plan state differs from the frozen request; no optional record was changed by this action. Review those records before deciding what to do next.");
        return;
      }
      requireTimerOwner();
      await saveAcademic([bundle.session], []);
      requireTimerOwner();
      update({});
      timer.clear();
      if (pilot)
        timer.setConfig({
          goal: "",
          planId: undefined,
          block: undefined,
          task: undefined,
          work: undefined,
          revisionExpected: undefined,
          reviewCycle: undefined,
          purpose: "Learning",
        });
      setMessage(bundle.blockedOptional
        ? "Measured session saved. " + bundle.blockedOptional
        : "Measured session saved. Optional topic or plan records were left untouched by this action; review their current state.");
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  }
  async function applyLegacyTopicChoice() {
    if (!useTimer.getState().timerWritable) {
      setError("Timer ownership was lost. The draft was not changed; reacquire timer control to continue.");
      return;
    }
    const currentFinish = useTimer.getState().finish;
    const currentTopic = workspace.allRecords.find(
      (item) => item.id === active?.topic && item.kind === "topic",
    );
    if (!currentFinish?.learning || currentFinish.learned || !currentTopic || currentTopic.kind !== "topic") return;
    if (!window.confirm(`This topic is currently ${learningOf(currentTopic)}. Apply the selected status ${currentFinish.learning} as a separate change? The saved session will remain unchanged.`)) return;
    setBusy(true);
    setError("");
    try {
      requireTimerOwner();
      await workspace.saveTopicLearning(currentTopic, currentFinish.learning);
      requireTimerOwner();
      setMessage("The selected topic learning status was saved separately. The existing session was left unchanged.");
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  }
  const patch = (v: Partial<FinishDraft>) =>
    finish ? timer.updateFinish(v) : update((prev) => ({ ...prev, ...v }));
  const detailFields = (
    <div className="sf-form">
      {" "}
      <label>
        Session note
        <textarea
          maxLength={500}
          value={values.notes ?? ""}
          disabled={busy || values.saveStarted}
          onChange={(event) => patch({ notes: event.target.value })}
        />
      </label>
      {!revising && !archived && topicCanChange && (
        <>
          {!activeTopic.schedule && (
            <label className="sf-inline">
              <input
                type="checkbox"
                checked={!!values.learned}
                disabled={busy || values.saveStarted}
                onChange={(event) =>
                  patch({
                    learned: event.target.checked,
                    learning: undefined,
                    approvedDue: undefined,
                  })
                }
              />{" "}
              Mark as learned
            </label>
          )}
          {!values.learned && (
            <label>
              Update learning
              <select
                value={values.learning ?? ""}
                disabled={busy || values.saveStarted}
                onChange={(event) =>
                  patch({
                    learning: (event.target.value ||
                      undefined) as typeof values.learning,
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
      {lesson && pendingScope.map((id) => (
        <label className="sf-inline" key={id}>
          <input type="checkbox" disabled={busy || values.saveStarted} checked={values.recoveredTopicIds?.includes(id) ?? false}
            onChange={(event) => patch({ recoveredTopicIds: event.target.checked
              ? [...(values.recoveredTopicIds ?? []), id]
              : values.recoveredTopicIds?.filter((entry) => entry !== id) })} />
          Recovered {topics.byId.get(id)?.title ?? id}
        </label>
      ))}
      {active?.purpose === "Revising" && !values.practice && (
        <label className="sf-inline">
          <input type="checkbox" disabled={busy || values.saveStarted} checked={Boolean(values.partialReview)}
            onChange={(event) => patch({ partialReview: event.target.checked })} />
          Leave this review pending
        </label>
      )}
      {(recording || (unfinishedPlan && !active?.work && active?.purpose !== "Revising")) && (
        <label className="sf-inline">
          <input
            type="checkbox"
            checked={!!values.completePlan}
            disabled={busy || values.saveStarted}
            onChange={(event) => patch({ completePlan: event.target.checked })}
          />{" "}
          {recording ? "Finish recording" : unfinishedPlan?.assessment
            ? "Mark corrections complete"
            : "Mark plan entry done"}
        </label>
      )}
    </div>
  );
  if (!timer.timerWritable) {
    const controlled = timerOwnership === "other";
    return (
      <>
        <PageHeader title="Focus" />
        <section
          className="panel inset sf-focus sf-stack"
          role={controlled || timerOwnership === "error" ? "alert" : "status"}
        >
          <h2>{controlled ? "Timer is controlled in another tab" : "Checking timer control"}</h2>
          <p>
            {controlled
              ? "Close or sign out of the tab controlling this timer, then retry here. Your timer draft is protected from changes in this tab."
              : timerOwnership === "error"
                ? "Timer ownership could not be checked. Retry before using Focus."
                : "Focus controls stay unavailable until this tab can safely read the timer draft."}
          </p>
          <button
            className="secondary"
            onClick={() => edit("session", { date: dayKey(), subject: subject?.id })}
          >
            Manual entry
          </button>
          {(controlled || timerOwnership === "error") && (
            <button className="secondary" onClick={retryTimerOwnership}>
              Retry timer control
            </button>
          )}
        </section>
      </>
    );
  }
  return (
    <>
      <PageHeader title="Focus" />
      <section
        className="panel inset sf-focus sf-stack"
        data-setup={pilot && !active ? true : undefined}
      >
        {!active && <button className="secondary" onClick={() => edit("session", { date: dayKey(), subject: subject?.id })}>
          Manual entry
        </button>}
        {resource && <a href={resource} target="_blank" rel="noreferrer">Open recording or lesson resource</a>}
        {recordingSeries && <p>{recordingSeries.title}</p>}
        {active?.work && (lesson?.topicIds ?? recording?.topicIds)?.length ? (
          <small>{(lesson?.topicIds ?? recording?.topicIds)?.map((id) => topics.byId.get(id)?.title).filter(Boolean).join(" · ")}</small>
        ) : null}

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
              {pilot ? (
                <div
                  className="actions focusSubjects"
                  role="group"
                  aria-label="Subject"
                >
                  {subjects.map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      className="secondary"
                      aria-pressed={s.id === subject?.id}
                      onClick={() => {
                        if (s.id !== subject?.id) {
                          const linked = items.find(
                            (i) => i.id === (config.task ?? config.block),
                          );
                          const generalPlan =
                            linked &&
                            (linked.kind === "task" ||
                              linked.kind === "block") &&
                            !linked.subject;
                          timer.setConfig({
                            subject: s.id,
                            topic: undefined,
                            ...(!generalPlan
                              ? {
                                  planId: undefined,
                                  task: undefined,
                                  block: undefined,
                                }
                              : {}),
                          });
                        }
                        setError("");
                      }}
                    >
                      {s.title}
                    </button>
                  ))}
                </div>
              ) : (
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
              )}
              {pilot && subject ? (
                <SingleTopic
                  key={subject.id}
                  subject={subject.id}
                  topics={topics}
                  value={config.topic}
                  onChange={(id) => {
                    timer.setConfig({ topic: id || undefined });
                    setError("");
                  }}
                />
              ) : (
                <label>
                  Topic
                  <select
                    value={leaf?.id ?? ""}
                    onChange={(event) =>
                      timer.setConfig({
                        topic: event.target.value || undefined,
                      })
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
              )}{" "}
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
              <details>
                <summary>Intention (optional)</summary>
                <label>
                  Intention
                  <input
                    maxLength={160}
                    placeholder="What would you like to work on?"
                    value={config.goal}
                    onChange={(e) => timer.setConfig({ goal: e.target.value })}
                  />
                </label>
              </details>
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
                  if (useTimer.getState().finish) return;
                  timer.freeze();
                  if (pilot && !archived) {
                    timer.updateFinish(details);
                    if ((!revising || details.partialReview) && !active.work && !details.learned &&
                        !unfinishedPlan?.assessment && !(active.purpose === "Learning" && topicCanChange)) {
                      if (sync === "Offline" || sync === "Cached") timer.updateFinish({ saveStarted: true });
                      else void saveFinish();
                    }
                  }
                } catch (failure) {
                  setError(String(failure));
                }
              }}
            >
              Finish
            </button>
          </div>
        )}
        {pilot && active && !archived && !recovered && !finish && (
          <details>
            <summary>Session details (optional)</summary>
            {detailFields}
          </details>
        )}
        {finish && (
          <div className="sf-form">
            {pilot &&
              revising &&
              activeTopic?.schedule &&
              !reviewError &&
              !finish.saveStarted && (
                <div className="sf-stack">
                  <strong>How did it go?</strong>
                  <small>
                    {finish.approvedDue
                      ? "Choose an outcome to save with your chosen date."
                      : "Choose an outcome to save with its suggested date."}
                  </small>
                  <small>
                    Estimated next revision ·{" "}
                    {formatDuration(reviewEstimate(activeTopic, prefs) * 60)}
                  </small>
                  <details>
                    <summary>
                      {finish.approvedDue
                        ? "Chosen date · " + finish.approvedDue
                        : "Choose a different date"}
                    </summary>
                    <label>
                      Next revision date
                      <input
                        type="date"
                        min={shiftDay(today, 1)}
                        max={shiftDay(today, MAX_REVIEW_INTERVAL_DAYS)}
                        value={finish.approvedDue ?? ""}
                        disabled={busy}
                        onChange={(event) => {
                          timer.updateFinish({
                            approvedDue: event.target.value || undefined,
                          });
                          setError("");
                        }}
                      />
                    </label>
                    <small>Leave blank to use the suggested date.</small>
                  </details>
                  {invalidApprovedDue && <p>{approvedDueError}</p>}
                  <div className="actions">
                    {REVIEW_OUTCOMES.map((outcome) => (
                      <button
                        key={outcome}
                        disabled={
                          busy ||
                          invalidApprovedDue ||
                          sync === "Offline" ||
                          sync === "Cached" ||
                          sync === "Error"
                        }
                        className="secondary"
                        onClick={() => {
                          timer.updateFinish({ outcome });
                          void saveFinish();
                        }}
                      >
                        {outcome} ·{" "}
                        {
                          nextTopicSchedule(
                            activeTopic?.schedule?.stage ?? 0,
                            outcome,
                            today,
                            prefs.intervals,
                          ).due
                        }
                      </button>
                    ))}
                  </div>
                </div>
              )}
            {!pilot && revising && !reviewError && (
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
            {pilot && finish.outcome && (
              <p>Review outcome · {finish.outcome}</p>
            )}
            {pilot && revising && finish.saveStarted && finish.approvedDue && (
              <p>Chosen date · {finish.approvedDue}</p>
            )}
            {reviewError && (
              <p>
                Review is unavailable because this topic changed, was reviewed
                today, or is no longer active.
              </p>
            )}
            {legacySavedSession && (
              <p role="status">
                The measured session is already saved. Its original evidence was left unchanged.
                {finish?.learned && " Use the topic page if you want to make a separate enrollment decision."}
                {finish?.learning && !finish.learned && topicCanChange && (
                  <span>
                    <small>Current topic status: {learningOf(activeTopic)}. Selected status: {finish.learning}.</small>
                    <button className="secondary" disabled={busy} onClick={() => void applyLegacyTopicChoice()}>
                      Review and apply selected topic status separately
                    </button>
                  </span>
                )}
              </p>
            )}
            {revising &&
              !finish.commitBundle &&
              !workspace.allRecords.some((item) => item.id === active?.id) && (
                <button
                  className="secondary"
                  disabled={
                    busy ||
                    (!!pilot && (sync === "Offline" || sync === "Cached"))
                  }
                  onClick={() => {
                    timer.updateFinish({
                      practice: true,
                      saveStarted: false,
                      approvedDue: undefined,
                    });
                    if (pilot) void saveFinish();
                    setError("");
                  }}
                >
                  Save as practice instead
                </button>
              )}
            {detailFields}{" "}
            {(enrolling || (!pilot && revising && !reviewError && finish.outcome)) && (
              <>
                <p>
                  Suggested next revision · {enrolling
                    ? shiftDay(today, 1)
                    : nextTopicSchedule(activeTopic?.schedule?.stage ?? 0, finish.outcome!, today, prefs.intervals).due}
                </p>
                <label>
                  Choose a different date
                  <input
                    type="date"
                    min={shiftDay(today, 1)}
                    max={shiftDay(today, MAX_REVIEW_INTERVAL_DAYS)}
                    value={finish.approvedDue ?? ""}
                    disabled={busy || finish.saveStarted}
                    onChange={(event) => patch({ approvedDue: event.target.value || undefined })}
                  />
                </label>
                {invalidApprovedDue && <p>{approvedDueError}</p>}
              </>
            )}
            {(sync === "Offline" || sync === "Cached") && (
              <p>Timer saved on this device. Connect to save the session.</p>
            )}
            {(!pilot || !revising || finish.saveStarted) && (
              <button
                className="primary"
                disabled={
                  legacySavedSession ||
                  busy ||
                  (!finish.commitBundle && invalidApprovedDue) ||
                  (!finish.commitBundle && revising && !finish.outcome) ||
                  sync === "Offline" ||
                  sync === "Cached"
                }
                onClick={() => void saveFinish()}
              >
                {busy ? "Saving…" : finish.saveStarted ? "Retry save" :
                  enrolling ? "Save session and revision date" : "Save session"}
              </button>
            )}
            {finish.commitBundle && (finish.commitBundle.changes.length > 1 || finish.commitBundle.blockedOptional) && (
              <div className="sf-stack">
                {finish.commitBundle.blockedOptional && <p role="alert">{finish.commitBundle.blockedOptional}</p>}
                {measuredOnlyDisposition === "session-saved-optional-diff" && (
                  <p role="status">Session already saved; optional state differs. Review before making a separate change.</p>
                )}
                <small>
                  This action leaves optional topic and plan records untouched. If the session is already saved, it will report that and leave current optional state for review.
                </small>
                <button className="secondary" disabled={busy || sync !== "Synced" || measuredOnlyDisposition === "session-conflict"} onClick={() => void saveMeasuredOnly()}>
                  {measuredOnlyDisposition === "all-saved" ? "Acknowledge saved updates and close draft"
                    : measuredOnlyDisposition === "session-saved-optional-diff" ? "Close saved session and review optional state"
                      : "Save measured time only"}
                </button>
              </div>
            )}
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
                update({});
                timer.clear();
                if (pilot)
                  timer.setConfig({
                    goal: "",
                    planId: undefined,
                    block: undefined,
                    task: undefined,
                    purpose: "Learning",
                  });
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
