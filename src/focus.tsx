import { ArrowLeft, BookOpen, Check, CheckCircle2, ChevronDown, Coffee, Edit3, FileText, Lock, Minus, Pause, Play, Plus, RotateCcw, Save, SkipForward, Trash2, X } from "lucide-react";
import { useLeaveGuard } from "./use-leave-guard";
import { useStartFocus } from "./study-ui";
import { Link, useLocation } from "react-router-dom";
import type { FinishDraft } from "./timer";
import { freezeOrdinaryFinish, inspectFrozenFinish, measuredFocusSession } from "./focus-finish";
import { TopicList } from "./topic-picker";
import { palette, profileFor } from "./pilot";
import { subjectGroup } from "./notebook-data";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  breadcrumb,
  learningOf,
  nextTopicSchedule,
  reviewEstimate,
} from "./al";
import { dayKey, formatDuration, independentSecondsForDay, shiftDay } from "./calculations";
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
const TICK_INDICES = Array.from({ length: 60 }, (_, i) => i);
const PURPOSE_META: Record<(typeof PURPOSES)[number], string> = {
  Learning: "New concepts & theory",
  Practicing: "Problems & past papers",
  Revising: "Spaced recall & review",
};
type ContextMenu = "subject" | "topic" | "purpose" | null;

