import { TodayLead } from "./pilot-today";
import { Agenda } from "./planner";
import { profileFor, palette } from "./pilot";
import { subjectGroup } from "./notebook-data";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  dueRevisions,
  gapLabels,
  learningOf,
  movePlan,
  planReviewBudget,
  recommendations,
  reviewEstimate,
  upcomingExams,
} from "./al";
import { dayKey, formatDuration, secondsForDay, shiftDay } from "./calculations";
import { PageHeader } from "./dashboard";
import { itemsOf, makeBase, type Item } from "./domain";
import { ExamSummary } from "./exams";
import { useFocusLink, useToday } from "./study-ui";
import { useWorkspace } from "./workspace";
import { deriveAcademicAttention, deriveAcademicWorkloadProjection } from "./academic-intelligence";
import { deriveAcademicStatistics } from "./academic-statistics";
import { minuteOfDayColombo } from "./planning";
import { deriveNextActions, examScopeSummary, isUpcomingExamAtTime } from "./next-actions";
import { deriveRevisionRescue } from "./revision-rescue";
import { deriveRecordingRecovery } from "./recording-recovery";

export function Today() {
  const { items, topics, lessons, prefs, user, useTimer, username } =
    useWorkspace();
  const pilot = profileFor(username);
  const navigate = useNavigate();
  const today = useToday();
  const [projectionNow, setProjectionNow] = useState(() => new Date());
  useEffect(() => { const handle = window.setInterval(() => setProjectionNow(new Date()), 60000); return () => window.clearInterval(handle); }, []);
  const focus = useFocusLink();
  const hash = useLocation().hash;
  useEffect(() => {
    if (hash === "#plan" || hash === "#deadlines")
      document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  const activeTimer = useTimer((state) => state.active);
  const activeState = useTimer();
  const running = !!activeTimer;
  const activeTaskId = activeTimer?.task;
  const [allNeeds, setAllNeeds] = useState(false),
    [allDue, setAllDue] = useState(false);
  const [queueView, setQueueView] = useState("due");
  const [rescueSelection, setRescueSelection] = useState<string[]>([]);
  const [rescueSelectionTouched, setRescueSelectionTouched] = useState(false);
  const [dismissed, setDismissed] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(
        localStorage.getItem("studyforge-dismiss-" + user.uid) ?? "{}",
      );
    } catch {
      return {};
    }
  });
  const exams = useMemo(
    () => upcomingExams(itemsOf(items, "exam"), today).filter((exam) => !pilot || !exam.date || isUpcomingExamAtTime(exam, today, minuteOfDayColombo(projectionNow))),
    [items, today, projectionNow, pilot],
  );
  const examAttention = exams.find((exam) => !!exam.date);
  const examAttentionSummary = examAttention ? examScopeSummary(examAttention, topics, items, today) : undefined;
  const ranked = useMemo(
    () => recommendations(topics, lessons, prefs, exams, today),
    [topics, lessons, prefs, exams, today],
  );
  const due = useMemo(() => {
    const relevant = new Set(exams.flatMap((exam) => exam.topicIds));
    return dueRevisions(topics, today).sort(
      (a, b) => Number(relevant.has(b.id)) - Number(relevant.has(a.id)),
    );
  }, [topics, today, exams]);
  const dueIds = new Set(due.map((topic) => topic.id));
  const needs = ranked.filter(
    ({ topic, tier }) =>
      !dismissed[today + "/" + topic.id] && (!dueIds.has(topic.id) || tier < 4),
  );
  const budget = planReviewBudget(due, prefs);
  const suggested = new Set(budget.suggested.map((topic) => topic.id));
  const upcoming = topics.leaves
    .filter((topic) => topic.schedule && topic.schedule.due > today)
    .sort((a, b) => a.schedule!.due.localeCompare(b.schedule!.due));
  const queue =
    queueView === "upcoming"
      ? upcoming
      : queueView === "overdue"
        ? due.filter((topic) => topic.schedule!.due < today)
        : queueView === "today"
          ? due.filter((topic) => topic.schedule!.due === today)
          : due;
  const reviewFilter = (
    <label>
      Review dates
      <select
        value={queueView}
        onChange={(event) => setQueueView(event.target.value)}
      >
        <option value="due">All due</option>
        <option value="overdue">Overdue</option>
        <option value="today">Due today</option>
        <option value="upcoming">Upcoming</option>
      </select>
    </label>
  );
  const sessions = itemsOf(items, "session");
  const focusToday = secondsForDay(sessions, today);
  const measuredStudyToday = useMemo(() => deriveAcademicStatistics(items, today).measuredStudySeconds, [items, today]);
  const latest = [...sessions]
    .sort((a, b) => b.ended.localeCompare(a.ended))
    .find((session) => {
      const topic = topics.byId.get(session.topic ?? "");
      return (
        topic &&
        !topic.archived &&
        !topics.children.has(topic.id) &&
        learningOf(topic) !== "Confident"
      );
    });
  const next = latest ? topics.byId.get(latest.topic ?? "") : undefined;
  const plan = itemsOf(items, "task").filter((entry) => entry.date === today);
  const academicAttention = useMemo(() => deriveAcademicAttention(items, today), [items, today]);
  const revisionRescue = useMemo(() => deriveRevisionRescue(items, today, prefs), [items, today, prefs]);
  const selectedRescue = rescueSelectionTouched
    ? revisionRescue.suggested.filter((entry) => rescueSelection.includes(entry.id))
    : revisionRescue.suggested;
  const recordingRecovery = useMemo(() => deriveRecordingRecovery(items, today), [items, today]);
  const hasAlRecords = items.some((item) => item.track === "al-2028");
  const activeStudyMinutes = activeTimer && activeTimer.activityType !== "school" && activeTimer.activityType !== "live-class"
    ? Math.floor((activeTimer.accumulated + (activeTimer.phase === "focus" && activeTimer.runWall !== null ? Math.max(0, projectionNow.getTime() - activeTimer.runWall) : 0)) / 60000)
    : 0;
  const activeSessionStartMinute = activeTimer && dayKey(new Date(activeTimer.started)) === today ? minuteOfDayColombo(new Date(activeTimer.started)) : undefined;
  const workload = useMemo(() => deriveAcademicWorkloadProjection(items, today, activeTaskId ? [activeTaskId] : [], activeStudyMinutes, !!activeTimer, activeTimer?.id, activeSessionStartMinute, projectionNow), [items, today, activeTaskId, activeStudyMinutes, activeTimer, activeSessionStartMinute, projectionNow]);
  const nextActions = useMemo(() => deriveNextActions(items, {
    date: today, currentTime: projectionNow,
    currentMinute: minuteOfDayColombo(projectionNow),
    activeExecution: activeTimer ? { active: true, taskId: activeTimer.task, sessionId: activeTimer.id } : undefined,
    pendingCompletion: !!activeState.finish || !!activeState.recovered,
    scheduling: workload.day,
    reviewBudgetMinutes: prefs.reviewBudgetMinutes,
  }), [items, today, projectionNow, activeTimer, activeState.finish, activeState.recovered, workload.day, prefs.reviewBudgetMinutes]);
  const events = itemsOf(items, "event").sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.time ?? "~").localeCompare(b.time ?? "~") ||
      a.id.localeCompare(b.id),
  );
  const deadlines = events.filter((event) => event.date >= today);
  function dismiss(id: string) {
    const update = Object.fromEntries(
      Object.entries(dismissed).filter(([key]) => key.startsWith(today + "/")),
    );
    update[today + "/" + id] = true;
    setDismissed(update);
    try {
      localStorage.setItem(
        "studyforge-dismiss-" + user.uid,
        JSON.stringify(update),
      );
    } catch {
      /* In-memory dismissal still applies. */
    }
  }
  const priorities = (
    <>
      {!needs.length && <p>No study priorities right now.</p>}
      {needs
        .slice(0, allNeeds ? undefined : 3)
        .map(({ topic, reason, reasons, exam, purpose }) => (
          <article className="sf-row" key={topic.id}>
            <div>
              <Link
                to={
                  "/syllabus/" +
                  topic.subject +
                  "?topic=" +
                  encodeURIComponent(topic.id)
                }
              >
                {topic.title}
              </Link>
              <p>
                {gapLabels[reason]}
                {reason.startsWith("exam") &&
                  exam &&
                  " · " +
                    (exam.scopeStatus === "confirmed"
                      ? "Confirmed"
                      : "Tentative") +
                    " · " +
                    exam.title}
              </p>
              {dueIds.has(topic.id) && <small>Also in the review queue</small>}
              {reasons.some(
                (gap) => gap !== reason && gap !== "review-due",
              ) && (
                <details>
                  <summary>Other reasons</summary>
                  <p>
                    {reasons
                      .filter((gap) => gap !== reason && gap !== "review-due")
                      .map((gap) => gapLabels[gap])
                      .join(" · ")}
                  </p>
                </details>
              )}
            </div>
            <div className="actions">
              <button
                className="secondary"
                onClick={() =>
                  focus({
                    subject: topic.subject,
                    topic: topic.id,
                    purpose,
                  })
                }
              >
                {running
                  ? pilot
                    ? "View timer"
                    : "Resume focus"
                  : purpose === "Revising"
                    ? "Review"
                    : "Study"}
              </button>
              <button
                className="secondary"
                onClick={() => dismiss(topic.id)}
                aria-label={"Dismiss " + topic.title + " for today"}
              >
                Dismiss
              </button>
            </div>
          </article>
        ))}
      {needs.length > 3 && (
        <button className="secondary" onClick={() => setAllNeeds(!allNeeds)}>
          {allNeeds ? "Show top three" : "View all priorities"}
        </button>
      )}
    </>
  );
  return (
    <>
      {!pilot && (
        <>
          <PageHeader
            title="Today"
            description={new Intl.DateTimeFormat("en-GB", {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: "Asia/Colombo",
            }).format(new Date(today + "T00:00:00Z"))}
          >
            <button className="primary" onClick={() => focus()}>
              {running ? "Resume focus" : "Start focus"}
            </button>
          </PageHeader>
          <div className="sf-summary panel inset">
            <div>
              <strong>{formatDuration(focusToday)}</strong>
              <small>Focus today</small>
            </div>
            <div>
              <strong>{due.length}</strong>
              <small>Reviews remaining</small>
            </div>
            <div>
              <strong>
                {plan.filter((entry) => entry.completed).length}/{plan.length}
              </strong>
              <small>Plan done</small>
            </div>
            {prefs.dailyTargetMinutes > 0 && (
              <div>
                <label>
                  Daily target · {prefs.dailyTargetMinutes} min
                  <progress
                    max={prefs.dailyTargetMinutes * 60}
                    value={Math.min(focusToday, prefs.dailyTargetMinutes * 60)}
                  />
                </label>
              </div>
            )}
          </div>
        </>
      )}
      <div className={pilot ? "todayPage" : "sf-layout"}>
        <div className={pilot ? "todayLeft" : "sf-stack"}>
          {pilot ? (
            <TodayLead
              dismiss={dismiss}
              date={today}
              latest={next}
              nextActions={nextActions}
              ranked={ranked.filter(
                (r) => !dismissed[today + "/" + r.topic.id],
              )}
            />
          ) : (
            <section className="panel inset sf-stack">
              <h2>Continue studying</h2>
              {!topics.leaves.length ? (
                <Link className="secondary" to="/syllabus">
                  Set up syllabus
                </Link>
              ) : next ? (
                <div className="sf-row">
                  <Link
                    to={
                      "/syllabus/" +
                      next.subject +
                      "?topic=" +
                      encodeURIComponent(next.id)
                    }
                  >
                    {next.title}
                  </Link>
                  <button
                    className="secondary"
                    onClick={() =>
                      focus({
                        subject: next.subject,
                        topic: next.id,
                        purpose:
                          learningOf(next) === "Practicing"
                            ? "Practicing"
                            : "Learning",
                      })
                    }
                  >
                    {running ? "Resume focus" : "Continue"}
                  </button>
                </div>
              ) : (
                <p>Start a topic from your syllabus.</p>
              )}
            </section>
          )}
          {pilot ? (
            <details hidden={!needs.length} className="priorities">
              <summary>Needs attention · {needs.length}</summary>
              <div className="sf-stack">{priorities}</div>
            </details>
          ) : (
            <section className="panel inset sf-stack">
              <h2>Needs attention</h2>
              {priorities}
            </section>
          )}
          <section
            hidden={!!pilot && !due.length && !upcoming.length}
            className={
              pilot ? "panel inset sf-stack queue" : "panel inset sf-stack"
            }
          >
            <h2>{pilot ? "Due for revision" : "Review queue"}</h2>
            <p>
              {due.length
                ? due.length +
                  " due · " +
                  due.reduce(
                    (sum, topic) => sum + reviewEstimate(topic, prefs),
                    0,
                  ) +
                  " min estimated"
                : "No reviews due"}
            </p>
            <small>
              {prefs.reviewBudgetMinutes} min daily budget · {suggested.size}{" "}
              suggested
              {budget.overflow > 0 &&
                " · First review exceeds budget by " + budget.overflow + " min"}
            </small>
            {pilot && revisionRescue.overdue.length + revisionRescue.dueToday.length > 0 && <div role="group" aria-label="Revision rescue" className="sf-stack">
              <strong>Bounded rescue · {revisionRescue.overdue.length} overdue · {revisionRescue.dueToday.length} due today</strong>
              <p>Proposed batch: {revisionRescue.suggested.length} topic{revisionRescue.suggested.length === 1 ? "" : "s"}, about {revisionRescue.estimatedMinutes} min.{revisionRescue.remaining.length > 0 ? ` ${revisionRescue.remaining.length} topics remain outstanding.` : ""}</p>
              {selectedRescue.some((entry) => entry.subject !== selectedRescue[0]?.subject) && <p>Revision batches start one subject at a time; selected topics in other subjects stay selected for a separate batch.</p>}
              {revisionRescue.suggested.length > 0 && <fieldset className="sf-picker"><legend>Adjust proposed topics</legend>
                {revisionRescue.suggested.map((entry) => <label className="sf-inline" key={entry.id}><input type="checkbox" checked={selectedRescue.some((selected) => selected.id === entry.id)} onChange={(event) => {
                  setRescueSelectionTouched(true);
                  setRescueSelection((current) => {
                    const selected = new Set(rescueSelectionTouched ? current : revisionRescue.suggested.map((item) => item.id));
                    if (event.target.checked) selected.add(entry.id); else selected.delete(entry.id);
                    return [...selected];
                  });
                }} />{entry.title} · {entry.estimatedMinutes} min</label>)}
              </fieldset>}
              {selectedRescue.length > 0 && <button className="secondary" onClick={() => {
                const first = selectedRescue[0]!;
                const subjectEntries = selectedRescue.filter((entry) => entry.subject === first.subject);
                const subjectTopics = subjectEntries.flatMap((entry) => entry.topicIds);
                if (activeTimer || activeState.finish || activeState.recovered) {
                  void navigate("/timer");
                  return;
                }
                void navigate("/timer", { state: { activityContext: {
                  track: "al-2028", subject: first.subject, topicIds: subjectTopics,
                  activityType: "revision", purpose: "Revising",
                } } });
              }}>{running ? "View timer" : `Start ${itemsOf(items, "subject").find((subject) => subject.id === selectedRescue[0]?.subject)?.title ?? "subject"} review batch`}</button>}
            </div>}
            {pilot ? (
              <details>
                <summary>Filter review dates</summary>
                {reviewFilter}
              </details>
            ) : (
              reviewFilter
            )}{" "}
            {queue.slice(0, allDue ? undefined : 4).map((topic) => (
              <div className="sf-row" key={topic.id}>
                <div>
                  {pilot && (
                    <small
                      className="marker"
                      style={{
                        background: palette[subjectGroup(topic.subject)],
                      }}
                    >
                      {subjectGroup(topic.subject)}
                    </small>
                  )}
                  <Link
                    to={
                      "/syllabus/" +
                      topic.subject +
                      "?topic=" +
                      encodeURIComponent(topic.id)
                    }
                  >
                    {topic.title}
                  </Link>
                  <p
                    className={
                      topic.schedule!.due < today ? "sf-overdue" : undefined
                    }
                  >
                    {pilot && topic.schedule!.due < today && "Overdue · "}
                    {topic.schedule!.due} · {reviewEstimate(topic, prefs)} min
                    {suggested.has(topic.id) && " · Suggested"}
                  </p>
                </div>
                <button
                  className="secondary"
                  onClick={() =>
                    focus({
                      subject: topic.subject,
                      topic: topic.id,
                      purpose: "Revising",
                    })
                  }
                >
                  {running
                    ? pilot
                      ? "View timer"
                      : "Resume focus"
                    : "Start review"}
                </button>
              </div>
            ))}
            {!queue.length && queueView !== "due" && (
              <p>No reviews in this view.</p>
            )}
            {queue.length > 4 && (
              <button className="secondary" onClick={() => setAllDue(!allDue)}>
                {allDue ? "Show fewer reviews" : "View all reviews"}
              </button>
            )}
          </section>
        </div>
        <div className="sf-stack">
          {hasAlRecords && <section className="panel inset sf-stack" aria-labelledby="workload-heading">
            <h2 id="workload-heading">Study workload</h2>
            <p>Actual measured study today · <strong>{formatDuration(measuredStudyToday)}</strong></p>
            <p>Initial free capacity before scheduled study · <strong>{workload.initialFreeCapacityMinutes === undefined ? "No availability recorded" : `${workload.initialFreeCapacityMinutes} min`}</strong></p>
            <p>Scheduled study slots · <strong>{workload.scheduledMinutes} min</strong></p>
            <p>Flexible projected study · <strong>{workload.flexibleProjectedMinutes} min</strong></p>
            <p>Free time after projections and breaks · <strong>{workload.remainingFreeMinutes} min</strong></p>
            <p>Free capacity after commitments and scheduled study · <strong>{workload.freeCapacityAfterScheduledMinutes === undefined ? "No availability recorded" : `${workload.freeCapacityAfterScheduledMinutes} min`}</strong></p>
            <p>Known remaining workload today · <strong>{workload.knownRemainingMinutes} min estimated</strong></p>
            {workload.unknownEstimateActivities.length > 0 && <div>
              <p>{workload.unknownEstimateActivities.length} {workload.unknownEstimateActivities.length === 1 ? "activity needs" : "activities need"} an estimate; unknown time is not counted as zero.</p>
              {workload.unknownEstimateActivities.map((activity) => <p key={activity.id}><Link to={pilot ? `/planner?task=${encodeURIComponent(activity.id)}` : "/#plan"}>{pilot ? "Open in Planner to add estimate" : "Open My plan"}: {activity.title}</Link></p>)}
            </div>}
            <p>This week · {workload.weekKnownRemainingMinutes} min estimated remaining
              {workload.weekUnknownEstimateActivities.length > 0 ? ` · ${workload.weekUnknownEstimateActivities.length} activities need estimates` : ""}
            </p>
          </section>}
          {pilot && hasAlRecords && <section className="panel inset sf-stack" aria-labelledby="academic-attention-heading">
            <h2 id="academic-attention-heading">Next actions</h2>
            {!academicAttention.length ? <p>No unresolved academic obligations recorded.</p> : !nextActions.length ? <p>No direct action is available. <Link to="/planner?view=backlog">Review the academic backlog</Link>.</p> : nextActions.slice(1, 3).map((action) => (
              <article className="sf-row" key={action.id}>
                <div><strong>{action.title}</strong><p>{action.explanation}</p>{action.estimatedMinutes !== undefined && <small>{action.estimatedMinutes} min estimated</small>}</div>
                {action.destination === "planner" && <Link className="secondary" to="/planner?view=backlog">{action.type === "recording-details" ? "Add recording details" : action.type === "lesson-catchup" ? "Confirm lesson catch-up" : "Plan activity"}</Link>}
                {action.destination === "exam-scope" && action.subjectId && <Link className="secondary" to={`/syllabus/${action.subjectId}?exam=${encodeURIComponent(action.sourceRecordIds[0] ?? "")}`}>Open exam scope</Link>}
                {action.subjectId && action.destination === "focus" && <button className="secondary" onClick={() => focus(action.launchContext ? {
                  track: action.launchContext.track, subject: action.launchContext.subject,
                  topic: action.launchContext.topicIds?.length === 1 ? action.launchContext.topicIds[0] : undefined,
                  topicIds: action.launchContext.topicIds, activityType: action.launchContext.activityType,
                  purpose: action.launchContext.purpose, task: action.launchContext.taskId,
                  block: action.launchContext.blockId, recordingId: action.launchContext.recordingId,
                  paperPracticeId: action.launchContext.paperPracticeId, paperStage: action.launchContext.paperStage,
                } : { track: "al-2028", subject: action.subjectId })}>{running ? "View timer" : action.recordingId ? "Continue recording" : "Start activity"}</button>}
              </article>
            ))}
          </section>}
          {pilot && <Link className="secondary" to={`/progress?date=${today}`}>Review today in Notebook</Link>}
          {pilot && recordingRecovery.length > 0 && <section className="panel inset sf-stack" aria-label="Missed lesson recovery">
            <h2>Missed lesson recovery</h2>
            {recordingRecovery.slice(0, 3).map((recovery) => <article className="sf-row" key={recovery.lesson.id}>
              <div><strong>{itemsOf(items, "subject").find((subject) => subject.id === recovery.lesson.subject)?.title ?? "Subject unavailable"} · {recovery.lesson.date}</strong>
                <p>{recovery.unresolvedTopicIds.map((id) => topics.byId.get(id)?.title ?? id).join(", ") || "Catch-up resolved"}</p>
                {recovery.recording && <small>{recovery.recording.url && <a href={recovery.recording.url} target="_blank" rel="noopener noreferrer">{recovery.recording.title}</a>}{!recovery.recording.url && recovery.recording.title} · {Math.ceil((recovery.totalDurationSeconds ?? 0) / 60)} min total · playback position {recovery.playbackPositionSeconds}s · {recovery.playbackSpeed}× · {recovery.additionalLearningMinutes} min additional learning · {recovery.remainingStudyMinutes} min study estimate remaining</small>}
              </div>
              {recovery.recording && recovery.stage === "playback-complete" && <Link className="secondary" to="/planner?view=backlog">Confirm topic catch-up</Link>}
              {recovery.recording && recovery.stage !== "playback-complete" && <button className="secondary" onClick={() => focus({ track: "al-2028", subject: recovery.lesson.subject, topicIds: recovery.unresolvedTopicIds, activityType: "watch-recording", purpose: "Learning", recordingId: recovery.recording!.id, task: recovery.backlog?.matchingOpenTaskIds[0] })}>{recovery.stage === "available" || recovery.stage === "in-progress" ? "Continue recording" : "Open recording"}</button>}
              {!recovery.recording && <Link className="secondary" to="/planner?view=backlog">Add recording details</Link>}
            </article>)}
          </section>}
          {pilot && <section className="panel inset sf-stack" aria-label="Examination attention">
            <h2>Examination attention</h2>
            {examAttention ? <>
              <p><strong>{examAttention.title}</strong> · {examAttention.date}{examAttention.time ? ` · ${examAttention.time}` : ""} · {examAttention.scopeStatus === "confirmed" ? "Confirmed scope" : examAttention.scopeStatus === "tentative" ? "Tentative scope" : "Scope unknown"}</p>
              {examAttentionSummary && examAttention.scopeStatus !== "unknown" && <>
                <p>{examAttentionSummary.counts["Not started"]} not started · {examAttentionSummary.counts.Learning} learning · {examAttentionSummary.counts.Practicing} practicing · {examAttentionSummary.counts.Confident} confident</p>
                <p>{examAttentionSummary.due} scope topics due for revision · {examAttentionSummary.unresolvedPractice} unresolved practice mistakes</p>
              </>}
              {examAttention.scopeStatus === "unknown" && <p>Scope has not been recorded yet.</p>}
              <Link className="secondary" to={`/syllabus/${examAttention.subject}?exam=${encodeURIComponent(examAttention.id)}`}>Open exam scope</Link>
            </> : <p>No dated future examination recorded.</p>}
          </section>}
          {pilot ? (
            <Agenda date={today} compact />
          ) : (
            <MyPlan key={today} today={today} />
          )}
          <section
            hidden={!!pilot && !exams.length && !deadlines.length}
            className="panel inset sf-stack"
            id="deadlines"
          >
            <div className="sf-row">
              <h2>Upcoming exams and deadlines</h2>
            </div>
            {!exams.length && !deadlines.length && (
              <p>No upcoming exams or deadlines recorded.</p>
            )}
            {exams.slice(0, 4).map((exam) => (
              <Link
                key={exam.id}
                to={
                  "/syllabus/" +
                  exam.subject +
                  "?exam=" +
                  encodeURIComponent(exam.id)
                }
              >
                {pilot ? (
                  <span>
                    {exam.title} · {exam.date ?? "Date unknown"} ·{" "}
                    {exam.scopeStatus}
                  </span>
                ) : (
                  <ExamSummary exam={exam} topics={topics} today={today} />
                )}
              </Link>
            ))}
            <Deadlines
              deadlines={deadlines}
              past={events.filter((event) => event.date < today).reverse()}
            />
          </section>
        </div>
      </div>
    </>
  );
}
function Deadlines({
  deadlines,
  past,
}: {
  deadlines: Item<"event">[];
  past: Item<"event">[];
}) {
  const { edit } = useWorkspace();
  const row = (event: Item<"event">) => (
    <p key={event.id}>
      {event.date}
      {event.time && " · " + event.time} · {event.title}{" "}
      <button
        className="secondary"
        onClick={() => edit("event", undefined, event)}
      >
        Edit deadline
      </button>
    </p>
  );
  return (
    <details>
      <summary>
        Deadlines {deadlines.length > 0 && "· " + deadlines.length}
      </summary>
      <button
        className="secondary"
        onClick={() => edit("event", { track: "al-2028" })}
      >
        Add deadline
      </button>
      {deadlines.map(row)}
      {past.length > 0 && (
        <details>
          <summary>Past deadlines</summary>
          {past.map(row)}
        </details>
      )}
    </details>
  );
}
function MyPlan({ today }: { today: string }) {
  const { items, topics, save, orderPlan, remove, useTimer } = useWorkspace();
  const running = useTimer((state) => Boolean(state.active));
  const focus = useFocusLink();
  const [date, setDate] = useState(today),
    [add, setAdd] = useState(false);
  const [subject, setSubject] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [moveDates, setMoveDates] = useState<Record<string, string>>({});
  const base = useRef<ReturnType<typeof makeBase> | null>(null);
  const entries = itemsOf(items, "task");
  const undated = entries.filter((entry) => !entry.date);
  const plan = entries
    .filter((entry) => entry.date === date)
    .sort(
      (a, b) =>
        (a.order ?? Infinity) - (b.order ?? Infinity) ||
        a.created.localeCompare(b.created) ||
        a.id.localeCompare(b.id),
    );
  const carry = entries
    .filter(
      (entry) =>
        entry.date &&
        entry.date < today &&
        !entry.completed &&
        entry.date !== date,
    )
    .sort((a, b) => a.date!.localeCompare(b.date!) || a.id.localeCompare(b.id));
  const blocks = itemsOf(items, "block")
    .filter((block) => block.date === date)
    .sort((a, b) => a.time.localeCompare(b.time));
  const subjects = itemsOf(items, "subject").sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  }
  function addStudy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const topic = String(data.get("topic") ?? "") || undefined;
    const title = String(data.get("title") ?? "").trim();
    base.current ??= makeBase();
    const record: Item<"task"> = {
      ...base.current,
      kind: "task",
      track: "al-2028",
      title,
      date,
      subject: subject || undefined,
      topic,
      minutes: Number(data.get("minutes")) || undefined,
      priority: "Normal",
      order: Math.max(-1, ...plan.map((entry) => entry.order ?? -1)) + 1,
    };
    void run(async () => {
      await save(record, null);
      base.current = null;
      setAdd(false);
    });
  }
  function render(entry: Item<"task">, index: number) {
    const moveTo = moveDates[entry.id] ?? shiftDay(today, 1);
    return (
      <article className="sf-plan-item sf-stack" key={entry.id}>
        <label className="sf-inline">
          <input
            type="checkbox"
            checked={!!entry.completed}
            disabled={busy}
            onChange={(event) => {
              const completed = event.target.checked
                ? new Date().toISOString()
                : undefined;
              void run(() => save({ ...entry, completed }, entry));
            }}
          />
          {entry.title}
        </label>
        {(entry.minutes || entry.carriedFrom || index < 0) && (
          <small>
            {entry.minutes ? entry.minutes + " min · " : ""}
            {entry.carriedFrom
              ? "From " + entry.carriedFrom
              : index < 0
                ? entry.date
                : ""}
          </small>
        )}
        <div className="actions">
          <button
            className="secondary"
            onClick={() =>
              focus({
                subject: entry.subject,
                topic: entry.topic,
                task: entry.id,
                planId: entry.id,
              })
            }
          >
            {running ? "Resume focus" : "Focus"}
          </button>
          {index >= 0 &&
            [-1, 1].map((offset) => (
              <button
                className="secondary"
                key={offset}
                disabled={
                  busy || index + offset < 0 || index + offset >= plan.length
                }
                aria-label={
                  "Move " + entry.title + (offset === -1 ? " up" : " down")
                }
                onClick={() => {
                  const ordered = [...plan];
                  [ordered[index], ordered[index + offset]] = [
                    ordered[index + offset],
                    ordered[index],
                  ];
                  void run(() => orderPlan(ordered));
                }}
              >
                {offset === -1 ? "Up" : "Down"}
              </button>
            ))}
        </div>
        <details>
          <summary>Move or remove</summary>
          <div className="actions">
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                void run(() => save(movePlan(entry, shiftDay(today, 1)), entry))
              }
            >
              Move to tomorrow
            </button>
            <label>
              Move to date
              <input
                type="date"
                aria-label={"Move date for " + entry.title}
                value={moveTo}
                onChange={(event) => {
                  const selected = event.target.value;
                  setMoveDates((dates) => ({ ...dates, [entry.id]: selected }));
                }}
              />
            </label>
            <button
              className="secondary"
              disabled={busy || !moveTo || moveTo === entry.date}
              onClick={() =>
                void run(() => save(movePlan(entry, moveTo), entry))
              }
            >
              Move
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                if (confirm("Remove this plan entry?"))
                  void run(() => remove([entry.id]));
              }}
            >
              Remove
            </button>
          </div>
        </details>
      </article>
    );
  }
  return (
    <section className="panel inset sf-stack" id="plan">
      <h2>My plan</h2>
      <div className="sf-row">
        <label>
          Plan date
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value || today)}
          />
        </label>
        {!add && (
          <button className="primary" onClick={() => setAdd(true)}>
            Add study
          </button>
        )}
      </div>
      {add && (
        <form className="sf-form" onSubmit={addStudy}>
          <label>
            Study title
            <input name="title" required maxLength={200} />
          </label>
          <label>
            Estimate in minutes
            <input name="minutes" type="number" min={1} max={1440} />
          </label>
          <label>
            Subject
            <select
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
            >
              <option value="">Choose later</option>
              {subjects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
          {subject && (
            <label>
              Topic
              <select key={subject} name="topic">
                <option value="">General subject study</option>
                {topics.under(subject).map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {topic.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="actions">
            <button className="primary" disabled={busy}>
              Save study
            </button>
            <button
              className="secondary"
              type="button"
              disabled={busy}
              onClick={() => {
                setAdd(false);
                base.current = null;
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {!plan.length && !blocks.length && !add && (
        <p>No study planned for this date.</p>
      )}
      {plan.map(render)}
      {blocks.map((block) => (
        <div className="sf-row" key={block.id}>
          <p>
            {block.time} · {block.title} · {block.minutes} min
            <br />
            <small>Legacy planned block</small>
          </p>
          <button
            className="secondary"
            onClick={() =>
              focus({
                subject: block.subject,
                topic: block.topic,
                block: block.id,
                task: block.task,
                planId: block.task,
              })
            }
          >
            {running ? "Resume focus" : "Start"}
          </button>
        </div>
      ))}
      {carry.length > 0 && (
        <details>
          <summary>Carry over · {carry.length}</summary>
          {carry.map((entry) => render(entry, -1))}
        </details>
      )}
      {undated.length > 0 && (
        <details>
          <summary>Undated plan entries · {undated.length}</summary>
          {undated.map((entry) => render(entry, -1))}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
