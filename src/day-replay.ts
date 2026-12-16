import { dayKey, secondsForDay } from "./calculations";
import { itemsOf, type Item } from "./domain";
import { deriveAcademicStatistics } from "./academic-statistics";
import { getActivityType } from "./activity";
import { normalizeLinkedPlanRecords } from "./planning";
import { subjectGroup } from "./notebook-data";

export type DayReplaySession = {
  record: Item<"session">;
  seconds: number;
  subjectName: string;
  topicNames: string[];
  activity: string;
  relatedTask?: Item<"task">;
  relatedRecording?: Item<"recording">;
  relatedPaper?: Item<"paperPractice">;
};
export type DayReplay = {
  date: string;
  sessions: DayReplaySession[];
  measuredSeconds: number;
  independentSeconds: number;
  bySubject: Record<
    string,
    { measuredStudySeconds: number; independentStudySeconds: number }
  >;
  groups: Record<string, number>;
  combinedMathematicsSeconds: number;
  byActivity: Record<string, number>;
  attendance: {
    schoolMinutes: number;
    classMinutes: number;
    unknownRecords: number;
  };
  reviews: Item<"topicReview">[];
  reviewHistory: Item<"topicReview">[];
  assessments: Item<"assessment">[];
  mistakes: Item<"mistake">[];
  retests: Item<"retest">[];
  paperEvents: {
    kind: "assessment" | "mistake" | "retest";
    record: Item<"assessment"> | Item<"mistake"> | Item<"retest">;
    paper?: Item<"paperPractice">;
    linkedAssessment?: Item<"assessment">;
    linkedMistake?: Item<"mistake">;
  }[];
  catchUps: Item<"task">[];
  plan: {
    item: Item<"task"> | Item<"block">;
    scheduledMinutes?: number;
    taskEstimateMinutes?: number;
    completed: boolean;
  }[];
  unscheduledTasks: Item<"task">[];
  sessionLengthSeconds: number[];
  sourceIds: string[];
  hasEvidence: boolean;
};

const al = (item: Item) => item.track === "al-2028";
const time = (stamp: string) => Date.parse(stamp);

