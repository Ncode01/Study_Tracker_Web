import { useLeaveGuard } from "./use-leave-guard";
import { useLocation } from "react-router-dom";
import { nextTopicSchedule } from "./al";
import type { FinishDraft } from "./timer";
import { SingleTopic } from "./topic-picker";
import { profileFor } from "./pilot";
import { useEffect, useState } from "react";
import { PageHeader } from "./dashboard";
import { breadcrumb, learningOf } from "./al";
import { dayKey, formatDuration } from "./calculations";
import {
  itemsOf,
  LEARNING,
  PURPOSES,
  REVIEW_OUTCOMES,
  type Item,
} from "./domain";
import { cap, elapsed } from "./timer";
import { useWorkspace } from "./workspace";
import {
  applyActivityLaunchContext,
  createMeasuredSession,
  deadlineToLocalInput,
  saveMeasuredSessionAndHandoff,
} from "./focus-session";
import type { ActivityLaunchContext } from "./rhythm-contracts";
import { clearActivityCompletionDraft, readActivityCompletionDraft, writeActivityCompletionDraft } from "./activity-completion";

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
  const { items, topics, prefs, save, saveMeasuredSession, useTimer, sync } = workspace;
  const pilot = profileFor(workspace.username);
  const timer = useTimer();
  const { active, config, recovered, finish } = timer;
  const [clock, setClock] = useState(0),
    [busy, setBusy] = useState(false);
  const [details, update] = useState<Partial<FinishDraft>>({});
  const location = useLocation();
  const launchContext = location.state?.activityContext as
    | ActivityLaunchContext
    | undefined;
  useLeaveGuard(
    !!pilot && !!active && !finish && Object.values(details).some(Boolean),
  );
  useEffect(() => {
    if (launchContext && !active && !finish)
      timer.setConfig(applyActivityLaunchContext(config, launchContext));
  }, [launchContext]);
  const [error, setError] = useState<string>(location.state?.error ?? ""),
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
        : active?.mode === "Exam" && active.examDeadline
          ? Math.max(0, Date.parse(active.examDeadline) - Date.now())
          : active && (active.mode === "Countdown" || active.mode === "Pomodoro")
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
    const launchConfig = launchContext ? applyActivityLaunchContext(config, launchContext) : config;
    const launchSubject = subjects.find((item) => item.id === launchConfig.subject);
    if (!launchSubject) return setError("Choose a subject.");
    const primaryTopic = launchConfig.topic ?? (launchConfig.topicIds?.length === 1 ? launchConfig.topicIds[0] : undefined);
    const topicRecord = primaryTopic ? topics.byId.get(primaryTopic) : undefined;
    const chosenTopics = [...new Set(launchConfig.topicIds ?? (primaryTopic ? [primaryTopic] : []))];
    if (launchConfig.track !== "al-2028" && chosenTopics.length > 1)
      return setError("Choose one topic for this legacy track.");
    if (chosenTopics.some((id) => {
      const topic = topics.byId.get(id);
      return !topic || topic.subject !== launchSubject.id || !topics.leafIds.has(id);
    }))
      return setError("Topic unavailable. Choose another topic or general study.");
    if (launchConfig.purpose === "Revising" && chosenTopics.length === 1 &&
      (!topicRecord?.schedule || dayKey() <= (topicRecord.schedule.lastReviewed ?? topicRecord.schedule.enrolled)))
      return setError("Choose an enrolled topic that has not been reviewed or enrolled today.");
    if (launchConfig.mode === "Exam" && (!launchConfig.examDeadline || Date.parse(launchConfig.examDeadline) <= Date.now()))
      return setError("Choose a future exam deadline.");
    if (launchConfig.mode === "Target" && (!launchConfig.targetSeconds || launchConfig.targetSeconds < 1))
      return setError("Set a positive target duration.");
    timer.setConfig({
      ...launchConfig,
      subject: launchSubject.id,
      topic: primaryTopic,
      topicIds: launchConfig.track === "al-2028" ? chosenTopics : [],
      purpose: launchConfig.purpose ?? (launchConfig.track === "al-2028" ? purpose : undefined),
      activityType:
        launchConfig.track === "al-2028"
          ? launchConfig.activityType ?? "self-study"
          : undefined,
      revisionExpected: topicRecord?.revisionSeq ?? 0,
      goal: pilot ? launchConfig.goal : "",
    });
    timer.start(workspace.user.uid);
    if (!useTimer.getState().active) return setError("Could not start the session. Check the timer settings.");
    setError("");
    setClock(performance.now());
  }
  async function saveFinish() {
    const finish = useTimer.getState().finish;
    if (
      !active ||
      !finish ||
      finish.sessionId !== active.id ||
      busy ||
      (pilot && (sync === "Offline" || sync === "Cached"))
    )
      return;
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
      const recoveredDraft = readActivityCompletionDraft(workspace.user.uid);
      const session = recoveredDraft?.sessionId === active.id
        ? recoveredDraft.session
        : createMeasuredSession({ active, finish: draft });
      writeActivityCompletionDraft({ accountId: workspace.user.uid, sessionId: session.id, session, pendingTopicIds: active.topicIds ?? (active.topic ? [active.topic] : []), updatedAt: new Date().toISOString() });
      const handoff = await saveMeasuredSessionAndHandoff(saveMeasuredSession, session);
      writeActivityCompletionDraft({ accountId: workspace.user.uid, sessionId: session.id, session, pendingTopicIds: active.topicIds ?? (active.topic ? [active.topic] : []), saved: true, updatedAt: new Date().toISOString() });
      if (revising && !draft.practice) {
        if (!draft.outcome || !active.topic) {
          setMessage("Measured session saved. Choose a revision outcome, or skip it.");
          setBusy(false);
          return;
        }
        await workspace.submitTopicReview({
          topicId: active.topic,
          eventId: active.id + "-review-" + active.topic,
          expected: active.revisionExpected ?? activeTopic?.revisionSeq ?? 0,
          outcome: draft.outcome,
          date: draft.reviewDate,
          intervals: draft.intervals,
          sessionId: handoff.session.id,
          note: draft.notes,
        });
      } else {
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
      update({});
      clearActivityCompletionDraft(workspace.user.uid);
      timer.clear();
      if (pilot)
        timer.setConfig({
          goal: "",
          planId: undefined,
          block: undefined,
          task: undefined,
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
                disabled={busy || !!values.saveStarted}
                onChange={(event) =>
                  patch({
                    learned: event.target.checked,
                    learning: undefined,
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
                disabled={busy || !!values.saveStarted}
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
      {plan && !plan.completed && (
        <label className="sf-inline">
          <input
            type="checkbox"
            checked={!!values.completePlan}
            disabled={busy || !!values.saveStarted}
            onChange={(event) => patch({ completePlan: event.target.checked })}
          />{" "}
          Mark plan entry done
        </label>
      )}
    </div>
  );
  return (
    <>
      <PageHeader title="Focus" />
      <section
        className="panel inset sf-focus sf-stack"
        data-setup={pilot && !active ? true : undefined}
      >
        {active && (
          <div>
            {pilot && active.goal && <p className="scribble">{active.goal}</p>}
            <strong>
              {archived
                ? "Legacy timer"
                : (activeSubject?.title ?? "Focus session")}
            </strong>
            <p>
              {(active.topicIds?.length ?? 0) > 1
                ? active.topicIds!.map((id) => breadcrumb(id, topics) || id).join(" · ")
                : activePath ||
                active.purpose ||
                (active.mode === "Stopwatch" ? "Study session" : active.mode)}
            </p>
            {active.mode === "Target" && active.targetSeconds && focusMs >= active.targetSeconds * 1000 && <p role="status">Target reached · continuing</p>}
          </div>
        )}
        <div className="sf-clock" aria-label="Focus time">
          {time}
        </div>
        {!active && (
          <>
            <div className="sf-fields">
              <label>
                Activity
                <select value={config.activityType ?? "self-study"} onChange={(event) => timer.setConfig({ activityType: event.target.value as NonNullable<typeof config.activityType> })}>
                  {(["school", "live-class", "watch-recording", "self-study", "revision", "question-practice", "paper-practice"] as const).map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </label>
              <label>
                Timer mode
                <select value={config.mode} onChange={(event) => timer.setConfig({ mode: event.target.value as typeof config.mode })}>
                  <option value="Stopwatch">Stopwatch</option><option value="Target">Target duration</option><option value="Exam">Exam deadline</option><option value="Pomodoro">Focus and break intervals</option><option value="Countdown">Legacy countdown</option>
                </select>
              </label>
              {config.mode === "Target" && <label>Target minutes<input type="number" min={1} value={Math.max(1, Math.floor((config.targetSeconds ?? 1500) / 60))} onChange={(event) => timer.setConfig({ targetSeconds: Math.max(60, Number(event.target.value) * 60) })} /></label>}
              {config.mode === "Exam" && <label>Exam deadline<input type="datetime-local" value={deadlineToLocalInput(config.examDeadline)} onChange={(event) => timer.setConfig({ examDeadline: event.target.value ? new Date(event.target.value).toISOString() : undefined })} /></label>}
              <label className="sf-inline"><input type="checkbox" checked={config.intervalsEnabled ?? config.mode === "Pomodoro"} onChange={(event) => timer.setConfig({ intervalsEnabled: event.target.checked })} /> Use focus and break intervals</label>
              {(config.intervalsEnabled ?? config.mode === "Pomodoro") && <>
                <label>Focus minutes<input type="number" min={1} value={config.focus} onChange={(event) => timer.setConfig({ focus: Math.max(1, Number(event.target.value)) })} /></label>
                <label>Break minutes<input type="number" min={1} value={config.rest} onChange={(event) => timer.setConfig({ rest: Math.max(1, Number(event.target.value)) })} /></label>
              </>}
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
                            topicIds: [],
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
                        topicIds: [],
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
                    timer.setConfig({ topic: id || undefined, topicIds: id ? [id] : [] });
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
                        topicIds: event.target.value ? [event.target.value] : [],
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
              disabled={active.mode === "Exam" && !!active.examDeadline && Date.now() >= Date.parse(active.examDeadline)}
              onClick={() => {
                setClock(performance.now());
                if (active.runMono === null) timer.resume();
                else timer.pause();
              }}
            >
              {active.mode === "Exam" && active.examDeadline && Date.now() >= Date.parse(active.examDeadline)
                ? "Deadline reached"
                : active.runMono === null ? "Resume" : "Pause"}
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
                    void saveFinish();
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
            {pilot && revising && !reviewError && (
              <div className="sf-stack">
                <strong>How did it go?</strong>
                {finish.reviewDate && finish.reviewDate !== dayKey() && (
                  <p role="status">This session was frozen on {finish.reviewDate}. Colombo review records require today’s date, so its outcome cannot be backdated after midnight. You can skip the optional outcome.</p>
                )}
                <small>
                  Choose an outcome to save. Days show the next review interval.
                </small>
                <div className="actions">
                  {REVIEW_OUTCOMES.map((outcome) => (
                    <button
                      key={outcome}
                      disabled={
                        busy ||
                        (!!finish.reviewDate && finish.reviewDate !== dayKey()) ||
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
                          dayKey(),
                          prefs.intervals,
                        ).intervalDays
                      }
                      d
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
                  disabled={busy}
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
                  disabled={
                    busy ||
                    (!!pilot && (sync === "Offline" || sync === "Cached"))
                  }
                  onClick={() => {
                    timer.updateFinish({ practice: true, saveStarted: false });
                    if (pilot) void saveFinish();
                    setError("");
                  }}
                >
                  Save as practice instead
                </button>
              )}
              {subject && <fieldset><legend>Topics (optional, select multiple)</legend>{topics.under(subject.id).filter((topic) => topics.leafIds.has(topic.id)).map((topic) => <label className="sf-inline" key={topic.id}><input type="checkbox" checked={(config.topicIds ?? (config.topic ? [config.topic] : [])).includes(topic.id)} onChange={(event) => {
                const values = new Set(config.topicIds ?? (config.topic ? [config.topic] : []));
                if (event.target.checked) values.add(topic.id); else values.delete(topic.id);
                const topicIds = [...values];
                timer.setConfig({ topicIds, topic: topicIds.length === 1 ? topicIds[0] : undefined });
              }} />{breadcrumb(topic.id, topics)}</label>)}</fieldset>}
            {detailFields}{" "}
            {(sync === "Offline" || sync === "Cached") && (
              <p>Timer saved on this device. Connect to save the session.</p>
            )}
            {(!pilot || !revising || finish.saveStarted) && (
              <button
                className="primary"
                disabled={
                  busy ||
                  sync === "Offline" ||
                  sync === "Cached"
                }
                onClick={() => void saveFinish()}
              >
                {busy ? "Saving…" : pilot ? finish.saveStarted ? "Retry save" : "Save measured session" : "Save session"}
              </button>
            )}
            {revising && (readActivityCompletionDraft(workspace.user.uid)?.saved || workspace.allRecords.some((item) => item.id === active?.id)) && (
              <button className="secondary" disabled={busy} onClick={() => { clearActivityCompletionDraft(workspace.user.uid); update({}); timer.clear(); setMessage("Measured session saved. Revision outcome skipped."); }}>
                Skip revision outcome
              </button>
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
