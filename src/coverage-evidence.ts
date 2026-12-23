import { itemsOf, type Item } from "./domain";
import { recoveryRemaining } from "./planning";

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
  projected: Item<"lesson">,
  raw: Item<"lesson"> | undefined,
  records: Item[],
  topicId: string,
) {
  const manual = raw?.caughtUpTopicIds.includes(topicId) ?? false;
  const withoutManual = raw
    ? { ...raw, caughtUpTopicIds: raw.caughtUpTopicIds.filter((id) => id !== topicId) }
    : undefined;
  const focus = Boolean(
    projected.attendance === "missed" && withoutManual &&
    !recoveryRemaining(withoutManual, records, true).includes(topicId),
  );
  return { manual, focus };
}
