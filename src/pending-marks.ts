import { itemsOf, type Item } from "./domain";

export type PendingMark =
  | {
      kind: "assessment";
      id: string;
      date: string;
      title: string;
      subject?: string;
      subjectGroup?: "combined-maths";
      assessment: Item<"assessment">;
    }
  | {
      kind: "occurrence";
      id: string;
      date: string;
      title: string;
      subject?: string;
      subjectGroup?: "combined-maths";
      occurrence: Item<"occurrence">;
      series: Item<"commitment">;
    };

/** Paper marks are a results queue only; this intentionally does not affect study workload. */
export function pendingMarks(items: Item[], today: string): PendingMark[] {
  const assessments = itemsOf(items, "assessment");
  const occurrences = itemsOf(items, "occurrence");
  const seriesById = new Map(
    itemsOf(items, "commitment").map((series) => [series.id, series]),
  );
  const marks: PendingMark[] = assessments.flatMap((assessment) =>
    assessment.track === "al-2028" &&
    assessment.score === undefined &&
    assessment.date <= today
      ? [{
          kind: "assessment" as const,
          id: `marks:${assessment.id}`,
          date: assessment.date,
          title: assessment.title,
          subject: assessment.subject,
          subjectGroup: assessment.occurrence
            ? (() => {
                const occurrence = occurrences.find(
                  (item) => item.id === assessment.occurrence,
                );
                const series = occurrence && seriesById.get(occurrence.series);
                return occurrence?.track === "al-2028" &&
                  series?.track === "al-2028" &&
                  series.activity === "paper" &&
                  series.subjectGroup === "combined-maths"
                  ? "combined-maths" as const
                  : undefined;
              })()
            : undefined,
          assessment,
        }]
      : [],
  );
  const linkedAssessmentIds = new Set(
    assessments.flatMap((assessment) =>
      assessment.occurrence ? [assessment.occurrence] : [],
    ),
  );
  for (const occurrence of occurrences) {
    if (
      occurrence.track !== "al-2028" ||
      occurrence.cancelled ||
      occurrence.outcome !== "written" ||
      !occurrence.outcomeOn ||
      occurrence.outcomeOn > today ||
      linkedAssessmentIds.has(occurrence.id)
    )
      continue;
    const series = seriesById.get(occurrence.series);
    if (!series || series.track !== "al-2028" || series.activity !== "paper")
      continue;
    marks.push({
      kind: "occurrence",
      id: `marks:${occurrence.id}`,
      date: occurrence.outcomeOn,
      title: series.title,
      subject: series.subject,
      subjectGroup: series.subjectGroup,
      occurrence,
      series,
    });
  }
  return marks.sort(
    (first, second) =>
      second.date.localeCompare(first.date) || first.title.localeCompare(second.title),
  );
}
