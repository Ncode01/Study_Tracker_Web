import { colomboTime } from "./calculations";
import { itemsOf, type Item } from "./domain";
import { dayStudy } from "./notebook-data";
import {
  creditedSessions,
  occurrenceStudyCredits,
  type StudyTimeClassification,
} from "./study-time";

export function isNotebookDate(
  value: string | null | undefined,
): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return (
    Number.isFinite(parsed.valueOf()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function dateSearch(search: string, date: string) {
  const params = new URLSearchParams(search);
  if (isNotebookDate(date)) params.set("date", date);
  return params.toString();
}

export function clearDateSearch(search: string) {
  const params = new URLSearchParams(search);
  params.delete("date");
  return params.toString();
}

const emptyClassificationTotals = (): Record<
  StudyTimeClassification,
  number
> => ({
  "independent-study": 0,
  "formal-class": 0,
  "supervised-paper": 0,
  logistics: 0,
});

export function notebookDayEvidence(
  items: Item[],
  date: string,
  today: string,
) {
  if (!isNotebookDate(date)) return undefined;
  if (date > today) {
    return { date, future: true as const };
  }

  const sessions = itemsOf(items, "session").filter(
    (item) => item.track === "al-2028",
  );
  const start = Date.parse(colomboTime(date));
  const end = start + 86400000;
  const occurrenceCredits = occurrenceStudyCredits(items).filter(
    (credit) => credit.date === date,
  );
  const occurrenceBalanceByClassification = emptyClassificationTotals();
  for (const credit of occurrenceCredits)
    occurrenceBalanceByClassification[credit.classification] += credit.seconds;

  const sessionCredits = creditedSessions(sessions, start, end);
  const assessments = itemsOf(items, "assessment").filter(
    (item) => item.track === "al-2028" && item.date === date,
  );
  const topicReviews = itemsOf(items, "task").filter(
    (item) =>
      item.track === "al-2028" &&
      item.purpose === "Revising" &&
      item.date === date &&
      !!item.topic,
  );

  return {
    date,
    future: false as const,
    row: dayStudy(sessions, date, {}, occurrenceCredits),
    sessionCredits,
    occurrenceBalanceByClassification,
    assessments,
    topicReviews,
    subjects: itemsOf(items, "subject"),
    topics: itemsOf(items, "topic"),
  };
}

export type NotebookDayEvidence = NonNullable<
  ReturnType<typeof notebookDayEvidence>
>;
