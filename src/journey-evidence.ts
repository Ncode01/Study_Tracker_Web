import { itemsOf, revisionCycleOf, type Item } from "./domain";
import {
  learningOf,
  coverageForTopic,
  type LessonIndex,
  type Preferences,
} from "./al";
import { type AcademicGraph, readyForStudy } from "./academic-graph";
import {
  curriculumVersion,
  journeySlug,
  type JourneyNode,
} from "./journey-catalog";
import { agendaForRange, recoveryRemaining, taskCompleted } from "./planning";
import { dayKey, shiftDay } from "./calculations";
import { classifyStudyTime, countsAsStudyTime } from "./study-time";

export function topicDraft(
  node: JourneyNode,
  created = new Date().toISOString(),
): Item<"topic"> {
  return {
    id: "journey-" + journeySlug(node.id),
    kind: "topic",
    track: "al-2028",
    subject: node.subject,
    title: node.title,
    created,
    curriculumKey: curriculumVersion + "/" + node.id,
    order: 10000,
    status: "Not started",
    mastery: "Untested",
    difficulty: "Medium",
    reference: node.source,
  };
}

export function journeyTaskForStart(
  tasks: Item<"task">[],
  purpose: Item<"session">["purpose"],
  topic: Item<"topic">,
) {
  return tasks.find((task) => {
    if (task.assessment || task.work || task.retestOf) return false;
    if (purpose === "Revising")
      return task.purpose === "Revising" &&
        task.revisionCycle === revisionCycleOf(topic) && task.topic === topic.id;
    return task.revisionCycle === undefined &&
      (task.purpose ?? "Learning") === purpose;
  });
}

export function unresolvedMissedTopics(
  items: Item[],
  graph: AcademicGraph,
  lessons: LessonIndex,
  today: string,
) {
  const missed = new Set<string>();
  for (const [nodeId, topic] of graph.topicByNode) {
    if (topic.archived) continue;
    if (lessons.forTopic(topic).some((lesson) =>
      lesson.date <= today && recoveryRemaining(lesson, items).includes(topic.id),
    )) missed.add(nodeId);
  }
  return missed;
}

