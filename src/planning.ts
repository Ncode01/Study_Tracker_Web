import { dayKey, colomboTime, secondsForDay } from "./calculations";
import {
  itemsOf,
  itemSchema,
  validateGraph,
  type DayType,
  type Item,
  type PersonalRoutine,
} from "./domain";
import {
  dueRevisions,
  gapLabels,
  reviewEstimate,
  defaultPreferences,
  type recommendations,
} from "./al";
type Task = Item<"task">;
type Slot = { start: number; end: number };
export const DEFAULT_PERSONAL_ROUTINE: PersonalRoutine = {
  schoolWeekdays: [1, 2, 3, 4, 5],
  wakeMinute: 300,
  leaveMinute: 360,
  returnMinute: 900,
  schoolStudyStartMinute: 960,
  schoolStudyEndMinute: 1320,
  bedtimeMinute: 1320,
};
export const dayTypeLabels: Record<DayType, string> = {
  school: "School day",
  absent: "Absent from school",
  holiday: "Holiday",
  free: "Free day",
  rest: "Rest day",
  custom: "Custom day",
};
export const routineDayType = (
  date: string,
  routine: PersonalRoutine,
  overrides: Record<string, DayType> = {},
): DayType => {
  const override = overrides[date];
  if (override) return override;
  const weekday = new Date(date + "T00:00:00Z").getUTCDay() || 7;
  return routine.schoolWeekdays.includes(weekday) ? "school" : "free";
};
export type RoutineAvailability = {
  dayType: DayType;
  historical: boolean;
  window?: Slot;
  potentialMinutes?: number;
  freeMinutes?: number;
  budgetSuggestion?: number;
  requiresConfirmation: boolean;
};
export function routineAvailability(
  items: Item[],
  date: string,
  today = dayKey(),
  selectedDayType?: DayType,
): RoutineAvailability {
  const preferences = itemsOf(items, "preferences")[0];
  const routine = preferences?.personalRoutine ?? DEFAULT_PERSONAL_ROUTINE;
  const dayType =
    selectedDayType ??
    routineDayType(date, routine, preferences?.dayOverrides);
  if (date < today)
    return { dayType, historical: true, requiresConfirmation: false };
  if (dayType === "custom")
    return { dayType, historical: false, requiresConfirmation: true };
  if (dayType === "rest") {
    const window =
      preferences?.personalRoutine?.nonSchoolStudyStartMinute !== undefined &&
      preferences.personalRoutine.nonSchoolStudyEndMinute !== undefined
        ? {
            start: preferences.personalRoutine.nonSchoolStudyStartMinute,
            end: preferences.personalRoutine.nonSchoolStudyEndMinute,
          }
        : undefined;
    if (!window)
      return {
        dayType,
        historical: false,
        budgetSuggestion: 0,
        requiresConfirmation: true,
      };
    const busy = agendaForDay(items, date)
      .filter((row) => !row.study && row.slot)
      .map((row) => row.slot!);
    return {
      dayType,
      historical: false,
      window,
      potentialMinutes: window.end - window.start,
      freeMinutes: sum(availableSlots(window, busy)),
      budgetSuggestion: 0,
      requiresConfirmation: false,
    };
  }
  const window =
    dayType === "school"
      ? {
          start: routine.schoolStudyStartMinute,
          end: routine.schoolStudyEndMinute,
        }
      : preferences?.personalRoutine?.nonSchoolStudyStartMinute !== undefined &&
          preferences.personalRoutine.nonSchoolStudyEndMinute !== undefined
        ? {
            start: preferences.personalRoutine.nonSchoolStudyStartMinute,
            end: preferences.personalRoutine.nonSchoolStudyEndMinute,
          }
        : undefined;
  if (!window)
    return { dayType, historical: false, requiresConfirmation: true };
  const busy = agendaForDay(items, date)
    .filter((row) => !row.study && row.slot)
    .map((row) => row.slot!);
  return {
    dayType,
    historical: false,
    window,
    potentialMinutes: window.end - window.start,
    freeMinutes: sum(availableSlots(window, busy)),
    requiresConfirmation: false,
  };
}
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
      .filter((session) => sessionMatchesTask(task, session))
      .map((s) => [s.id, s.seconds]),
  );
  return Math.max(
    0,
    Math.ceil(
      task.minutes - [...linked.values()].reduce((a, b) => a + b, 0) / 60,
    ),
  );
}
export function sessionMatchesTask(
  task: Task,
  session: Item<"session">,
): boolean {
  const hasTaskLink = session.planId === task.id || session.task === task.id;
  const linksAgree =
    (session.planId === undefined || session.planId === task.id) &&
    (session.task === undefined || session.task === task.id);
  if (!hasTaskLink || !linksAgree || session.track !== task.track) return false;

  // A legacy task that omitted context may still use its stable link. When a
  // task recorded an expectation, missing session context is unknown and earns
  // no credit; contradictory known context never earns credit.
  return (
    (task.subject === undefined || session.subject === task.subject) &&
    (task.topic === undefined || session.topic === task.topic) &&
    (task.purpose === undefined || session.purpose === task.purpose)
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
};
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
  const protectedMinutes =
    1440 -
    Math.min(start, 1440) -
    sum(availableSlots({ start, end: 1440 }, study));
  let budget = Math.max(0, day.focusBudgetMinutes - actual - protectedMinutes);
  const free = availableSlots(
    { start: Math.max(day.startMinute, start), end: day.endMinute },
    fixed,
  );
  const capacity = sum(free);
  if (capacity < budget)
    warnings.push("Free time is shorter than your remaining focus budget.");
  const initiallyNoRemainingBudget = budget <= 0;
  const priority = { High: 0, Normal: 1, Low: 2 };
  tasks.sort(
    (a, b) =>
      priority[a.priority] - priority[b.priority] ||
      (a.order ?? Infinity) - (b.order ?? Infinity) ||
      a.id.localeCompare(b.id),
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
  const suggested = budget > 0
    ? suggestions.sort(
        (a, b) =>
          a.tier - b.tier ||
          a.examDays - b.examDays ||
          Number(b.topic.subject === day.prioritySubject) -
            Number(a.topic.subject === day.prioritySubject),
      )
    : [];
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
  const rows: {
    task: Task;
    reason?: string;
    before?: number;
    partial: boolean;
  }[] = [];
  const unscheduled: string[] = [];
  let lastEnd = -Infinity;
  for (const task of tasks) {
    const reason = reasons.get(task.id);
    const noRemainingBudget = initiallyNoRemainingBudget;
    const estimate = remainingTaskMinutes(task, sessions);
    const review = task.purpose === "Revising";
    const min = review ? estimate : Math.min(5, estimate ?? 0);
    const limit = Math.min(estimate ?? 0, day.blockMinutes, budget);
    const gap = free.find(
      (s) =>
        min &&
        Math.min(
          s.end - Math.max(s.start, lastEnd + day.breakMinutes),
          limit,
        ) >= min,
    );
    const beyond = reason && review && (estimate ?? 0) > reviews;
    if (!estimate || !gap || beyond) {
      unscheduled.push(
        task.title +
          " · " +
          (estimate === undefined
            ? "Set an estimate"
            : !estimate
              ? "Estimate reached — review task"
              : beyond
                ? "Review budget reached"
              : noRemainingBudget && task.startMinute !== undefined
                ? "No remaining budget; existing scheduled time kept"
                : noRemainingBudget
                  ? "No remaining independent-study budget"
                  : "No room"),
      );
      if (
        task.startMinute !== undefined &&
        day.focusBudgetMinutes > 0 &&
        !noRemainingBudget
      )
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
    const slotMinutes = Math.min(gap.end - startMinute, limit);
    lastEnd = startMinute + slotMinutes;
    budget -= slotMinutes;
    if (reason && review) reviews -= slotMinutes;
    if (task.startMinute !== startMinute || task.slotMinutes !== slotMinutes)
      rows.push({
        task: { ...task, startMinute, slotMinutes },
        reason,
        before: task.startMinute,
        partial: slotMinutes < estimate,
      });
  }
  return {
    rows,
    warnings,
    unscheduled,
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
        ["plannerDay", "task", "block"].includes(i.kind)) ||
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
