import { itemsOf, type Item } from "./domain";

export function rawLessonForEdit(
  lesson: Item<"lesson"> | undefined,
  records: Item[],
) {
  return lesson
    ? itemsOf(records, "lesson").find((record) => record.id === lesson.id)
    : undefined;
}

export function manualCatchUpForSave(
  baseline: Item<"lesson"> | undefined,
  source: Item<"lesson">["source"],
  attendance: Item<"lesson">["attendance"],
  linkedOutcome: Item<"occurrence">["outcome"] | undefined,
  selectedTopicIds: string[],
) {
  return baseline &&
    (attendance === "missed" || linkedOutcome === "missed") &&
    baseline.source === source
    ? baseline.caughtUpTopicIds.filter((id) => selectedTopicIds.includes(id))
    : [];
}

export function catchUpEvidence(
  raw: Item<"lesson"> | undefined,
  records: Item[],
  topicId: string,
) {
  const manual = raw?.caughtUpTopicIds.includes(topicId) ?? false;
  const missed = raw?.occurrence
    ? itemsOf(records, "occurrence").some((occurrence) =>
        occurrence.id === raw.occurrence && occurrence.outcome === "missed",
      )
    : raw?.attendance === "missed";
  const focus = Boolean(
    raw && missed && raw.topicIds.includes(topicId) &&
    itemsOf(records, "session").some((session) =>
      session.work?.kind === "recovery" && session.work.id === raw.id &&
      session.recoveredTopicIds?.includes(topicId),
    ),
  );
  return { manual, focus };
}
