import { recommendations, upcomingExams } from "./al";
import { sameTopicContext, type Item } from "./domain";

type RankedRecommendations = ReturnType<typeof recommendations>;

/**
 * Corrects an exam recommendation when a nearer tentative exam was selected
 * ahead of a stronger confirmed exam for the same topic. All other rank order
 * and recommendation fields retain the baseline calculation.
 */
export function enrichConfirmedExamRecommendations(
  ranked: RankedRecommendations,
  examRecords: Item<"exam">[],
  today: string,
): RankedRecommendations {
  const exams = upcomingExams(examRecords, today);
  const strongestConfirmed = new Map<string, Item<"exam">>();
  for (const exam of exams) {
    if (exam.scopeStatus !== "confirmed" || !exam.date) continue;
    for (const id of exam.topicIds) {
      const recommendation = ranked.find(({ topic }) => topic.id === id);
      if (!recommendation || !sameTopicContext(exam, recommendation.topic))
        continue;
      // upcomingExams already orders date, then known time, then stable ID.
      // Keep the first applicable confirmed exam in that same order.
      if (!strongestConfirmed.has(id)) strongestConfirmed.set(id, exam);
    }
  }

  return ranked
    .map((recommendation, index) => {
      const confirmed = strongestConfirmed.get(recommendation.topic.id);
      if (
        !confirmed ||
        recommendation.exam?.scopeStatus === "confirmed" ||
        !recommendation.reason.startsWith("exam")
      )
        return { recommendation, index };
      const days = confirmed.date
        ? (Date.parse(confirmed.date) - Date.parse(today)) / 86400000
        : undefined;
      const confirmedTier =
        days !== undefined && days <= 21
          ? recommendation.reason === "exam-unready"
            ? 0
            : recommendation.reason === "exam-review"
              ? 1
              : recommendation.tier
          : recommendation.reason === "exam-unready"
            ? 2
            : recommendation.tier;
      // A distant confirmed exam must not displace a nearer tentative exam
      // unless it actually improves the existing urgency tier.
      if (confirmedTier >= recommendation.tier)
        return { recommendation, index };
      return {
        recommendation: {
          ...recommendation,
          tier: confirmedTier,
          exam: confirmed,
          ...(days === undefined ? {} : { examDays: days }),
        },
        index,
      };
    })
    .sort(
      (a, b) =>
        a.recommendation.tier - b.recommendation.tier ||
        a.recommendation.examDays - b.recommendation.examDays ||
        a.index - b.index,
    )
    .map(({ recommendation }) => recommendation);
}
