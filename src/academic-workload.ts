import {
  defaultPreferences,
  learningOf,
  recommendations,
  reviewEstimate,
  upcomingExams,
  type LessonIndex,
  type Preferences,
  type TopicIndex,
} from "./al";
import { itemsOf, revisionCycleOf, sameTopicContext, type Item } from "./domain";
import {
  colomboTime,
  dayKey,
  independentSecondsForDay,
  shiftDay,
  weekStart,
} from "./calculations";
import {
  agendaForDay,
  availableSlots,
  dayAvailability,
  minuteOfDayColombo,
  pendingTravelMinutes,
  remainingTaskMinutes,
  routineAvailability,
  taskCompleted,
  recoveryRemaining,
} from "./planning";
import { academicGraph, readyForStudy } from "./academic-graph";
import { creditedSessions, occurrenceExecution } from "./study-time";
import { commitmentOccurrences, type ScheduledActivity } from "./schedule";
import { targetLearningSignal } from "./notebook-recommendation";
import { recordingFocusEvidence } from "./recording-focus-status";

type RankedRecommendations = ReturnType<typeof recommendations>;

export function rankAcademicWork(
  items: Item[],
  topics: TopicIndex,
  lessons: LessonIndex,
  prefs: Preferences,
  date: string,
): RankedRecommendations {
  const exams = itemsOf(items, "exam");
  const ranked = enrichConfirmedExamRecommendations(
    recommendations(topics, lessons, prefs, exams, date),
    exams,
    date,
  );
  const recent = shiftDay(date, -7);
  const upcoming = shiftDay(date, 7);
  const ready = readyForStudy;
  const graph = academicGraph(topics);
  const canonical = pendingAcademicWork(items, date, prefs);
  const catchUpTopics = new Set([
    ...itemsOf(items, "lesson").flatMap((lesson) => recoveryRemaining(lesson, items)),
    ...canonical.flatMap((work) => work.work?.kind === "recording"
      ? work.occurrence?.occurrence.change?.topicIds ?? [] : []),
  ]);
  const priorities = new Map(ranked.map((entry) => [entry.topic.id, entry]));
  const targetGap = targetLearningSignal(items, topics, date);
  if (targetGap) {
    const { topic } = targetGap;
    const previous = priorities.get(topic.id);
    if (!previous || previous.tier >= 3)
      priorities.set(topic.id, { topic, purpose: "Learning", tier: 3, reason: "target-gap",
        reasons: ["target-gap", ...(previous?.reasons ?? [])], exam: previous?.exam,
        examDays: previous?.examDays ?? Infinity, order: topic.order,
        learning: learningOf(topic) === "Not started" ? 0 : 1 });
  }
  for (const topic of topics.leaves) {
    if (
      ready(topic) ||
      !lessons
        .forTopic(topic)
        .some(
          (lesson) =>
            lesson.date >= recent &&
            lesson.date <= upcoming &&
            lesson.attendance !== "missed" &&
            (lesson.source !== "tuition" ||
              prefs.tuitionEnabled[lesson.subject] !== false),
        )
    )
      continue;
    const existing = priorities.get(topic.id);
    if (existing && existing.tier < 3) continue;
    priorities.set(topic.id, {
      topic,
      purpose: "Learning",
      tier: 2,
      reason: "current-lesson",
      reasons: ["current-lesson", ...(existing?.reasons ?? [])],
      exam: existing?.exam,
      examDays: existing?.examDays ?? Infinity,
      order: existing?.order ?? topic.order,
      learning: learningOf(topic) === "Not started" ? 0 : 1,
    });
  }

  const introduced = new Set<string>();
  const prioritized: RankedRecommendations = [];
  const recentCredit = new Map<string, number>();
  const week = Date.parse(colomboTime(recent));
  for (const { session, classification, seconds } of creditedSessions(itemsOf(items, "session"), week)) {
    if (classification === "independent-study")
      recentCredit.set(session.subject, (recentCredit.get(session.subject) ?? 0) + seconds);
  }
  const compare = (
    a: RankedRecommendations[number],
    b: RankedRecommendations[number],
  ) =>
    a.tier - b.tier ||
    a.examDays - b.examDays ||
    Number(b.reason === "current-lesson") -
      Number(a.reason === "current-lesson") ||
    (recentCredit.get(a.topic.subject) ?? 0) - (recentCredit.get(b.topic.subject) ?? 0);
  function addPrerequisites(
    parent: RankedRecommendations[number],
    topic: Item<"topic">,
  ) {
    const target = graph.nodeByTopic.get(topic.id);
    if (!target) return;
    for (const key of graph.recovery([target])) {
      const needed = graph.topicByNode.get(key);
      if (!needed) continue;
      const id = needed.id;
      if (
        !topics.leafIds.has(id) ||
        ready(needed) ||
        catchUpTopics.has(id) ||
        introduced.has(id)
      )
        continue;
      introduced.add(id);
      const dueReview = priorities.get(id);
      prioritized.push({
        ...parent,
        topic: needed,
        purpose: dueReview?.purpose === "Revising" ? "Revising" : "Learning",
        reason: "prerequisite",
        reasons: ["prerequisite"],
        exam: undefined,
      });
    }
  }
  for (const entry of [...priorities.values()].sort(compare)) {
    if (introduced.has(entry.topic.id)) continue;
    introduced.add(entry.topic.id);
    if (entry.tier <= 3 && !ready(entry.topic))
      addPrerequisites(entry, entry.topic);
    prioritized.push(entry);
  }
  return prioritized;
}

