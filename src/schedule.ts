import { commitmentOccurrenceRule, commitmentRuleFor, itemsOf, weekdayOf, type Item } from "./domain";
import { shiftDay, weekStart } from "./calculations";
import {
  commitmentClassification,
  type StudyTimeClassification,
} from "./study-time";

export { commitmentRuleFor, weekdayOf } from "./domain";

type Commitment = Item<"commitment">;
type Rule = Commitment["rules"][number];
type Occurrence = Item<"occurrence">;
export type ScheduledActivity = {
  kind: "scheduled";
  id: string;
  title: string;
  date: string;
  subject?: string;
  topic?: undefined;
  activity: Commitment["activity"] | "school" | "exam" | "event" | "revision";
  classification: StudyTimeClassification;
  fixed: boolean;
  startMinute?: number;
  durationMinutes?: number;
  maximumMinutes?: number;
  hint?: string;
  note?: string;
  source?: Item<"exam" | "event" | "topic">;
  occurrence?: {
    series: Commitment;
    originalDate: string;
    rule: Rule;
    change?: Occurrence;
  };
  relatedOccurrence?: string;
};

export const occurrenceId = (series: string, originalDate: string) =>
  series + "-" + originalDate;

function project(
  series: Commitment,
  rule: Rule,
  originalDate: string,
  change?: Occurrence,
): ScheduledActivity {
  const placement = change?.placement;
  const startMinute = change?.cancelled
    ? undefined
    : placement
      ? placement.startMinute
      : rule.startMinute;
  const durationMinutes = placement?.durationMinutes ?? rule.durationMinutes;
  return {
    kind: "scheduled",
    id: occurrenceId(series.id, originalDate),
    activity: series.activity,
    classification: commitmentClassification(series.activity),
    title: series.title,
    subject: series.subject,
    date: placement?.date ?? originalDate,
    startMinute,
    durationMinutes,
    maximumMinutes:
      placement?.durationMinutes === undefined
        ? rule.maximumMinutes
        : undefined,
    fixed:
      rule.fixed ||
      (placement?.startMinute !== undefined && durationMinutes !== undefined),
    hint: placement ? undefined : rule.hint,
    occurrence: { series, originalDate, rule, change },
  };
}

export function commitmentOccurrences(items: Item[], date: string) {
  const commitments = itemsOf(items, "commitment");
  const seriesById = new Map(commitments.map((s) => [s.id, s]));
  const changes = itemsOf(items, "occurrence");
  const byId = new Map(changes.map((o) => [o.id, o]));
  const rows = new Map<string, ScheduledActivity>();
  const weekday = weekdayOf(date);
  const week = weekStart(date);
  const carriedSeries = new Set(
    changes.filter((change) => change.originalDate !== date &&
      weekStart(change.originalDate) === week)
      .map((change) => change.series),
  );
  for (const series of commitments) {
    const rule = commitmentRuleFor(series, date);
    if (!rule || (rule.weekday ?? 1) !== weekday) continue;
    const id = occurrenceId(series.id, date);
    const change = byId.get(id);
    if (!change && carriedSeries.has(series.id)) continue;
    if (change?.placement && change.placement.date !== date) continue;
    rows.set(id, project(series, rule, date, change));
  }
  for (const change of changes) {
    if (
      rows.has(change.id) ||
      (change.placement?.date ?? change.originalDate) !== date
    )
      continue;
    const series = seriesById.get(change.series);
    if (!series) continue;
    const rule = commitmentOccurrenceRule(series, change.originalDate);
    if (!rule) continue;
    rows.set(change.id, project(series, rule, change.originalDate, change));
  }
  return [...rows.values()];
}

export function associatedTravel(
  activity: ScheduledActivity,
  schoolReturn?: number,
) {
  const travel = activity.occurrence?.rule.travel;
  if (!travel || activity.occurrence?.change?.cancelled) return [];
  const base = {
    kind: "scheduled" as const,
    activity: "travel" as const,
    classification: "logistics" as const,
    date: activity.date,
    fixed: true,
    relatedOccurrence: activity.id,
  };
  const { startMinute, durationMinutes } = activity;
  const endMinute =
    startMinute !== undefined && durationMinutes !== undefined
      ? startMinute + durationMinutes
      : undefined;
  const before = travel.beforeMinutes ?? 0;
  const after = travel.afterMinutes ?? 0;
  const rows: ScheduledActivity[] = [];
  function addJourney(
    label: "outbound" | "return",
    title: string,
    from: number,
    until: number,
  ) {
    let cursor = from;
    while (cursor < until) {
      const offset = Math.floor(cursor / 1440);
      const start = cursor - offset * 1440;
      const duration = Math.min(1440 - start, until - cursor);
      const date = shiftDay(activity.date, offset);
      rows.push({
        ...base,
        id: `${activity.id}-${label}-${date}`,
        title,
        date,
        startMinute: start,
        durationMinutes: duration,
      });
      cursor += duration;
    }
  }
  if (before && startMinute !== undefined) {
    addJourney(
      "outbound",
      "Travel to " + activity.title,
      startMinute - before,
      startMinute,
    );
  }
  if (after && endMinute !== undefined) {
    addJourney(
      "return",
      "Travel after " + activity.title,
      endMinute,
      endMinute + after,
    );
  }
  const unallocated = Math.max(
    0,
    travel.estimateMinutes -
      (startMinute === undefined ? 0 : before) -
      (endMinute === undefined ? 0 : after),
  );
  if (unallocated) {
    const tightSchoolConnection =
      schoolReturn !== undefined &&
      startMinute !== undefined &&
      startMinute >= schoolReturn &&
      startMinute - schoolReturn < unallocated;
    rows.push({
      ...base,
      id: activity.id + "-travel-estimate",
      title: "Travel for " + activity.title,
      fixed: false,
      durationMinutes: unallocated,
      hint: "Travel timing unconfirmed",
      note: tightSchoolConnection
        ? "Check travel from school to this commitment."
        : undefined,
    });
  }
  return rows;
}

export function adjacentTravel(items: Item[], date: string) {
  return [-1, 1].flatMap((offset) =>
    commitmentOccurrences(items, shiftDay(date, offset)).flatMap((source) =>
      associatedTravel(source)
        .filter((row) => row.date === date)
        .map((row) => ({ row, source })),
    ),
  );
}
