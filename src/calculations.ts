import { itemsOf, type Item } from "./domain";
import {
  classifyStudyTime,
  occurrenceStudyCredits,
  secondsWithin,
  type StudyTimeClassification,
} from "./study-time";
export const dayKey = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
export const shiftDay = (day: string, n: number) =>
  new Date(Date.parse(day + "T00:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
export const weekStart = (day: string) =>
  shiftDay(day, -((new Date(day).getUTCDay() + 6) % 7));
export const colomboTime = (date: string, time = "00:00") =>
  new Date(date + "T" + time + ":00+05:30").toISOString();
export const formatDuration = (seconds: number) => {
  const mins = Math.floor(seconds / 60);
  return mins >= 60
    ? Math.floor(mins / 60) + "h " + (mins % 60) + "m"
    : mins
      ? mins + "m"
      : seconds
        ? seconds + "s"
        : "0m";
};
export const totalSeconds = (sessions: Item<"session">[]) =>
  sessions.reduce(
    (sum, x) =>
      sum + (classifyStudyTime(x) === "independent-study" ? x.seconds : 0),
    0,
  );
export function secondsForDay(
  sessions: Item<"session">[],
  day: string,
  classification: StudyTimeClassification = "independent-study",
) {
  const start = Date.parse(colomboTime(day));
  return sessions.reduce((sum, x) => {
    // Without segment history, apportion focus across the recorded wall-clock interval.
    return classifyStudyTime(x) === classification
      ? sum + secondsWithin(x, start, start + 86400000)
      : sum;
  }, 0);
}
export function independentSecondsForDay(items: Item[], date: string) {
  return (
    secondsForDay(itemsOf(items, "session"), date) +
    occurrenceStudyCredits(items).reduce(
      (sum, credit) =>
        credit.date === date && credit.classification === "independent-study"
          ? sum + credit.seconds
          : sum,
      0,
    )
  );
}
export function streak(sessions: Item<"session">[], today: string) {
  let current =
    secondsForDay(sessions, today) > 0 ? today : shiftDay(today, -1);
  let count = 0;
  while (secondsForDay(sessions, current) > 0) {
    count++;
    current = shiftDay(current, -1);
  }
  return count;
}
export function syllabusProgress(topics: Item<"topic">[]) {
  const parents = new Set(topics.map((x) => x.parent));
  const leaves = topics.filter((x) => !parents.has(x.id));
  return {
    complete: leaves.filter((x) => x.status === "Completed").length,
    total: leaves.length,
  };
}
export const percentage = (score: number, maximum: number) =>
  maximum > 0 ? Math.round((1000 * score) / maximum) / 10 : 0;
export const combinedMath = (sessions: Item<"session">[]) =>
  totalSeconds(
    sessions.filter(
      (x) =>
        x.subject === "al-2028-subject-0" || x.subject === "al-2028-subject-1",
    ),
  );
export function attemptStats(attempts: Item<"attempt">[]) {
  const solved = attempts.filter((x) => x.outcome === "Solved");
  return {
    attempted: new Set(attempts.map((x) => x.problem)).size,
    solved: new Set(solved.map((x) => x.problem)).size,
    successful: solved.length,
    rate: percentage(solved.length, attempts.length),
  };
}
export function nextReview(
  previous: Item<"review"> | undefined,
  grade: number,
  date: string,
) {
  const oldEase = previous?.ease ?? 2.5;
  const ease = Math.max(
    1.3,
    oldEase + 0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02),
  );
  const repetitions = grade < 3 ? 0 : (previous?.repetitions ?? 0) + 1;
  const interval =
    repetitions <= 1
      ? 1
      : repetitions === 2
        ? 6
        : Math.round((previous?.interval ?? 1) * oldEase);
  return {
    date,
    grade,
    ease,
    repetitions,
    interval,
    due: shiftDay(date, interval),
  };
}
export function goalProgress(
  goal: Item<"goal">,
  items: Item[],
  today = dayKey(),
) {
  const matching = items.filter(
    (x) =>
      x.track === goal.track &&
      (!goal.subject || ("subject" in x && x.subject === goal.subject)) &&
      (!goal.topic ||
        ("topic" in x && x.topic === goal.topic) ||
        x.id === goal.topic),
  );
  const sessions = itemsOf(matching, "session");
  switch (goal.metric) {
    case "Daily study minutes":
      return Math.floor(secondsForDay(sessions, today) / 60);
    case "Weekly study minutes": {
      const monday = weekStart(today);
      return Math.floor(
        Array.from({ length: 7 }, (_, i) =>
          secondsForDay(sessions, shiftDay(monday, i)),
        ).reduce((a, b) => a + b, 0) / 60,
      );
    }
    case "Subject study time":
      return Math.floor(totalSeconds(sessions) / 60);
    case "Topic completion":
      return syllabusProgress(itemsOf(matching, "topic")).complete;
    case "Task completion":
      return itemsOf(matching, "task").filter((x) => x.completed).length;
    case "Problem solving":
      return attemptStats(itemsOf(matching, "attempt")).solved;
    case "Assessment count":
      return itemsOf(matching, "assessment").length;
  }
}
