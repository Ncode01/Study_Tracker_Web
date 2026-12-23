import { itemsOf, requiresLeaf, revisionCycleOf, type Item } from "./domain";
import { dayKey } from "./calculations";
import { recoveryRemaining, taskCompleted } from "./planning";
import { equal } from "./equal";

export type JourneyWorkIntent = {
  selectedTopicIds: string[];
  independentGeneric?: boolean;
  independentPurposes?: ("Learning" | "Practicing")[];
  activeWork?: (
    | { kind: "recovery"; lessonId: string; selectedTopicIds: string[]; date?: string }
    | { kind: "revision"; topicId: string; revisionCycle: number; date?: string }
  )[];
};

export type JourneyTaskRequest =
  | { kind: "recovery"; lessonId: string; date: string; selectedTopicIds: string[] }
  | { kind: "revision"; topicId: string; revisionCycle: number; date: string }
  | { kind: "generic"; topicId: string; date: string; minutes: number; purpose?: "Learning" | "Practicing"; generation?: string };

export const shouldRevalidateJourneyFastPath = (changes: Item[]) => changes.length === 0;

const hashId = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

export async function journeyTaskId(request: JourneyTaskRequest) {
  const identity = request.kind === "recovery"
    ? `recovery:${request.lessonId}`
    : request.kind === "revision"
      ? `revision:${request.topicId}:${request.revisionCycle}`
      : `journey-generic:${request.topicId}:${request.purpose ?? "Learning"}:${request.generation ?? "initial"}`;
  return `journey-${await hashId(identity)}`;
}

