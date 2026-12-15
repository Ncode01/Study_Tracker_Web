import { useLeaveGuard } from "./use-leave-guard";
import { useLocation } from "react-router-dom";
import type { FinishDraft } from "./timer";
import { SingleTopic } from "./topic-picker";
import { profileFor } from "./pilot";
import { useEffect, useState } from "react";
import { PageHeader } from "./dashboard";
import { breadcrumb } from "./al";
import { dayKey } from "./calculations";
import {
  itemsOf,
  PURPOSES,
  makeBase,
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
import { ActivityCompletion } from "./activity-completion-view";
import { completePaperAttempt } from "./paper-workflow";
import { advanceRevisionBatch, createRevisionBatch, pauseRevisionBatch, readRevisionBatch, setRevisionBatchOutcome, markRevisionBatchEntry, writeRevisionBatch, type RevisionBatch } from "./revision-batch";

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
  const { items, topics, prefs, saveMeasuredSession, useTimer, sync } = workspace;
  const pilot = profileFor(workspace.username);
  const timer = useTimer();
  const { active, config, recovered, finish } = timer;
  const [clock, setClock] = useState(0),
    [busy, setBusy] = useState(false);
  const [completedSession, setCompletedSession] = useState<Item<"session"> | null>(null);
  const [revisionBatch, setRevisionBatch] = useState<RevisionBatch | null>(() => readRevisionBatch(workspace.user.uid));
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
    if (launchConfig.purpose === "Revising" && chosenTopics.some((id) => {
      const topic = topics.byId.get(id);
      return !topic?.schedule || dayKey() <= (topic.schedule.lastReviewed ?? topic.schedule.enrolled);
    })) return setError("Choose only enrolled topics that are eligible for revision today.");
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
      revisionExpectedByTopic: Object.fromEntries(chosenTopics.map((id) => [id, topics.byId.get(id)?.revisionSeq ?? 0])),
      goal: pilot ? launchConfig.goal : "",
    });
    const sessionId = makeBase().id;
    if (launchConfig.purpose === "Revising" && chosenTopics.length > 1) {
      const batch = createRevisionBatch(workspace.user.uid, sessionId, chosenTopics.map((id) => ({ id, revisionSeq: launchConfig.revisionExpectedByTopic?.[id] })));
      writeRevisionBatch(batch); setRevisionBatch(batch);
    }
    timer.start(workspace.user.uid, sessionId);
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
      const persistedSession = workspace.allRecords.find((item): item is Item<"session"> => item.kind === "session" && item.id === active.id);
      const sameSessionDraft = recoveredDraft?.sessionId === active.id ? recoveredDraft : undefined;
      const session = sameSessionDraft?.session ?? persistedSession ?? createMeasuredSession({ active, finish: draft });
      const expectedSequenceByTopic = active.revisionExpectedByTopic ?? Object.fromEntries((active.topicIds ?? (active.topic ? [active.topic] : [])).map((id) => [id, active.revisionExpected ?? 0]));
      const writeSessionDraft = (saved?: boolean) => {
        const latest = readActivityCompletionDraft(workspace.user.uid);
        const same = latest?.sessionId === session.id ? latest : undefined;
        writeActivityCompletionDraft({ ...same, accountId: workspace.user.uid, sessionId: session.id, session, pendingTopicIds: same?.pendingTopicIds ?? active.topicIds ?? (active.topic ? [active.topic] : []), expectedSequenceByTopic: same?.expectedSequenceByTopic ?? expectedSequenceByTopic, intervals: same?.intervals ?? draft.intervals, saved: saved ?? same?.saved, updatedAt: new Date().toISOString() });
      };
      writeSessionDraft();
      await saveMeasuredSessionAndHandoff(saveMeasuredSession, session);
      const pendingBatch = readRevisionBatch(workspace.user.uid);
      if (pendingBatch?.sessionId === session.id) {
        const attached = { ...pendingBatch, session };
        writeRevisionBatch(attached); setRevisionBatch(attached);
      }
      if (active.paperStage === "attempt" && active.paperPracticeId) {
        const paper = itemsOf(workspace.allRecords, "paperPractice").find((item) => item.id === active.paperPracticeId);
        if (!paper) throw new Error("The saved paper attempt is waiting for its paper record to sync.");
        const task = active.task ? itemsOf(workspace.allRecords, "task").find((item) => item.id === active.task) : undefined;
        await completePaperAttempt({ paper, session, task, commit: workspace.commitAcademicChanges });
      }
      writeSessionDraft(true);
      setCompletedSession(session);
      setMessage("Measured session saved. Optional academic outcomes are ready.");
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  }
  const values = finish ?? details;
  const completionDraft = readActivityCompletionDraft(workspace.user.uid);
  const persistedCompletion = active && workspace.allRecords.find((item): item is Item<"session"> => item.kind === "session" && item.id === active.id);
  const savedCompletion = completionDraft?.saved && (!active || completionDraft.sessionId === active.id)
    ? completionDraft
    : completedSession && (!active || completedSession.id === active.id)
      ? { accountId: workspace.user.uid, sessionId: completedSession.id, session: completedSession, pendingTopicIds: completedSession.topicIds ?? (completedSession.topic ? [completedSession.topic] : []), expectedSequenceByTopic: active?.revisionExpectedByTopic, saved: true, updatedAt: completedSession.ended }
    : persistedCompletion
      ? { accountId: workspace.user.uid, sessionId: persistedCompletion.id, session: persistedCompletion, pendingTopicIds: persistedCompletion.topicIds ?? (persistedCompletion.topic ? [persistedCompletion.topic] : []), expectedSequenceByTopic: active?.revisionExpectedByTopic, saved: true, updatedAt: persistedCompletion.ended }
      : null;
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
        {active && revisionBatch?.sessionId === active.id && revisionBatch.entries.length > 0 && <section className="sf-stack" aria-label="Revision batch progress"><strong>Revision sequence · {Math.min(revisionBatch.current + 1, revisionBatch.entries.length)} of {revisionBatch.entries.length}{revisionBatch.paused ? " · Paused" : ""}</strong>{revisionBatch.entries[revisionBatch.current] ? <><span>{topics.byId.get(revisionBatch.entries[revisionBatch.current]!.topicId)?.title ?? "Topic unavailable"}</span><div className="actions">{(["Forgot", "Struggled", "Confident"] as const).map((outcome) => <button className="secondary" key={outcome} disabled={revisionBatch.paused || !!revisionBatch.entries[revisionBatch.current]!.outcome} onClick={() => { const chosen = setRevisionBatchOutcome(revisionBatch, revisionBatch.entries[revisionBatch.current]!.topicId, outcome); const next = advanceRevisionBatch(chosen); writeRevisionBatch(next); setRevisionBatch(next); }}>{outcome === "Confident" ? "Defer confident" : `Defer ${outcome}`}</button>)}<button className="secondary" disabled={revisionBatch.paused} onClick={() => { const next = advanceRevisionBatch(markRevisionBatchEntry(revisionBatch, revisionBatch.entries[revisionBatch.current]!.topicId, "skipped")); writeRevisionBatch(next); setRevisionBatch(next); }}>Skip topic</button></div></> : <p>Topic sequence complete. Outcomes remain local until this measured session is saved.</p>}</section>}
        <div className="sf-clock" aria-label="Focus time">
          {time}
        </div>
        {!active && !savedCompletion && (
          <>
            <div className="sf-fields">
              <label>
                Activity
                <select value={config.activityType ?? "self-study"} onChange={(event) => { const activityType = event.target.value as NonNullable<typeof config.activityType>; timer.setConfig({ activityType, ...(activityType === "revision" ? { purpose: "Revising" as const } : config.purpose === "Revising" ? { purpose: "Learning" as const } : {}) }); }}>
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
              {config.track === "al-2028" && config.activityType === "self-study" && subject && (
                <fieldset><legend>Study topics</legend>{topics.under(subject.id).filter((topic) => topics.leafIds.has(topic.id)).map((topic) => <label className="sf-inline" key={topic.id}><input type="checkbox" checked={(config.topicIds ?? (config.topic ? [config.topic] : [])).includes(topic.id)} onChange={(event) => { const next = new Set(config.topicIds ?? (config.topic ? [config.topic] : [])); if (event.target.checked) next.add(topic.id); else next.delete(topic.id); const topicIds = [...next]; timer.setConfig({ topicIds, topic: topicIds.length === 1 ? topicIds[0] : undefined }); }} />{breadcrumb(topic.id, topics)}</label>)}</fieldset>
              )}
              {config.track === "al-2028" && config.activityType === "revision" && subject && (
                <fieldset><legend>Eligible revisions</legend>{topics.under(subject.id).filter((topic) => topics.leafIds.has(topic.id) && topic.schedule && dayKey() > (topic.schedule.lastReviewed ?? topic.schedule.enrolled)).map((topic) => <label className="sf-inline" key={topic.id}><input type="checkbox" checked={(config.topicIds ?? []).includes(topic.id)} onChange={(event) => { const next = new Set(config.topicIds ?? []); if (event.target.checked) next.add(topic.id); else next.delete(topic.id); const topicIds = [...next]; timer.setConfig({ topicIds, topic: topicIds.length === 1 ? topicIds[0] : undefined, purpose: "Revising" }); }} />{breadcrumb(topic.id, topics)}</label>)}</fieldset>
              )}
              {config.activityType === "revision" && (config.topicIds?.length ?? 0) > 1 && <ol aria-label="Revision order">{config.topicIds!.map((id, index) => <li key={id}>{topics.byId.get(id)?.title ?? id}<button type="button" className="secondary" aria-label={`Move ${topics.byId.get(id)?.title ?? id} earlier`} disabled={index === 0} onClick={() => { const next = [...config.topicIds!]; [next[index - 1], next[index]] = [next[index]!, next[index - 1]!]; timer.setConfig({ topicIds: next, topic: undefined }); }}>↑</button><button type="button" className="secondary" aria-label={`Move ${topics.byId.get(id)?.title ?? id} later`} disabled={index === config.topicIds!.length - 1} onClick={() => { const next = [...config.topicIds!]; [next[index], next[index + 1]] = [next[index + 1]!, next[index]!]; timer.setConfig({ topicIds: next, topic: undefined }); }}>↓</button></li>)}</ol>}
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
                if (revisionBatch?.sessionId === active.id) { const next = pauseRevisionBatch(revisionBatch, active.runMono !== null); writeRevisionBatch(next); setRevisionBatch(next); }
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
        {savedCompletion && <ActivityCompletion session={savedCompletion.session} onDone={() => {
          clearActivityCompletionDraft(workspace.user.uid); setCompletedSession(null); update({}); timer.clear();
          if (pilot) timer.setConfig({ goal: "", planId: undefined, block: undefined, task: undefined, purpose: "Learning" });
          setMessage("Session saved. Remaining optional outcomes are left open.");
        }} />}
        {finish && !savedCompletion && (
          <div className="sf-form">
            <strong>Save measured session</strong>
            <p>Academic outcomes can be recorded after this measured session is saved.</p>
            {detailFields}{" "}
            {(sync === "Offline" || sync === "Cached") && (
              <p>Timer saved on this device. Connect to save the session.</p>
            )}
            <button className="primary" disabled={busy || sync === "Offline" || sync === "Cached"} onClick={() => void saveFinish()}>
              {busy ? "Saving…" : finish.saveStarted ? "Retry save" : "Save measured session"}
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
