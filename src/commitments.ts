import type { Item } from "./domain";

export type OccurrenceConflict = { occurrence: Item<"block">; conflictingIds: string[] };
export type OccurrencePreview = {
  proposed: Item<"block">[];
  existing: Item<"block">[];
  skipped: string[];
  conflicts: OccurrenceConflict[];
};

function utcDate(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}
function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}
function weekday(date: string) {
  return utcDate(date).getUTCDay() || 7;
}
function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}
export function occurrenceId(seriesId: string, date: string) {
  const prefix = seriesId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 55) || "series";
  return `occ-${prefix}-${stableHash(seriesId)}-${date}`;
}

export function previewOccurrences(
  series: Item<"commitmentSeries">,
  rangeStart: string,
  rangeEnd: string,
  records: Item[],
): OccurrencePreview {
  if (series.archived) throw new Error("Unarchive this series before generating occurrences.");
  const first = utcDate(rangeStart);
  const last = utcDate(rangeEnd);
  if (!Number.isFinite(first.getTime()) || !Number.isFinite(last.getTime()) || last < first)
    throw new Error("Choose a valid occurrence date range.");
  const days = Math.floor((last.getTime() - first.getTime()) / 86400000) + 1;
  if (days > 31) throw new Error("Generate occurrences for no more than 31 days at a time.");
  const existingById = new Map(records.map((record) => [record.id, record]));
  const blocks = records.filter((record): record is Item<"block"> => record.kind === "block");
  const tasks = records.filter((record): record is Item<"task"> => record.kind === "task");
  const proposed: Item<"block">[] = [];
  const existing: Item<"block">[] = [];
  const skipped: string[] = [];
  const conflicts: OccurrenceConflict[] = [];
  for (let day = new Date(first); day <= last; day.setUTCDate(day.getUTCDate() + 1)) {
    const date = dateKey(day);
    if (date < series.startDate || (series.endDate && date > series.endDate) || !series.weekdays.includes(weekday(date))) continue;
    if (series.skippedDates?.includes(date)) { skipped.push(date); continue; }
    const id = occurrenceId(series.id, date);
    const already = existingById.get(id);
    if (already?.kind === "block") { existing.push(already); continue; }
    if (already) throw new Error("A different record already uses a recurring occurrence ID. Review the series before generating.");
    const occurrence: Item<"block"> = {
      kind: "block", id, created: series.created, track: series.track,
      title: series.title, subject: series.subject, category: series.category,
      date, time: `${String(Math.floor(series.startMinute / 60)).padStart(2, "0")}:${String(series.startMinute % 60).padStart(2, "0")}`,
      minutes: series.durationMinutes, seriesId: series.id,
    };
    const start = series.startMinute;
    const end = start + series.durationMinutes;
    const conflictingIds = [
      ...blocks.filter((block) => block.date === date && start < (Number(block.time.slice(0, 2)) * 60 + Number(block.time.slice(3))) + block.minutes && Number(block.time.slice(0, 2)) * 60 + Number(block.time.slice(3)) < end).map((block) => block.id),
      ...tasks.filter((task) => task.date === date && task.startMinute !== undefined && start < task.startMinute + (task.slotMinutes ?? 0) && task.startMinute < end).map((task) => task.id),
    ];
    if (conflictingIds.length) conflicts.push({ occurrence, conflictingIds });
    else proposed.push(occurrence);
  }
  return { proposed, existing, skipped, conflicts };
}

export function excludeConflictingDates(preview: OccurrencePreview, excludedDates: string[]) {
  const excluded = new Set(excludedDates);
  return preview.proposed.filter((block) => !excluded.has(block.date));
}
