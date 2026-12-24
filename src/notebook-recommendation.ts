import { readyForStudy, academicGraph } from "./academic-graph";
import { type TopicIndex } from "./al";
import { itemsOf, type Item } from "./domain";
import { curriculumVersion } from "./journey-catalog";

export function targetLearningSignal(
  items: Item[],
  topics: TopicIndex,
  date: string,
) {
  const revisions = itemsOf(items, "academicTarget");
  const superseded = new Set(revisions.map((row) => row.previous));
  const target = revisions
    .filter(
      (row) => !superseded.has(row.id) && !row.archived && row.deadline >= date,
    )
    .sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
  if (
    !target ||
    target.curriculumVersion !== curriculumVersion ||
    !target.plannedCapacity?.length
  )
    return;
  const capacity = target.plannedCapacity.reduce(
    (sum, row) => sum + row.minutes,
    0,
  );
  if (!capacity) return;
  const elapsed =
    target.plannedCapacity.reduce(
      (sum, row) => sum + (row.date < date ? row.minutes : 0),
      0,
    ) / capacity;
  const graph = academicGraph(topics);
  const groups = new Map<
    string,
    { periods: number; ready: number; candidate?: Item<"topic">; size: number }
  >();
  for (const row of target.scope) {
    if (!row.periods) continue;
    const group = groups.get(row.subject) ?? { periods: 0, ready: 0, size: 0 };
    group.periods += row.periods;
    const topic = graph.topicByNode.get(
      row.key.replace(curriculumVersion + "/", ""),
    );
    if (readyForStudy(topic)) group.ready += row.periods;
    else if (
      topic &&
      topics.leafIds.has(topic.id) &&
      row.periods > group.size
    ) {
      group.size = row.periods;
      group.candidate = topic;
    }
    groups.set(row.subject, group);
  }
  return [...groups]
    .flatMap(([subject, values]) => {
      const initial =
        target.baselineSubjects?.[subject] ??
        (target.baselinePeriods * values.periods) /
          Math.max(
            1,
            target.scope.reduce((sum, row) => sum + (row.periods ?? 0), 0),
          );
      const expected =
        initial +
        Math.max(0, (values.periods * target.coverage) / 100 - initial) *
          elapsed;
      const behind = expected - values.ready;
      return behind > Math.max(1, 0.05 * values.periods) && values.candidate
        ? [{ topic: values.candidate, target, behind }]
        : [];
    })
    .sort((a, b) => b.behind - a.behind)[0];
}
