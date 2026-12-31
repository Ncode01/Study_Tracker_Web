import { Minus, Pause, Play, Plus, RotateCcw, Sparkles, Check, Trash2, Lock } from "lucide-react";
import { useLeaveGuard } from "./use-leave-guard";
import { useStartFocus } from "./study-ui";
import { useLocation } from "react-router-dom";
import type { FinishDraft } from "./timer";
import { freezeOrdinaryFinish, inspectFrozenFinish, measuredFocusSession } from "./focus-finish";
import { SingleTopic } from "./topic-picker";
import { palette, profileFor } from "./pilot";
import { subjectGroup } from "./notebook-data";
import { useEffect, useRef, useState } from "react";
import { PageHeader } from "./dashboard";
import {
  breadcrumb,
  learningOf,
  nextTopicSchedule,
  reviewEstimate,
} from "./al";
import { dayKey, formatDuration, shiftDay } from "./calculations";
import {
  isSubjectActiveOn,
  isTemporarySubjectId,
  itemsOf,
  LEARNING,
  MAX_REVIEW_INTERVAL_DAYS,
  PURPOSES,
  REVIEW_OUTCOMES,
  revisionCycleOf,
  validApprovedReviewDue,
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
  const savingFinish = useRef(false);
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
  const todayKey = dayKey();
  const subjects = itemsOf(items, "subject")
    .filter(
      (s) =>
        !isTemporarySubjectId(s.id) ||
        isSubjectActiveOn(s, todayKey) ||
        active?.subject === s.id ||
        config.subject === s.id,
    )
    .sort(
      (a, b) =>
        Number(isTemporarySubjectId(a.id)) - Number(isTemporarySubjectId(b.id)) ||
        a.id.localeCompare(b.id),
    );
  const subject =
    subjects.find((item) => item.id === config.subject) ?? subjects[0];
  const configIsTemp = isTemporarySubjectId(subject?.id);
  const activeIsTemp = isTemporarySubjectId(active?.subject);
  const selected = topics.byId.get(config.topic ?? "");
  const leaf =
    !configIsTemp &&
    selected &&
    subject?.id === selected.subject &&
    !selected.archived &&
    !topics.children.has(selected.id)
      ? selected
      : undefined;
  const purpose =
    !configIsTemp && config.track === "al-2028"
      ? (config.purpose ?? "Learning")
      : undefined;
  const activeTopic = activeIsTemp ? undefined : topics.byId.get(active?.topic ?? "");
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
    !activeIsTemp &&
    activeTopic &&
    !activeTopic.archived &&
    !topics.children.has(activeTopic.id);
  const revising =
    !archived &&
    !activeIsTemp &&
    active?.purpose === "Revising" &&
    !finish?.practice &&
    !finish?.partialReview;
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
        active.revisionExpected !== (activeTopic.revisionSeq ?? 0)) ||
      (active?.reviewCycle !== undefined && active.reviewCycle !== revisionCycleOf(activeTopic)));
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
        topic: configIsTemp ? undefined : pilot ? config.topic : leaf?.id,
        reviewCycle: !configIsTemp && usable ? config.reviewCycle : undefined,
        purpose: configIsTemp ? undefined : purpose,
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
      busy || savingFinish.current ||
      (pilot && (sync === "Offline" || sync === "Cached"))
    )
      return;
    const reviewDate = finish.reviewDate ?? dayKey(new Date(finish.ended));
    if (
      !finish.commitBundle && !finish.reviewSave &&
      (revising || enrolling) &&
      !finish.practice &&
      finish.approvedDue !== undefined &&
      !validApprovedReviewDue(reviewDate, finish.approvedDue)
    ) {
      setError(approvedDueError);
      return;
    }
    savingFinish.current = true;
    setBusy(true);
    setError("");
    const draft = {
      ...finish,
      saveStarted: true,
      reviewDate,
      intervals: finish.intervals ?? prefs.intervals,
    };
    try {
      requireTimerOwner();
      let review = draft.reviewSave;
      if (!review && !draft.commitBundle) {
        if (sync !== "Synced")
          throw new Error("Wait for records to sync before saving this session.");
        const alreadySaved = workspace.allRecords.some(
          (item) => item.id === active.id && item.kind === "session",
        );
        if (alreadySaved && !revising)
          throw new Error("This older timer draft already has a saved session. Review your history before making another change.");

        const bundle = freezeOrdinaryFinish({
          active,
          draft,
          goal: active.goal,
          archived,
          leafTopicIds: topics.leafIds,
          allRecords: workspace.allRecords,
        });
        if (revising || enrolling) {
          const outcome = enrolling ? "Learned" : draft.outcome;
          if (!outcome || !bundle.session.topic || !activeTopic)
            throw new Error("Choose an active topic and a review outcome.");
          if (revising && reviewError && !finish.saveStarted)
            throw new Error("This revision cycle has changed. Save the measured time as practice.");
          review = {
            expected: active.revisionExpected ?? activeTopic.revisionSeq ?? 0,
            outcome,
            session: bundle.session,
          };
          timer.updateFinish({ ...draft, reviewSave: review });
        } else {
          draft.commitBundle = bundle;
          timer.updateFinish({ ...draft, commitBundle: bundle });
        }
      }

      requireTimerOwner();
      if (review) {
        await workspace.submitTopicReview({
          topicId: review.session.topic!,
          eventId: active.id + (review.outcome === "Learned" ? "-learned" : "-review"),
          expected: review.expected,
          outcome: review.outcome,
          date: draft.reviewDate,
          intervals: draft.intervals,
          approvedDue: draft.approvedDue,
          session: review.session,
          note: review.outcome === "Learned" ? undefined : draft.notes,
        });
      } else if (draft.commitBundle) {
        const bundle = draft.commitBundle;
        if (bundle.blockedOptional)
          throw new Error(bundle.blockedOptional + " Review the measured-time option below.");
        await saveAcademic(bundle.changes, bundle.baselines);
      }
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
      savingFinish.current = false;
      setBusy(false);
    }
  }
  const values = finish ?? details;
  const legacySavedSession = Boolean(
    finish?.saveStarted &&
    !finish.commitBundle && !finish.reviewSave &&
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
      await saveAcademic([measuredFocusSession(bundle.session)], []);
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
          className="lined-notes"
          maxLength={500}
          placeholder="Jot key insights, mistakes, or where you left off…"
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
  const dialSubjectColor = palette[subjectGroup(active?.subject ?? subject?.id)];
  const isRunning = Boolean(active && !finish && !recovered && active.runMono !== null);
  const isPaused = Boolean(active && !finish && !recovered && active.runMono === null);
  const activeGoalMs = (active?.phase === "break" ? (active.rest || 5) : (active?.focus || 60)) * 60000;
  const idleGoalMs = (config.mode === "Pomodoro" ? (config.focus || 25) : (config.focus || 60)) * 60000;
  const currentElapsedMs = active
    ? active.phase === "break"
      ? Math.max(0, active.rest * 60000 - (clock - (active.runMono ?? clock)))
      : focusMs - active.roundStart
    : 0;
  const isOvertime = Boolean(
    active &&
      !finish &&
      active.phase === "focus" &&
      active.mode === "Stopwatch" &&
      active.focus > 0 &&
      currentElapsedMs > activeGoalMs,
  );
  const overtimeSeconds = isOvertime ? Math.floor((currentElapsedMs - activeGoalMs) / 1000) : 0;
  const fillPercent = !active
    ? 18
    : active.phase === "break"
      ? Math.max(8, Math.min(100, (currentElapsedMs / Math.max(1, activeGoalMs)) * 100))
      : Math.max(10, Math.min(96, (currentElapsedMs / Math.max(1, activeGoalMs || idleGoalMs)) * 100));
  const statusTone = isOvertime
    ? "overtime"
    : isRunning
      ? "running"
      : isPaused
        ? "paused"
        : "idle";
  const statusLabel = !active
    ? "Ready to focus"
    : finish
      ? "Session frozen · ready to save"
      : recovered
        ? "Interrupted · review time"
        : isOvertime
          ? `Overtime · +${Math.floor(overtimeSeconds / 60)}:${String(overtimeSeconds % 60).padStart(2, "0")} bonus`
          : active.phase === "break"
            ? `Break · ${active.rest}m rest`
            : isRunning
              ? `${active.mode} · recording`
              : `${active.mode} · paused`;
  const clockDisplay = !active
    ? `${String(config.focus).padStart(2, "0")}:00`
    : time;
  const dialSubLabel = !active
    ? `${config.mode} target`
    : finish
      ? "Locked duration"
      : active.mode === "Stopwatch"
        ? `Goal ${active.focus}m`
        : active.phase === "break"
          ? "Rest remaining"
          : "Time remaining";
  const tickIndices = Array.from({ length: 60 }, (_, i) => i);

  if (!timer.timerWritable) {
    const controlled = timerOwnership === "other";
    return (
      <>
        <PageHeader title="Focus" />
        <section
          className="fs-shell"
          role={controlled || timerOwnership === "error" ? "alert" : "status"}
        >
          <div className="fs-alert-card">
            <div className="fs-status-badge" data-tone="paused">
              <Lock size={13} aria-hidden="true" />
              <span>{controlled ? "Tab locked" : "Checking control"}</span>
            </div>
            <h2>{controlled ? "Timer is controlled in another tab" : "Checking timer control"}</h2>
            <p>
              {controlled
                ? "Close or sign out of the tab controlling this timer, then retry here. Your timer draft is protected from changes in this tab."
                : timerOwnership === "error"
                  ? "Timer ownership could not be checked. Retry before using Focus."
                  : "Focus controls stay unavailable until this tab can safely read the timer draft."}
            </p>
            <div className="fs-actions">
              <button
                className="secondary"
                onClick={() => edit("session", { date: dayKey(), subject: subject?.id })}
              >
                Manual entry
              </button>
              {(controlled || timerOwnership === "error") && (
                <button className="primary" onClick={retryTimerOwnership}>
                  <RotateCcw size={16} aria-hidden="true" />
                  Retry timer control
                </button>
              )}
            </div>
          </div>
        </section>
      </>
    );
  }
  return (
    <>
      <PageHeader title="Focus" />
      <section
        className="fs-shell sf-focus"
        data-setup={pilot && !active ? true : undefined}
        style={{ "--dial-color": dialSubjectColor } as React.CSSProperties}
      >
        <div className="fs-topbar">
          <span className="fs-status-badge" data-tone={statusTone}>
            {isOvertime ? (
              <Sparkles size={13} aria-hidden="true" />
            ) : (
              <i className="fs-dot" aria-hidden="true" />
            )}
            <span>{statusLabel}</span>
          </span>
          {!active && (
            <button
              className="secondary compact"
              onClick={() => edit("session", { date: dayKey(), subject: subject?.id })}
            >
              Manual entry
            </button>
          )}
        </div>

        {/* Mode Segmented Tray (Timer Off Setup) */}
        {!active && (
          <div className="fs-mode-tray" role="group" aria-label="Timer mode">
            {(["Stopwatch", "Countdown", "Pomodoro"] as const).map((mode) => (
              <button
                type="button"
                key={mode}
                aria-pressed={config.mode === mode}
                onClick={() => {
                  timer.setConfig({
                    mode,
                    focus: mode === "Pomodoro" ? 25 : config.focus === 25 ? 60 : config.focus,
                    rest: 5,
                  });
                }}
              >
                {mode}
              </button>
            ))}
          </div>
        )}

        {/* Active Session Context Headline */}
        {active && (
          <div className="fs-headline">
            {pilot && active.goal && <p className="scribble">{active.goal}</p>}
            <h2>
              {archived
                ? "Legacy timer"
                : (activeSubject?.title ?? "Focus session")}
            </h2>
            <p>
              {activeIsTemp
                ? "Temporary · logs total time only"
                : activePath ||
                  active.purpose ||
                  (active.mode === "Stopwatch" ? "Study session" : active.mode)}
            </p>
            {resource && (
              <a className="text-link" href={resource} target="_blank" rel="noreferrer">
                Open recording or lesson resource
              </a>
            )}
            {recordingSeries && <p>{recordingSeries.title}</p>}
            {active.work && (lesson?.topicIds ?? recording?.topicIds)?.length ? (
              <small>
                {(lesson?.topicIds ?? recording?.topicIds)
                  ?.map((id) => topics.byId.get(id)?.title)
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            ) : null}
          </div>
        )}

        {/* 3D Liquid-Wave Tactical Dial */}
        <div
          className="fs-dial-stage"
          data-running={isRunning || undefined}
          data-overtime={isOvertime || undefined}
          style={{ "--fill": `${fillPercent.toFixed(1)}%` } as React.CSSProperties}
        >
          <svg className="fs-orbit-outer" viewBox="0 0 264 264" aria-hidden="true">
            <circle cx="132" cy="132" r="128" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="16 8 4 8" />
          </svg>
          <svg className="fs-orbit-inner" viewBox="0 0 250 250" aria-hidden="true">
            <circle cx="125" cy="125" r="121" fill="none" stroke="currentColor" strokeWidth="1.4" strokeDasharray="28 52" />
          </svg>
          <svg className="fs-ticks" viewBox="0 0 240 240" aria-hidden="true">
            {tickIndices.map((i) => (
              <line
                key={i}
                x1="120"
                y1={i % 5 === 0 ? "3" : "5"}
                x2="120"
                y2={i % 5 === 0 ? "13" : "10"}
                stroke="currentColor"
                strokeWidth={i % 5 === 0 ? "1.8" : "1"}
                transform={`rotate(${i * 6} 120 120)`}
              />
            ))}
          </svg>
          <div className="fs-dial-bezel">
            <div className="fs-dial-face">
              <div className="fs-liquid" aria-hidden="true">
                <svg className="fs-wave fs-wave-back" viewBox="0 0 1200 120" preserveAspectRatio="none">
                  <path d="M0,48 C150,92 300,8 450,48 C600,88 750,12 900,48 C1050,84 1150,24 1200,48 L1200,120 L0,120 Z" />
                </svg>
                <svg className="fs-wave fs-wave-front" viewBox="0 0 1200 120" preserveAspectRatio="none">
                  <path d="M0,56 C180,14 360,96 540,56 C720,16 900,92 1080,56 C1140,44 1175,50 1200,56 L1200,120 L0,120 Z" />
                </svg>
                <div className="fs-bubbles">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
              <div className="fs-dial-readout">
                <div className="fs-clock" aria-label="Focus time">
                  {clockDisplay}
                </div>
                <span className="fs-clock-sub">{dialSubLabel}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Timer Off — Duration Stepper, Presets & Context Tray */}
        {!active && (
          <>
            <div className="fs-stepper" role="group" aria-label="Target duration">
              <button
                type="button"
                className="fs-step-btn"
                aria-label="Decrease duration by 5 minutes"
                onClick={() => timer.setConfig({ focus: Math.max(5, config.focus - 5) })}
              >
                <Minus size={18} aria-hidden="true" />
              </button>
              <span className="mono" style={{ fontWeight: 700, fontSize: 15 }}>
                {config.focus} min
              </span>
              <button
                type="button"
                className="fs-step-btn"
                aria-label="Increase duration by 5 minutes"
                onClick={() => timer.setConfig({ focus: Math.min(240, config.focus + 5) })}
              >
                <Plus size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="fs-presets" role="group" aria-label="Quick duration presets">
              {[25, 45, 60, 90].map((m) => (
                <button
                  type="button"
                  key={m}
                  aria-pressed={config.focus === m}
                  onClick={() => timer.setConfig({ focus: m })}
                >
                  {m}m
                </button>
              ))}
            </div>

            <div className="fs-setup-tray">
              {pilot ? (
                <div className="fs-pills" role="group" aria-label="Subject">
                  {subjects.map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      className="fs-pill"
                      style={{ "--pill-color": palette[subjectGroup(s.id)] } as React.CSSProperties}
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
                      <i className="fs-subj-dot" aria-hidden="true" />
                      <span>{s.title}</span>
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

              {!configIsTemp && (pilot && subject ? (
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
              ))}

              {configIsTemp ? (
                <small>
                  Temporary subject until {subject?.until ?? "2027-01-24"} ·
                  logs toward total study time only (excluded from A/L
                  catch-up and syllabus).
                </small>
              ) : (
                <label>
                  Purpose
                  <select
                    value={purpose ?? "Learning"}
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
              )}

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
            </div>

            <div className="fs-actions">
              <button className="primary" onClick={start} disabled={!subject}>
                <Play size={18} aria-hidden="true" />
                Start focus
              </button>
            </div>
          </>
        )}

        {/* Interrupted / Crash Recovery Card */}
        {active && recovered && (
          <div className="fs-alert-card">
            <p>
              The timer was interrupted. Count the elapsed time since the last
              checkpoint?
            </p>
            <div className="fs-actions">
              <button className="primary" onClick={() => timer.resolve(true)}>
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

        {/* Timer On — Running / Paused Tactile Action Row */}
        {active && !finish && !recovered && (
          <div className="fs-actions">
            <button
              className="secondary"
              onClick={() => {
                setClock(performance.now());
                if (active.runMono === null) timer.resume();
                else timer.pause();
              }}
            >
              {active.runMono === null ? (
                <>
                  <Play size={18} aria-hidden="true" />
                  Resume
                </>
              ) : (
                <>
                  <Pause size={18} aria-hidden="true" />
                  Pause
                </>
              )}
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
              <Check size={18} aria-hidden="true" />
              Finish
            </button>
          </div>
        )}

        {pilot && active && !archived && !recovered && !finish && (
          <details className="fs-notes-box">
            <summary>Session details & notes (optional)</summary>
            {detailFields}
          </details>
        )}

        {/* Frozen Finish Draft Card */}
        {finish && (
          <div className="fs-finish-card sf-form">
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
                  <div className="fs-outcome-grid">
                    {REVIEW_OUTCOMES.map((outcome) => (
                      <button
                        key={outcome}
                        data-outcome={outcome}
                        disabled={
                          busy ||
                          invalidApprovedDue ||
                          sync === "Offline" ||
                          sync === "Cached" ||
                          sync === "Error"
                        }
                        onClick={() => {
                          timer.updateFinish({ outcome });
                          void saveFinish();
                        }}
                      >
                        <span>{outcome}</span>
                        <small className="mono">
                          {
                            nextTopicSchedule(
                              activeTopic?.schedule?.stage ?? 0,
                              outcome,
                              today,
                              prefs.intervals,
                            ).due
                          }
                        </small>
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
              <p>Review outcome · <strong>{finish.outcome}</strong></p>
            )}
            {pilot && revising && finish.saveStarted && finish.approvedDue && (
              <p>Chosen date · <span className="mono">{finish.approvedDue}</span></p>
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
                      reviewSave: undefined,
                      approvedDue: undefined,
                    });
                    if (pilot) void saveFinish();
                    setError("");
                  }}
                >
                  Save as practice instead
                </button>
              )}
            {detailFields}
            {(enrolling || (!pilot && revising && !reviewError && finish.outcome)) && (
              <>
                <p>
                  Suggested next revision · <span className="mono">{enrolling
                    ? shiftDay(today, 1)
                    : nextTopicSchedule(activeTopic?.schedule?.stage ?? 0, finish.outcome!, today, prefs.intervals).due}</span>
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
            {finish.commitBundle && (finish.commitBundle.changes.length > 1 || finish.commitBundle.blockedOptional ||
              finish.commitBundle.session.resolved || finish.commitBundle.session.recoveredTopicIds?.length) && (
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
            className="secondary compact"
            disabled={busy}
            style={{ margin: "0 auto", color: "var(--danger)" }}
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
            <Trash2 size={14} aria-hidden="true" />
            {finish?.saveStarted ? "Clear timer draft" : "Discard timer"}
          </button>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
      </section>
    </>
  );
}
