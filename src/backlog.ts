import {
  itemsOf,
  type ActivityType,
  type BacklogSource,
  type Item,
} from "./domain";
import {
  coverageForTopic,
  defaultPreferences,
  dueRevisions,
  LessonIndex,
  recommendations,
  reviewEstimate,
  TopicIndex,
  type Gap,
} from "./al";
import { getActivityTopicIds, getActivityType } from "./activity";
import { sameBacklogSource } from "./activity";
import { remainingStudyMinutes } from "./recordings";
import { paperObligations } from "./paper-workflow";

export type BacklogReason =
  | "missed-lesson"
  | "revision-due"
  | "classroom-readiness"
  | "exam-readiness"
  | "weak-topic"
  | "mistake-practice"
  | "continuing-study"
  | "unscheduled-study"
  | "paper-marking"
  | "paper-correction";
export type BacklogItem = {
  id: string;
  activityType: ActivityType;
  reason: BacklogReason;
  title: string;
  subject?: string;
  topicIds: string[];
  estimatedMinutes?: number;
  dueDate?: string;
  sourceRefs: string[];
  explanation: string;
  priorityTier: number;
  matchingOpenTaskIds: string[];
  backlogSource?: BacklogSource;
  recordingId?: string;
  paperPracticeId?: string;
  paperStage?: "marking" | "correction";
};

const reasons: Record<Gap, string> = {
  "exam-unready": "This topic is in a recorded upcoming exam scope and is not yet confident.",
  "exam-review": "A scheduled review for this exam topic is due.",
  "school-backlog": "School coverage is recorded, while this topic is still being learned.",
  "tuition-backlog": "Class coverage is recorded, while this topic is still being learned.",
  "missed-school": "A missed school lesson still includes this topic.",
  "missed-tuition": "A missed class still includes this topic.",
  weak: "Recorded learning state shows this topic needs more practice.",
  "review-due": "The topic's revision schedule is due.",
  continue: "Continue the recorded learning already started for this topic.",
  "ahead-school": "Learning is ahead of the recorded school coverage.",
  "ahead-tuition": "Learning is ahead of the recorded class coverage.",
};
const exactKey = (type: ActivityType, subject: string | undefined, ids: string[]) =>
  `${type}|${subject ?? ""}|${[...ids].sort().join(",")}`;
const intendedKey = (type: ActivityType, subject: string | undefined, ids: string[], title: string) =>
  `${exactKey(type, subject, ids)}|${title.trim().toLocaleLowerCase()}`;
const topicKey = (type: ActivityType, subject: string | undefined, id: string, title: string) =>
  `${type}|${subject ?? ""}|${id}|${title.trim().toLocaleLowerCase()}`;
const stableId = (reason: BacklogReason, sourceIds: string[]) =>
  `backlog-${reason}-${[...sourceIds].sort().join("-")}`;