export function suggestedCorrectionMinutes(
  assessment: Item<"assessment">,
  mistakes: Item<"mistake">[] = [],
) {
  if (assessment.correction?.minutes) return assessment.correction.minutes;
  const linked = mistakes.filter(
    (mistake) => mistake.assessment === assessment.id,
  ).length;
  const questions = Math.max(
    linked,
    (assessment.incorrect ?? 0) + (assessment.unanswered ?? 0),
  );
  const proportion = assessment.score !== undefined && assessment.maximum !== undefined ? 1 - assessment.score / assessment.maximum : 0.25;
  const estimate = questions
    ? questions * 5
    : (assessment.minutes ?? 60) * proportion;
  return Math.min(90, Math.max(10, Math.ceil(estimate / 5) * 5));
}

export function currentStudyCapacity(items: Item[], now: Date) {
  const date = dayKey(now);
  const minute = minuteOfDayColombo(now);
  const day = dayAvailability(items, date);
  const routine = routineAvailability(items, date, date);
  if ((!day && routine.dayType === "rest") || day?.focusBudgetMinutes === 0) return 0;
  const window = day
    ? { start: day.startMinute, end: day.endMinute }
    : routine.window;
  if (window && (minute < window.start || minute >= window.end)) return 0;
  const agenda = agendaForDay(items, date);
  const busy = agenda.flatMap(({ item, study, slot }) =>
    slot && (!study || item.kind === "scheduled" || slot.start > minute)
      ? [slot]
      : [],
  );
  if (!window) {
    if (busy.some((slot) => slot.start <= minute && slot.end > minute))
      return 0;
    const next = Math.min(
      ...busy.filter((slot) => slot.start > minute).map((slot) => slot.start),
    );
    return Number.isFinite(next)
      ? Math.max(
          0,
          next -
            minute -
            pendingTravelMinutes(agenda, { start: minute, end: next }),
        )
      : undefined;
  }
  const free = availableSlots({ start: minute, end: window.end }, busy)[0];
  if (!free || free.start !== minute) return 0;
  const authorized = day
    ? Math.max(
        0,
        day.focusBudgetMinutes -
          Math.ceil(independentSecondsForDay(items, date) / 60),
      )
    : Infinity;
  const unconfirmedTravel = pendingTravelMinutes(agenda, free);
  return Math.min(
    authorized,
    Math.max(0, free.end - free.start - unconfirmedTravel),
  );
}

