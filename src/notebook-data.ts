import { secondsForDay, shiftDay } from "./calculations";
import type { Item } from "./domain";
import { palette } from "./pilot";
export type Group = keyof typeof palette;
export const groups = Object.keys(palette) as Group[];
export const subjectGroup = (id?: string): Group =>
  (
    ({
      "al-2028-subject-0": "Maths",
      "al-2028-subject-1": "Maths",
      "al-2028-subject-2": "Physics",
      "al-2028-subject-3": "Chemistry",
    }) as Record<string, Group>
  )[id ?? ""] ?? "Other";
export function monthDays(month: string) {
  if (!/^\d{4}-(0[1-9]|1[012])$/.test(month))
    throw Error("Choose a valid month.");
  const days: string[] = [];
  for (
    let date = month + "-01";
    date.startsWith(month + "-");
    date = shiftDay(date, 1)
  )
    days.push(date);
  return days;
}
const empty = () => ({ Maths: 0, Chemistry: 0, Physics: 0, Other: 0 });
export function dayStudy(sessions: Item<"session">[], date: string) {
  const values = empty();
  for (const s of new Map(sessions.map((session) => [session.id, session])).values())
    if (s.track === "al-2028")
      values[subjectGroup(s.subject)] += secondsForDay([s], date);
  return {
    date,
    values,
    total: Object.values(values).reduce((x, y) => x + y, 0),
  };
}
export function monthStudyData(sessions: Item<"session">[], month: string) {
  const rows = monthDays(month).map((date) => dayStudy(sessions, date));
  const totals = empty();
  for (const { values } of rows)
    for (const key of groups) totals[key] += values[key];
  const total = rows.reduce((n, r) => n + r.total, 0);
  const days = rows.filter((r) => r.total > 0).length;
  return {
    rows,
    totals,
    total,
    days,
    average: days ? total / days : 0,
    max: Math.max(36000, ...rows.map((r) => r.total)),
  };
}
export function squareSegments(
  values: ReturnType<typeof empty>,
  minutes: number,
) {
  return groups.map((group) => ({
    group,
    squares: values[group] / (minutes * 60),
  }));
}
