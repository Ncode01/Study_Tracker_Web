import {
  learningOf,
  recommendations,
  reviewEstimate,
  upcomingExams,
  type LessonIndex,
  type Preferences,
  type TopicIndex,
} from "./al";
import { itemsOf, sameTopicContext, type Item } from "./domain";
import {
  dayKey,
  independentSecondsForDay,
  shiftDay,
  weekStart,
} from "./calculations";
import {
  agendaForDay,
  agendaForRange,
  availableSlots,
  dayAvailability,
  minuteOfDayColombo,
  pendingTravelMinutes,
  remainingTaskMinutes,
  routineAvailability,
} from "./planning";
import { academicGraph, readyForStudy } from "./academic-graph";
import { occurrenceExecution } from "./study-time";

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
  const priorities = new Map(ranked.map((entry) => [entry.topic.id, entry]));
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
  const compare = (
    a: RankedRecommendations[number],
    b: RankedRecommendations[number],
  ) =>
    a.tier - b.tier ||
    a.examDays - b.examDays ||
    Number(b.reason === "current-lesson") -
      Number(a.reason === "current-lesson");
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
        !needed ||
        !topics.leafIds.has(id) ||
        ready(needed) ||
        introduced.has(id)
      )
        continue;
      introduced.add(id);
      prioritized.push({
        ...parent,
        topic: needed,
        purpose: "Learning",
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
  const proportion = 1 - assessment.score / assessment.maximum;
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
  if (routine.dayType === "rest" || day?.focusBudgetMinutes === 0) return 0;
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

export function pendingAcademicWork(items: Item[], today: string) {
  const mistakes = itemsOf(items, "mistake");
  const tasks = itemsOf(items, "task");
  const sessions = itemsOf(items, "session");
  const work = itemsOf(items, "assessment")
    .filter(
      (assessment) =>
        !assessment.correction?.completedOn &&
        (assessment.correction ||
          assessment.score < assessment.maximum ||
          mistakes.some((mistake) => mistake.assessment === assessment.id)),
    )
    .map((assessment) => {
      const task = tasks.find((item) => item.assessment === assessment.id);
      return {
        id: assessment.id,
        date: task?.date ?? today,
        title: assessment.title,
        minutes:
          (task && remainingTaskMinutes(task, sessions)) ??
          suggestedCorrectionMinutes(assessment, mistakes),
        reason: "Corrections pending",
        assessment: assessment.id as string | undefined,
      };
    });
  const first = shiftDay(weekStart(today), -7);
  const last = shiftDay(today, 6);
  const planned = agendaForRange(items, first, last, today);
  const recordingSeries = new Set(
    itemsOf(items, "commitment")
      .filter(({ activity }) => activity.endsWith("recording"))
      .map(({ id }) => id),
  );
  for (const occurrence of itemsOf(items, "occurrence")) {
    if (
      !recordingSeries.has(occurrence.series) ||
      occurrence.cancelled ||
      occurrence.outcome === "completed" ||
      (!occurrence.placement && occurrence.outcome !== "partial")
    )
      continue;
    const date = occurrence.placement?.date ?? occurrence.originalDate;
    if (date < first && !planned.has(date))
      planned.set(date, agendaForDay(items, date, today));
  }
  for (const rows of planned.values()) {
    for (const { item, slot } of rows) {
      if (
        item.kind !== "scheduled" ||
        (item.activity !== "required-recording" &&
          item.activity !== "optional-recording") ||
        !item.occurrence ||
        item.occurrence.change?.cancelled ||
        (item.activity === "optional-recording" &&
          !item.occurrence.change?.placement &&
          item.occurrence.change?.outcome !== "partial") ||
        (item.date < first &&
          !item.occurrence.change?.placement &&
          item.occurrence.change?.outcome !== "partial") ||
        item.occurrence.change?.outcome === "completed"
      )
        continue;
      const recorded = item.occurrence.change
        ? occurrenceExecution(item.occurrence.change).reduce(
            (sum, entry) => sum + entry.minutes,
            0,
          )
        : 0;
      const recording =
        item.activity === "required-recording"
          ? "Required recording"
          : "Recording";
      work.push({
        id: item.id,
        date: item.date,
        title: item.title,
        minutes: Math.max(
          0,
          (item.occurrence.rule.durationMinutes ?? item.durationMinutes ?? 0) -
            recorded,
        ),
        reason:
          slot && item.date < today
            ? recording + " awaiting an outcome"
            : slot
              ? recording + " scheduled"
              : recording + " needs a viewing block",
        assessment: undefined,
      });
    }
  }
  return work.sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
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
    if (exam.scopeStatus !== "confirmed" || !exam.date) continue;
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
        recommendation.exam?.scopeStatus === "confirmed" ||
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