export async function draftJourneyTasks(
  requests: JourneyTaskRequest[],
  records: Item[],
  created = new Date().toISOString(),
) {
  const normalized = new Map<string, JourneyTaskRequest>();
  for (const request of requests) {
    const key = request.kind === "recovery" ? `recovery:${request.lessonId}` :
      request.kind === "revision" ? `revision:${request.topicId}:${request.revisionCycle}` : `generic:${request.topicId}:${request.purpose ?? "Learning"}`;
    const previous = normalized.get(key);
    if (!previous) {
      normalized.set(key, request);
      continue;
    }
    if (previous.date !== request.date)
      throw Error("Conflicting dates were selected for the same Journey work.");
    if (previous.kind === "recovery" && request.kind === "recovery") {
      normalized.set(key, { ...previous, selectedTopicIds: [...new Set([...previous.selectedTopicIds, ...request.selectedTopicIds])] });
      continue;
    }
    if (previous.kind !== request.kind || previous.kind === "recovery" || request.kind === "recovery" ||
        previous.kind === "generic" && request.kind === "generic" &&
          (previous.minutes !== request.minutes || previous.generation !== request.generation ||
            (previous.purpose ?? "Learning") !== (request.purpose ?? "Learning")))
      throw Error("Conflicting requests were selected for the same Journey work.");
  }
  const changes: Item<"task">[] = [];
  const baselines: Item<"task">[] = [];
  const separateExisting: Item<"task">[] = [];
  const receipts: { kind: JourneyTaskRequest["kind"]; id: string; status: "completed" | "placed" | "scheduled" | "date-assigned" }[] = [];
  const seen = new Set<string>();
  for (const originalRequest of normalized.values()) {
    const request = originalRequest;
    let genericGeneration = request.kind === "generic" ? request.generation : undefined;
    const id = request.kind === "recovery" ? request.lessonId :
      request.kind === "revision" ? `${request.topicId}:${request.revisionCycle}` : request.topicId;
    const identity = request.kind === "generic"
      ? `generic:${id}:${request.purpose ?? "Learning"}`
      : `${request.kind}:${id}`;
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
      if (!request.selectedTopicIds.length || request.selectedTopicIds.some((selected) => !outstanding.includes(selected)))
        throw Error("Selected recovery topics have changed.");
      topicId = outstanding.length === 1 ? outstanding[0] : undefined;
      topic = topicId ? itemsOf(records, "topic").find(({ id: topic }) => topic === topicId) : undefined;
      const matchingTasks = itemsOf(records, "task").filter((task) => task.work?.kind === "recovery" && task.work.id === lesson!.id);
      currentTask = matchingTasks.find((task) => !taskCompleted(task, records)) ?? matchingTasks[0];
      title = topic?.title ?? "Missed lesson recovery";
      subjectId = lesson.subject;
      work = { kind: "recovery", id: lesson.id };
      minutes = currentTask?.minutes ?? lesson.recoveryMinutes ?? 30;
    } else if (request.kind === "revision") {
      topic = itemsOf(records, "topic").find(({ id: topic }) => topic === request.topicId);
      if (!topic || topic.archived || !topic.schedule || revisionCycleOf(topic) !== request.revisionCycle)
        throw Error("Revision cycle changed; reload the Journey plan.");
      const matchingTasks = itemsOf(records, "task").filter((task) => task.topic === topic!.id && task.revisionCycle === request.revisionCycle);
      currentTask = matchingTasks.find((task) => !taskCompleted(task, records)) ?? matchingTasks[0];
      title = topic.title;
      subjectId = topic.subject;
      topicId = topic.id;
      purpose = "Revising";
      cycle = request.revisionCycle;
      minutes = topic.reviewMinutes ?? 30;
      if (request.date <= (topic.schedule.lastReviewed ?? topic.schedule.enrolled))
        throw Error("Choose a revision date after the last review or enrollment date.");
    } else {
      topic = itemsOf(records, "topic").find(({ id: topic }) => topic === request.topicId);
      if (!topic || topic.archived) throw Error("Selected Journey topic is unavailable.");
      const requestedPurpose = request.purpose ?? "Learning";
      separateExisting.push(...itemsOf(records, "task").filter((task) => task.topic === topic!.id &&
        (task.work !== undefined || task.revisionCycle !== undefined || task.assessment !== undefined ||
          task.retestOf !== undefined || (task.purpose ?? "Learning") !== requestedPurpose)));
      const genericTasks = itemsOf(records, "task").filter((task) => task.topic === topic!.id &&
        !task.work && task.revisionCycle === undefined && !task.assessment && !task.retestOf &&
        (task.purpose ?? "Learning") === requestedPurpose);
      currentTask = genericTasks.find((task) => !task.completed);
      if (!currentTask) {
        const completed = genericTasks.filter((task) => task.completed).sort((a, b) =>
          (b.completed ?? "").localeCompare(a.completed ?? "") || b.id.localeCompare(a.id))[0];
        genericGeneration = completed ? `${completed.id}:${completed.completed}` : "initial";
      }
      title = topic.title;
      subjectId = topic.subject;
      topicId = topic.id;
      purpose = requestedPurpose;
      minutes = request.minutes;
    }
    if (currentTask) {
      if (currentTask.completed) {
        receipts.push({ kind: request.kind, id: currentTask.id, status: "completed" });
        continue;
      }
      if (currentTask.date || currentTask.startMinute !== undefined || currentTask.slotMinutes !== undefined || currentTask.locked ||
          itemsOf(records, "block").some(({ task }) => task === currentTask!.id)) {
        receipts.push({ kind: request.kind, id: currentTask.id, status: "placed" });
        continue;
      }
      changes.push({ ...currentTask, date: request.date });
      baselines.push(currentTask);
      receipts.push({ kind: request.kind, id: currentTask.id, status: "date-assigned" });
      continue;
    }
    const taskId = await journeyTaskId(request.kind === "generic" ? { ...request, generation: genericGeneration } : request);
    changes.push({
      id: taskId, kind: "task", track: lesson?.track ?? topic?.track ?? "al-2028",
      created, title, subject: subjectId, topic: topicId, priority: "Normal", purpose,
      ...(work ? { work } : {}), ...(cycle !== undefined ? { revisionCycle: cycle } : {}),
      date: request.date, minutes,
    });
    receipts.push({ kind: request.kind, id: taskId, status: "scheduled" });
  }
  return { changes, baselines, receipts, separateExisting: [...new Map(separateExisting.map((task) => [task.id, task])).values()] };
}

