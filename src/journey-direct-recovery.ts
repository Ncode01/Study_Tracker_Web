import { itemsOf, type Item } from "./domain";
import { recoveryRemaining } from "./planning";
import type { AcademicWork } from "./academic-workload";

export type DirectRecoveryTarget = {
  nodeId: string;
  topic: Item<"topic">;
};

export type DirectMissedLesson = {
  lesson: Item<"lesson">;
  targets: DirectRecoveryTarget[];
  obligation: AcademicWork;
};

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
    rows.push({ lesson, targets: matchingTargets, obligation: obligations[0]! });
  }
  return rows.sort((a, b) => a.lesson.date.localeCompare(b.lesson.date) || a.lesson.id.localeCompare(b.lesson.id));
}
