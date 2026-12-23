import { colomboTime, shiftDay } from "./calculations";
import type { Item } from "./domain";
import { palette } from "./pilot";
import {
  creditedSessions,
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
  for (const { session, classification, seconds } of creditedSessions(
    sessions.filter(({ track }) => track === "al-2028"), start, start + 86400000, explicitClassifications,
  )) {
    if (classification === "independent-study") values[subjectGroup(session.subject)] += seconds;
    byClassification[classification] += seconds;
  }
  for (const credit of credits) {
    if (credit.date !== date) continue;
    const group =
      credit.subjectGroup === "combined-maths"
        ? "Maths"
        : subjectGroup(credit.subject);
    if (credit.classification === "independent-study") values[group] += credit.seconds;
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
  const creditByDate = new Map<string, OccurrenceStudyCredit[]>();
  for (const credit of credits) {
    const current = creditByDate.get(credit.date) ?? [];
    current.push(credit);
    creditByDate.set(credit.date, current);
  }
  const rows = monthDays(month).map((date) =>
    dayStudy(sessions, date, explicitClassifications, creditByDate.get(date)),
  );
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
    recordedStudyTotal:
      classificationTotals["independent-study"] +
      classificationTotals["formal-class"] +
      classificationTotals["supervised-paper"],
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
