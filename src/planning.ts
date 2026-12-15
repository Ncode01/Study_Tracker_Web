import { dayKey, colomboTime, secondsForDay } from "./calculations";
import { itemsOf, itemSchema, validateGraph, type Item } from "./domain";
import {
  dueRevisions,
  gapLabels,
  reviewEstimate,
  defaultPreferences,
  type recommendations,
} from "./al";
type Task = Item<"task">;
type Slot = { start: number; end: number };
export const overlaps = (a: Slot, b: Slot) =>
  a.start < b.end && b.start < a.end;
export const minuteOfDayColombo = (now: Date) =>
  Math.floor((now.getTime() - Date.parse(colomboTime(dayKey(now)))) / 60000);
export const minute = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export const dayAvailability = (items: Item[], date: string) =>
  itemsOf(items, "plannerDay").find((d) => d.date === date);
export const isStudy = (item: Task | Item<"block">) =>
  item.kind === "task" || !item.category || item.category === "study";

/** Normalize legacy block-linked tasks once before shared Planner/Today projections. */
export function normalizeLinkedPlanRecords(records: Item[]): Item[] {
  const tasks = new Map(itemsOf(records, "task").map((task) => [task.id, task]));
  const linkedBlocks = itemsOf(records, "block")
    .filter((block) => block.task && tasks.has(block.task) && !tasks.get(block.task)?.completed)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const blockByTask = new Map<string, (typeof linkedBlocks)[number]>();
  for (const block of linkedBlocks) if (block.task && !blockByTask.has(block.task)) blockByTask.set(block.task, block);
  const linkedBlockIds = new Set(linkedBlocks.map((block) => block.id));
  return records.flatMap((record): Item[] => {
    if (record.kind === "block" && linkedBlockIds.has(record.id)) return [];
    if (record.kind !== "task") return [record];
    const block = blockByTask.get(record.id);
    if (!block) return [record];
    const [hours, minutes] = block.time.split(":").map(Number);
    return [{ ...record, date: block.date, startMinute: hours * 60 + minutes, slotMinutes: block.minutes }];
  });
}
export function agendaForDay(items: Item[], date: string) {
  const linked = new Set(itemsOf(items, "block").map((b) => b.task));
  return items
    .filter(
      (x): x is Task | Item<"block"> =>
        (x.kind === "block" || (x.kind === "task" && !linked.has(x.id))) &&
        x.date === date,
    )
    .map((item) => {
      const start = item.kind === "task" ? item.startMinute : minute(item.time);
      const duration = item.kind === "task" ? item.slotMinutes : item.minutes;
      const slot =
        start === undefined ? undefined : { start, end: start + duration! };
      return { item, slot, study: isStudy(item) };
    })
    .sort(
      (a, b) =>
        (a.slot?.start ?? Infinity) - (b.slot?.start ?? Infinity) ||
        ("order" in a.item ? (a.item.order ?? 0) : 0) -
          ("order" in b.item ? (b.item.order ?? 0) : 0) ||
        a.item.id.localeCompare(b.item.id),
    );
}
export function availableSlots(window: Slot, busy: Slot[]) {
  let cursor = window.start;
  const free: Slot[] = [];
  for (const { start, end } of [...busy].sort((a, b) => a.start - b.start)) {
    if (start >= window.end || cursor >= window.end) break;
    if (start > cursor) free.push({ start: cursor, end: start });
    cursor = Math.max(cursor, end);
  }
  if (cursor < window.end) free.push({ start: cursor, end: window.end });
  return free;
}
export function remainingTaskMinutes(task: Task, sessions: Item<"session">[]) {
  if (!task.minutes) return undefined;
  const linked = new Map(
    sessions
      .filter((s) => s.planId === task.id || s.task === task.id)
      .map((s) => [s.id, s.seconds]),
  );
  return Math.max(
    0,
    Math.ceil(
      task.minutes - [...linked.values()].reduce((a, b) => a + b, 0) / 60,
    ),
  );
}
export function checkCollision(items: Item[], item: Task | Item<"block">) {
  if (!item.date) return;
  const rows = agendaForDay(
    [...items.filter((i) => i.id !== item.id), item],
    item.date,
  );
  const slot = rows.find((r) => r.item.id === item.id)?.slot;
  const other =
    slot &&
    rows.find((r) => r.item.id !== item.id && r.slot && overlaps(slot, r.slot));
  if (other)
    throw Error("Overlaps " + other.item.title + ". Choose a different time.");
}
type Options = {
  items: Item[];
  date: string;
  now: Date;
  ranked?: ReturnType<typeof recommendations>;
  excluded?: string[];
  activeId?: string;
  activeSessionRunning?: boolean;
};
export type ReplanChange = {
  task: Task;
  reason?: string;
  before?: number;
  partial: boolean;
};
export type ReplanUnallocated = { task: Task; reason: string };
export type ReplanExplanation = { code: string; message: string; recordIds: string[] };
const sum = (slots: Slot[]) => slots.reduce((n, s) => n + s.end - s.start, 0);
function earliest(date: string, now: Date) {
  if (date < dayKey(now)) throw Error("Choose today or a future day.");
  return Math.max(
    0,
    Math.ceil((now.getTime() - Date.parse(colomboTime(date))) / 300000) * 5,
  );
}
export function proposeReplan({
  date,
  now,
  items,
  ranked = [],
  excluded = [],
  activeId,
  activeSessionRunning = false,
}: Options) {
  const day = dayAvailability(items, date);
  if (!day) throw Error("Confirm your availability first.");
  const prefs = itemsOf(items, "preferences")[0] ?? defaultPreferences(items);
  const start = earliest(date, now);
  const sessions = itemsOf(items, "session");
  const actual = Math.ceil(secondsForDay(sessions, date) / 60);
  const agenda = agendaForDay(items, date);
  const fixed: Slot[] = [],
    study: Slot[] = [],
    warnings: string[] = [];
  const tasks: Task[] = [];
  let reviews =
    prefs.reviewBudgetMinutes -
    Math.ceil(
      secondsForDay(
        sessions.filter((s) => s.purpose === "Revising"),
        date,
      ) / 60,
    );
  const seen = new Set<string>();
  for (const { item, slot, study: focus } of agenda) {
    const task =
      item.kind === "task"
        ? item
        : itemsOf(items, "task").find((t) => t.id === item.task);
    const topic = item.topic ?? task?.topic;
    if (topic) seen.add(topic + "/" + (task?.purpose ?? "Learning"));
    if (task?.purpose === "Revising" && !task.completed)
      reviews -= slot
        ? slot.end - slot.start
        : (remainingTaskMinutes(task, sessions) ?? 0);
    if (
      item.kind === "task" &&
      !item.locked &&
      !item.completed &&
      item.id !== activeId
    ) {
      tasks.push(item);
      continue;
    }
    if (slot) {
      if (fixed.some((s) => overlaps(s, slot)) || slot.end > 1440)
        warnings.push("Check fixed time for " + item.title);
      fixed.push(slot);
      if (focus && !task?.completed) study.push(slot);
    }
  }
  if (reviews < 0) warnings.push("Planned reviews exceed the revision budget.");
  const protectedMinutes = sum(study);
  let budget = Math.max(0, day.focusBudgetMinutes - actual - protectedMinutes);
  const free = availableSlots(
    { start: Math.max(day.startMinute, start), end: day.endMinute },
    fixed,
  );
  const capacity = sum(free);
  if (capacity < budget)
    warnings.push("Free time is shorter than your remaining focus budget.");
  const priority = { High: 0, Normal: 1, Low: 2 };
  tasks.sort(
    (a, b) => (a.order !== undefined || b.order !== undefined)
      ? (a.order ?? Infinity) - (b.order ?? Infinity) || priority[a.priority] - priority[b.priority] || a.id.localeCompare(b.id)
      : priority[a.priority] - priority[b.priority] || a.id.localeCompare(b.id),
  );
  const reasons = new Map<string, string>();
  const suggestions = [...ranked];
  if (ranked.length)
    for (const topic of dueRevisions(itemsOf(items, "topic"), date)) {
      if (
        !suggestions.some(
          (s) => s.topic.id === topic.id && s.purpose === "Revising",
        )
      )
        suggestions.push({
          topic,
          purpose: "Revising",
          tier: 4,
          reason: "review-due",
          reasons: ["review-due"],
          exam: undefined,
          examDays: Infinity,
          order: topic.order,
          learning: 0,
        });
    }
  const suggested = suggestions.sort(
    (a, b) =>
      a.tier - b.tier ||
      a.examDays - b.examDays ||
      Number(b.topic.subject === day.prioritySubject) -
        Number(a.topic.subject === day.prioritySubject),
  );
  for (const { topic, purpose, reason } of suggested) {
    const key = topic.id + "/" + purpose;
    if (
      seen.has(key) ||
      excluded.includes(key) ||
      topic.archived ||
      !items.some((i) => i.kind === "topic" && i.id === topic.id) ||
      !items.some((i) => i.kind === "subject" && i.id === topic.subject) ||
      items.some((i) => i.kind === "topic" && i.parent === topic.id)
    )
      continue;
    if (
      purpose === "Revising" &&
      (!topic.schedule ||
        topic.schedule.lastReviewed === date ||
        topic.schedule.enrolled === date)
    )
      continue;
    seen.add(key);
    reasons.set(key, gapLabels[reason]);
    tasks.push({
      kind: "task",
      id: key,
      created: now.toISOString(),
      track: "al-2028",
      subject: topic.subject,
      topic: topic.id,
      purpose,
      title: topic.title,
      priority: "Normal",
      date,
      minutes:
        purpose === "Revising"
          ? reviewEstimate(topic, prefs)
          : Math.min(topic.minutes ?? day.blockMinutes, day.blockMinutes),
    });
  }
  const rows: ReplanChange[] = [];
  const unscheduled: string[] = [];
  const unallocatedActivities: ReplanUnallocated[] = [];
  let lastEnd = -Infinity;
  for (const task of tasks) {
    const reason = reasons.get(task.id);
    const estimate = remainingTaskMinutes(task, sessions);
    const committedMinutes = task.startMinute !== undefined && task.slotMinutes !== undefined ? task.slotMinutes : 0;
    const workMinutes = estimate ?? (committedMinutes > 0 ? committedMinutes : undefined);
    const review = task.purpose === "Revising";
    const min = committedMinutes > 0 ? committedMinutes : review ? workMinutes : Math.min(5, workMinutes ?? 0);
    const limit = committedMinutes > 0 ? committedMinutes : Math.min(workMinutes ?? 0, day.blockMinutes, budget);
    const gap = free.find(
      (s) =>
        min &&
        Math.min(
          s.end - Math.max(s.start, lastEnd + day.breakMinutes),
          limit,
        ) >= min,
    );
    const beyond = reason && review && (estimate ?? 0) > reviews;
    if (activeSessionRunning && date === dayKey(now) && task.id !== activeId) {
      const reasonText = "An active session is in progress; leave this activity unchanged and replan after it ends.";
      unscheduled.push(task.title + " · " + reasonText);
      unallocatedActivities.push({ task, reason: reasonText });
      continue;
    }
    if (!workMinutes || !gap || beyond) {
      const reasonText = workMinutes === undefined
        ? "Set an estimate"
        : !workMinutes
          ? "Estimate reached — review task"
          : beyond
            ? "Review budget reached"
            : "No room";
      unscheduled.push(task.title + " · " + reasonText);
      unallocatedActivities.push({ task, reason: reasonText });
      if (task.startMinute !== undefined && task.slotMinutes !== undefined && day.focusBudgetMinutes > 0 && committedMinutes === 0)
        rows.push({
          task: {
            ...task,
            startMinute: undefined,
            slotMinutes: undefined,
            locked: undefined,
          },
          before: task.startMinute,
          partial: false,
        });
      continue;
    }
    const startMinute = Math.max(gap.start, lastEnd + day.breakMinutes);
    const slotMinutes = committedMinutes > 0 ? committedMinutes : Math.min(gap.end - startMinute, limit);
    if (startMinute + slotMinutes > gap.end) {
      unallocatedActivities.push({ task, reason: "The existing scheduled duration does not fit; the saved activity was preserved." });
      continue;
    }
    lastEnd = startMinute + slotMinutes;
    budget -= slotMinutes;
    if (reason && review) reviews -= slotMinutes;
    if (task.startMinute !== startMinute || task.slotMinutes !== slotMinutes)
      rows.push({
        task: { ...task, startMinute, slotMinutes },
        reason,
        before: task.startMinute,
        partial: slotMinutes < (workMinutes ?? 0),
      });
  }
  const explanations: ReplanExplanation[] = rows.map((row) => {
    const unallocated = unallocatedActivities.find((activity) => activity.task.id === row.task.id);
    return {
      code: unallocated ? "unallocated" : row.reason ? "priority-replan" : "fit-replan",
      message: unallocated?.reason ?? row.reason ?? (row.partial ? "Partially allocated to fit available time." : "Moved to fit the remaining day."),
      recordIds: [row.task.id],
    };
  });
  if (budget < 0) warnings.push("Existing scheduled study is preserved even though it exceeds the remaining focus budget.");
  const warningDetails = warnings.map((message) => ({ code: message.startsWith("Existing scheduled") ? "over-budget-scheduled" : "schedule-warning", message }));
  return {
    rows,
    changes: rows.map((row) => row.task),
    warnings,
    warningDetails,
    unscheduled,
    unallocatedActivities,
    explanations,
    actual,
    capacity,
    budget,
    protectedMinutes,
  };
}
export function planBaselines(
  items: Item[],
  date: string,
  changes: Task[] = [],
) {
  const linked = new Set(
    itemsOf(items, "task")
      .filter((t) => t.date === date)
      .map((t) => t.id),
  );
  const topics = new Set(changes.map((c) => c.topic));
  return items.filter(
    (i) =>
      ("date" in i &&
        i.date === date &&
        ["plannerDay", "task", "block", "event"].includes(i.kind)) ||
      i.kind === "preferences" ||
      (i.kind === "topic" && topics.has(i.id)) ||
      (i.kind === "session" &&
        (secondsForDay([i], date) > 0 ||
          linked.has(i.planId ?? "") ||
          linked.has(i.task ?? ""))),
  );
}
export function validatePlanChanges(
  items: Item[],
  changes: Task[],
  baselines: Item[],
  now: Date,
) {
  const day = itemsOf(baselines, "plannerDay")[0];
  if (
    !day ||
    !changes.length ||
    changes.length > 100 ||
    new Set(changes.map((t) => t.id)).size !== changes.length
  )
    throw Error("Choose between 1 and 100 changes.");
  const start = earliest(day.date, now);
  const ids = new Set(changes.map((t) => t.id));
  const merged = [...items.filter((i) => !ids.has(i.id)), ...changes];
  const snapshot = (records: Item[]) =>
    JSON.stringify([...records].sort((a, b) => a.id.localeCompare(b.id)));
  if (snapshot(planBaselines(items, day.date, changes)) !== snapshot(baselines))
    throw Error("Your day changed. Preview again.");
  for (const task of changes) {
    itemSchema.parse(task);
    const old = items.find((i) => i.id === task.id);
    if (old && !baselines.some((t) => t.id === task.id))
      throw Error("Task changed. Preview again.");
    if (
      task.date !== day.date ||
      task.track !== "al-2028" ||
      task.completed ||
      task.locked ||
      (old &&
        (old.kind !== "task" ||
          old.locked ||
          old.completed ||
          JSON.stringify(
            itemSchema.parse({
              ...old,
              startMinute: task.startMinute,
              slotMinutes: task.slotMinutes,
              locked: task.locked,
            }),
          ) !== JSON.stringify(itemSchema.parse(task))))
    )
      throw Error("Task changed. Preview again.");
    if (
      task.startMinute !== undefined &&
      (task.startMinute < Math.max(start, day.startMinute) ||
        task.startMinute + task.slotMinutes! > day.endMinute)
    )
      throw Error("Time has moved on. Preview again.");
    checkCollision(merged, task);
  }
  validateGraph(merged, changes, items);
}
