import type { ActivityType, Item } from "./domain";
import { buildBacklog, type BacklogItem } from "./backlog";
import type { ActivityLaunchContext } from "./rhythm-contracts";
import type { ProjectedDay } from "./planner-projections";
import { getActivityType } from "./activity";
import { leafIdsUnder, learningOf, type TopicIndex } from "./al";
import { playbackProgress } from "./recordings";

export type NextActionType =
  | "resume-session" | "complete-session" | "scheduled-work" | "recording"
  | "recording-details" | "lesson-catchup" | "revision" | "exam-scope"
  | "practice" | "study" | "plan" | "paper-marking" | "paper-correction";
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
  paperStage?: Item<"task">["paperStage"];
  backlog?: BacklogItem;
  launchContext?: ActivityLaunchContext;
};
export type NextActionContext = {
  date: string;
  currentTime: Date;
  currentMinute?: number;
  activeExecution?: { active: boolean; taskId?: string; sessionId?: string };
  pendingCompletion?: boolean;
  scheduling?: ProjectedDay;
  reviewBudgetMinutes?: number;
};

export function isUpcomingExamAtTime(exam: Item<"exam">, today: string, colomboMinute: number): boolean {
  if (exam.archived || !exam.date || exam.date < today) return false;
  if (exam.date !== today || !exam.time) return true;
  const [hours, minutes] = exam.time.split(":").map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes) && hours * 60 + minutes >= colomboMinute;
}

const actionType = (entry: BacklogItem): NextActionType => {
  if (entry.reason === "missed-lesson") return entry.recordingId ? "recording" : "recording-details";
  if (entry.reason === "revision-due") return "revision";
  if (entry.reason === "exam-readiness") return "exam-scope";
  if (entry.reason === "paper-marking") return "paper-marking";
  if (entry.reason === "paper-correction") return "paper-correction";
  if (entry.reason === "mistake-practice" || entry.activityType === "question-practice") return "practice";
  if (entry.activityType === "watch-recording") return "recording";
  if (entry.activityType === "revision") return "revision";
  return "study";
};