export function journeyEvidence(
  items: Item[],
  graph: AcademicGraph,
  lessons: LessonIndex,
  prefs: Preferences,
  today: string,
) {
  const sessions = new Map<string, Item<"session">[]>();
  const reviews = new Map<string, Item<"topicReview">[]>();
  const tasks = new Map<string, Item<"task">[]>();
  const assessments = new Map<string, Item<"assessment">[]>();
  const exams = itemsOf(items, "exam").filter((exam) => !exam.archived);
  const occurrences = new Map(
    itemsOf(items, "occurrence").map((occurrence) => [
      occurrence.id,
      occurrence,
    ]),
  );
  const commitments = new Map(
    itemsOf(items, "commitment").map((series) => [series.id, series]),
  );
  const milestones = itemsOf(items, "milestone").sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  function add<T>(
    result: Map<string, T[]>,
    topic: string | undefined,
    item: T,
  ) {
    if (!topic) return;
    const list = result.get(topic) ?? [];
    list.push(item);
    result.set(topic, list);
  }
  for (const row of itemsOf(items, "session").sort((a, b) =>
    b.ended.localeCompare(a.ended),
  ))
    add(sessions, row.topic, row);
  for (const row of itemsOf(items, "topicReview").sort((a, b) =>
    b.date.localeCompare(a.date),
  ))
    add(reviews, row.topic, row);
  for (const row of itemsOf(items, "task").sort((a, b) =>
    (a.date ?? "~").localeCompare(b.date ?? "~"),
  ))
    if (!taskCompleted(row, items)) add(tasks, row.topic, row);
  for (const row of itemsOf(items, "assessment")) {
    for (const id of new Set([row.topic, ...(row.topicIds ?? [])]))
      add(assessments, id, row);
  }

  function className(lesson: Item<"lesson">) {
    const occurrence = occurrences.get(lesson.occurrence ?? "");
    return (
      commitments.get(occurrence?.series ?? "")?.title ??
      (lesson.source === "school" ? "School" : "Tuition · class unspecified")
    );
  }

  const positions = new Map<
    string,
    { name: string; date: string; nodes: Set<string> }
  >();
  for (const lesson of itemsOf(items, "lesson").sort((a, b) =>
    b.date.localeCompare(a.date),
  )) {
    if (lesson.date > today) continue;
    const occurrence = occurrences.get(lesson.occurrence ?? "");
    const name = className(lesson);
    const key = lesson.subject + "/" + (occurrence?.series ?? lesson.source);
    const entry = positions.get(key) ?? {
      name,
      date: lesson.date,
      nodes: new Set<string>(),
    };
    positions.set(key, entry);
    if (lesson.date !== entry.date) continue;
    for (const id of lesson.topicIds) {
      const node = graph.nodeByTopic.get(id);
      if (node) entry.nodes.add(node);
    }
  }
  const personal = itemsOf(items, "session")
    .filter((session) => session.topic && graph.nodeByTopic.has(session.topic))
    .sort((a, b) => b.ended.localeCompare(a.ended))[0];
  const upcoming = itemsOf(items, "occurrence").filter(
    (entry) =>
      !entry.cancelled &&
      (entry.placement?.date ?? entry.originalDate) >= today,
  );
  const nextClasses = [
    ...agendaForRange(items, today, shiftDay(today, 10), today).values(),
  ]
    .flat()
    .flatMap(({ item }) =>
      item.kind === "scheduled" && item.occurrence ? [item] : [],
    )
    .filter(
      (item) =>
        item.activity === "tuition" ||
        item.activity === "paper" ||
        item.activity === "required-recording" ||
        item.activity === "optional-recording",
    )
    .filter((item) => !item.occurrence?.change?.cancelled)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.startMinute ?? Infinity) - (b.startMinute ?? Infinity),
    );
  const stats = new Map<
    string,
    { ready: number; tracked: number; missed: number; reviews: number }
  >();
  const missedNodes = unresolvedMissedTopics(items, graph, lessons, today);
  for (const [id, topic] of graph.topicByNode) {
    if (topic.archived) continue;
    const ready = readyForStudy(topic);
    const missed = missedNodes.has(id);
    for (const key of [
      topic.subject,
      ...graph.path(id).map((node) => node.id),
    ]) {
      const entry = stats.get(key) ?? {
        ready: 0,
        tracked: 0,
        missed: 0,
        reviews: 0,
      };
      entry.tracked++;
      entry.ready += Number(ready);
      entry.missed += Number(missed);
      entry.reviews += Number(!!topic.schedule && topic.schedule.due <= today);
      stats.set(key, entry);
    }
  }

  function detail(nodeId: string) {
    const topic = graph.topicByNode.get(nodeId);
    if (!topic) return undefined;
    const coverage = coverageForTopic(topic, lessons, prefs);
    const observations = lessons
      .forTopic(topic)
      .filter((row) => row.date <= today);
    return {
      topic,
      learning: learningOf(topic),
      coverage,
      observations,
      sessions: sessions.get(topic.id) ?? [],
      reviews: reviews.get(topic.id) ?? [],
      tasks: tasks.get(topic.id) ?? [],
      assessments: assessments.get(topic.id) ?? [],
    };
  }

  const history = [
    ...itemsOf(items, "lesson")
      .filter((row) => row.date <= today)
      .map((row) => ({
        id: row.id,
        date: row.date,
        nodes: row.topicIds.map((id) => graph.nodeByTopic.get(id)),
        title: `${className(row)} · ${row.attendance}`,
        subject: row.subject,
      })),
    ...itemsOf(items, "session").map((row) => ({
      id: row.id,
      date: dayKey(new Date(row.ended)),
      nodes: [graph.nodeByTopic.get(row.topic ?? "")],
      title: `${row.purpose ?? "Study session"} · ${Math.round(row.seconds / 60)} min ${countsAsStudyTime(classifyStudyTime(row)) ? "independent" : classifyStudyTime(row)}`,
      subject: row.subject,
    })),
    ...itemsOf(items, "topicReview").map((row) => ({
      id: row.id,
      date: row.date,
      nodes: [graph.nodeByTopic.get(row.topic)],
      title: `Review · ${row.outcome}`,
      subject: row.subject,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

  return {
    className,
    stats,
    detail,
    tasks,
    positions,
    personal,
    exams,
    milestones,
    history,
    upcoming,
    nextClasses,
    missedNodes,
  };
}

export type JourneyEvidence = ReturnType<typeof journeyEvidence>;