/** Derive evidence for a Colombo calendar day. Session durations are proportional allocations of measured focus over each recorded wall interval. */
export function deriveDayReplay(records: Item[], date: string): DayReplay {
  if (
    !/^\d{4}-(0[1-9]|1[0-2])-[0-3]\d$/.test(date) ||
    new Date(date + "T00:00:00Z").toISOString().slice(0, 10) !== date
  )
    throw Error("Choose a valid date.");
  const filtered = records.filter(al);
  const stats = deriveAcademicStatistics(filtered, date);
  const topics = new Map(itemsOf(filtered, "topic").map((x) => [x.id, x]));
  const tasks = new Map(itemsOf(filtered, "task").map((x) => [x.id, x]));
  const recordings = new Map(
    itemsOf(filtered, "recording").map((x) => [x.id, x]),
  );
  const papers = new Map(
    itemsOf(filtered, "paperPractice").map((x) => [x.id, x]),
  );
  const sessions = [
    ...new Map(itemsOf(filtered, "session").map((x) => [x.id, x])).values(),
  ]
    .map((record) => ({ record, seconds: secondsForDay([record], date) }))
    .filter((x) => x.seconds > 0)
    .sort(
      (a, b) =>
        time(a.record.started) - time(b.record.started) ||
        a.record.id.localeCompare(b.record.id),
    );
  const detailed = sessions.map(({ record, seconds }) => ({
    record,
    seconds,
    subjectName:
      itemsOf(filtered, "subject").find((s) => s.id === record.subject)
        ?.title ?? subjectGroup(record.subject),
    topicNames: [
      ...new Set([
        ...(record.topicIds ?? []),
        ...(record.topic ? [record.topic] : []),
      ]),
    ].map((id) => topics.get(id)?.title ?? "Archived or unavailable topic"),
    activity: getActivityType(record),
    relatedTask: tasks.get(record.task ?? record.planId ?? ""),
    relatedRecording: recordings.get(record.recordingId ?? ""),
    relatedPaper: papers.get(record.paperPracticeId ?? ""),
  }));
  const reviews = itemsOf(filtered, "topicReview")
    .filter((x) => x.date === date)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.created.localeCompare(b.created) ||
        a.id.localeCompare(b.id),
    );
  const reviewHistory = itemsOf(filtered, "topicReview")
    .filter((x) => x.date <= date)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.created.localeCompare(b.created) ||
        a.id.localeCompare(b.id),
    );
  const assessments = itemsOf(filtered, "assessment").filter(
    (x) => x.date === date,
  );
  const mistakes = itemsOf(filtered, "mistake").filter((x) => x.date === date);
  const retests = itemsOf(filtered, "retest").filter((x) => x.date === date);
  const assessmentsById = new Map(
    itemsOf(filtered, "assessment").map((x) => [x.id, x]),
  );
  const mistakesById = new Map(
    itemsOf(filtered, "mistake").map((x) => [x.id, x]),
  );
  const linkedAssessment = (
    assessmentId: string | undefined,
    track: string,
    subject?: string,
  ) => {
    if (!assessmentId) return undefined;
    const assessment = assessmentsById.get(assessmentId);
    return assessment &&
      assessment.track === track &&
      (!subject || !assessment.subject || assessment.subject === subject)
      ? assessment
      : undefined;
  };
  const linkedPaper = (
    assessmentId: string | undefined,
    track: string,
    subject?: string,
  ) => {
    const assessment = linkedAssessment(assessmentId, track, subject);
    if (!assessment?.subject) return undefined;
    return itemsOf(filtered, "paperPractice").find(
      (paper) =>
        paper.assessmentId === assessment.id &&
        paper.track === assessment.track &&
        paper.subject === assessment.subject,
    );
  };
  const paperEvents: DayReplay["paperEvents"] = [
    ...assessments.map((record) => ({
      kind: "assessment" as const,
      record,
      paper: linkedPaper(record.id, record.track, record.subject),
      linkedAssessment: record,
    })),
    ...mistakes.map((record) => ({
      kind: "mistake" as const,
      record,
      linkedAssessment: linkedAssessment(
        record.assessment,
        record.track,
        record.subject,
      ),
      paper: linkedPaper(record.assessment, record.track, record.subject),
    })),
    ...retests.map((record) => ({
      kind: "retest" as const,
      record,
      linkedMistake: mistakesById.get(record.mistake),
      linkedAssessment: (() => {
        const mistake = mistakesById.get(record.mistake);
        return mistake &&
          record.track === mistake.track &&
          (!record.subject ||
            !mistake.subject ||
            record.subject === mistake.subject)
          ? linkedAssessment(mistake.assessment, mistake.track, mistake.subject)
          : undefined;
      })(),
      paper: (() => {
        const mistake = mistakesById.get(record.mistake);
        return mistake &&
          record.track === mistake.track &&
          (!record.subject ||
            !mistake.subject ||
            record.subject === mistake.subject)
          ? linkedPaper(mistake.assessment, mistake.track, mistake.subject)
          : undefined;
      })(),
    })),
  ];
  const normalized = normalizeLinkedPlanRecords(filtered);
  const completedLinkedTasks = itemsOf(filtered, "task")
    .filter((task) => task.completed)
    .flatMap((task) => {
      const block = itemsOf(filtered, "block").find(
        (entry) =>
          entry.task === task.id &&
          entry.date === date &&
          (!entry.category || entry.category === "study"),
      );
      if (!block) return [];
      const [hour, minute] = block.time.split(":").map(Number);
      return [
        {
          ...task,
          date: block.date,
          startMinute: hour * 60 + minute,
          slotMinutes: block.minutes,
        },
      ];
    });
  const planned = [...normalized, ...completedLinkedTasks].filter(
    (x): x is Item<"task"> | Item<"block"> =>
      (x.kind === "task" || x.kind === "block") &&
      x.date === date &&
      (x.kind === "task" || !x.category || x.category === "study") &&
      (x.kind === "task"
        ? x.startMinute !== undefined
        : !x.task || !tasks.has(x.task)),
  );
  const plan = [
    ...new Map(planned.map((item) => [item.id, item])).values(),
  ].map((item) => ({
    item,
    scheduledMinutes: item.kind === "task" ? item.slotMinutes : item.minutes,
    taskEstimateMinutes: item.kind === "task" ? item.minutes : undefined,
    completed: item.kind === "task" && !!item.completed,
  }));
  const linkedTaskIds = new Set(
    itemsOf(filtered, "block").flatMap((block) =>
      block.task ? [block.task] : [],
    ),
  );
  const scheduledTaskIds = new Set(
    plan.flatMap((entry) =>
      entry.item.kind === "task" ? [entry.item.id] : [],
    ),
  );
  const unscheduledTasks = itemsOf(filtered, "task").filter(
    (task) =>
      task.date === date &&
      task.startMinute === undefined &&
      !linkedTaskIds.has(task.id) &&
      !scheduledTaskIds.has(task.id),
  );
  const groups: Record<string, number> = {
    Maths: 0,
    Chemistry: 0,
    Physics: 0,
    Other: 0,
  };
  for (const session of detailed)
    groups[subjectGroup(session.record.subject)] += session.seconds;
  const byActivity: Record<string, number> = {};
  for (const session of detailed)
    byActivity[session.activity] =
      (byActivity[session.activity] ?? 0) + session.seconds;
  const lessonsById = new Map(
    itemsOf(filtered, "lesson").map((lesson) => [lesson.id, lesson]),
  );
  const catchUps = itemsOf(filtered, "task").filter((task) => {
    const lesson =
      task.backlogSource?.kind === "lesson-catchup"
        ? lessonsById.get(task.backlogSource.sourceId)
        : undefined;
    return (
      !!task.completed &&
      dayKey(new Date(task.completed)) === date &&
      !!lesson &&
      lesson.attendance === "missed" &&
      lesson.track === task.track &&
      lesson.subject === task.subject &&
      (task.topicIds ?? []).some((topicId) => lesson.topicIds.includes(topicId))
    );
  });
  const sourceIds = [
    ...new Set([
      ...detailed.map((x) => x.record.id),
      ...detailed.flatMap((x) => [
        ...new Set([
          ...(x.record.topicIds ?? []),
          ...(x.record.topic ? [x.record.topic] : []),
        ]),
        ...(x.relatedTask ? [x.relatedTask.id] : []),
        ...(x.relatedRecording ? [x.relatedRecording.id] : []),
        ...(x.relatedPaper ? [x.relatedPaper.id] : []),
      ]),
      ...reviews.map((x) => x.id),
      ...reviews.map((x) => x.topic),
      ...assessments.map((x) => x.id),
      ...mistakes.map((x) => x.id),
      ...retests.map((x) => x.id),
      ...itemsOf(filtered, "lesson")
        .filter((lesson) => lesson.date === date)
        .map((lesson) => lesson.id),
      ...paperEvents.flatMap((x) => [
        x.record.id,
        ...(x.paper ? [x.paper.id] : []),
        ...(x.linkedAssessment ? [x.linkedAssessment.id] : []),
        ...(x.linkedMistake ? [x.linkedMistake.id] : []),
      ]),
      ...catchUps.flatMap((x) =>
        x.backlogSource ? [x.backlogSource.sourceId] : [],
      ),
      ...plan.map((x) => x.item.id),
      ...unscheduledTasks.map((x) => x.id),
      ...catchUps.map((x) => x.id),
    ]),
  ];
  return {
    date,
    sessions: detailed,
    measuredSeconds: stats.measuredStudySeconds,
    independentSeconds: stats.independentStudySeconds,
    bySubject: stats.bySubject,
    groups,
    combinedMathematicsSeconds: stats.combinedMathematics.measuredStudySeconds,
    byActivity,
    attendance: {
      schoolMinutes: stats.schoolAttendanceMinutes,
      classMinutes: stats.liveClassAttendanceMinutes,
      unknownRecords: stats.unknownDurationAttendanceRecords,
    },
    reviews,
    reviewHistory,
    assessments,
    mistakes,
    retests,
    paperEvents,
    catchUps,
    plan,
    unscheduledTasks,
    sessionLengthSeconds: sessions.map((x) => x.seconds),
    sourceIds,
    hasEvidence:
      sourceIds.length > 0 ||
      stats.schoolAttendanceMinutes > 0 ||
      stats.liveClassAttendanceMinutes > 0 ||
      stats.unknownDurationAttendanceRecords > 0,
  };
}
