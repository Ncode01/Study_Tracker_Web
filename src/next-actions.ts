import type { ActivityType, Item } from "./domain";
import { buildBacklog, type BacklogItem } from "./backlog";
import type { DayProjection } from "./rhythm-contracts";
import { leafIdsUnder, learningOf, type TopicIndex } from "./al";
import { playbackProgress } from "./recordings";

export type NextActionType =
  | "resume-session" | "complete-session" | "scheduled-work" | "recording"
  | "recording-details" | "lesson-catchup" | "revision" | "exam-scope"
  | "practice" | "study" | "plan";
export type NextAction = {
  id: string;
  type: NextActionType;
  title: string;
  subjectId?: string;
  topicIds: string[];
  sourceRecordIds: string[];
  explanation: string;
  estimatedMinutes?: number;
  existingTaskId?: string;
  destination: "focus" | "planner" | "exam-scope" | "recording-details" | "timer";
  activityType?: ActivityType;
  recordingId?: string;
  paperPracticeId?: string;
  paperStage?: "marking" | "correction";
  backlog?: BacklogItem;
};
export type NextActionContext = {
  date: string;
  currentTime: Date;
  currentMinute?: number;
  activeExecution?: { active: boolean; taskId?: string; sessionId?: string };
  pendingCompletion?: boolean;
  scheduling?: DayProjection;
  reviewBudgetMinutes?: number;
};

export function isUpcomingExamAtTime(exam: Item<"exam">, today: string, colomboMinute: number): boolean {
  if (exam.archived || !exam.date || exam.date < today) return false;
  if (exam.date !== today || !exam.time) return true;
  const [hours, minutes] = exam.time.split(":").map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes) && hours * 60 + minutes >= colomboMinute;
}

const actionType = (entry: BacklogItem): NextActionType => {
  if (entry.reason === "missed-lesson") return entry.recordingId ? "recording" : "lesson-catchup";
  if (entry.reason === "revision-due") return "revision";
  if (entry.reason === "exam-readiness") return "exam-scope";
  if (entry.reason === "mistake-practice" || entry.activityType === "question-practice") return "practice";
  if (entry.reason === "unscheduled-study") return "plan";
  return "study";
};