export function journeyPlanSourceBaselines(
  records: Item[],
  intent: JourneyWorkIntent,
  taskBaselines: Item<"task">[] = [],
) {
  const sources = new Map<string, Item>(taskBaselines.map((item) => [item.id, item]));
  for (const work of intent.activeWork ?? []) {
    if (work.kind === "revision") {
      const topic = itemsOf(records, "topic").find(({ id }) => id === work.topicId);
      if (!topic) throw Error("Revision topic is unavailable.");
      sources.set(topic.id, topic);
    } else {
      const lesson = itemsOf(records, "lesson").find(({ id }) => id === work.lessonId);
      if (!lesson) throw Error("Recovery lesson is unavailable.");
      sources.set(lesson.id, lesson);
      if (lesson.occurrence) {
        const occurrence = itemsOf(records, "occurrence").find(({ id }) => id === lesson.occurrence);
        if (!occurrence) throw Error("Linked lesson occurrence is unavailable.");
        sources.set(occurrence.id, occurrence);
      }
    }
  }
  return [...sources.values()];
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
  if (new Set(intent.selectedTopicIds).size !== intent.selectedTopicIds.length)
    throw Error("Duplicate Journey topic selection.");
  const baselineById = new Map(baselines.map((item) => [item.id, item]));
  const next = new Map(current.map((item) => [item.id, item]));
  for (const item of changes) next.set(item.id, item);
  const records = [...next.values()];
  const selected = new Set(intent.selectedTopicIds);
  const activeWorks = intent.activeWork ?? [];
  const sourceIds = new Set<string>();
  for (const work of activeWorks) {
    if (work.kind === "revision") sourceIds.add(work.topicId);
    else {
      sourceIds.add(work.lessonId);
      const lesson = itemsOf(current, "lesson").find(({ id }) => id === work.lessonId);
      if (lesson?.occurrence) sourceIds.add(lesson.occurrence);
    }
  }
  for (const baseline of baselines) {
    const taskEdit = changes.some((item) => item.kind === "task" && item.id === baseline.id);
    if (!taskEdit && !sourceIds.has(baseline.id))
      throw Error("Journey baselines contain an unrelated record.");
  }
  const topics = itemsOf(records, "topic");
  const tasks = itemsOf(records, "task");
  const dueDate = (date: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today)
      throw Error("Choose today or a future date for Journey work.");
  };
  for (const topicId of selected) {
    const topic = topics.find(({ id }) => id === topicId);
    if (!topic || topic.track !== "al-2028" || topic.archived ||
        !itemsOf(records, "subject").some(({ id, track }) => id === topic.subject && track === topic.track))
      throw Error("Selected Journey topic is unavailable.");
  }
  const genericAdded = changes.filter((item): item is Item<"task"> =>
    item.kind === "task" && !item.work && item.revisionCycle === undefined && !item.assessment && !item.retestOf && !baselineById.has(item.id));
  for (const item of changes) {
    if (item.kind === "topic") {
      if (baselineById.has(item.id) || !selected.has(item.id))
        throw Error("Journey batches may add only newly selected topics.");
      if (item.track !== "al-2028" || item.archived ||
          !itemsOf(records, "subject").some(({ id, track }) => id === item.subject && track === item.track))
        throw Error("New Journey topic is unavailable or incompatible.");
      continue;
    }
    if (item.kind !== "task") throw Error("Journey batches may change only topics and tasks.");
    const task = item;
    if (!itemsOf(records, "subject").some(({ id, track }) => id === task.subject && track === task.track))
      throw Error("Journey task subject is unavailable or incompatible.");
    const baseline = baselineById.get(task.id);
    if (baseline && baseline.kind !== "task") throw Error("Journey task baseline has changed.");
    const old = baseline?.kind === "task" ? baseline : undefined;
    if (!task.date) throw Error("Choose a date for every Journey task.");
    const sameExceptDate = (left: Item<"task">, right: Item<"task">) => {
      const leftFields = { ...left };
      const rightFields = { ...right };
      delete leftFields.date;
      delete rightFields.date;
      return equal(leftFields, rightFields);
    };
    if (old && (!equal({ ...task, date: old.date }, old) &&
        !(old.date === undefined && task.date !== undefined && sameExceptDate(task, old))))
      throw Error("Existing Journey tasks may receive a date only.");
    if (old && equal(task, old)) continue;
    if (old && !old.date && task.date) {
      if (!sameExceptDate(task, old))
        throw Error("Journey may assign a date only to an unchanged undated task.");
    }
    if (task.date) dueDate(task.date);
    if (!old && (task.startMinute !== undefined || task.slotMinutes !== undefined || task.locked !== undefined ||
        task.completed !== undefined || task.carriedFrom !== undefined || task.order !== undefined))
      throw Error("New Journey tasks may set a date only, without placement or completion fields.");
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
      if ((task.purpose ?? (old ? "Learning" : undefined)) !== "Learning")
        throw Error("Recovery tasks must remain Learning work.");
      const outstanding = recoveryRemaining(lesson, records);
      const recoveryIntent = activeWorks.find((work): work is { kind: "recovery"; lessonId: string; selectedTopicIds: string[]; date?: string } =>
        work.kind === "recovery" && work.lessonId === lesson.id);
      if (!recoveryIntent) throw Error("Recovery task is outside the authorized Journey plan.");
      if (recoveryIntent.selectedTopicIds.length === 0 ||
          recoveryIntent.selectedTopicIds.some((id) => !selected.has(id) || !outstanding.includes(id)))
        throw Error("Selected recovery scope changed; reload the Journey plan.");
      if (recoveryIntent.date && task.date !== recoveryIntent.date)
        throw Error("Recovery task date changed; refresh the Journey plan.");
      if (old) {
        if (task.topic && (!lesson.topicIds.includes(task.topic) ||
            !topics.some((topic) => topic.id === task.topic && topic.subject === lesson.subject && topic.track === lesson.track)))
          throw Error("Historical recovery task context is no longer valid.");
      } else if (task.topic && !outstanding.includes(task.topic) ||
          outstanding.length === 1 && task.topic !== outstanding[0] ||
          outstanding.length > 1 && task.topic !== undefined) {
        throw Error("Recovery task topic scope changed.");
      }
      if (tasks.some((other) => other.id !== task.id && other.work?.kind === "recovery" && other.work.id === lesson.id && !taskCompleted(other, records)))
        throw Error("Recovery work already has a task.");
      if (!old && task.date && (task.startMinute !== undefined || task.slotMinutes !== undefined || task.locked !== undefined))
        throw Error("Journey plans assign dates only.");
    } else if (task.revisionCycle !== undefined) {
      const topic = topics.find(({ id }) => id === task.topic);
      if (!topic || topic.archived || !topic.schedule || revisionCycleOf(topic) !== task.revisionCycle)
        throw Error("Revision cycle changed; reload the Journey plan.");
      if (task.purpose !== "Revising" || task.track !== topic.track || task.subject !== topic.subject ||
          topics.some(({ parent }) => parent === topic.id))
        throw Error("Revision task no longer matches its topic.");
      if (task.date && task.date <= (topic.schedule.lastReviewed ?? topic.schedule.enrolled))
        throw Error("Revision planning date must be after the last review or enrollment date.");
      const revisionIntent = activeWorks.find((work): work is { kind: "revision"; topicId: string; revisionCycle: number; date?: string } =>
        work.kind === "revision" && work.topicId === topic.id && work.revisionCycle === task.revisionCycle);
      if (!revisionIntent) throw Error("Revision task is outside the authorized Journey plan.");
      if (revisionIntent.date && task.date !== revisionIntent.date)
        throw Error("Revision task date changed; refresh the Journey plan.");
      if (tasks.some((other) => other.id !== task.id && other.topic === topic.id && other.revisionCycle === task.revisionCycle && !taskCompleted(other, records)))
        throw Error("This revision cycle already has a task.");
      if (!old && (task.startMinute !== undefined || task.slotMinutes !== undefined || task.locked !== undefined))
        throw Error("Journey plans assign dates only.");
    } else if (task.work) {
      throw Error("Unsupported Journey work type.");
    } else if (task.topic) {
      const topic = topics.find(({ id }) => id === task.topic);
      if (!topic || topic.archived || topic.track !== task.track || topic.subject !== task.subject ||
          requiresLeaf(task) && topics.some(({ parent }) => parent === topic.id))
        throw Error("Generic task topic is unavailable or incompatible.");
      const purpose = task.purpose ?? "Learning";
      if (purpose !== "Learning" && purpose !== "Practicing")
        throw Error("Generic Journey tasks must remain Learning or Practicing work.");
      if (!selected.has(topic.id)) throw Error("Generic task topic is outside the selected Journey scope.");
      const explicitlyIndependent = intent.independentPurposes?.includes(purpose) ||
        (purpose === "Learning" && intent.independentGeneric);
      if (!explicitlyIndependent && intent.activeWork?.length)
        throw Error("Independent work cannot replace active canonical work.");
      if (!old && !explicitlyIndependent)
        throw Error("New generic learning requires an explicit independent action.");
      const equivalent = tasks.some((other) => other.id !== task.id && other.topic === task.topic &&
        other.revisionCycle === undefined && !other.work && !other.assessment && !other.retestOf && !other.completed &&
        (other.purpose ?? "Learning") === purpose);
      if (equivalent) throw Error(`This topic already has a ${purpose.toLowerCase()} task.`);
    }
  }
  const workKeys = new Set<string>();
  for (const work of activeWorks) {
    if (work.kind === "revision") {
      const topic = topics.find(({ id }) => id === work.topicId);
      if (!topic || topic.archived || !topic.schedule || revisionCycleOf(topic) !== work.revisionCycle)
        throw Error("Revision cycle changed; reload the Journey plan.");
      if (work.date) {
        dueDate(work.date);
        if (work.date <= (topic.schedule.lastReviewed ?? topic.schedule.enrolled))
          throw Error("Choose a revision date after the last review or enrollment date.");
      }
      if (!selected.has(topic.id) || !tasks.some((task) => task.topic === topic.id && task.revisionCycle === work.revisionCycle))
        throw Error("The selected revision task is missing from this batch.");
      if (tasks.filter((task) => task.topic === topic.id && task.revisionCycle === work.revisionCycle && !taskCompleted(task, records)).length > 1)
        throw Error("This revision cycle already has duplicate active tasks.");
      const key = `revision:${topic.id}:${work.revisionCycle}`;
      if (workKeys.has(key)) throw Error("Duplicate canonical Journey work.");
      workKeys.add(key);
      const source = baselineById.get(topic.id);
      if (!source || source.kind !== "topic" || !equal(source, current.find(({ id }) => id === topic.id)))
        throw Error("Revision topic changed; reload the Journey plan.");
    } else {
      const lesson = itemsOf(records, "lesson").find(({ id }) => id === work.lessonId);
      const remaining = lesson ? recoveryRemaining(lesson, records) : [];
      if (work.date) dueDate(work.date);
      if (!lesson || !remaining.length || !work.selectedTopicIds.length ||
          work.selectedTopicIds.some((id) => !selected.has(id) || !remaining.includes(id)))
        throw Error("Selected missed lesson changed; reload the Journey plan.");
      if (!tasks.some((task) => task.work?.kind === "recovery" && task.work.id === lesson.id))
        throw Error("The selected recovery task is missing from this batch.");
      if (tasks.filter((task) => task.work?.kind === "recovery" && task.work.id === lesson.id && !taskCompleted(task, records)).length > 1)
        throw Error("This missed lesson already has duplicate active recovery tasks.");
      const key = `recovery:${lesson.id}`;
      if (workKeys.has(key)) throw Error("Duplicate canonical Journey work.");
      workKeys.add(key);
      const source = baselineById.get(lesson.id);
      if (!source || source.kind !== "lesson" || !equal(source, current.find(({ id }) => id === lesson.id)))
        throw Error("Missed lesson changed; reload the Journey plan.");
      if (lesson.occurrence) {
        const linked = baselineById.get(lesson.occurrence);
        if (!linked || linked.kind !== "occurrence" || !equal(linked, current.find(({ id }) => id === lesson.occurrence)))
          throw Error("Linked lesson occurrence changed; reload the Journey plan.");
      }
    }
  }
  for (const task of genericAdded) {
    const purpose = task.purpose ?? "Learning";
    if (!task.topic || !selected.has(task.topic) || purpose !== "Learning" && purpose !== "Practicing" ||
        !(intent.independentPurposes?.includes(purpose) || purpose === "Learning" && intent.independentGeneric))
      throw Error("Generic Journey tasks require an explicit independent topic selection.");
  }
}
