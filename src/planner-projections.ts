import { itemsOf, type Item } from "./domain";
import type {
  DayProjection, FlexibleProjection, ProjectDayInput, ProjectWeekInput,
  SchedulingExplanation, WeekProjection,
} from "./rhythm-contracts";
import { allocateStudyIntervals, fixedIntervalsForDay, isQualifyingStudyActivity, remainingMinutes, subtractIntervals, totalMinutes } from "./scheduling";
import { normalizeLinkedPlanRecords } from "./planning";
import { schedulingPriority } from "./scheduling-priorities";
import { colomboTime, dayKey, secondsForDay } from "./calculations";

export type TimedFlexibleProjection = FlexibleProjection & {
  startMinute: number;
  endMinute: number;
};
export type ProjectedDay = Omit<DayProjection, "flexibleProjections"> & {
  flexibleProjections: TimedFlexibleProjection[];
};
export type ProjectedWeek = Omit<WeekProjection, "days"> & { days: ProjectedDay[] };

/** Projects recorded work into the recorded availability without mutating records. */
export function projectDay(input: ProjectDayInput): ProjectedDay {
  const { date, availability } = input;
  const records = normalizeLinkedPlanRecords(input.records);
  const sessions = itemsOf(records, "session");
  const plannerDay = itemsOf(records, "plannerDay").find((day) => day.date === date);
  const currentDay = input.now ? dayKey(input.now) : undefined;
  const elapsedDay = currentDay !== undefined && date < currentDay;
  const currentDate = currentDay === date;
  const minuteNow = currentDate ? Math.max(0, Math.min(1440, Math.floor((input.now!.getTime() - Date.parse(colomboTime(date))) / 60000))) : 0;
  const originalAvailable = availability.available;
  const available = currentDate ? availability.available.map((slot) => ({ ...slot, startMinute: Math.max(slot.startMinute, minuteNow) })).filter((slot) => slot.endMinute > slot.startMinute) : availability.available;
  const qualifyingSessions = sessions.filter((session) => isQualifyingStudyActivity(session.activityType));
  const actualStudyMinutes = Math.ceil(secondsForDay(qualifyingSessions, date) / 60);
  const activeSessionAlreadySaved = !!input.activeSessionId && sessions.some((session) => session.id === input.activeSessionId);
  const focusBudget = plannerDay?.focusBudgetMinutes ?? totalMinutes(available);
  const recordedFixed = fixedIntervalsForDay(records, date);
  const fixedById = new Map<string, (typeof recordedFixed)[number]>();
  for (const interval of [...recordedFixed, ...availability.fixedIntervals.map((interval, index) => ({
    ...interval, id: `availability-${index}`, kind: "event" as const, title: "Protected availability",
  }))]) fixedById.set(interval.id, interval);
  const fixedIntervals = [...fixedById.values()].sort((a, b) => a.startMinute - b.startMinute || a.id.localeCompare(b.id));
  const tasks = itemsOf(records, "task").filter((task) => task.date === date && !task.completed);
  const activeIds = new Set(input.activeTaskIds ?? []);
  const fixedTasks = tasks.filter((task) => task.startMinute !== undefined && task.slotMinutes !== undefined);
  const scheduledActivities = fixedTasks.map((task) => ({
    task,
    startMinute: task.startMinute!,
    endMinute: task.startMinute! + task.slotMinutes!,
    fixed: !!task.locked || activeIds.has(task.id),
  })).sort((a, b) => a.startMinute - b.startMinute || a.task.id.localeCompare(b.task.id));
  const scheduledStudyMinutes = scheduledActivities.filter(({ task }) => isQualifyingStudyActivity(task.activityType)).reduce((sum, row) => sum + row.endMinute - row.startMinute, 0);
  const activeCoveredByScheduled = currentDate && scheduledActivities.some(({ task }) => activeIds.has(task.id) && isQualifyingStudyActivity(task.activityType));
  let activeStudyMinutes = currentDate && !activeSessionAlreadySaved && !(input.activeSessionStartMinute === undefined && activeCoveredByScheduled) ? Math.max(0, Math.floor(input.activeStudyMinutes ?? 0)) : 0;
  if (activeStudyMinutes > 0 && input.activeSessionStartMinute !== undefined) {
    const activeStart = Math.max(0, input.activeSessionStartMinute);
    const activeEnd = Math.min(minuteNow, activeStart + activeStudyMinutes);
    const overlappingReservedMinutes = scheduledActivities.filter(({ task }) => isQualifyingStudyActivity(task.activityType)).reduce((sum, row) => sum + Math.max(0, Math.min(activeEnd, row.endMinute) - Math.max(activeStart, row.startMinute)), 0);
    activeStudyMinutes = Math.max(0, activeStudyMinutes - overlappingReservedMinutes);
  }
  const remainingBudget = Math.max(0, focusBudget - actualStudyMinutes - activeStudyMinutes);
  const busy = [...fixedIntervals, ...scheduledActivities].map(({ startMinute, endMinute }) => ({ startMinute, endMinute }));
  const freeIntervals = subtractIntervals(available, busy).map((interval) => ({ ...interval, date }));
  const candidates = tasks.filter((task) => task.startMinute === undefined && !task.locked && !activeIds.has(task.id)).map((task) => {
    const minutes = remainingMinutes(task, sessions);
    return { task, minutes, priority: schedulingPriority(task, date, records) };
  }).sort((a, b) => a.task.order !== undefined || b.task.order !== undefined
    ? (a.task.order ?? Infinity) - (b.task.order ?? Infinity) || a.priority.score - b.priority.score || a.task.id.localeCompare(b.task.id)
    : a.priority.score - b.priority.score || a.task.id.localeCompare(b.task.id));
  const flex: TimedFlexibleProjection[] = [];
  const unallocated: { task: Item<"task">; reason: string }[] = [];
  for (const task of tasks) {
    if (task.startMinute !== undefined) continue;
    if (activeIds.has(task.id)) unallocated.push({ task, reason: "Activity is active and protected from flexible projection." });
    else if (task.locked) unallocated.push({ task, reason: "Locked activity has no scheduled interval and remains outstanding." });
  }
  const explanations: SchedulingExplanation[] = [];
  let unknown = false;
  const remainingBudgetForFlex = Math.max(0, remainingBudget - scheduledStudyMinutes);
  const activeSessionBlocksFlex = currentDate && input.activeSessionRunning;
  for (const candidate of candidates) {
    explanations.push(candidate.priority.explanation);
    if (candidate.minutes === undefined) { unknown = true; unallocated.push({ task: candidate.task, reason: "Add a time estimate before scheduling this activity." }); }
  }
  const allocatable = activeSessionBlocksFlex ? [] : candidates.flatMap(({ task, minutes, priority }) => minutes !== undefined && minutes > 0 ? [{ task, minutes, priority }] : []);
  if (activeSessionBlocksFlex) for (const candidate of candidates) if (candidate.minutes !== undefined && candidate.minutes > 0)
    unallocated.push({ task: candidate.task, reason: "An active focus session is in progress; reproject flexible work when it ends." });
  const allocation = allocateStudyIntervals({
    available: freeIntervals,
    requests: allocatable.map(({ task, minutes, priority }) => ({ id: task.id, minutes, order: task.order, priority: priority.score, maxChunkMinutes: Math.max(15, Math.min(120, getDayBlockMinutes(records, date))), splitAcrossIntervals: true })),
    budgetMinutes: remainingBudgetForFlex,
    blockMinutes: getDayBlockMinutes(records, date),
    breakMinutes: getDayBreakMinutes(records, date),
  });
  const taskById = new Map(allocatable.map(({ task }) => [task.id, task]));
  for (const placement of allocation.placements) {
    const task = taskById.get(placement.id);
    if (task) flex.push({ task, projectedMinutes: placement.minutes, startMinute: placement.startMinute, endMinute: placement.endMinute });
  }
  for (const missing of allocation.unplaced) {
    const task = taskById.get(missing.id);
    if (task) unallocated.push({ task, reason: missing.reason === "budget" ? "Daily focus budget reached; existing scheduled work is preserved." : `Only ${Math.max(0, (remainingMinutes(task, sessions) ?? 0) - missing.remainingMinutes)} minutes fit.` });
  }
  const breakIntervals = allocation.breakIntervals;
  const totalRemaining = tasks.reduce((sum, task) => sum + (remainingMinutes(task, sessions) ?? 0), 0);
  const flexibleRemaining = tasks.reduce((sum, task) => task.startMinute === undefined ? sum + (remainingMinutes(task, sessions) ?? 0) : sum, 0);
  const bySubject: Record<string, number> = {};
  for (const task of tasks) if (task.subject) bySubject[task.subject] = (bySubject[task.subject] ?? 0) + (remainingMinutes(task, sessions) ?? 0);
  const warnings = [] as DayProjection["warnings"];
  if (unknown) warnings.push({ code: "unknown-estimate", message: "Some activities need an estimate and are not treated as zero work.", recordIds: unallocated.filter((row) => row.reason.startsWith("Add a time")).map((row) => row.task.id) });
  const capacity = totalMinutes(freeIntervals);
  if (scheduledStudyMinutes + actualStudyMinutes + activeStudyMinutes > focusBudget) warnings.push({ code: "over-budget-scheduled", message: "Existing scheduled, measured, and active study exceeds the daily focus budget. Existing work is preserved." });
  if (flexibleRemaining > capacity) warnings.push({ code: "over-capacity", message: `${flexibleRemaining} minutes of unscheduled estimated work remain for ${capacity} free minutes after existing scheduled activities.` });
  if (fixedIntervals.some((interval) => interval.endMinute > 1440 || interval.startMinute < 0)) warnings.push({ code: "invalid-fixed-interval", message: "A protected interval extends outside the day." });
  const protectedRows = [...fixedIntervals, ...scheduledActivities.map(({ task, startMinute, endMinute }) => ({ id: task.id, title: task.title, startMinute, endMinute }))];
  const collisions = protectedRows.filter((row, index) => protectedRows.slice(index + 1).some((other) => row.startMinute < other.endMinute && other.startMinute < row.endMinute));
  if (collisions.length) warnings.push({ code: "existing-overlap", message: "Some recorded protected activities overlap; review the source schedule.", recordIds: [...new Set(collisions.map((row) => row.id))] });
  return {
    date, availability: { ...availability, available }, fixedIntervals, scheduledActivities, flexibleProjections: elapsedDay ? [] : flex,
    freeIntervals: subtractIntervals(freeIntervals, [...breakIntervals, ...flex.map(({ startMinute, endMinute }) => ({ startMinute, endMinute }))]).map((interval) => ({ ...interval, date })), remainingWorkload: { totalMinutes: totalRemaining, bySubject },
    unallocatedActivities: unallocated, warnings, explanations,
    initialCapacityMinutes: totalMinutes(subtractIntervals(originalAvailable, fixedIntervals)), capacityAfterScheduledMinutes: capacity,
    actualStudyMinutes, activeStudyMinutes, scheduledStudyMinutes, projectedStudyMinutes: elapsedDay ? 0 : flex.reduce((sum, row) => sum + row.projectedMinutes, 0),
    remainingFreeMinutes: totalMinutes(subtractIntervals(freeIntervals, [...breakIntervals, ...flex.map(({ startMinute, endMinute }) => ({ startMinute, endMinute }))])),
    knownRemainingMinutes: totalRemaining, unknownActivityIds: unallocated.filter((row) => row.reason.startsWith("Add a time estimate")).map((row) => row.task.id),
  };
}

