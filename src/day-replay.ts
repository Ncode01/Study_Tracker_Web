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
  }[];
  catchUps: Item<"task">[];
  plan: {
    item: Item<"task"> | Item<"block">;
    estimatedMinutes?: number;
    completed: boolean;
  }[];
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
    topicNames: (record.topicIds ?? []).map(
      (id) => topics.get(id)?.title ?? "Archived or unavailable topic",
    ),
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
  const mistakeIds = new Set(itemsOf(filtered, "mistake").map((x) => x.id));
  const retests = itemsOf(filtered, "retest").filter(
    (x) => x.date === date && mistakeIds.has(x.mistake),
  );
  const paperByAssessment = new Map(
    itemsOf(filtered, "paperPractice").flatMap((p) =>
      p.assessmentId ? [[p.assessmentId, p] as const] : [],
    ),
  );
  const paperEvents: DayReplay["paperEvents"] = [
    ...assessments.map((record) => ({
      kind: "assessment" as const,
      record,
      paper: paperByAssessment.get(record.id),
    })),
    ...mistakes.map((record) => ({
      kind: "mistake" as const,
      record,
      paper: itemsOf(filtered, "paperPractice").find(
        (p) => p.assessmentId === record.assessment,
      ),
    })),
    ...retests.map((record) => ({
      kind: "retest" as const,
      record,
      paper: itemsOf(filtered, "paperPractice").find(
        (p) =>
          p.assessmentId ===
          itemsOf(filtered, "mistake").find((m) => m.id === record.mistake)
            ?.assessment,
      ),
    })),
  ];
  const normalized = normalizeLinkedPlanRecords(filtered);
  const completedLinkedTasks = itemsOf(filtered, "task")
    .filter((task) => task.completed)
    .flatMap((task) => {
      const block = itemsOf(filtered, "block").find(
        (entry) => entry.task === task.id && entry.date === date,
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
      (x.kind === "task" || !x.task),
  );
  const plan = [
    ...new Map(planned.map((item) => [item.id, item])).values(),
  ].map((item) => ({
    item,
    estimatedMinutes: item.kind === "task" ? item.slotMinutes : item.minutes,
    completed: item.kind === "task" && !!item.completed,
  }));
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
  const lessonIds = new Set(
    itemsOf(filtered, "lesson").map((lesson) => lesson.id),
  );
  const catchUps = itemsOf(filtered, "task").filter(
    (task) =>
      !!task.completed &&
      dayKey(new Date(task.completed)) === date &&
      task.backlogSource?.kind === "lesson-catchup" &&
      lessonIds.has(task.backlogSource.sourceId),
  );
  const sourceIds = [
    ...new Set([
      ...detailed.map((x) => x.record.id),
      ...detailed.flatMap((x) => [
        ...(x.record.topicIds ?? []),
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
      ]),
      ...plan.map((x) => x.item.id),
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
    sessionLengthSeconds: sessions.map((x) => x.seconds),
    sourceIds,
    hasEvidence:
      sourceIds.length > 0 ||
      stats.schoolAttendanceMinutes > 0 ||
      stats.liveClassAttendanceMinutes > 0 ||
      stats.unknownDurationAttendanceRecords > 0,
  };
}
