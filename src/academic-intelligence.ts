import { itemsOf, type Item } from "./domain";
import { deriveAcademicAttention as deriveBacklogAttention } from "./backlog";
import type { BacklogItem } from "./backlog";
import { projectDay, projectWeek } from "./planner-projections";
import type { ProjectedDay, ProjectedWeek } from "./planner-projections";
import type { DailyAvailability } from "./rhythm-contracts";
import { dayAvailability } from "./planning";
import { shiftDay, weekStart } from "./calculations";
import { subtractIntervals, totalMinutes } from "./scheduling";

export type AcademicWorkloadProjection = {
  day: ProjectedDay;
  week: ProjectedWeek;
  initialFreeCapacityMinutes?: number;
  freeCapacityAfterScheduledMinutes?: number;
  scheduledMinutes: number;
  flexibleProjectedMinutes: number;
  knownRemainingMinutes: number;
  unknownEstimateActivities: Array<{ id: string; title: string; date?: string }>;
  weekKnownRemainingMinutes: number;
  weekUnknownEstimateActivities: Array<{ id: string; title: string; date?: string }>;
};

/** Uses the canonical projection functions and the same saved availability input as Planner. */
export function deriveAcademicWorkloadProjection(records: Item[], date: string): AcademicWorkloadProjection {
  const normalizedRecords = normalizeLinkedPlanRecords(records);
  const availabilityFor = (day: string): DailyAvailability => {
    const saved = dayAvailability(normalizedRecords, day);
    return { date: day, available: saved ? [{ startMinute: saved.startMinute, endMinute: saved.endMinute }] : [], fixedIntervals: [] };
  };
  const startDate = weekStart(date);
  const availability = Array.from({ length: 7 }, (_, index) => availabilityFor(shiftDay(startDate, index)));
  const day = projectDay({ date, records: normalizedRecords, availability: availabilityFor(date) });
  const week = projectWeek({ startDate, records: normalizedRecords, availability });
  const flexibleByTask = new Map<string, number>();
  for (const entry of day.flexibleProjections)
    flexibleByTask.set(entry.task.id, (flexibleByTask.get(entry.task.id) ?? 0) + entry.projectedMinutes);
  const unknown = (rows: ProjectedDay["unallocatedActivities"]): AcademicWorkloadProjection["unknownEstimateActivities"] => rows
    .filter((row) => row.reason.startsWith("Add a time estimate"))
    .map((row) => ({ id: row.task.id, title: row.task.title, date: row.task.date }));
  return {
    day, week,
    initialFreeCapacityMinutes: day.availability.available.length
      ? totalMinutes(subtractIntervals(day.availability.available, day.fixedIntervals))
      : undefined,
    freeCapacityAfterScheduledMinutes: day.availability.available.length
      ? day.freeIntervals.reduce((sum, interval) => sum + interval.endMinute - interval.startMinute, 0)
      : undefined,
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

/** Treat a task linked to a legacy block as one scheduled activity, not both records. */
function normalizeLinkedPlanRecords(records: Item[]): Item[] {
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

/** Canonical backlog-backed recommendations, already ordered by evidence priority. */
export function deriveAcademicAttention(records: Item[], date: string): BacklogItem[] {
  return deriveBacklogAttention(records, date);
}