/** Projects each supplied day independently; input availability is authoritative. */
export function projectWeek(input: ProjectWeekInput): ProjectedWeek {
  const days = input.availability.filter((day) => day.date >= input.startDate).sort((a, b) => a.date.localeCompare(b.date)).map((availability) => projectDay({ date: availability.date, records: input.records, availability, now: input.now, activeTaskIds: input.activeTaskIds, activeStudyMinutes: input.activeStudyMinutes, activeSessionRunning: input.activeSessionRunning, activeSessionId: input.activeSessionId, activeSessionStartMinute: input.activeSessionStartMinute }));
  const endDate = days.at(-1)?.date ?? input.startDate;
  const totalMinutes = days.reduce((sum, day) => sum + day.remainingWorkload.totalMinutes, 0);
  const bySubject: Record<string, number> = {};
  for (const day of days) for (const [subject, minutes] of Object.entries(day.remainingWorkload.bySubject)) bySubject[subject] = (bySubject[subject] ?? 0) + minutes;
  const unallocatedActivities = days.flatMap((day) => day.unallocatedActivities).filter((row, index, rows) => rows.findIndex((other) => other.task.id === row.task.id) === index);
  const warnings = days.flatMap((day) => day.warnings);
  const explanations = days.flatMap((day) => day.explanations).filter((row, index, rows) => rows.findIndex((other) => other.code === row.code && other.recordIds?.[0] === row.recordIds?.[0]) === index);
  return { startDate: input.startDate, endDate, days, remainingWorkload: { totalMinutes, bySubject }, unallocatedActivities, warnings, explanations };
}

function getDayBlockMinutes(records: Item[], date: string) {
  return itemsOf(records, "plannerDay").find((day) => day.date === date)?.blockMinutes ?? 60;
}
function getDayBreakMinutes(records: Item[], date: string) {
  return itemsOf(records, "plannerDay").find((day) => day.date === date)?.breakMinutes ?? 0;
}
