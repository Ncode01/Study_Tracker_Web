import { itemsOf, type Item } from "./domain";
import type {
  DayProjection, FlexibleProjection, ProjectDayInput, ProjectWeekInput,
  SchedulingExplanation, WeekProjection,
} from "./rhythm-contracts";
import { fixedIntervalsForDay, remainingMinutes, subtractIntervals, totalMinutes } from "./scheduling";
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
  const qualifyingSessions = sessions.filter((session) => session.activityType !== "school" && session.activityType !== "live-class");
  const actualStudyMinutes = Math.ceil(secondsForDay(qualifyingSessions, date) / 60);
  const activeStudyMinutes = currentDate ? Math.max(0, Math.floor(input.activeStudyMinutes ?? 0)) : 0;
  const focusBudget = plannerDay?.focusBudgetMinutes ?? totalMinutes(available);
  const remainingBudget = Math.max(0, focusBudget - actualStudyMinutes - activeStudyMinutes);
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
  const scheduledStudyMinutes = scheduledActivities.filter(({ task }) => task.activityType !== "school" && task.activityType !== "live-class").reduce((sum, row) => sum + row.endMinute - row.startMinute, 0);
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
  let slotIndex = 0;
  let cursor = freeIntervals[0]?.startMinute ?? 0;
  let unknown = false;
  let remainingBudgetForFlex = Math.max(0, focusBudget - actualStudyMinutes - activeStudyMinutes - scheduledStudyMinutes);
  const breakIntervals: Array<{ startMinute: number; endMinute: number }> = [];
  for (const candidate of candidates) {
    explanations.push(candidate.priority.explanation);
    if (currentDate && input.activeSessionRunning) {
      unallocated.push({ task: candidate.task, reason: "An active focus session is in progress; reproject flexible work when it ends." });
      continue;
    }
    if (candidate.minutes === undefined) {
      unknown = true;
      unallocated.push({ task: candidate.task, reason: "Add a time estimate before scheduling this activity." });
      continue;
    }
    if (candidate.minutes <= 0) continue;
    if (flex.length > 0 && getDayBreakMinutes(records, date) > 0 && slotIndex < freeIntervals.length) {
      const interval = freeIntervals[slotIndex]!;
      if (cursor + getDayBreakMinutes(records, date) < interval.endMinute) {
        breakIntervals.push({ startMinute: cursor, endMinute: cursor + getDayBreakMinutes(records, date) });
        cursor += getDayBreakMinutes(records, date);
      } else {
        slotIndex++;
        cursor = freeIntervals[slotIndex]?.startMinute ?? 0;
      }
    }
    let remaining = Math.min(candidate.minutes, remainingBudgetForFlex);
    const requestedRemaining = remaining;
    let placed = false;
    while (remaining > 0 && slotIndex < freeIntervals.length) {
      const interval = freeIntervals[slotIndex]!;
      cursor = Math.max(cursor, interval.startMinute);
      const room = interval.endMinute - cursor;
      if (room <= 0) { slotIndex++; cursor = freeIntervals[slotIndex]?.startMinute ?? 0; continue; }
      const chunkLimit = Math.min(remaining, room, Math.max(15, Math.min(120, getDayBlockMinutes(records, date))));
      const chunk = Math.max(0, chunkLimit);
      if (!chunk) break;
      flex.push({ task: candidate.task, projectedMinutes: chunk, startMinute: cursor, endMinute: cursor + chunk });
      remaining -= chunk;
      placed = true;
      cursor += chunk;
      const breakMinutes = getDayBreakMinutes(records, date);
      if (remaining > 0 && breakMinutes > 0 && cursor + breakMinutes < interval.endMinute) { breakIntervals.push({ startMinute: cursor, endMinute: cursor + breakMinutes }); cursor += breakMinutes; }
      else if (remaining > 0) { slotIndex++; cursor = freeIntervals[slotIndex]?.startMinute ?? 0; }
    }
    const allocated = requestedRemaining - remaining;
    remainingBudgetForFlex = Math.max(0, remainingBudgetForFlex - allocated);
    if (remaining > 0 || allocated < candidate.minutes) unallocated.push({ task: candidate.task, reason: remainingBudgetForFlex === 0 && allocated < candidate.minutes ? "Daily focus budget reached; existing scheduled work is preserved." : placed ? `Only ${allocated} of ${candidate.minutes} remaining minutes fit.` : "No available time remains." });
  }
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
  const days = input.availability.filter((day) => day.date >= input.startDate).sort((a, b) => a.date.localeCompare(b.date)).map((availability) => projectDay({ date: availability.date, records: input.records, availability, now: input.now, activeTaskIds: input.activeTaskIds, activeStudyMinutes: input.activeStudyMinutes, activeSessionRunning: input.activeSessionRunning }));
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