export function fitsCurrentStudy(
  entry: RankedRecommendations[number],
  prefs: Preferences,
  capacity?: number,
  blockMinutes = 25,
) {
  const estimate =
    entry.purpose === "Revising"
      ? reviewEstimate(entry.topic, prefs)
      : Math.min(entry.topic.minutes ?? blockMinutes, blockMinutes);
  return capacity === undefined || estimate <= capacity;
}

export type AcademicWork = {
  id: string;
  date: string;
  placed?: string;
  title: string;
  minutes: number;
  reason: string;
  subject?: string;
  topic?: string;
  purpose?: Item<"task">["purpose"];
  assessment?: string;
  revisionCycle?: number;
  task?: Item<"task">;
  occurrence?: ScheduledActivity & { occurrence: NonNullable<ScheduledActivity["occurrence"]> };
  work?: Item<"task">["work"];
  resource?: string;
  scopeLesson?: Item<"lesson">;
};

export function pendingAcademicWork(
  items: Item[],
  today: string,
  prefs: Preferences = defaultPreferences(items),
): AcademicWork[] {
  const mistakes = itemsOf(items, "mistake");
  const tasks = itemsOf(items, "task");
  const sessions = itemsOf(items, "session");
  const work: AcademicWork[] = [];
  const linked = (task?: Item<"task">) =>
    task?.startMinute !== undefined || itemsOf(items, "block").some((block) => block.task === task?.id && block.task)
      ? task?.date : undefined;
  for (const assessment of itemsOf(items, "assessment")) {
    if (assessment.track !== "al-2028" || assessment.correction?.completedOn ||
        !(assessment.correction || (assessment.score !== undefined && assessment.maximum !== undefined && assessment.score < assessment.maximum) ||
          mistakes.some((mistake) => mistake.assessment === assessment.id))) continue;
    const task = tasks.find((item) => item.assessment === assessment.id);
    work.push({
      id: assessment.id, date: assessment.date, title: assessment.title, task, placed: linked(task),
      subject: assessment.subject, purpose: "Practicing",
      minutes: (task && remainingTaskMinutes(task, sessions)) ?? suggestedCorrectionMinutes(assessment, mistakes),
      reason: "Corrections pending", assessment: assessment.id,
    });
  }
  const topics = itemsOf(items, "topic");
  const parentIds = new Set(topics.map(({ parent }) => parent));
  const subjects = itemsOf(items, "subject");
  for (const topic of topics) {
    if (!topic.schedule || topic.archived || parentIds.has(topic.id)) continue;
    const task = tasks.find((item) => item.topic === topic.id &&
      item.revisionCycle === revisionCycleOf(topic) && !item.completed);
    const reviewed = creditedSessions(sessions.filter((session) =>
      session.topic === topic.id && session.revisionCycle === revisionCycleOf(topic) &&
      session.purpose === "Revising")).reduce((sum, credit) => sum + credit.seconds, 0);
    work.push({
      id: "revision-" + topic.id + "-" + revisionCycleOf(topic),
      date: topic.schedule.due, title: topic.title, task, placed: linked(task),
      subject: topic.subject, topic: topic.id, purpose: "Revising",
      revisionCycle: revisionCycleOf(topic),
      minutes: (task && remainingTaskMinutes(task, sessions)) ?? Math.max(0, Math.ceil(reviewEstimate(topic, prefs) - reviewed / 60)),
      reason: topic.schedule.due < today ? "Revision overdue" : "Revision due",
    });
  }
  for (const lesson of itemsOf(items, "lesson")) {
    if (lesson.attendance === "missed" && !lesson.topicIds.length) {
      work.push({
        id: lesson.id, date: lesson.date, title: "Missed class", subject: lesson.subject,
        minutes: 0, reason: "Taught scope needed", scopeLesson: lesson,
      });
      continue;
    }
    const remaining = recoveryRemaining(lesson, items);
    if (!remaining.length) continue;
    const task = tasks.find((entry) => entry.work?.kind === "recovery" && entry.work.id === lesson.id);
    const title = itemsOf(items, "topic").find(({ id }) => id === remaining[0])?.title ?? "Missed lesson";
    const spent = creditedSessions(sessions.filter(({ work }) => work?.kind === "recovery" && work.id === lesson.id))
      .reduce((sum, credit) => sum + credit.seconds, 0);
    work.push({
      id: lesson.id, date: lesson.date, title, task, placed: linked(task), resource: lesson.resource,
      subject: lesson.subject, topic: remaining.length === 1 ? remaining[0] : undefined, purpose: "Learning",
      minutes: Math.max(0, Math.ceil((task?.minutes ?? lesson.recoveryMinutes ?? 30) - spent / 60)),
      reason: "Missed lesson recovery", work: { kind: "recovery", id: lesson.id },
    });
  }
  for (const change of itemsOf(items, "occurrence")) {
    if (change.outcome !== "missed" || itemsOf(items, "lesson").some((lesson) => lesson.occurrence === change.id)) continue;
    const date = change.placement?.date ?? change.originalDate;
    const activity = commitmentOccurrences(items, date).find((entry) => entry.id === change.id);
    if (activity?.activity !== "tuition" || !activity.occurrence) continue;
    work.push({
      id: change.id, date, title: activity.title, minutes: 0,
      subject: activity.subject, reason: "Missed class · add taught scope",
      occurrence: { ...activity, occurrence: activity.occurrence },
    });
  }
  const dates = new Set<string>();
  const last = shiftDay(today, 6);
  const relevant = itemsOf(items, "commitment").filter(({ activity }) =>
    activity === "paper" || activity.endsWith("-recording"));
  const relevantSeriesIds = new Set(relevant.map(({ id }) => id));
  const recordingSessions = new Map<string, Item<"session">[]>();
  for (const session of sessions) {
    if (session.work?.kind !== "recording") continue;
    const linked = recordingSessions.get(session.work.id) ?? [];
    linked.push(session);
    recordingSessions.set(session.work.id, linked);
  }
  for (const series of relevant) {
    for (const [index, rule] of series.rules.entries()) {
      const until = [rule.until ?? last, last,
        series.rules[index + 1] ? shiftDay(series.rules[index + 1].from, -1) : last].sort()[0];
      for (let date = shiftDay(weekStart(rule.from), (rule.weekday ?? 1) - 1); date <= until; date = shiftDay(date, 7))
        if (date >= rule.from) dates.add(date);
    }
  }
  for (const change of itemsOf(items, "occurrence"))
    if (relevant.some(({ id }) => id === change.series)) dates.add(change.placement?.date ?? change.originalDate);
  for (const date of dates) {
    for (const item of commitmentOccurrences(items, date)) {
      const occurrence = item.occurrence;
      if (!occurrence || !relevantSeriesIds.has(occurrence.series.id)) continue;
      const change = occurrence.change;
      const viewing = recordingSessions.get(item.id) ?? [];
      if (change?.cancelled || change?.outcome === "completed" || change?.outcome === "written" ||
          change?.outcome === "skipped" ||
          (item.activity === "optional-recording" && !change?.placement && change?.outcome !== "partial" && !viewing.length)) continue;
      if (viewing.length && recordingFocusEvidence(item.id, change, occurrence.series, viewing, subjects, topics).status === "focus-completed")
        continue;
      const credited = creditedSessions(viewing);
      const timed = credited.reduce((sum, credit) => sum + credit.seconds, 0);
      const historical = change ? occurrenceExecution(change).reduce((sum, entry) => {
        const start = Date.parse(colomboTime(entry.date));
        const alreadyViewed = creditedSessions(viewing, start, start + 86400000)
          .reduce((seconds, credit) => seconds + credit.seconds, 0);
        return sum + Math.max(0, entry.minutes * 60 - alreadyViewed);
      }, 0) : 0;
      const recorded = (timed + historical) / 60;
      const task = tasks.find(({ work }) => work?.kind === "recording" && work.id === item.id);
      work.push({
        id: item.id, date: occurrence.originalDate, task,
        placed: item.fixed && item.startMinute !== undefined && item.durationMinutes ? item.date : linked(task),
        title: item.title, subject: item.subject, occurrence: { ...item, occurrence },
        minutes: Math.max(0, Math.ceil((change?.placement?.durationMinutes ?? task?.minutes ?? occurrence.rule.durationMinutes ?? 30) - recorded)),
        reason: !change && date < today && item.activity === "paper"
          ? "Outcome unrecorded · Paper"
          : !change && date < today && item.activity === "required-recording"
            ? "Outcome unrecorded · Required recording"
            : item.activity === "paper" ? "Paper pending" : item.activity === "required-recording" ? "Required recording" : "Recording",
        purpose: "Learning", work: item.activity === "paper" ? undefined : { kind: "recording", id: item.id },
        resource: change?.resource,
      });
    }
  }
  for (const task of tasks) {
    if (task.assessment || task.work || task.revisionCycle !== undefined || taskCompleted(task, items)) continue;
    work.push({
      id: task.id, date: task.date ?? today, placed: linked(task), title: task.title, task,
      subject: task.subject, topic: task.topic, purpose: task.purpose,
      minutes: remainingTaskMinutes(task, sessions) ?? 25, reason: task.retestOf ? "Paper retest" : "Planned study",
    });
  }
  return work.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function academicWorkLink(item: AcademicWork, date: string) {
  const query = new URLSearchParams({ date, work: item.id });
  return "/planner?" + query.toString();
}

/**
 * Corrects an exam recommendation when a nearer tentative exam was selected
 * ahead of a stronger confirmed exam for the same topic. All other rank order
 * and recommendation fields retain the baseline calculation.
 */
export function enrichConfirmedExamRecommendations(
  ranked: RankedRecommendations,
  examRecords: Item<"exam">[],
  today: string,
): RankedRecommendations {
  const exams = upcomingExams(examRecords, today);
  const strongestConfirmed = new Map<string, Item<"exam">>();
  for (const exam of exams) {
    if (exam.scopeStatus !== "confirmed" || exam.dateStatus === "tentative" || !exam.date) continue;
    for (const id of exam.topicIds) {
      const recommendation = ranked.find(({ topic }) => topic.id === id);
      if (!recommendation || !sameTopicContext(exam, recommendation.topic))
        continue;
      // upcomingExams already orders date, then known time, then stable ID.
      // Keep the first applicable confirmed exam in that same order.
      if (!strongestConfirmed.has(id)) strongestConfirmed.set(id, exam);
    }
  }

  return ranked
    .map((recommendation, index) => {
      const confirmed = strongestConfirmed.get(recommendation.topic.id);
      if (
        !confirmed ||
        (recommendation.exam?.scopeStatus === "confirmed" && recommendation.exam.dateStatus !== "tentative") ||
        !recommendation.reason.startsWith("exam")
      )
        return { recommendation, index };
      const days = confirmed.date
        ? (Date.parse(confirmed.date) - Date.parse(today)) / 86400000
        : undefined;
      const confirmedTier =
        days !== undefined && days <= 21
          ? recommendation.reason === "exam-unready"
            ? 0
            : recommendation.reason === "exam-review"
              ? 1
              : recommendation.tier
          : recommendation.reason === "exam-unready"
            ? 2
            : recommendation.tier;
      // A distant confirmed exam must not displace a nearer tentative exam
      // unless it actually improves the existing urgency tier.
      if (confirmedTier >= recommendation.tier)
        return { recommendation, index };
      return {
        recommendation: {
          ...recommendation,
          tier: confirmedTier,
          exam: confirmed,
          ...(days === undefined ? {} : { examDays: days }),
        },
        index,
      };
    })
    .sort(
      (a, b) =>
        a.recommendation.tier - b.recommendation.tier ||
        a.recommendation.examDays - b.recommendation.examDays ||
        a.index - b.index,
    )
    .map(({ recommendation }) => recommendation);
}
