import {
  currentStudyCapacity,
  fitsCurrentStudy,
  pendingAcademicWork,
  academicWorkLink,
  rankAcademicWork,
} from "./academic-workload";
import { TodayLead } from "./pilot-today";
import { Agenda } from "./planner";
import { profileFor, palette } from "./pilot";
import { subjectGroup } from "./notebook-data";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  dueRevisions,
  gapLabels,
  learningOf,
  planReviewBudget,
  reviewEstimate,
  upcomingExams,
} from "./al";
import { formatDuration, independentSecondsForDay, secondsForDay } from "./calculations";
import { PageHeader } from "./dashboard";
import { itemsOf, type Item } from "./domain";
import { ExamSummary } from "./exams";
import { useFocusLink, useToday } from "./study-ui";
import { useWorkspace } from "./workspace";
import { dayAvailability, routineAvailability, taskCompleted } from "./planning";
import { PendingMarksPanel } from "./pending-marks-panel";
import { prioritizeDueReviews } from "./review-priority";

export function Today() {
  const { items, topics, lessons, prefs, user, useTimer, username } =
    useWorkspace();
  const pilot = profileFor(username);
  const today = useToday();
  const focus = useFocusLink();
  const hash = useLocation().hash;
  useEffect(() => {
    if (hash === "#plan" || hash === "#deadlines")
      document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  const running = useTimer((state) => !!state.active);
  const [allAttention, setAllAttention] = useState(false),
    [allNeeds, setAllNeeds] = useState(false),
    [allDue, setAllDue] = useState(false);
  const [queueView, setQueueView] = useState("due");
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);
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
    () => upcomingExams(itemsOf(items, "exam"), today),
    [items, today],
  );
  const ranked = useMemo(() => {
    return rankAcademicWork(items, topics, lessons, prefs, today);
  }, [items, topics, lessons, prefs, today]);
  const capacity = currentStudyCapacity(items, now);
  const confirmedAvailability = dayAvailability(items, today);
  const routine = routineAvailability(items, today, today);
  const blockMinutes = confirmedAvailability?.blockMinutes;
  const reviewSuggestionsDisabled = confirmedAvailability
    ? confirmedAvailability.focusBudgetMinutes === 0
    : routine.dayType === "rest";
  const pendingWork = useMemo(() => pendingAcademicWork(items, today, prefs), [items, today, prefs]);
  const attention = pendingWork.filter((item) => item.date <= today && item.purpose !== "Revising");
  const sessions = useMemo(() => itemsOf(items, "session"), [items]);
  const dueReviewRows = useMemo(
    () => prioritizeDueReviews(dueRevisions(topics, today), exams, today),
    [topics, today, exams],
  );
  const due = useMemo(() => dueReviewRows.map((row) => row.topic), [dueReviewRows]);
  const reviewExamReasons = useMemo(
    () =>
      new Map(
        dueReviewRows.flatMap((row) =>
          row.exam && row.reason
            ? [[row.topic.id, { exam: row.exam, reason: row.reason }] as const]
            : [],
        ),
      ),
    [dueReviewRows],
  );
  const dueIds = useMemo(() => new Set(due.map((topic) => topic.id)), [due]);
  const remainingByTopic = useMemo(
    () =>
      new Map(
        pendingWork
          .filter((item) => item.date <= today && item.purpose === "Revising" && item.topic)
          .map((item) => [item.topic!, item.minutes]),
      ),
    [pendingWork, today],
  );
  const actualReviewSeconds = secondsForDay(
    sessions.filter((session) => session.purpose === "Revising"),
    today,
  );
  const needs = ranked.filter(
    ({ topic, tier }) =>
      !dismissed[today + "/" + topic.id] && (!dueIds.has(topic.id) || tier < 4),
  );
  const budget = planReviewBudget(
    due,
    prefs,
    actualReviewSeconds,
    remainingByTopic,
    !reviewSuggestionsDisabled,
  );
  const suggested = new Set(budget.suggested.map((topic) => topic.id));
  const upcoming = useMemo(
    () =>
      topics.leaves
        .filter((topic) => topic.schedule && topic.schedule.due > today)
        .sort((a, b) => a.schedule!.due.localeCompare(b.schedule!.due)),
    [topics.leaves, today],
  );
  const queue = useMemo(
    () =>
      queueView === "upcoming"
        ? upcoming
        : queueView === "overdue"
          ? due.filter((topic) => topic.schedule!.due < today)
          : queueView === "today"
            ? due.filter((topic) => topic.schedule!.due === today)
            : due,
    [queueView, upcoming, due, today],
  );
  const reviewFilterOptions = [
    ["due", "All due"],
    ["overdue", "Overdue"],
    ["today", "Due today"],
    ["upcoming", "Upcoming"],
  ] as const;
  const focusToday = independentSecondsForDay(items, today);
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
  const events = useMemo(
    () =>
      itemsOf(items, "event").sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (a.time ?? "~").localeCompare(b.time ?? "~") ||
          a.id.localeCompare(b.id),
      ),
    [items],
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
      {needs.slice(0, allNeeds ? undefined : 3).map((entry) => {
        const { topic, reason, reasons, exam, purpose } = entry;
        return (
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
              {reason === "target-gap" && <Link to="/progress?tab=catch-up">Open catch-up target</Link>}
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
              {running ||
              fitsCurrentStudy(entry, prefs, capacity, blockMinutes) ? (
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
              ) : (
                <Link className="secondary" to={"/planner?" + new URLSearchParams({ date: today, topic: topic.id, purpose }).toString()}>
                  Plan study
                </Link>
              )}
              <button
                className="secondary"
                onClick={() => dismiss(topic.id)}
                aria-label={"Dismiss " + topic.title + " for today"}
              >
                Dismiss
              </button>
            </div>
          </article>
        );
      })}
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
                {plan.filter((entry) => taskCompleted(entry, items)).length}/
                {plan.length}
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
              ranked={ranked.filter(
                (r) =>
                  !dismissed[today + "/" + r.topic.id] &&
                  fitsCurrentStudy(r, prefs, capacity, blockMinutes),
              )}
              capacity={capacity}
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
          {attention.length > 0 && (
            <section className="panel inset sf-stack">
              <h2>Academic follow-up</h2>
              {attention.slice(0, allAttention ? undefined : 5).map((item) => (
                <div className="sf-row" key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    <p>
                      {item.reason}
                      {item.minutes > 0 &&
                        " · " + item.minutes + " min estimated"}
                    </p>
                  </div>
                  <div className="actions">
                    {item.subject && !item.scopeLesson && !item.occurrence && !item.assessment &&
                      <button className="secondary" onClick={() => focus({
                        subject: item.subject, topic: item.topic, purpose: item.purpose,
                        task: item.task?.id, planId: item.task?.id, work: item.work, goal: item.title,
                      })}>Start</button>}
                    <Link className="secondary" to={academicWorkLink(item, today)}>{item.scopeLesson || item.occurrence?.activity === "tuition" ? "Add taught scope" : item.work?.kind === "recording" ? "Open recording" : "Plan"}</Link>
                  </div>
                </div>
              ))}
              {attention.length > 5 && (
                <button className="secondary" onClick={() => setAllAttention((value) => !value)}>
                  {allAttention ? "Show fewer" : `Show all ${attention.length}`}
                </button>
              )}
            </section>
          )}
          <PendingMarksPanel />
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
                    (sum, topic) => sum + (remainingByTopic.get(topic.id) ?? reviewEstimate(topic, prefs)),
                    0,
                  ) +
                  " min estimated"
                : "No reviews due"}
            </p>
            <small>
              {budget.available} min remaining after recorded reviews · {suggested.size} suggested
            </small>
            {reviewSuggestionsDisabled && (
              <p>
                {confirmedAvailability
                  ? "Review suggestions are paused because today's confirmed focus budget is 0 minutes. Due reviews remain available manually."
                  : "Review suggestions are paused on an unconfirmed rest day. Due reviews remain available manually."}
              </p>
            )}
            {budget.overflowTopic && (
              <div className="sf-stack queue-overflow">
                <p>
                  {budget.overflowTopic.title} needs {budget.overflow} min more than the remaining budget.
                </p>
                <button
                  className="secondary"
                  onClick={() => focus({
                    subject: budget.overflowTopic!.subject,
                    topic: budget.overflowTopic!.id,
                    purpose: "Revising",
                  })}
                >
                  Start this review manually
                </button>
              </div>
            )}
            {(due.length > 0 || upcoming.length > 0) && (
              <div
                className="reviewFilterBar switcher"
                role="group"
                aria-label="Filter review dates"
              >
                {reviewFilterOptions.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={queueView === value}
                    onClick={() => setQueueView(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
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
                    {topic.schedule!.due} · {remainingByTopic.get(topic.id) ?? reviewEstimate(topic, prefs)} min remaining
                    {suggested.has(topic.id) && " · Suggested"}
                  </p>
                  {reviewExamReasons.has(topic.id) && (
                    <small>
                      <Link
                        to={`/syllabus/${topic.subject}?exam=${encodeURIComponent(reviewExamReasons.get(topic.id)!.exam.id)}`}
                      >
                        {reviewExamReasons.get(topic.id)!.reason}
                      </Link>
                    </small>
                  )}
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
          <Agenda date={today} compact />
          <section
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
              autoOpen={hash === "#deadlines"}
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
  autoOpen,
}: {
  deadlines: Item<"event">[];
  past: Item<"event">[];
  autoOpen?: boolean;
}) {
  const { edit } = useWorkspace();
  const [open, setOpen] = useState(Boolean(autoOpen));
  useEffect(() => {
    if (autoOpen) setOpen(true);
  }, [autoOpen]);
  const row = (event: Item<"event">) => (
    <div className="sf-row" key={event.id}>
      <span>
        {event.date}
        {event.time && " · " + event.time} · {event.title}
      </span>
      <button
        type="button"
        className="secondary compact"
        onClick={() => edit("event", undefined, event)}
      >
        Edit deadline
      </button>
    </div>
  );
  return (
    <details
      open={open}
      onToggle={(e) => {
        if (e.target === e.currentTarget) setOpen(e.currentTarget.open);
      }}
    >
      <summary>
        Deadlines {deadlines.length > 0 && "· " + deadlines.length}
      </summary>
      <div className="sf-stack deadlines-body">
        <button
          type="button"
          className="secondary"
          onClick={() => edit("event", { track: "al-2028" })}
        >
          Add deadline
        </button>
        {deadlines.map(row)}
        {past.length > 0 && (
          <details>
            <summary>Past deadlines</summary>
            <div className="sf-stack deadlines-past">
              {past.map(row)}
            </div>
          </details>
        )}
      </div>
    </details>
  );
}
