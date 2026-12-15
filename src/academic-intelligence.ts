import { itemsOf, type Item } from "./domain";
import { deriveAcademicAttention as deriveBacklogAttention } from "./backlog";
import type { BacklogItem } from "./backlog";
import { projectDay, projectWeek } from "./planner-projections";
import type { ProjectedDay, ProjectedWeek } from "./planner-projections";
import type { DailyAvailability } from "./rhythm-contracts";
import { dayAvailability, normalizeLinkedPlanRecords } from "./planning";
import { dayKey, shiftDay, weekStart } from "./calculations";

export type AcademicWorkloadProjection = {
  day: ProjectedDay;
  week: ProjectedWeek;
  initialFreeCapacityMinutes?: number;
  freeCapacityAfterScheduledMinutes?: number;
  remainingFreeMinutes: number;
  scheduledMinutes: number;
  flexibleProjectedMinutes: number;
  knownRemainingMinutes: number;
  unknownEstimateActivities: Array<{ id: string; title: string; date?: string }>;
  weekKnownRemainingMinutes: number;
  weekUnknownEstimateActivities: Array<{ id: string; title: string; date?: string }>;
};

/** Uses the canonical projection functions and the same saved availability input as Planner. */
export function deriveAcademicWorkloadProjection(records: Item[], date: string, activeTaskIds: string[] = [], activeStudyMinutes = 0, activeSessionRunning = false, activeSessionId?: string, activeSessionStartMinute?: number, currentTime = new Date()): AcademicWorkloadProjection {
  const normalizedRecords = normalizeLinkedPlanRecords(records);
  const availabilityFor = (day: string): DailyAvailability => {
    const saved = dayAvailability(normalizedRecords, day);
    return { date: day, available: saved ? [{ startMinute: saved.startMinute, endMinute: saved.endMinute }] : [], fixedIntervals: [] };
  };
  const startDate = weekStart(date);
  const availability = Array.from({ length: 7 }, (_, index) => availabilityFor(shiftDay(startDate, index)));
  const now = date === dayKey(currentTime) ? currentTime : undefined;
  const day = projectDay({ date, records: normalizedRecords, availability: availabilityFor(date), now, activeTaskIds, activeStudyMinutes, activeSessionRunning, activeSessionId, activeSessionStartMinute });
  const week = projectWeek({ startDate, records: normalizedRecords, availability, now, activeTaskIds, activeStudyMinutes, activeSessionRunning, activeSessionId, activeSessionStartMinute });
  const flexibleByTask = new Map<string, number>();
  for (const entry of day.flexibleProjections)
    flexibleByTask.set(entry.task.id, (flexibleByTask.get(entry.task.id) ?? 0) + entry.projectedMinutes);
  const unknown = (rows: ProjectedDay["unallocatedActivities"]): AcademicWorkloadProjection["unknownEstimateActivities"] => rows
    .filter((row) => row.reason.startsWith("Add a time estimate"))
    .map((row) => ({ id: row.task.id, title: row.task.title, date: row.task.date }));
  return {
    day, week,
    initialFreeCapacityMinutes: day.initialCapacityMinutes,
    freeCapacityAfterScheduledMinutes: day.capacityAfterScheduledMinutes,
    remainingFreeMinutes: day.remainingFreeMinutes ?? 0,
    scheduledMinutes: day.scheduledActivities.reduce((sum, entry) => sum + entry.endMinute - entry.startMinute, 0),
    flexibleProjectedMinutes: [...flexibleByTask.values()].reduce((sum, minutes) => sum + minutes, 0),
    knownRemainingMinutes: day.remainingWorkload.totalMinutes,
    unknownEstimateActivities: unknown(day.unallocatedActivities),
    weekKnownRemainingMinutes: week.remainingWorkload.totalMinutes,
    weekUnknownEstimateActivities: week.unallocatedActivities
      .filter((row) => row.reason.startsWith("Add a time estimate"))
      .map((row) => ({ id: row.task.id, title: row.task.title, date: row.task.date }))
      .filter((row, index, rows) => rows.findIndex((other) => other.id === row.id) === index),
  };
}

/** Canonical backlog-backed recommendations, already ordered by evidence priority. */
export function deriveAcademicAttention(records: Item[], date: string): BacklogItem[] {
  return deriveBacklogAttention(records, date);
}
