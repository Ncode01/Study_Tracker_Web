import { dayDistance } from "./al";
import { sameTopicContext, type Item } from "./domain";

type Topic = Item<"topic">;
type Exam = Item<"exam">;

export type DueReviewPriority = {
  topic: Topic;
  exam?: Exam;
  tier: "confirmed" | "tentative" | "ordinary";
  reason?: string;
};

const HORIZON_DAYS = 21;
const daysLabel = (days: number) =>
  days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;

function eligibleExam(topic: Topic, exam: Exam, today: string) {
  if (
    topic.archived ||
    exam.archived ||
    !exam.date ||
    (exam.dateStatus !== "confirmed" && exam.dateStatus !== "tentative") ||
    (exam.scopeStatus !== "confirmed" && exam.scopeStatus !== "tentative") ||
    !exam.topicIds.includes(topic.id) ||
    !sameTopicContext(exam, topic)
  )
    return undefined;
  const days = dayDistance(today, exam.date);
  if (!Number.isFinite(days) || days < 0 || days > HORIZON_DAYS) return undefined;

  if (exam.dateStatus === "confirmed" && exam.scopeStatus === "confirmed")
    return { exam, days, tier: 0 as const };
  if (exam.dateStatus === "tentative" || exam.scopeStatus === "tentative")
    return { exam, days, tier: 1 as const };
  // A present date without explicit date certainty is not treated as confirmed.
  return undefined;
}

function explanation(exam: Exam, days: number) {
  if (exam.dateStatus === "confirmed" && exam.scopeStatus === "confirmed")
    return `${exam.title} · confirmed date and scope · ${daysLabel(days)}`;
  const date =
    exam.dateStatus === "confirmed"
      ? "confirmed date"
      : exam.dateStatus === "tentative"
        ? "tentative date"
        : "date certainty not recorded";
  const scope =
    exam.scopeStatus === "tentative" ? "tentative scope" : "confirmed scope";
  return `${exam.title} · ${date}, ${scope} · ${daysLabel(days)}`;
}

/** Rank due topics from matching, explicitly dated exams without changing workload. */
export function prioritizeDueReviews(
  topics: Topic[],
  exams: Exam[],
  today: string,
): DueReviewPriority[] {
  return topics
    .map((topic, index) => {
      const match = exams
        .map((exam) => eligibleExam(topic, exam, today))
        .filter((value): value is NonNullable<typeof value> => !!value)
        .sort(
          (a, b) =>
            a.tier - b.tier ||
            a.days - b.days ||
            (a.exam.time ?? "~").localeCompare(b.exam.time ?? "~") ||
            a.exam.id.localeCompare(b.exam.id),
        )[0];
      return {
        topic,
        index,
        match,
        row: match
          ? {
              topic,
              exam: match.exam,
              tier: match.tier === 0 ? ("confirmed" as const) : ("tentative" as const),
              reason: explanation(match.exam, match.days),
            }
          : { topic, tier: "ordinary" as const },
      };
    })
    .sort((a, b) => {
      const rank = (value: typeof a) =>
        value.match?.tier ?? 2;
      return (
        rank(a) - rank(b) ||
        (a.match?.days ?? Infinity) - (b.match?.days ?? Infinity) ||
        a.topic.schedule!.due.localeCompare(b.topic.schedule!.due) ||
        a.index - b.index
      );
    })
    .map(({ row }) => row);
}
