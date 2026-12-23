import { itemsOf, sameTopicContext, type Item } from "./domain";
import { recoveryRemaining } from "./planning";
import { shiftDay } from "./calculations";
import type { AcademicWork } from "./academic-workload";

export function examUrgencyLabel(
  topic: Item<"topic">,
  today: string,
  exams: Item<"exam">[],
): string | undefined {
  const horizon = shiftDay(today, 30);
  const relevant = exams.filter((exam) => !exam.archived && exam.date && exam.date >= today &&
    exam.date <= horizon && exam.topicIds.includes(topic.id) && sameTopicContext(exam, topic));
  const confirmed = relevant.some((exam) =>
    exam.dateStatus === "confirmed" && exam.scopeStatus === "confirmed");
  if (confirmed) return "Important · confirmed exam";
  const tentative = relevant.some((exam) =>
    (exam.dateStatus === "confirmed" || exam.dateStatus === "tentative") &&
    (exam.scopeStatus === "confirmed" || exam.scopeStatus === "tentative") &&
    (exam.dateStatus === "tentative" || exam.scopeStatus === "tentative"));
  return tentative ? "Tentative · exam scope or date" : undefined;
}

export type DirectRecoveryTarget = {
  nodeId: string;
  topic: Item<"topic">;
};

export type DirectMissedLesson = {
  lesson: Item<"lesson">;
  targets: DirectRecoveryTarget[];
  obligation: AcademicWork;
};

export type DirectRecoveryConflict = {
  lesson: Item<"lesson">;
  target: DirectRecoveryTarget;
};

export function directRecoveryProjection(
  selected: DirectRecoveryTarget[],
  records: Item[],
  leafIds: ReadonlySet<string>,
  workload: AcademicWork[],
) {
  return {
    rows: directMissedLessonRows(selected, records, leafIds, workload),
    conflicts: directRecoveryConflicts(selected, records, leafIds, workload),
  };
}

/** Identify unresolved selected lessons whose canonical recovery evidence conflicts. */
export function directRecoveryConflicts(
  selected: DirectRecoveryTarget[],
  records: Item[],
  leafIds: ReadonlySet<string>,
  workload: AcademicWork[],
): DirectRecoveryConflict[] {
  const topicRecords = new Map(itemsOf(records, "topic").map((topic) => [topic.id, topic]));
  const topicCounts = new Map<string, number>();
  for (const target of selected) topicCounts.set(target.topic.id, (topicCounts.get(target.topic.id) ?? 0) + 1);
  const tasks = itemsOf(records, "task");
  const obligationsByLesson = new Map<string, AcademicWork[]>();
  const placementCounts = new Map<string, number>();
  for (const task of tasks) {
    if (task.work?.kind === "recovery")
      placementCounts.set(task.work.id, (placementCounts.get(task.work.id) ?? 0) + 1);
  }
  for (const work of workload) {
    if (work.work?.kind !== "recovery") continue;
    const entries = obligationsByLesson.get(work.work.id) ?? [];
    entries.push(work);
    obligationsByLesson.set(work.work.id, entries);
  }
  const validTargets = selected.filter((target) => {
    const current = topicRecords.get(target.topic.id);
    return topicCounts.get(target.topic.id) === 1 && leafIds.has(target.topic.id) && current &&
      !current.archived && current.track === target.topic.track && current.subject === target.topic.subject;
  });
  const conflicts: DirectRecoveryConflict[] = [];
  for (const lesson of itemsOf(records, "lesson")) {
    const remaining = new Set(recoveryRemaining(lesson, records));
    const matchingTargets = validTargets.filter(({ topic }) =>
      topic.track === lesson.track && topic.subject === lesson.subject &&
      lesson.topicIds.includes(topic.id) && remaining.has(topic.id));
    if (!matchingTargets.length) continue;
    const obligations = obligationsByLesson.get(lesson.id) ?? [];
    const work = obligations[0];
    const task = work?.task;
    const mismapped = Boolean(work && (
      work.subject !== lesson.subject ||
      work.work?.id !== lesson.id ||
      (work.topic !== undefined && !lesson.topicIds.includes(work.topic)) ||
      (task !== undefined && (
        task.subject !== lesson.subject ||
        task.track !== lesson.track ||
        task.work?.kind !== "recovery" ||
        task.work.id !== lesson.id ||
        (task.topic !== undefined && !lesson.topicIds.includes(task.topic))
      ))
    ));
    if (obligations.length !== 1 || (placementCounts.get(lesson.id) ?? 0) > 1 || mismapped)
      conflicts.push(...matchingTargets.map((target) => ({ lesson, target })));
  }
  return conflicts.sort((a, b) => a.lesson.date.localeCompare(b.lesson.date) || a.lesson.id.localeCompare(b.lesson.id));
}

/** Group current canonical missed-lesson work for explicit, tracked leaf targets. */
export function directMissedLessonRows(
  selected: DirectRecoveryTarget[],
  records: Item[],
  leafIds: ReadonlySet<string>,
  workload: AcademicWork[],
): DirectMissedLesson[] {
  const topicRecords = new Map(itemsOf(records, "topic").map((topic) => [topic.id, topic]));
  const topicCounts = new Map<string, number>();
  for (const target of selected) topicCounts.set(target.topic.id, (topicCounts.get(target.topic.id) ?? 0) + 1);
  const targets = selected.filter(({ topic }) => {
    const current = topicRecords.get(topic.id);
    return topicCounts.get(topic.id) === 1 && leafIds.has(topic.id) && current &&
      !current.archived && current.track === topic.track && current.subject === topic.subject;
  });
  const obligationsByLesson = new Map<string, AcademicWork[]>();
  const placementCounts = new Map<string, number>();
  for (const task of itemsOf(records, "task")) {
    if (task.work?.kind === "recovery")
      placementCounts.set(task.work.id, (placementCounts.get(task.work.id) ?? 0) + 1);
  }
  for (const work of workload) {
    if (work.work?.kind !== "recovery") continue;
    const entries = obligationsByLesson.get(work.work.id) ?? [];
    entries.push(work);
    obligationsByLesson.set(work.work.id, entries);
  }
  const lessons = itemsOf(records, "lesson");
  const rows: DirectMissedLesson[] = [];
  for (const lesson of lessons) {
    const remaining = new Set(recoveryRemaining(lesson, records));
    const matchingTargets = targets.filter(({ topic }) =>
      topic.track === lesson.track && topic.subject === lesson.subject &&
      lesson.topicIds.includes(topic.id) && remaining.has(topic.id));
    if (!matchingTargets.length) continue;
    const obligations = obligationsByLesson.get(lesson.id) ?? [];
    if (obligations.length !== 1 || (placementCounts.get(lesson.id) ?? 0) > 1) continue;
    const obligation = obligations[0]!;
    const task = obligation.task;
    const mismapped = obligation.subject !== lesson.subject ||
      obligation.work?.id !== lesson.id ||
      (obligation.topic !== undefined && !lesson.topicIds.includes(obligation.topic)) ||
      Boolean(task && (
        task.subject !== lesson.subject ||
        task.track !== lesson.track ||
        task.work?.kind !== "recovery" ||
        task.work.id !== lesson.id ||
        (task.topic !== undefined && !lesson.topicIds.includes(task.topic))
      ));
    if (mismapped) continue;
    rows.push({ lesson, targets: matchingTargets, obligation });
  }
  return rows.sort((a, b) => a.lesson.date.localeCompare(b.lesson.date) || a.lesson.id.localeCompare(b.lesson.id));
}