export function TimerDriver() {
  const { useTimer, pushLiveTimer } = useWorkspace();
  useEffect(() => {
    const update = () => {
      const timer = useTimer.getState();
      if (!timer.timerWritable) return;
      const before = timer.active;
      timer.transition();
      const after = useTimer.getState().active;
      if (
        before &&
        after &&
        before.id === after.id &&
        (before.phase !== after.phase ||
          (before.runMono !== null) !== (after.runMono !== null))
      ) {
        // Dedup automatic transitions across Web & Android with transaction check
        pushLiveTimer({
          active: after,
          status: after.runMono !== null ? "running" : "paused",
          finishMeta: null,
          skipIf: (cur) =>
            cur?.active?.id === after.id &&
            cur.active?.phase === after.phase &&
            (cur.active?.runWall !== null) === (after.runMono !== null),
        });
      }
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
  }, [useTimer, pushLiveTimer]);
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
    liveTimerSync,
    remoteTimerMeta,
    pushLiveTimer,
    takeOverRemoteFinish,
    webDeviceId,
  } = workspace;
  const pilot = profileFor(workspace.username);
  const timer = useTimer();
  const { active, config, recovered, finish } = timer;
  const location = useLocation();
  const navState = location.state as {
    error?: string;
    openSubjectPicker?: boolean;
  } | null;
  const [clock, setClock] = useState(() => performance.now()),
    [busy, setBusy] = useState(false),
    [openMenu, setOpenMenu] = useState<ContextMenu>(() =>
      navState?.openSubjectPicker ? "subject" : null,
    ),
    [subjectPrompt, setSubjectPrompt] = useState(() => Boolean(navState?.openSubjectPicker)),
    [notesOpen, setNotesOpen] = useState(false);
  const begin = useStartFocus();
  const [details, update] = useState<Partial<FinishDraft>>({});
  const savingFinish = useRef(false);
  const contextWrapRef = useRef<HTMLDivElement>(null);
  const subjectChipRef = useRef<HTMLButtonElement>(null);
  const topicChipRef = useRef<HTMLButtonElement>(null);
  const purposeChipRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const outsideDrawerPointerDown = useRef(false);
  const closeMenu = (restoreFocus = false) => {
    const prev = openMenu;
    outsideDrawerPointerDown.current = false;
    setOpenMenu(null);
    setSubjectPrompt(false);
    if (restoreFocus && prev) {
      const target =
        prev === "subject"
          ? subjectChipRef.current
          : prev === "topic"
            ? topicChipRef.current
            : purposeChipRef.current;
      target?.focus({ preventScroll: true });
    }
  };
  useLeaveGuard(
    !!pilot && !!active && !finish && Object.values(details).some(Boolean),
  );
  const [error, setError] = useState<string>(navState?.error ?? ""),
    [message, setMessage] = useState("");
  useEffect(() => {
    if (!active || finish || recovered || active.runMono === null) return;
    const id = window.setInterval(() => setClock(performance.now()), 200);
    return () => window.clearInterval(id);
  }, [active, finish, recovered]);
  const todayKey = dayKey();
  const subjects = useMemo(
    () =>
      itemsOf(items, "subject")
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
        ),
    [items, todayKey, active?.subject, config.subject],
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
  const contextLocked = Boolean(
    active && (active.work || active.planId || active.task || archived || recovered),
  );
  useEffect(() => {
    if (navState?.openSubjectPicker && !contextLocked) {
      setOpenMenu("subject");
      setSubjectPrompt(true);
    }
  }, [navState?.openSubjectPicker, contextLocked]);
  useEffect(() => {
    if (!openMenu) {
      outsideDrawerPointerDown.current = false;
      return;
    }
    if (openMenu === "topic") {
      requestAnimationFrame(() => {
        popoverRef.current
          ?.querySelector<HTMLInputElement>('input[type="search"]')
          ?.focus({ preventScroll: true });
      });
    } else {
      requestAnimationFrame(() => {
        const activeBtn =
          popoverRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ??
          popoverRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)");
        activeBtn?.focus({ preventScroll: true });
      });
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) {
        outsideDrawerPointerDown.current = false;
        return;
      }
      outsideDrawerPointerDown.current = !contextWrapRef.current?.contains(target);
    };
    const onDocumentClick = () => {
      if (outsideDrawerPointerDown.current) {
        outsideDrawerPointerDown.current = false;
        setOpenMenu(null);
        setSubjectPrompt(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        closeMenu(true);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("click", onDocumentClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      outsideDrawerPointerDown.current = false;
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("click", onDocumentClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);
  const focusMs = active
    ? active.phase === "focus" && !recovered
      ? cap(active, elapsed(active, clock))
      : active.accumulated
    : 0;
  const breakElapsedMs =
    active?.phase === "break" && active.runMono !== null
      ? Math.max(0, clock - active.runMono)
      : 0;
  const breakRemainingMs =
    active?.phase === "break"
      ? Math.max(0, active.rest * 60000 - breakElapsedMs)
      : 0;
  const seconds =
    finish?.seconds ??
    Math.floor(
      (active?.phase === "break"
        ? breakRemainingMs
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
    const nextError = begin({
      ...config,
      subject: subject.id,
      topic: configIsTemp ? undefined : pilot ? config.topic : leaf?.id,
      reviewCycle: !configIsTemp && usable ? config.reviewCycle : undefined,
      purpose: configIsTemp ? undefined : purpose,
      task: usable ? config.task : undefined,
      planId: usable ? config.planId : undefined,
      block: usable ? config.block : undefined,
    });
    setError(nextError);
    if (!nextError) {
      outsideDrawerPointerDown.current = false;
      setOpenMenu(null);
      setSubjectPrompt(false);
    }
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
      pushLiveTimer({ status: "idle", active: null, finishMeta: null });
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
  const finishFrozen = Boolean(finish?.commitBundle || finish?.reviewSave);
  const finishFieldsDisabled = busy || finishFrozen || legacySavedSession;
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
        pushLiveTimer({ status: "idle", active: null, finishMeta: null });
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
        pushLiveTimer({ status: "idle", active: null, finishMeta: null });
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
      pushLiveTimer({ status: "idle", active: null, finishMeta: null });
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
          disabled={finishFieldsDisabled}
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
                disabled={finishFieldsDisabled}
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
                disabled={finishFieldsDisabled}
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
          <input type="checkbox" disabled={finishFieldsDisabled} checked={values.recoveredTopicIds?.includes(id) ?? false}
            onChange={(event) => patch({ recoveredTopicIds: event.target.checked
              ? [...(values.recoveredTopicIds ?? []), id]
              : values.recoveredTopicIds?.filter((entry) => entry !== id) })} />
          Recovered {topics.byId.get(id)?.title ?? id}
        </label>
      ))}
      {active?.purpose === "Revising" && !values.practice && (
        <label className="sf-inline">
          <input type="checkbox" disabled={finishFieldsDisabled} checked={Boolean(values.partialReview)}
            onChange={(event) => patch({ partialReview: event.target.checked })} />
          Leave this review pending
        </label>
      )}
      {(recording || (unfinishedPlan && !active?.work && active?.purpose !== "Revising")) && (
        <label className="sf-inline">
          <input
            type="checkbox"
            checked={!!values.completePlan}
            disabled={finishFieldsDisabled}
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
      ? breakRemainingMs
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
  const progressRatio = !active
    ? 0
    : active.phase === "break"
      ? Math.max(0, Math.min(1, currentElapsedMs / Math.max(1, activeGoalMs)))
      : Math.max(0, Math.min(1, currentElapsedMs / Math.max(1, activeGoalMs || idleGoalMs)));
  const ringDegrees = Math.round(progressRatio * 360);
  const liquidTranslateY = Math.round((1 - Math.max(0.14, Math.min(0.92, progressRatio))) * 100);
  const pausedSecondsNow = active
    ? Math.floor(
        (active.paused +
          (active.pauseWall === null ? 0 : Math.max(0, Date.now() - active.pauseWall))) /
          1000,
      )
    : 0;
  const elapsedDisplaySec = finish?.seconds ?? Math.floor(currentElapsedMs / 1000);
  const fmtMS = (s: number) =>
    `${String(Math.floor(Math.max(0, s) / 60)).padStart(2, "0")}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;
  const fmtHMS = (s: number) => {
    const safe = Math.max(0, Math.floor(s));
    if (safe < 3600) return fmtMS(safe);
    return [
      Math.floor(safe / 3600),
      Math.floor(safe / 60) % 60,
      safe % 60,
    ]
      .map((value) => String(value).padStart(2, "0"))
      .join(":");
  };
  const todayLoggedMins = useMemo(
    () => Math.round(independentSecondsForDay(items, todayKey) / 60),
    [items, todayKey],
  );
  const quotaTargetMins = Math.max(1, prefs.dailyTargetMinutes || 120);
  const quotaPct = Math.min(100, Math.round((todayLoggedMins / quotaTargetMins) * 100));
  const modeIndex = (active?.mode ?? config.mode) === "Stopwatch" ? 0 : (active?.mode ?? config.mode) === "Countdown" ? 1 : 2;
  const clockDisplay = !active
    ? `${String(config.focus).padStart(2, "0")}:00`
    : seconds >= 3600
      ? time
      : `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  const phaseTone = isOvertime ? "overtime" : isPaused ? "paused" : "running";
  const phaseLabel = !active
    ? "Ready"
    : finish
      ? "Frozen"
      : recovered
        ? "Interrupted"
        : isOvertime
          ? `+${fmtMS(overtimeSeconds)} bonus`
          : active.phase === "break"
            ? "Break phase"
            : isRunning
              ? "Focus phase"
              : "Paused";
  const headingTitle = active
    ? archived
      ? "Legacy timer"
      : `${activeSubject?.title ?? "Focus"} focus session`
    : `${subject?.title ?? "Study"} focus session`;
  const subheadingText = !active
    ? `${config.mode} · ${config.focus}m target`
    : finish
      ? `Locked ${fmtMS(finish.seconds)} · ready to save`
      : active.phase === "break"
        ? `${phaseLabel} · ${fmtMS(Math.floor(currentElapsedMs / 1000))} remaining · ${active.rest}m break`
        : isOvertime
          ? `Overtime · +${fmtMS(overtimeSeconds)} beyond ${active.focus}m goal`
          : `${phaseLabel} · ${fmtMS(Math.floor(currentElapsedMs / 1000))} elapsed · ${active.focus}m goal`;
  const currentTopicLabel = active
    ? (activeIsTemp ? "Temporary · total time only" : (activeTopic?.title ?? "General study"))
    : (configIsTemp ? "Temporary · total time only" : (leaf?.title ?? "Choose topic"));
  const drawerSubject = active ? activeSubject : subject;
  const drawerIsTemp = isTemporarySubjectId(drawerSubject?.id);
  const drawerLeaf = !drawerIsTemp && active ? activeTopic : leaf;
  const drawerPurpose =
    !drawerIsTemp && (active ? active.track : config.track) === "al-2028"
      ? ((active ? active.purpose : config.purpose) ?? "Learning")
      : undefined;
  const drawerGoal = active ? active.goal : config.goal;
  const toggleMenu = (menu: Exclude<ContextMenu, null>) => {
    if (contextLocked) return;
    if ((menu === "topic" || menu === "purpose") && drawerIsTemp) return;
    setOpenMenu((prev) => (prev === menu ? null : menu));
    if (menu !== "subject") setSubjectPrompt(false);
  };
  const onMenuKeyNav = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"),
    );
    if (!buttons.length) return;
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : event.key === "ArrowDown"
            ? (idx + 1) % buttons.length
            : (idx - 1 + buttons.length) % buttons.length;
    buttons[next]?.focus();
  };

  if (!timer.timerWritable) {
    const controlled = timerOwnership === "other";
    return (
      <div className="ft-stage-wrap">
        <section
          className="ft-alert-card"
          role={controlled || timerOwnership === "error" ? "alert" : "status"}
        >
          <div className="ft-phase-pill" data-tone="paused">
            <Lock size={12} aria-hidden="true" />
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
          <div className="actions">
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
        </section>
      </div>
    );
  }

  return (
    <div
      className="ft-stage-wrap"
      style={{ "--dial-color": dialSubjectColor, "--ring-color": isOvertime ? "#f2b05e" : dialSubjectColor } as React.CSSProperties}
    >
      {/* Top Tactical Desk Header */}
      <header className="ft-header">
        <div className="ft-header-left">
          <Link to="/" className="ft-chip-btn" title="Return to Today while keeping timer active">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Today</span>
          </Link>
          <span className="ft-safe-pill">
            <i
              className="ft-pulse-dot"
              data-tone={
                liveTimerSync === "error" || liveTimerSync === "offline"
                  ? "amber"
                  : isOvertime
                    ? "overtime"
                    : isPaused
                      ? "amber"
                      : undefined
              }
              aria-hidden="true"
            />
            <span>
              {liveTimerSync === "syncing"
                ? "SYNCING TIMER · ASIA/COLOMBO"
                : liveTimerSync === "offline"
                  ? "OFFLINE · LOCAL TIMER SAFE"
                  : liveTimerSync === "error"
                    ? "SYNC RETRYING · LOCAL SAFE"
                    : remoteTimerMeta && remoteTimerMeta.updatedBy !== webDeviceId && active
                      ? `LIVE FROM ${remoteTimerMeta.updatedByLabel.toUpperCase()} · SYNCED`
                      : "SYNCED · ASIA/COLOMBO"}
            </span>
          </span>
        </div>
        <div className="ft-header-left">
          {!active && (
            <button
              type="button"
              className="ft-chip-btn"
              onClick={() => edit("session", { date: dayKey(), subject: subject?.id })}
            >
              <span>Manual entry</span>
            </button>
          )}
          {!finish && (
            <button
              type="button"
              className="ft-chip-btn"
              aria-pressed={notesOpen}
              onClick={() => setNotesOpen((v) => !v)}
            >
              <FileText size={14} aria-hidden="true" />
              <span>Field notes</span>
            </button>
          )}
        </div>
      </header>

      {/* Status Confirmation Toast */}
      {message && (
        <div className="ft-banner" role="status">
          <p>{message}</p>
          <button type="button" className="icon-button" aria-label="Dismiss notice" onClick={() => setMessage("")}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* Remote Finish Handoff Banner (e.g. finished on Android, awaiting save) */}
      {active &&
        !finish &&
        remoteTimerMeta?.status === "finished" &&
        remoteTimerMeta.finishMeta &&
        remoteTimerMeta.finishMeta.sessionId === active.id &&
        remoteTimerMeta.finishMeta.controller !== webDeviceId && (
          <div className="ft-alert-card" role="status">
            <p>
              Finished on <strong>{remoteTimerMeta.updatedByLabel}</strong> ({fmtMS(remoteTimerMeta.finishMeta.seconds)}). Save it there, or take over to save right here.
            </p>
            <div className="actions">
              <button type="button" className="primary" onClick={takeOverRemoteFinish}>
                Take over &amp; save here
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  timer.resumeFromFinish();
                  setClock(performance.now());
                  pushLiveTimer({ status: "running", finishMeta: null });
                }}
              >
                Resume studying
              </button>
            </div>
          </div>
        )}

      {/* Centered 520px Tactical Hero Stack */}
      {!finish && (
        <div className="ft-hero-stack" data-setup={pilot && !active ? true : undefined}>
          {/* 1. Liquid-Morphing Mode Switcher (works both idle and active!) */}
          <div className="ft-mode-track" role="tablist" aria-label="Timer mode">
            <div
              className="ft-mode-slider"
              style={{ transform: `translateX(${modeIndex * 100}%)` }}
              aria-hidden="true"
            />
            {(["Stopwatch", "Countdown", "Pomodoro"] as const).map((mode) => (
              <button
                type="button"
                role="tab"
                key={mode}
                aria-selected={(active?.mode ?? config.mode) === mode}
                disabled={Boolean(recovered)}
                onClick={() => {
                  timer.switchMode(mode);
                  if (active) pushLiveTimer();
                }}
              >
                {mode}
              </button>
            ))}
          </div>

          {/* 2. Segmented 3-Column Context Bar with Per-Chip Anchored Popovers */}
          <div className="ft-context-wrap" ref={contextWrapRef}>
            <div className="ft-context-bar" role="group" aria-label="Session context">
              <button
                ref={subjectChipRef}
                type="button"
                disabled={contextLocked}
                title={
                  contextLocked
                    ? "Linked session context is locked"
                    : (active ? activeSubject?.title : subject?.title) ?? "Choose subject"
                }
                onClick={() => toggleMenu("subject")}
                aria-expanded={!contextLocked && openMenu === "subject"}
                aria-haspopup="dialog"
                aria-controls="ft-menu-subject"
              >
                <span className="ft-context-inner">
                  <i className="ft-subj-dot" style={{ "--dot-color": dialSubjectColor } as React.CSSProperties} aria-hidden="true" />
                  <span className="ft-truncate">
                    {(active ? activeSubject?.title : subject?.title)?.replace("Mathematics", "Maths") ?? "Subject"}
                  </span>
                </span>
                {contextLocked ? (
                  <Lock size={13} aria-hidden="true" className="ft-chip-lock" />
                ) : (
                  <ChevronDown size={14} aria-hidden="true" className="ft-chip-chevron" />
                )}
              </button>
              <button
                ref={topicChipRef}
                type="button"
                disabled={contextLocked || drawerIsTemp}
                title={
                  contextLocked
                    ? "Linked session context is locked"
                    : drawerIsTemp
                      ? "Temporary subjects log total time only"
                      : activeTopic?.title ?? leaf?.title ?? "Choose topic"
                }
                onClick={() => toggleMenu("topic")}
                aria-expanded={!contextLocked && !drawerIsTemp && openMenu === "topic"}
                aria-haspopup="dialog"
                aria-controls="ft-menu-topic"
              >
                <span className="ft-context-inner">
                  <BookOpen size={14} className="ft-chip-icon-accent" aria-hidden="true" />
                  <span className="ft-truncate">{currentTopicLabel}</span>
                </span>
                {contextLocked || drawerIsTemp ? (
                  <Lock size={13} aria-hidden="true" className="ft-chip-lock" />
                ) : (
                  <ChevronDown size={14} aria-hidden="true" className="ft-chip-chevron" />
                )}
              </button>
              <button
                ref={purposeChipRef}
                type="button"
                disabled={contextLocked || drawerIsTemp}
                title={
                  contextLocked
                    ? "Linked session context is locked"
                    : drawerIsTemp
                      ? "Temporary subjects log total time only"
                      : (active ? active.purpose : purpose) ?? "Study mode"
                }
                onClick={() => toggleMenu("purpose")}
                aria-expanded={!contextLocked && !drawerIsTemp && openMenu === "purpose"}
                aria-haspopup="dialog"
                aria-controls="ft-menu-purpose"
              >
                <span className="ft-context-inner">
                  <Edit3 size={14} className="ft-chip-icon-secondary" aria-hidden="true" />
                  <span>{(active ? active.purpose : purpose) ?? "Study"}</span>
                </span>
                {contextLocked || drawerIsTemp ? (
                  <Lock size={13} aria-hidden="true" className="ft-chip-lock" />
                ) : (
                  <ChevronDown size={14} aria-hidden="true" className="ft-chip-chevron" />
                )}
              </button>
            </div>

            {/* Anchored Subject Dropdown */}
            {!contextLocked && openMenu === "subject" && (
              <div
                id="ft-menu-subject"
                ref={popoverRef}
                className="ft-chip-popover ft-popover-subject"
                role="dialog"
                aria-label="Choose subject"
                onKeyDown={onMenuKeyNav}
              >
                <div className="ft-popover-head">
                  <span>Subject</span>
                </div>
                {subjectPrompt && (
                  <p role="status" className="ft-context-hint">
                    Pick a subject to begin your session.
                  </p>
                )}
                <div className="ft-menu-list" role="group" aria-label="Subjects">
                  {subjects.map((s) => {
                    const selectedSubj = s.id === drawerSubject?.id;
                    const tempSubj = isTemporarySubjectId(s.id);
                    return (
                      <button
                        type="button"
                        key={s.id}
                        className="ft-menu-item"
                        style={{ "--dot-color": palette[subjectGroup(s.id)] } as React.CSSProperties}
                        aria-pressed={selectedSubj}
                        onClick={() => {
                          if (active) {
                            if (s.id !== active.subject) {
                              timer.updateContext({
                                subject: s.id,
                                topic: undefined,
                                purpose: tempSubj ? undefined : (active.purpose ?? "Learning"),
                              });
                              pushLiveTimer();
                            }
                          } else if (s.id !== subject?.id) {
                            const linked = items.find((i) => i.id === (config.task ?? config.block));
                            const generalPlan =
                              linked && (linked.kind === "task" || linked.kind === "block") && !linked.subject;
                            timer.setConfig({
                              subject: s.id,
                              topic: undefined,
                              ...(!generalPlan ? { planId: undefined, task: undefined, block: undefined } : {}),
                            });
                          }
                          setError("");
                          closeMenu(true);
                        }}
                      >
                        <i className="ft-subj-dot" aria-hidden="true" />
                        <span className="ft-menu-item-text">
                          <strong>{s.title}</strong>
                          {tempSubj && (
                            <small>Temporary until {s.until ?? "2027-01-24"} · total time only</small>
                          )}
                        </span>
                        {selectedSubj && <Check size={15} className="ft-menu-check" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Anchored Topic Dropdown */}
            {!contextLocked && !drawerIsTemp && openMenu === "topic" && (
              <div
                id="ft-menu-topic"
                ref={popoverRef}
                className="ft-chip-popover ft-popover-topic"
                role="dialog"
                aria-label="Choose topic"
              >
                <div className="ft-popover-head">
                  <span>{drawerSubject?.title ?? "Topic"}</span>
                  <button
                    type="button"
                    className="ft-popover-clear"
                    aria-pressed={!drawerLeaf}
                    onClick={() => {
                      if (active) {
                        timer.updateContext({ topic: undefined });
                        pushLiveTimer();
                      } else {
                        timer.setConfig({ topic: undefined });
                      }
                      setError("");
                      closeMenu(true);
                    }}
                  >
                    {!drawerLeaf && <Check size={13} aria-hidden="true" />}
                    <span>General study</span>
                  </button>
                </div>
                {pilot && drawerSubject ? (
                  <div className="ft-topic-scroll">
                    <TopicList
                      key={drawerSubject.id}
                      subject={drawerSubject.id}
                      topics={topics}
                      onPick={(id) => {
                        if (active) {
                          timer.updateContext({ topic: id || undefined });
                          pushLiveTimer();
                        } else {
                          timer.setConfig({ topic: id || undefined });
                        }
                        setError("");
                        closeMenu(true);
                      }}
                      render={(r) => (
                        <button
                          type="button"
                          className="bare topicPickRow"
                          aria-pressed={drawerLeaf?.id === r.topic.id}
                          onClick={() => {
                            if (active) {
                              timer.updateContext({ topic: r.topic.id });
                              pushLiveTimer();
                            } else {
                              timer.setConfig({ topic: r.topic.id });
                            }
                            setError("");
                            closeMenu(true);
                          }}
                        >
                          <span>{r.topic.title}</span>
                          <small>{r.context}</small>
                        </button>
                      )}
                    />
                  </div>
                ) : (
                  <div className="ft-menu-list">
                    {(drawerSubject ? topics.under(drawerSubject.id) : []).map((topic) => (
                      <button
                        type="button"
                        key={topic.id}
                        className="ft-menu-item"
                        aria-pressed={drawerLeaf?.id === topic.id}
                        onClick={() => {
                          if (active) {
                            timer.updateContext({ topic: topic.id });
                            pushLiveTimer();
                          } else {
                            timer.setConfig({ topic: topic.id });
                          }
                          setError("");
                          closeMenu(true);
                        }}
                      >
                        <span className="ft-menu-item-text">
                          <strong>{topic.title}</strong>
                          <small>{breadcrumb(topic.id, topics)}</small>
                        </span>
                        {drawerLeaf?.id === topic.id && (
                          <Check size={15} className="ft-menu-check" aria-hidden="true" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Anchored Purpose Dropdown */}
            {!contextLocked && !drawerIsTemp && openMenu === "purpose" && (
              <div
                id="ft-menu-purpose"
                ref={popoverRef}
                className="ft-chip-popover ft-popover-purpose"
                role="dialog"
                aria-label="Choose study mode"
                onKeyDown={onMenuKeyNav}
              >
                <div className="ft-popover-head">
                  <span>Study mode</span>
                </div>
                <div className="ft-menu-list" role="group" aria-label="Choose purpose">
                  {PURPOSES.map((value) => {
                    const selectedPurpose = (drawerPurpose ?? "Learning") === value;
                    return (
                      <button
                        type="button"
                        key={value}
                        className="ft-menu-item"
                        aria-pressed={selectedPurpose}
                        onClick={() => {
                          if (active) {
                            timer.updateContext({ purpose: value });
                            pushLiveTimer();
                          } else {
                            timer.setConfig({ track: "al-2028", purpose: value });
                          }
                          closeMenu(true);
                        }}
                      >
                        <span className="ft-menu-item-text">
                          <strong>{value}</strong>
                          <small>{PURPOSE_META[value]}</small>
                        </span>
                        {selectedPurpose && <Check size={15} className="ft-menu-check" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 3. Centered Highlighter-Underlined Serif Heading */}
          <div className="ft-heading-block">
            {pilot && active?.goal && <p className="scribble">{active.goal}</p>}
            <h1>{headingTitle}</h1>
            <p>{activePath && !activeIsTemp ? `${activePath} · ${subheadingText}` : subheadingText}</p>
            {resource && (
              <a className="text-link" href={resource} target="_blank" rel="noreferrer">
                Open recording or lesson resource
              </a>
            )}
            {recordingSeries && <small>{recordingSeries.title}</small>}
          </div>

          {/* 4. HERO CENTERPIECE: Tactical Mechanical 3D Chronometer */}
          <section className="ft-chrono-card" aria-label="Focus timer dial">
            <span className="ft-bracket tl" aria-hidden="true" />
            <span className="ft-bracket tr" aria-hidden="true" />
            <span className="ft-bracket bl" aria-hidden="true" />
            <span className="ft-bracket br" aria-hidden="true" />
            <span className="ft-rivet tl" aria-hidden="true" />
            <span className="ft-rivet tr" aria-hidden="true" />
            <span className="ft-rivet bl" aria-hidden="true" />
            <span className="ft-rivet br" aria-hidden="true" />

            {!active && (
              <div className="ft-chrono-strip">
                <span>CHRONO · 01</span>
                <span>60-TICK CAL</span>
              </div>
            )}

            <div
              className="ft-dial-bezel"
              data-running={isRunning || undefined}
              data-overtime={isOvertime || undefined}
            >
              <svg className="ft-orbit-outer" viewBox="0 0 264 264" aria-hidden="true">
                <circle cx="132" cy="132" r="128" fill="none" stroke="currentColor" strokeOpacity="0.26" strokeWidth="1" strokeDasharray="16 8 4 8" />
              </svg>
              <svg className="ft-orbit-inner" viewBox="0 0 250 250" aria-hidden="true">
                <circle cx="125" cy="125" r="121" fill="none" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.2" strokeDasharray="28 52" />
              </svg>
              <svg className="ft-ticks" viewBox="0 0 240 240" aria-hidden="true">
                {TICK_INDICES.map((i) => (
                  <line
                    key={i}
                    x1="120"
                    y1={i % 5 === 0 ? "3" : "4"}
                    x2="120"
                    y2={i % 5 === 0 ? "13" : "11"}
                    stroke="currentColor"
                    strokeOpacity={i % 5 === 0 ? "0.72" : "0.35"}
                    strokeWidth={i % 5 === 0 ? "2" : "1.2"}
                    strokeLinecap="round"
                    transform={`rotate(${i * 6} 120 120)`}
                  />
                ))}
              </svg>

              <div
                className="ft-conic-ring"
                style={{ "--ring-deg": `${isOvertime ? 360 : ringDegrees}deg` } as React.CSSProperties}
              >
                <div className="ft-dial-face">
                  <span className="ft-cross-h" aria-hidden="true" />
                  <span className="ft-cross-v" aria-hidden="true" />

                  <div
                    className="ft-liquid-wrap"
                    style={{ "--liquid-y": `${liquidTranslateY}%` } as React.CSSProperties}
                    aria-hidden="true"
                  >
                    <svg className="ft-wave ft-wave-back" viewBox="0 0 1200 120" preserveAspectRatio="none">
                      <path d="M0,48 C150,90 300,10 450,48 C600,86 750,12 900,48 C1050,84 1150,24 1200,48 L1200,120 L0,120 Z" />
                    </svg>
                    <svg className="ft-wave ft-wave-mid" viewBox="0 0 1200 120" preserveAspectRatio="none">
                      <path d="M0,50 C200,84 340,18 520,50 C700,82 860,20 1040,50 C1120,64 1160,36 1200,50 L1200,120 L0,120 Z" />
                    </svg>
                    <svg className="ft-wave ft-wave-front" viewBox="0 0 1200 120" preserveAspectRatio="none">
                      <path d="M0,54 C180,14 320,92 500,54 C680,16 820,88 1000,54 C1100,34 1160,64 1200,54 L1200,120 L0,120 Z" />
                    </svg>
                    <div className="ft-liquid-body">
                      <span />
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>

                  <div className="ft-dial-content">
                    <div className="ft-phase-pill" data-tone={phaseTone}>
                      <i className="ft-pulse-dot" data-tone={isOvertime ? "overtime" : isPaused ? "amber" : undefined} aria-hidden="true" />
                      <span>{phaseLabel}</span>
                    </div>
                    <p
                      className="ft-clock"
                      aria-label="Focus time"
                      data-long={clockDisplay.length > 5 ? "true" : undefined}
                    >
                      {clockDisplay}
                    </p>
                    <p className="ft-subreadout">
                      {!active
                        ? `${config.focus}m ${config.mode.toLowerCase()} goal`
                        : active.phase === "break"
                          ? `${fmtMS(Math.floor(currentElapsedMs / 1000))} remaining · ${active.rest}m break`
                          : `${fmtMS(Math.floor(currentElapsedMs / 1000))} elapsed · ${active.focus}m goal`}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Mechanical Stepper & 4-Key Preset Switchbank (works idle AND mid-session!) */}
            <div className="ft-duration-bank">
              <div className="ft-stepper-tray">
                <button
                  type="button"
                  className="ft-step-key"
                  aria-label="Decrease target 5 minutes"
                  disabled={Boolean(recovered)}
                  onClick={() => {
                    timer.adjustFocus(-5);
                    if (active) pushLiveTimer();
                  }}
                >
                  <Minus size={18} aria-hidden="true" />
                </button>
                <div className="ft-target-readout">
                  <span>Target</span>
                  <strong>{active ? active.focus : config.focus} min</strong>
                </div>
                <button
                  type="button"
                  className="ft-step-key"
                  aria-label="Increase target 5 minutes"
                  disabled={Boolean(recovered)}
                  onClick={() => {
                    timer.adjustFocus(5);
                    if (active) pushLiveTimer();
                  }}
                >
                  <Plus size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="ft-preset-tray" role="group" aria-label="Quick duration presets">
                {[25, 45, 60, 90].map((m) => (
                  <button
                    type="button"
                    key={m}
                    aria-pressed={(active ? active.focus : config.focus) === m}
                    disabled={Boolean(recovered)}
                    onClick={() => {
                      const delta = m - (active ? active.focus : config.focus);
                      if (delta !== 0) {
                        timer.adjustFocus(delta);
                        if (active) pushLiveTimer();
                      }
                    }}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>

            {((active?.mode ?? config.mode) === "Pomodoro" || active?.phase === "break") && (
              <div className="ft-break-row">
                <div
                  className="ft-stepper-tray ft-break-stepper"
                  role="group"
                  aria-label="Break duration"
                >
                  <button
                    type="button"
                    className="ft-step-key"
                    aria-label="Decrease break duration"
                    disabled={Boolean(recovered) || (active ? active.rest : config.rest) <= 1}
                    onClick={() => {
                      timer.adjustRest(-1);
                      if (active) pushLiveTimer();
                    }}
                  >
                    <Minus size={16} aria-hidden="true" />
                  </button>
                  <div className="ft-target-readout">
                    <strong>{active ? active.rest : config.rest}m break</strong>
                  </div>
                  <button
                    type="button"
                    className="ft-step-key"
                    aria-label="Increase break duration"
                    disabled={Boolean(recovered) || (active ? active.rest : config.rest) >= 60}
                    onClick={() => {
                      timer.adjustRest(1);
                      if (active) pushLiveTimer();
                    }}
                  >
                    <Plus size={16} aria-hidden="true" />
                  </button>
                </div>

                {active && active.phase === "break" && (
                  <button
                    type="button"
                    className="secondary ft-break-action"
                    disabled={Boolean(recovered)}
                    onClick={() => {
                      timer.switchPhase("focus");
                      setClock(performance.now());
                      pushLiveTimer();
                    }}
                  >
                    <SkipForward size={15} aria-hidden="true" />
                    <span>Skip break</span>
                  </button>
                )}

                {active && active.mode === "Pomodoro" && active.phase === "focus" && (
                  <button
                    type="button"
                    className="secondary ft-break-action"
                    disabled={Boolean(recovered)}
                    onClick={() => {
                      timer.switchPhase("break");
                      setClock(performance.now());
                      pushLiveTimer();
                    }}
                  >
                    <Coffee size={15} aria-hidden="true" />
                    <span>Take break</span>
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Crash Recovery Alert */}
          {active && recovered && (
            <div className="ft-alert-card">
              <p>The timer was interrupted. Count the elapsed time since the last checkpoint?</p>
              <div className="actions">
                <button className="primary" onClick={() => { timer.resolve(true); setClock(performance.now()); pushLiveTimer(); }}>
                  Count elapsed time
                </button>
                <button className="secondary" onClick={() => { timer.resolve(false); setClock(performance.now()); pushLiveTimer(); }}>
                  Keep previous time
                </button>
              </div>
            </div>
          )}

          {/* 5. Centered Mechanical Transport Deck */}
          {!recovered && (
            <div className="ft-transport">
              {active && (
                <button
                  type="button"
                  className="ft-trash-btn"
                  aria-label="Discard session"
                  disabled={busy}
                  onClick={() => {
                    if (confirm("Discard this timer?")) {
                      update({});
                      timer.clear();
                      pushLiveTimer({ status: "idle", active: null, finishMeta: null });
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
                      else
                        timer.setConfig({
                          planId: undefined,
                          block: undefined,
                          task: undefined,
                          work: undefined,
                          revisionExpected: undefined,
                          reviewCycle: undefined,
                        });
                      setError("");
                    }
                  }}
                >
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              )}

              {!active ? (
                <button type="button" className="primary" onClick={start} disabled={!subject}>
                  <i className="ft-pulse-dot" aria-hidden="true" />
                  <Play size={18} aria-hidden="true" />
                  <span>Start focus</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setClock(performance.now());
                      if (active.runMono === null) timer.resume();
                      else timer.pause();
                      pushLiveTimer();
                    }}
                  >
                    <i className="ft-pulse-dot" data-tone={isRunning ? "amber" : undefined} aria-hidden="true" />
                    {active.runMono === null ? (
                      <>
                        <Play size={18} aria-hidden="true" />
                        <span>Resume</span>
                      </>
                    ) : (
                      <>
                        <Pause size={18} aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="primary"
                    onClick={() => {
                      setError("");
                      try {
                        if (useTimer.getState().finish) return;
                        setClock(performance.now());
                        timer.freeze();
                        if (Object.keys(details).length) timer.updateFinish(details);
                        pushLiveTimer();
                        if (pilot && !archived) {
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
                    <CheckCircle2 size={18} aria-hidden="true" />
                    <span>Finish &amp; log</span>
                  </button>
                </>
              )}
            </div>
          )}

          {/* 6. Telemetry Strip, Quota Liquid Bar & Collapsible Red-Margin Field Notes */}
          <section className="ft-telemetry-card" aria-label="Session telemetry and notes">
            <div className="ft-metrics-grid">
              <div className="ft-metric-box">
                <span>ELAPSED</span>
                <strong>
                  {active?.phase === "break"
                    ? fmtHMS(Math.floor(focusMs / 1000))
                    : fmtMS(elapsedDisplaySec)}
                </strong>
              </div>
              <div className="ft-metric-box">
                <span>PAUSED</span>
                <strong>{fmtMS(pausedSecondsNow)}</strong>
              </div>
              <div className="ft-metric-box is-goal">
                <span>GOAL</span>
                <strong>
                  {active
                    ? active.phase === "break"
                      ? `${active.rest}:00`
                      : `${active.focus}:00`
                    : `${config.focus}:00`}
                </strong>
              </div>
            </div>

            <div className="ft-quota-row">
              <span>QUOTA</span>
              <div className="ft-quota-track" aria-hidden="true">
                <div className="ft-quota-fill" style={{ width: `${quotaPct}%` }} />
              </div>
              <span>{todayLoggedMins}/{quotaTargetMins}m</span>
            </div>

            {notesOpen && (
              <div className="ft-notes-drawer">
                {pilot && !contextLocked && (
                  <label className="ft-intention-field">
                    Intention (optional)
                    <input
                      maxLength={160}
                      placeholder="What would you like to work on?"
                      value={drawerGoal}
                      onChange={(e) => {
                        if (active) timer.updateContext({ goal: e.target.value });
                        else timer.setConfig({ goal: e.target.value });
                      }}
                      onBlur={() => {
                        if (active) pushLiveTimer();
                      }}
                    />
                  </label>
                )}
                {active && !archived && !recovered ? (
                  detailFields
                ) : (
                  <label>
                    Field notebook notes
                    <textarea
                      className="lined-notes"
                      maxLength={500}
                      placeholder="Jot down derivations, page numbers, or questions…"
                      value={values.notes ?? ""}
                      disabled={busy}
                      onChange={(event) => patch({ notes: event.target.value })}
                    />
                  </label>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 7. Frozen Finish Draft Panel (2-Column Stitch FocusTacticalV5 Layout) */}
      {finish && (
        <section className="ft-finish-panel" aria-label="Frozen finish draft">
          <div className="ft-finish-head">
            <div>
              <span className="ft-finish-pill">
                <Lock size={12} aria-hidden="true" />
                <span>Frozen finish draft</span>
              </span>
              <h2>{activeTopic?.title ?? activeSubject?.title ?? "Focus session"}</h2>
              <p>
                {activeSubject?.title ?? "Study"} · {active?.purpose ?? "Practicing"} · independent-study
              </p>
            </div>
            <div className="ft-finish-stats">
              <div>
                <span>Locked duration</span>
                <strong>{fmtMS(finish.seconds)}</strong>
              </div>
              <div>
                <span>Paused</span>
                <strong>{fmtMS(finish.paused)}</strong>
              </div>
            </div>
          </div>

          <div className="ft-finish-body">
            <div className="sf-form">
              {detailFields}
            </div>

            <div className="sf-stack">
              {pilot &&
                revising &&
                activeTopic?.schedule &&
                !reviewError &&
                !finish.saveStarted && (
                  <div className="sf-stack">
                    <strong>Spaced revision outcome</strong>
                    <small>
                      {finish.approvedDue
                        ? "Choose an outcome to save with your chosen date."
                        : "Choose an outcome to save with its suggested date."}
                    </small>
                    <small>
                      Estimated next revision ·{" "}
                      {formatDuration(reviewEstimate(activeTopic, prefs) * 60)}
                    </small>
                    <div className="ft-outcome-grid">
                      {REVIEW_OUTCOMES.map((outcome) => (
                        <button
                          type="button"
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
                            {nextTopicSchedule(activeTopic?.schedule?.stage ?? 0, outcome, today, prefs.intervals).due}
                          </small>
                        </button>
                      ))}
                    </div>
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
                            timer.updateFinish({ approvedDue: event.target.value || undefined });
                            setError("");
                          }}
                        />
                      </label>
                    </details>
                    {invalidApprovedDue && <p>{approvedDueError}</p>}
                  </div>
                )}

              {!pilot && revising && !reviewError && (
                <div className="sf-stack">
                  <span id="ft-hesara-outcome-label"><strong>Review outcome</strong></span>
                  <div
                    className="ft-outcome-grid"
                    role="group"
                    aria-labelledby="ft-hesara-outcome-label"
                  >
                    {REVIEW_OUTCOMES.map((outcome) => (
                      <button
                        type="button"
                        key={outcome}
                        data-outcome={outcome}
                        aria-pressed={finish.outcome === outcome}
                        disabled={finishFieldsDisabled}
                        onClick={() => {
                          timer.updateFinish({ outcome });
                          setError("");
                        }}
                      >
                        <span>{outcome}</span>
                        {activeTopic?.schedule && (
                          <small className="mono">
                            {nextTopicSchedule(activeTopic.schedule.stage ?? 0, outcome, today, prefs.intervals).due}
                          </small>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {pilot && finish.outcome && (
                <p>Review outcome · <strong>{finish.outcome}</strong></p>
              )}
              {pilot && revising && finish.saveStarted && finish.approvedDue && (
                <p>Chosen date · <span className="mono">{finish.approvedDue}</span></p>
              )}
              {reviewError && (
                <p>Review is unavailable because this topic changed, was reviewed today, or is no longer active.</p>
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
                    type="button"
                    className="secondary"
                    disabled={busy || (!!pilot && (sync === "Offline" || sync === "Cached"))}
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
                      disabled={finishFieldsDisabled}
                      onChange={(event) => patch({ approvedDue: event.target.value || undefined })}
                    />
                  </label>
                  {invalidApprovedDue && <p>{approvedDueError}</p>}
                </>
              )}
              {(sync === "Offline" || sync === "Cached") && (
                <p>Timer saved on this device. Connect to save the session.</p>
              )}
              {finish.commitBundle && (finish.commitBundle.changes.length > 1 || finish.commitBundle.blockedOptional ||
                finish.commitBundle.session.resolved || finish.commitBundle.session.recoveredTopicIds?.length) && (
                <div className="sf-stack">
                  {finish.commitBundle.blockedOptional && <p role="alert">{finish.commitBundle.blockedOptional}</p>}
                  {measuredOnlyDisposition === "session-saved-optional-diff" && (
                    <p role="status">Session already saved; optional state differs. Review before making a separate change.</p>
                  )}
                  <small>
                    This action leaves optional topic and plan records untouched.
                  </small>
                  <button className="secondary" disabled={busy || sync !== "Synced" || measuredOnlyDisposition === "session-conflict"} onClick={() => void saveMeasuredOnly()}>
                    {measuredOnlyDisposition === "all-saved" ? "Acknowledge saved updates and close draft"
                      : measuredOnlyDisposition === "session-saved-optional-diff" ? "Close saved session and review optional state"
                        : "Save measured time only"}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="ft-finish-foot">
            <button
              type="button"
              className="secondary ft-finish-discard"
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    finish.saveStarted
                      ? "Clear this local timer draft? Any saved session will remain."
                      : "Discard this timer?",
                  )
                ) {
                  update({});
                  timer.clear();
                  pushLiveTimer({ status: "idle", active: null, finishMeta: null });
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
                  else
                    timer.setConfig({
                      planId: undefined,
                      block: undefined,
                      task: undefined,
                      work: undefined,
                      revisionExpected: undefined,
                      reviewCycle: undefined,
                    });
                  setError("");
                }
              }}
            >
              <Trash2 size={15} aria-hidden="true" />
              <span>{finish.saveStarted ? "Clear timer draft" : "Discard timer"}</span>
            </button>

            <div className="ft-finish-actions">
              {!busy && !finish.commitBundle && !finish.reviewSave && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    update({
                      notes: finish.notes,
                      learned: finish.learned,
                      learning: finish.learning,
                      completePlan: finish.completePlan,
                      recoveredTopicIds: finish.recoveredTopicIds,
                      partialReview: finish.partialReview,
                      outcome: finish.outcome,
                      approvedDue: finish.approvedDue,
                    });
                    setError("");
                    timer.resumeFromFinish();
                    setClock(performance.now());
                    pushLiveTimer();
                  }}
                >
                  <Play size={15} aria-hidden="true" />
                  <span>Resume studying</span>
                </button>
              )}

              {(!pilot || !revising || finish.saveStarted) && (
                <button
                  type="button"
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
                  <Save size={16} aria-hidden="true" />
                  <span>
                    {busy ? "Saving…" : finish.saveStarted ? "Retry save" :
                      enrolling ? "Save session and revision date" : "Save study session"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {error && <p className="error ft-error-banner" role="alert">{error}</p>}
    </div>
  );
}
