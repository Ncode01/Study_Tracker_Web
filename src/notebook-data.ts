import { colomboTime, dayKey, shiftDay } from "./calculations";
import type { Item } from "./domain";
import { palette } from "./pilot";
import {
  classifyStudyTime,
  countsAsStudyTime,
  secondsWithin,
  type OccurrenceStudyCredit,
  type StudyTimeClassification,
} from "./study-time";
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
const classifications: StudyTimeClassification[] = [
  "independent-study",
  "formal-class",
  "supervised-paper",
  "logistics",
];
type ClassificationTotals = Record<StudyTimeClassification, number>;
const emptyClassifications = (): ClassificationTotals => ({
  "independent-study": 0,
  "formal-class": 0,
  "supervised-paper": 0,
  logistics: 0,
});
export function dayStudy(
  sessions: Item<"session">[],
  date: string,
  explicitClassifications: Readonly<
    Record<string, StudyTimeClassification>
  > = {},
  credits: OccurrenceStudyCredit[] = [],
) {
  const values = empty();
  const byClassification = emptyClassifications();
  const start = Date.parse(colomboTime(date));
  for (const s of sessions)
    if (s.track === "al-2028") {
      const classification = classifyStudyTime(
        s,
        explicitClassifications[s.id],
      );
      if (!countsAsStudyTime(classification)) continue;
      const seconds = secondsWithin(s, start, start + 86400000);
      values[subjectGroup(s.subject)] += seconds;
      byClassification[classification] += seconds;
    }
  for (const credit of credits) {
    if (credit.date !== date) continue;
    const group =
      credit.subjectGroup === "combined-maths"
        ? "Maths"
        : subjectGroup(credit.subject);
    values[group] += credit.seconds;
    byClassification[credit.classification] += credit.seconds;
  }
  return {
    date,
    values,
    byClassification,
    total: Object.values(values).reduce((x, y) => x + y, 0),
  };
}
export function monthStudyData(
  sessions: Item<"session">[],
  month: string,
  explicitClassifications: Readonly<
    Record<string, StudyTimeClassification>
  > = {},
  credits: OccurrenceStudyCredit[] = [],
) {
  const dates = monthDays(month);
  const rows = dates.map((date) => ({
    date,
    values: empty(),
    byClassification: emptyClassifications(),
    total: 0,
  }));
  const rowStarts = new Map(
    dates.map((date) => [date, Date.parse(colomboTime(date))]),
  );
  const lastMonthDay = dates[dates.length - 1];
  for (const session of sessions) {
    if (session.track !== "al-2028") continue;
    const classification = classifyStudyTime(
      session,
      explicitClassifications[session.id],
    );
    if (!countsAsStudyTime(classification)) continue;
    const start = Date.parse(session.started);
    const end = Date.parse(session.ended);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
      continue;
    let date = dayKey(new Date(start));
    const lastDate = dayKey(new Date(end - 1));
    if (date < dates[0]) date = dates[0];
    for (; date <= lastDate && date <= lastMonthDay; date = shiftDay(date, 1)) {
      const dayStart = rowStarts.get(date);
      if (dayStart === undefined) continue;
      const seconds = secondsWithin(session, dayStart, dayStart + 86400000);
      if (seconds <= 0) continue;
      const row = rows[Number(date.slice(-2)) - 1];
      row.values[subjectGroup(session.subject)] += seconds;
      row.byClassification[classification] += seconds;
      row.total += seconds;
    }
  }
  for (const credit of credits) {
    if (!rowStarts.has(credit.date)) continue;
    const row = rows[Number(credit.date.slice(-2)) - 1];
    const group =
      credit.subjectGroup === "combined-maths"
        ? "Maths"
        : subjectGroup(credit.subject);
    row.values[group] += credit.seconds;
    row.byClassification[credit.classification] += credit.seconds;
    row.total += credit.seconds;
  }
  const totals = empty();
  for (const { values } of rows)
    for (const key of groups) totals[key] += values[key];
  const total = rows.reduce((n, r) => n + r.total, 0);
  const classificationTotals = emptyClassifications();
  for (const { byClassification } of rows)
    for (const classification of classifications)
      classificationTotals[classification] += byClassification[classification];
  const days = rows.filter((r) => r.total > 0).length;
  return {
    rows,
    totals,
    classificationTotals,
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