function purposeFor(type: ActivityType): NonNullable<Item<"task">["purpose"]> {
  return type === "revision" ? "Revising" : type === "question-practice" || type === "paper-practice" ? "Practicing" : "Learning";
}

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
  const currentMinute = context.currentMinute ?? 1440;
  const currentSlot = context.scheduling?.date === context.date ? [
    ...context.scheduling.scheduledActivities,
    ...context.scheduling.flexibleProjections,
  ].filter(({ task, startMinute, endMinute }) => {
    if (task.track !== "al-2028" || task.completed || startMinute > currentMinute || endMinute <= currentMinute) return false;
    const activityType = getActivityType(task);
    const recording = task.recordingId ? recordsById.get(task.recordingId) : undefined;
    const paper = task.paperPracticeId ? recordsById.get(task.paperPracticeId) : undefined;
    return !(activityType === "watch-recording" && recording?.kind !== "recording") && !(activityType === "paper-practice" && (paper?.kind !== "paperPractice" || !task.paperStage));
  })
    .sort((a, b) => a.startMinute - b.startMinute || a.task.id.localeCompare(b.task.id))[0] : undefined;
  if (currentSlot) {
    const task = currentSlot.task;
    const type = getActivityType(task);
    const topicIds = task.topicIds ?? (task.topic ? [task.topic] : []);
    const block = records.find((entry): entry is Item<"block"> => entry.kind === "block" && entry.task === task.id && entry.date === context.date && entry.track === "al-2028");
    const launchContext: ActivityLaunchContext = {
      track: task.track, subject: task.subject, topicIds, activityType: type,
      purpose: task.purpose ?? (type === "revision" ? "Revising" : type === "question-practice" || type === "paper-practice" ? "Practicing" : "Learning"),
      taskId: task.id, blockId: block?.id, recordingId: task.recordingId,
      paperPracticeId: task.paperPracticeId, paperStage: task.paperStage,
    };
    return [{
      id: `scheduled-${task.id}`, type: "scheduled-work", title: task.title,
      subjectId: task.subject, topicIds, sourceRecordIds: [task.id, ...(block ? [block.id] : [])],
      explanation: "This existing study task is scheduled for the current time slot.", estimatedMinutes: Math.max(1, currentSlot.endMinute - currentMinute),
      existingTaskId: task.id, destination: "focus", activityType: type, recordingId: task.recordingId,
      paperPracticeId: task.paperPracticeId, paperStage: task.paperStage, launchContext,
    }];
  }

  const backlog = buildBacklog(records, context.date);
  const usable = backlog.filter((entry) => {
    const taskId = entry.reason === "unscheduled-study" ? entry.sourceRefs[0] : entry.matchingOpenTaskIds[0];
    const task = taskId ? recordsById.get(taskId) : undefined;
    const activityType = task?.kind === "task" ? getActivityType(task) : entry.activityType;
    const recordingId = task?.kind === "task" ? task.recordingId ?? entry.recordingId : entry.recordingId;
    const paperId = task?.kind === "task" ? task.paperPracticeId : entry.paperPracticeId;
    const paperStage = task?.kind === "task" ? task.paperStage : entry.paperStage;
    const recording = recordingId ? recordsById.get(recordingId) : undefined;
    const paper = paperId ? recordsById.get(paperId) : undefined;
    return !(activityType === "watch-recording" && recording?.kind !== "recording") && !(activityType === "paper-practice" && (paper?.kind !== "paperPractice" || !paperStage));
  });
  const sameExecutableObligation = (a: BacklogItem, b: BacklogItem) => {
    const sharedTaskId = a.matchingOpenTaskIds.find((id) => b.matchingOpenTaskIds.includes(id));
    if (!sharedTaskId) return false;
    const task = recordsById.get(sharedTaskId);
    if (task?.kind !== "task") return false;
    const sameScope = a.subject === b.subject && [...a.topicIds].sort().join("|") === [...b.topicIds].sort().join("|");
    const purposeA = purposeFor(a.activityType);
    const purposeB = purposeFor(b.activityType);
    const taskPurpose = task.purpose ?? purposeFor(getActivityType(task));
    const sameActivity = a.activityType === b.activityType && purposeA === purposeB && taskPurpose === purposeA;
    const paperIds = [a.paperPracticeId ?? task.paperPracticeId, a.paperStage ?? task.paperStage, b.paperPracticeId ?? task.paperPracticeId, b.paperStage ?? task.paperStage];
    const samePaper = paperIds[0] === paperIds[2] && paperIds[1] === paperIds[3];
    const recordings = [a.recordingId ?? task.recordingId, b.recordingId ?? task.recordingId];
    return sameScope && sameActivity && samePaper && recordings[0] === recordings[1];
  };
  const groups: BacklogItem[] = [];
  const additionalEvidence = new Map<string, BacklogItem[]>();
  for (const entry of usable) {
    const owner = groups.find((candidate) => sameExecutableObligation(candidate, entry));
    if (owner) additionalEvidence.set(owner.id, [...(additionalEvidence.get(owner.id) ?? []), entry]);
    else groups.push(entry);
  }
  // Scan and attach all equivalent task evidence before limiting the visible actions.
  const selected = groups.slice(0, 3);
  return selected.map((entry) => {
    const recording = entry.recordingId ? recordsById.get(entry.recordingId) : undefined;
    const taskId = entry.reason === "unscheduled-study" ? entry.sourceRefs[0] : entry.matchingOpenTaskIds[0];
    const task = taskId ? recordsById.get(taskId) : undefined;
    const actionTask = task?.kind === "task" ? task : undefined;
    const recordingId = actionTask?.recordingId ?? entry.recordingId;
    const actionRecording = recordingId ? recordsById.get(recordingId) : recording;
    const actionPaperId = entry.paperPracticeId ?? actionTask?.paperPracticeId;
    const actionPaperStage = entry.paperStage ?? actionTask?.paperStage;
    const actionActivityType = actionTask ? getActivityType(actionTask) : entry.activityType;
    const recordingFinished = actionRecording?.kind === "recording" && playbackProgress(actionRecording) >= 1;
    const launchContext: ActivityLaunchContext = {
      track: "al-2028", subject: entry.subject ?? actionTask?.subject, topicIds: [...entry.topicIds],
      activityType: actionActivityType,
      purpose: actionTask?.purpose ?? purposeFor(actionActivityType),
      taskId: task?.kind === "task" ? task.id : undefined,
      recordingId: actionRecording?.kind === "recording" ? actionRecording.id : undefined,
      paperPracticeId: actionPaperId, paperStage: actionPaperStage,
    };
    const type = entry.reason === "missed-lesson" && recordingFinished ? "lesson-catchup" : actionType(entry);
    const destination = entry.reason === "exam-readiness" ? "exam-scope"
      : entry.reason === "missed-lesson" && (!actionRecording || recordingFinished) || entry.reason === "unscheduled-study" && !(entry.subject ?? actionTask?.subject) ? "planner" : "focus";
    const supporting = additionalEvidence.get(entry.id) ?? [];
    return {
      id: entry.id, type, title: entry.title, subjectId: entry.subject ?? actionTask?.subject, topicIds: [...entry.topicIds],
      sourceRecordIds: [...new Set([...entry.sourceRefs, ...supporting.flatMap((row) => row.sourceRefs)])],
      explanation: [entry.explanation, ...supporting.map((row) => row.explanation)].join(" "),
      estimatedMinutes: entry.estimatedMinutes ?? actionTask?.minutes, existingTaskId: actionTask?.id,
      destination,
      activityType: actionActivityType, recordingId: actionRecording?.kind === "recording" ? actionRecording.id : undefined,
      paperPracticeId: actionPaperId, paperStage: actionPaperStage, backlog: entry,
      launchContext,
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
  const unresolvedPractice = buildBacklog(records, today).filter((entry) => entry.reason === "mistake-practice" && entry.topicIds.some((id) => topicIds.has(id))).length;
  return { topicIds: [...topicIds], counts, due, unresolvedPractice };
}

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