/** Deterministic, evidence-backed actions; shared backlog owns academic priority. */
export function deriveNextActions(records: Item[], context: NextActionContext): NextAction[] {
  if (context.activeExecution?.active) return [{
    id: `resume-${context.activeExecution.sessionId ?? context.activeExecution.taskId ?? "active"}`,
    type: "resume-session", title: "Resume your active study session", subjectId: undefined,
    topicIds: [], sourceRecordIds: [context.activeExecution.sessionId, context.activeExecution.taskId].filter((id): id is string => !!id),
    explanation: "An active measured session takes priority over a new study suggestion.",
    existingTaskId: context.activeExecution.taskId, destination: "timer",
  }];
  if (context.pendingCompletion) return [{
    id: "complete-pending-session", type: "complete-session", title: "Finish saving your study session",
    topicIds: [], sourceRecordIds: [], explanation: "A saved-session outcome is waiting to be completed.", destination: "timer",
  }];

  const recordsById = new Map(records.map((record) => [record.id, record]));
  const fixed = context.scheduling?.scheduledActivities
    .filter(({ task, startMinute }) => !task.completed && startMinute <= (context.currentMinute ?? 1440))
    .sort((a, b) => a.startMinute - b.startMinute || a.task.id.localeCompare(b.task.id))[0]?.task;
  if (fixed) return [{
    id: `scheduled-${fixed.id}`, type: "scheduled-work", title: fixed.title,
    subjectId: fixed.subject, topicIds: fixed.topicIds ?? (fixed.topic ? [fixed.topic] : []), sourceRecordIds: [fixed.id],
    explanation: "This existing study task is scheduled for today.", estimatedMinutes: fixed.minutes,
    existingTaskId: fixed.id, destination: "focus", activityType: fixed.activityType,
  }];

  const backlog = buildBacklog(records, context.date);
  // A topic has one principal recommendation. Independent lesson obligations stay distinct by source lesson.
  const selected: BacklogItem[] = [];
  const coveredTopics = new Set<string>();
  const supporting = new Map<string, BacklogItem[]>();
  for (const entry of backlog) {
    const lessonRecovery = entry.reason === "missed-lesson";
    if (!lessonRecovery && entry.topicIds.some((id) => coveredTopics.has(id))) {
      const owner = selected.find((candidate) => candidate.reason !== "missed-lesson" && candidate.topicIds.some((id) => entry.topicIds.includes(id)));
      if (owner) supporting.set(owner.id, [...(supporting.get(owner.id) ?? []), entry]);
      continue;
    }
    selected.push(entry);
    if (!lessonRecovery) entry.topicIds.forEach((id) => coveredTopics.add(id));
    if (selected.length === 3) break;
  }
  return selected.map((entry) => {
    const recording = entry.recordingId ? recordsById.get(entry.recordingId) : undefined;
    const taskId = entry.matchingOpenTaskIds[0];
    const task = taskId ? recordsById.get(taskId) : undefined;
    const recordingFinished = recording?.kind === "recording" && playbackProgress(recording) >= 1;
    const type = entry.reason === "missed-lesson" && recordingFinished ? "lesson-catchup" : actionType(entry);
    const related = supporting.get(entry.id) ?? [];
    return {
      id: entry.id, type, title: entry.title, subjectId: entry.subject, topicIds: [...entry.topicIds],
      sourceRecordIds: [...new Set([...entry.sourceRefs, ...related.flatMap((item) => item.sourceRefs)])],
      explanation: related.length ? `${entry.explanation} Also addresses: ${related.map((item) => item.explanation).join(" ")}` : entry.explanation,
      estimatedMinutes: entry.estimatedMinutes, existingTaskId: task?.kind === "task" ? task.id : undefined,
      destination: entry.reason === "unscheduled-study" || entry.reason === "missed-lesson" && (!recording || recordingFinished) ? "planner" : "focus",
      activityType: entry.activityType, recordingId: recording?.kind === "recording" ? recording.id : undefined,
      paperPracticeId: entry.paperPracticeId, paperStage: entry.paperStage, backlog: entry,
    };
  });
}

export function examScopeSummary(exam: Item<"exam">, topics: TopicIndex, records: Item[], today: string) {
  const ids = [...new Set(exam.topicIds.flatMap((id) => leafIdsUnder(id, topics)))];
  const scope = ids.map((id) => topics.byId.get(id)).filter((topic): topic is Item<"topic"> => !!topic && !topic.archived);
  const counts = { "Not started": 0, Learning: 0, Practicing: 0, Confident: 0 };
  let due = 0;
  for (const topic of scope) {
    counts[learningOf(topic)] += 1;
    if (topic.schedule?.due && topic.schedule.due <= today) due += 1;
  }
  const topicIds = new Set(scope.map((topic) => topic.id));
  const unresolvedPractice = records.filter((record): record is Item<"mistake"> => record.kind === "mistake" && !!record.topic && topicIds.has(record.topic))
    .filter((mistake) => !itemsOfRetests(records).some((retest) => retest.mistake === mistake.id && retest.outcome === "Solved independently")).length;
  return { topicIds: [...topicIds], counts, due, unresolvedPractice };
}

function itemsOfRetests(records: Item[]) { return records.filter((record): record is Item<"retest"> => record.kind === "retest"); }

export function dueRevisionBatch(records: Item[], date: string, budget: number) {
  const candidates = buildBacklog(records, date).filter((entry) => entry.reason === "revision-due");
  let minutes = 0;
  const selected: BacklogItem[] = [];
  for (const entry of candidates) {
    const estimate = entry.estimatedMinutes;
    if (estimate === undefined || (minutes + estimate > Math.max(0, budget) && selected.length > 0)) continue;
    minutes += estimate;
    selected.push(entry);
  }
  return { selected, estimatedMinutes: minutes, remaining: candidates.filter((entry) => !selected.includes(entry)) };
}
