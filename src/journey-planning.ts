import { itemsOf, requiresLeaf, revisionCycleOf, type Item } from "./domain";
import { dayKey } from "./calculations";
import { recoveryRemaining, taskCompleted } from "./planning";
import { equal } from "./equal";

export type JourneyWorkIntent = {
  selectedTopicIds: string[];
  independentGeneric?: boolean;
  activeWork?:
    | { kind: "recovery"; lessonIds: string[] }
    | { kind: "revision"; topicId: string; revisionCycle: number };
};

export type JourneyTaskRequest =
  | { kind: "recovery"; lessonId: string; date: string; selectedTopicIds: string[] }
  | { kind: "revision"; topicId: string; revisionCycle: number; date: string }
  | { kind: "generic"; topicId: string; date: string; minutes: number };

const hashId = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

export async function journeyTaskId(request: JourneyTaskRequest) {
  const identity = request.kind === "recovery"
    ? `recovery:${request.lessonId}`
    : request.kind === "revision"
      ? `revision:${request.topicId}:${request.revisionCycle}`
      : `journey-generic:${request.topicId}`;
  return `journey-${await hashId(identity)}`;
}

export async function draftJourneyTasks(
  requests: JourneyTaskRequest[],
  records: Item[],
  created = new Date().toISOString(),
) {
  const changes: Item<"task">[] = [];
  const baselines: Item<"task">[] = [];
  const seen = new Set<string>();
  for (const request of requests) {
    const id = request.kind === "recovery" ? request.lessonId :
      request.kind === "revision" ? `${request.topicId}:${request.revisionCycle}` : request.topicId;
    const identity = `${request.kind}:${id}`;
    if (seen.has(identity)) continue;
    seen.add(identity);
    let topic: Item<"topic"> | undefined;
    let lesson: Item<"lesson"> | undefined;
    let currentTask: Item<"task"> | undefined;
    let title = "Learning";
    let subjectId = "";
    let work: Item<"task">["work"];
    let purpose: Item<"task">["purpose"] = "Learning";
    let cycle: number | undefined;
    let topicId: string | undefined;
    let minutes = 25;
    if (request.kind === "recovery") {
      lesson = itemsOf(records, "lesson").find(({ id: lessonId }) => lessonId === request.lessonId);
      if (!lesson || !recoveryRemaining(lesson, records).length) throw Error("That lesson no longer has recovery work.");
      const outstanding = recoveryRemaining(lesson, records);
      if (request.selectedTopicIds.some((selected) => !outstanding.includes(selected)))
        throw Error("Selected recovery topics have changed.");
      topicId = outstanding.length === 1 ? outstanding[0] : undefined;
      topic = topicId ? itemsOf(records, "topic").find(({ id: topic }) => topic === topicId) : undefined;
      currentTask = itemsOf(records, "task").find((task) => task.work?.kind === "recovery" && task.work.id === lesson!.id);
      title = topic?.title ?? "Missed lesson recovery";
      subjectId = lesson.subject;
      work = { kind: "recovery", id: lesson.id };
      minutes = currentTask?.minutes ?? lesson.recoveryMinutes ?? 30;
    } else if (request.kind === "revision") {
      topic = itemsOf(records, "topic").find(({ id: topic }) => topic === request.topicId);
      if (!topic || topic.archived || !topic.schedule || revisionCycleOf(topic) !== request.revisionCycle)
        throw Error("Revision cycle changed; reload the Journey plan.");
      currentTask = itemsOf(records, "task").find((task) => task.topic === topic!.id && task.revisionCycle === request.revisionCycle);
      title = topic.title;
      subjectId = topic.subject;
      topicId = topic.id;
      purpose = "Revising";
      cycle = request.revisionCycle;
      minutes = topic.reviewMinutes ?? 30;
    } else {
      topic = itemsOf(records, "topic").find(({ id: topic }) => topic === request.topicId);
      if (!topic || topic.archived) throw Error("Selected Journey topic is unavailable.");
      currentTask = itemsOf(records, "task").find((task) => task.topic === topic!.id && !task.work && task.revisionCycle === undefined && !task.assessment && !task.retestOf && !task.completed);
      title = topic.title;
      subjectId = topic.subject;
      topicId = topic.id;
      minutes = request.minutes;
    }
    if (currentTask) {
      if (currentTask.date || currentTask.startMinute !== undefined || currentTask.slotMinutes !== undefined || currentTask.locked || currentTask.completed ||
          itemsOf(records, "block").some(({ task }) => task === currentTask!.id)) continue;
      changes.push({ ...currentTask, date: request.date });
      baselines.push(currentTask);
      continue;
    }
    changes.push({
      id: await journeyTaskId(request), kind: "task", track: lesson?.track ?? topic?.track ?? "al-2028",
      created, title, subject: subjectId, topic: topicId, priority: "Normal", purpose,
      ...(work ? { work } : {}), ...(cycle !== undefined ? { revisionCycle: cycle } : {}),
      date: request.date, minutes,
    });
  }
  return { changes, baselines };
}

