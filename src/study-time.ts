import { itemsOf, type Item } from "./domain";

export type StudyTimeClassification = NonNullable<
  Item<"session">["classification"]
>;

export type StudyTimeInput = Pick<
  Item<"session">,
  "started" | "ended" | "seconds" | "classification"
>;

/** Existing saved sessions remain included as historical independent study. */
export function classifyStudyTime(
  session: StudyTimeInput,
  explicit?: StudyTimeClassification,
): StudyTimeClassification {
  return explicit ?? session.classification ?? "independent-study";
}

export function commitmentClassification(
  activity: Item<"commitment">["activity"],
): StudyTimeClassification {
  switch (activity) {
    case "tuition":
    case "required-recording":
      return "formal-class";
    case "paper":
      return "supervised-paper";
    case "optional-recording":
      return "independent-study";
    default:
      return "logistics";
  }
}

export function occurrenceExecution(item: Item<"occurrence">) {
  return (
    item.execution ??
    (item.actualMinutes && item.outcomeOn
      ? [{ date: item.outcomeOn, minutes: item.actualMinutes }]
      : [])
  );
}

export function occurrenceStudyCredits(items: Item[]) {
  const series = new Map(
    itemsOf(items, "commitment").map((item) => [item.id, item]),
  );
  return itemsOf(items, "occurrence").flatMap((item) => {
    const commitment = series.get(item.series);
    if (!commitment || item.cancelled) return [];
    const outcomes: Partial<
      Record<typeof commitment.activity, NonNullable<typeof item.outcome>[]>
    > = {
      tuition: ["attended"],
      paper: ["written"],
      "required-recording": ["partial", "completed"],
      "optional-recording": ["partial", "completed"],
    };
    if (!item.outcome || !outcomes[commitment.activity]?.includes(item.outcome))
      return [];
    return occurrenceExecution(item).map(({ date, minutes }) => ({
      date,
      subject: commitment.subject,
      subjectGroup: commitment.subjectGroup,
      classification: commitmentClassification(commitment.activity),
      seconds: minutes * 60,
    }));
  });
}

export type OccurrenceStudyCredit = ReturnType<
  typeof occurrenceStudyCredits
>[number];

export function countsAsStudyTime(classification: StudyTimeClassification) {
  return classification !== "logistics";
}

/** Apportion recorded seconds across a half-open interval, preserving the current midnight policy. */
export function secondsWithin(
  session: StudyTimeInput,
  intervalStart: number,
  intervalEnd: number,
) {
  const started = Date.parse(session.started);
  const ended = Date.parse(session.ended);
  if (
    !Number.isFinite(started) ||
    !Number.isFinite(ended) ||
    !Number.isFinite(session.seconds) ||
    ended <= started ||
    intervalEnd <= intervalStart
  )
    return 0;
  const overlap = Math.max(
    0,
    Math.min(ended, intervalEnd) - Math.max(started, intervalStart),
  );
  return (session.seconds * overlap) / (ended - started);
}