export function buildBacklog(items: Item[], today: string): BacklogItem[] {
  const al = items.filter((item) => item.track === "al-2028");
  const topics = itemsOf(al, "topic");
  const recordsById = new Map(items.map((item) => [item.id, item]));
  const topicIndex = new TopicIndex(topics);
  const lessons = itemsOf(al, "lesson");
  const recordings = itemsOf(al, "recording");
  const lessonIndex = new LessonIndex(lessons);
  const exams = itemsOf(al, "exam");
  const preferences = itemsOf(al, "preferences")[0] ?? defaultPreferences(al);
  const tasks = itemsOf(al, "task");
  const openTasks = tasks.filter((task) => !task.completed);
  const taskIndex = new Map<string, string[]>();
  const singleTopicTaskIndex = new Map<string, string[]>();
  for (const task of openTasks) {
    const type = getActivityType(task);
    const ids = getActivityTopicIds(task);
    const key = intendedKey(type, task.subject, ids, task.title);
    const exact = taskIndex.get(key);
    if (exact) exact.push(task.id);
    else taskIndex.set(key, [task.id]);
    if (ids.length === 1) {
      const partialKey = topicKey(type, task.subject, ids[0], task.title);
      const partial = singleTopicTaskIndex.get(partialKey);
      if (partial) partial.push(task.id);
      else singleTopicTaskIndex.set(partialKey, [task.id]);
    }
  }
  const result: BacklogItem[] = [];
  const add = (item: Omit<BacklogItem, "matchingOpenTaskIds">) => {
    const key = intendedKey(item.activityType, item.subject, item.topicIds, item.title);
    const sourceRecord = items.find((record) => record.id === item.sourceRefs[0]);
    const legacyAmbiguous = item.reason === "missed-lesson" && sourceRecord?.kind === "lesson" && lessons.filter((lesson) =>
      lesson.date === sourceRecord.date && lesson.subject === item.subject,
    ).length > 1;
    const matches = legacyAmbiguous ? [] : (taskIndex.get(key) ?? []).filter((id) => !tasks.find((task) => task.id === id)?.backlogSource);
    const matching = new Set(matches.length === 1 ? matches : []);
    for (const task of openTasks) {
      const source = task.backlogSource;
      if (sameBacklogSource(source, item.backlogSource) ||
        ((item.backlogSource?.kind === "lesson-recording" || item.backlogSource?.kind === "lesson-catchup") && source?.kind === item.backlogSource.kind &&
          source.sourceId === item.backlogSource.sourceId &&
          (!source.topicId || getActivityTopicIds(task).includes(source.topicId))) ||
        ((item.backlogSource?.kind === "lesson-recording" || item.backlogSource?.kind === "lesson-catchup") && source?.kind === "lesson" &&
          getActivityType(task) === item.activityType &&
          source.sourceId === item.backlogSource.sourceId &&
          (!source.topicId || getActivityTopicIds(task).includes(source.topicId)))) matching.add(task.id);
    }
    if (!legacyAmbiguous && item.reason === "missed-lesson" && item.topicIds.length > 1) {
      for (const id of item.topicIds) {
        const legacy = (singleTopicTaskIndex.get(topicKey(item.activityType, item.subject, id, item.title)) ?? [])
          .filter((taskId) => !tasks.find((task) => task.id === taskId)?.backlogSource);
        if (legacy.length === 1) matching.add(legacy[0]);
      }
    }
    if (item.reason === "unscheduled-study") matching.add(item.sourceRefs[0]);
    result.push({ ...item, matchingOpenTaskIds: [...matching].sort() });
  };

  // Missed attendance is unresolved per topic; group the remaining topics once per lesson.
  const missed = new Map<string, Set<string>>();
  for (const topic of topicIndex.leaves) {
    const coverage = coverageForTopic(topic, lessonIndex, preferences);
    for (const source of ["school", "tuition"] as const) {
      if (source === "tuition" && preferences.tuitionEnabled[topic.subject] === false) continue;
      for (const lesson of coverage[source].missed) {
        const ids = missed.get(lesson.id) ?? new Set<string>();
        ids.add(topic.id);
        missed.set(lesson.id, ids);
      }
    }
  }
  for (const lesson of lessons) {
    const ids = [...(missed.get(lesson.id) ?? [])].sort();
    if (!ids.length) continue;
    const sourceLabel = lesson.source === "school" ? "school" : "class";
    const recording = recordings.find((entry) => entry.lessonId === lesson.id);
    const unfinishedRecording = recording && recording.watchedSeconds < recording.durationSeconds;
    add({
      id: stableId("missed-lesson", [lesson.id]),
      activityType: unfinishedRecording ? "watch-recording" : "self-study",
      reason: "missed-lesson",
      title: unfinishedRecording ? `Watch recording: ${recording.title}` : `Catch up: ${sourceLabel} lesson · ${lesson.date}`,
      subject: lesson.subject,
      topicIds: ids,
      dueDate: lesson.date,
      estimatedMinutes: unfinishedRecording ? remainingStudyMinutes(recording) : recording?.extraLearningMinutes || undefined,
      recordingId: recording?.id,
      sourceRefs: [lesson.id, ...(recording ? [recording.id] : [])],
      backlogSource: { kind: unfinishedRecording ? "lesson-recording" : "lesson-catchup", sourceId: lesson.id },
      explanation: unfinishedRecording
        ? `A recording is configured for this missed ${sourceLabel} lesson. Playback progress is recorded separately from lesson catch-up.`
        : `This ${sourceLabel} lesson was missed. ${ids.length} covered topic${ids.length === 1 ? " remains" : "s remain"} without a later attendance or catch-up record.${recording ? " Playback is complete; confirm catch-up for each topic separately." : ""}`,
      priorityTier: 1,
    });
  }

  for (const topic of dueRevisions(topicIndex, today)) {
    add({
      id: stableId("revision-due", [topic.id, topic.schedule!.lastEventId]),
      activityType: "revision",
      reason: "revision-due",
      title: `Review ${topic.title}`,
      subject: topic.subject,
      topicIds: [topic.id],
      estimatedMinutes: reviewEstimate(topic, preferences),
      dueDate: topic.schedule!.due,
      sourceRefs: [topic.id, topic.schedule!.lastEventId],
      backlogSource: { kind: "revision", sourceId: topic.id, topicId: topic.id, eventId: topic.schedule!.lastEventId },
      explanation: `The recorded revision schedule is ${topic.schedule!.due < today ? "overdue" : "due today"}.`,
      priorityTier: topic.schedule!.due < today ? 2 : 4,
    });
  }

  const recommended = recommendations(topicIndex, lessonIndex, preferences, exams, today, true);
  for (const rec of recommended) {
    const topic = rec.topic;
    const examReason = rec.reason === "exam-unready" || rec.reason === "exam-review";
    const classroom = rec.reason === "school-backlog" || rec.reason === "tuition-backlog";
    const weak = rec.reason === "weak";
    const continuing = rec.reason === "continue";
    if (!examReason && !classroom && !weak && !continuing) continue;
    const exam = rec.exam;
    const reason: BacklogReason = examReason ? "exam-readiness" : classroom ? "classroom-readiness" : weak ? "weak-topic" : "continuing-study";
    const activityType: ActivityType = examReason && rec.purpose === "Revising" ? "revision" : rec.purpose === "Practicing" ? "question-practice" : "self-study";
    const confirmed = exam?.scopeStatus === "confirmed";
    const tier = examReason
      ? confirmed && rec.examDays <= 7 ? 0 : confirmed ? 1 : rec.examDays <= 7 ? 2 : 3
      : classroom ? 1 : weak ? 5 : 6;
    const dueDate = exam?.date;
    add({
      id: stableId(reason, [examReason && exam ? exam.id : topic.id, topic.id, rec.reason]),
      activityType,
      reason,
      title: examReason && exam ? `${exam.title}: ${topic.title}` : `${activityType === "question-practice" ? "Practice" : "Study"} ${topic.title}`,
      subject: topic.subject,
      topicIds: [topic.id],
      dueDate,
      sourceRefs: examReason && exam ? [exam.id, topic.id] : [topic.id],
      backlogSource: examReason && exam
        ? { kind: "exam", sourceId: exam.id, topicId: topic.id }
        : classroom
          ? { kind: "classroom", sourceId: topic.id, topicId: topic.id }
          : weak
            ? { kind: "weakness", sourceId: topic.id, topicId: topic.id }
            : { kind: "continuing", sourceId: topic.id, topicId: topic.id },
      explanation: `${reasons[rec.reason]}${examReason && exam ? ` ${confirmed ? "Confirmed" : "Tentative"} scope${dueDate ? `; exam date ${dueDate}` : ""}.` : ""}`,
      priorityTier: tier,
    });
  }

  const mistakes = itemsOf(al, "mistake");
  const retestsByMistake = new Map<string, Item<"retest">[]>();
  for (const retest of itemsOf(al, "retest")) {
    const group = retestsByMistake.get(retest.mistake) ?? [];
    group.push(retest);
    retestsByMistake.set(retest.mistake, group);
  }
  for (const mistake of mistakes) {
    const latest = (retestsByMistake.get(mistake.id) ?? []).sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created) || b.id.localeCompare(a.id))[0];
    if (latest?.outcome === "Solved independently") continue;
    const topicIds = mistake.topic ? [mistake.topic] : [];
    add({
      id: stableId("mistake-practice", [mistake.id]),
      activityType: "question-practice",
      reason: "mistake-practice",
      title: `Revisit ${mistake.title}`,
      subject: mistake.subject,
      topicIds,
      sourceRefs: [mistake.id, ...(latest ? [latest.id] : [])],
      backlogSource: { kind: "mistake", sourceId: mistake.id, ...(mistake.topic ? { topicId: mistake.topic } : {}) },
      explanation: latest ? "The latest recorded retest still needs practice." : "No retest is recorded for this mistake yet.",
      priorityTier: 5,
    });
  }

  for (const paper of itemsOf(al, "paperPractice")) {
    for (const obligation of paperObligations(items, paper)) {
      const reason: BacklogReason = obligation.paperStage === "marking" ? "paper-marking" : "paper-correction";
      add({
        id: obligation.id,
        activityType: obligation.activityType,
        reason,
        title: obligation.title,
        subject: obligation.subject,
        topicIds: obligation.topicIds,
        sourceRefs: [paper.id],
        explanation: obligation.paperStage === "marking"
          ? "This attempted paper has no recorded assessment yet. Record its actual marks before reviewing corrections."
          : "The paper has recorded marks and still needs its correction review completed.",
        priorityTier: obligation.paperStage === "marking" ? 3 : 4,
        backlogSource: obligation.backlogSource,
        paperPracticeId: obligation.paperPracticeId,
        paperStage: obligation.paperStage,
      });
    }
  }

  for (const task of openTasks) {
    if (task.date) continue;
    add({
      id: stableId("unscheduled-study", [task.id]),
      activityType: getActivityType(task),
      reason: "unscheduled-study",
      title: task.title,
      subject: task.subject,
      topicIds: getActivityTopicIds(task),
      estimatedMinutes: task.minutes,
      sourceRefs: [task.id],
      explanation: "This existing study task is incomplete and has no planned date.",
      priorityTier: 6,
    });
  }

  const sourceDate = (item: BacklogItem) => item.sourceRefs
    .map((id) => recordsById.get(id))
    .filter((record): record is Item => Boolean(record))
    .map((record) => ("date" in record ? record.date : undefined) ?? record.created)
    .sort()[0] ?? "~";
  return result.sort((a, b) => a.priorityTier - b.priorityTier ||
    (a.dueDate ?? "~").localeCompare(b.dueDate ?? "~") ||
    sourceDate(a).localeCompare(sourceDate(b)) ||
    a.id.localeCompare(b.id));
}

/** Canonical ordered recommendations; every entry is backed by the shared backlog. */
export function deriveAcademicAttention(records: Item[], date: string): BacklogItem[] {
  return buildBacklog(records, date);
}