export function validateJourneyPlan(
  changes: Item[],
  baselines: Item[],
  current: Item[],
  intent: JourneyWorkIntent,
  today = dayKey(),
) {
  if (changes.length > 100) throw Error("Plan at most 100 Journey items at once.");
  if (new Set(changes.map(({ id }) => id)).size !== changes.length ||
      new Set(baselines.map(({ id }) => id)).size !== baselines.length)
    throw Error("Duplicate Journey records.");
  const baselineById = new Map(baselines.map((item) => [item.id, item]));
  const next = new Map(current.map((item) => [item.id, item]));
  for (const item of changes) next.set(item.id, item);
  const records = [...next.values()];
  const selected = new Set(intent.selectedTopicIds);
  const topics = itemsOf(records, "topic");
  const tasks = itemsOf(records, "task");
  const dueDate = (date: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today)
      throw Error("Choose today or a future date for Journey work.");
  };
  for (const topicId of selected) {
    const topic = topics.find(({ id }) => id === topicId);
    if (!topic || topic.archived || !itemsOf(records, "subject").some(({ id, track }) => id === topic.subject && track === topic.track))
      throw Error("Selected Journey topic is unavailable.");
  }
  const genericAdded = changes.filter((item): item is Item<"task"> =>
    item.kind === "task" && !item.work && item.revisionCycle === undefined && !item.assessment && !item.retestOf && !baselineById.has(item.id));
  for (const task of changes) {
    if (task.kind !== "task") continue;
    if (!itemsOf(records, "subject").some(({ id, track }) => id === task.subject && track === task.track))
      throw Error("Journey task subject is unavailable or incompatible.");
    const baseline = baselineById.get(task.id);
    if (baseline && baseline.kind !== "task") throw Error("Journey task baseline has changed.");
    const old = baseline?.kind === "task" ? baseline : undefined;
    if (old && !old.date && task.date) {
      if (!equal({ ...task, date: undefined }, old))
        throw Error("Journey may assign a date only to an unchanged undated task.");
    }
    if (task.date) dueDate(task.date);
    if (old && (old.date || old.startMinute !== undefined || old.slotMinutes !== undefined || old.locked || old.completed ||
        itemsOf(current, "block").some(({ task: taskId }) => taskId === old.id))) {
      if (!equal(task, old)) throw Error("Placed or completed work cannot be rescheduled.");
      continue;
    }
    if (task.work?.kind === "recovery") {
      const lesson = itemsOf(records, "lesson").find(({ id }) => id === task.work?.id);
      if (!lesson || !recoveryRemaining(lesson, records).length)
        throw Error("That lesson no longer has recovery work.");
      if (task.track !== lesson.track || task.subject !== lesson.subject || task.topic && !lesson.topicIds.includes(task.topic))
        throw Error("Recovery task no longer matches its lesson.");
      const outstanding = recoveryRemaining(lesson, records);
      if (task.topic && !outstanding.includes(task.topic) ||
          outstanding.length === 1 && task.topic !== outstanding[0] ||
          outstanding.length > 1 && task.topic !== undefined)
        throw Error("Recovery task topic scope changed.");
      if (tasks.some((other) => other.id !== task.id && other.work?.kind === "recovery" && other.work.id === lesson.id && !taskCompleted(other, records)))
        throw Error("Recovery work already has a task.");
      if (task.date && (task.startMinute !== undefined || task.slotMinutes !== undefined || task.locked !== undefined))
        throw Error("Journey plans assign dates only.");
    } else if (task.revisionCycle !== undefined) {
      const topic = topics.find(({ id }) => id === task.topic);
      if (!topic || topic.archived || !topic.schedule || revisionCycleOf(topic) !== task.revisionCycle)
        throw Error("Revision cycle changed; reload the Journey plan.");
      if (task.purpose !== "Revising" || task.track !== topic.track || task.subject !== topic.subject ||
          topics.some(({ parent }) => parent === topic.id))
        throw Error("Revision task no longer matches its topic.");
      if (tasks.some((other) => other.id !== task.id && other.topic === topic.id && other.revisionCycle === task.revisionCycle && !taskCompleted(other, records)))
        throw Error("This revision cycle already has a task.");
      if (task.startMinute !== undefined || task.slotMinutes !== undefined || task.locked !== undefined)
        throw Error("Journey plans assign dates only.");
    } else if (task.work) {
      throw Error("Unsupported Journey work type.");
    } else if (task.topic) {
      const topic = topics.find(({ id }) => id === task.topic);
      if (!topic || topic.archived || topic.track !== task.track || topic.subject !== task.subject ||
          requiresLeaf(task) && topics.some(({ parent }) => parent === topic.id))
        throw Error("Generic task topic is unavailable or incompatible.");
      if (!intent.independentGeneric && intent.activeWork)
        throw Error("Generic learning cannot replace active canonical work.");
      const equivalent = tasks.some((other) => other.id !== task.id && other.topic === task.topic &&
        other.revisionCycle === undefined && !other.work && !other.assessment && !other.retestOf && !other.completed);
      if (equivalent) throw Error("This topic already has a generic learning task.");
    }
  }
  const activeWork = intent.activeWork;
  if (activeWork?.kind === "revision") {
    const topic = topics.find(({ id }) => id === activeWork.topicId);
    if (!topic || topic.archived || !topic.schedule || revisionCycleOf(topic) !== activeWork.revisionCycle)
      throw Error("Revision cycle changed; reload the Journey plan.");
    if (!selected.has(topic.id) || !tasks.some((task) => task.topic === topic.id && task.revisionCycle === activeWork.revisionCycle))
      throw Error("The selected revision task is missing from this batch.");
  }
  if (activeWork?.kind === "recovery") {
    const unique = new Set(activeWork.lessonIds);
    if (unique.size !== activeWork.lessonIds.length) throw Error("Duplicate recovery lesson selection.");
    for (const lessonId of unique) {
      const lesson = itemsOf(records, "lesson").find(({ id }) => id === lessonId);
      if (!lesson || !recoveryRemaining(lesson, records).length ||
          !lesson.topicIds.some((id) => selected.has(id)))
        throw Error("Selected missed lesson changed; reload the Journey plan.");
      if (!tasks.some((task) => task.work?.kind === "recovery" && task.work.id === lesson.id))
        throw Error("The selected recovery task is missing from this batch.");
    }
  }
  for (const task of genericAdded) {
    if (!task.topic || !selected.has(task.topic) || !intent.independentGeneric)
      throw Error("Generic Journey tasks require an explicit independent topic selection.");
  }
}
