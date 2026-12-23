import type { Item } from "./domain";
import { equal } from "./equal";

const preservedSessionFields = [
  "track",
  "id",
  "created",
  "mode",
  "subject",
  "topic",
  "purpose",
  "classification",
  "started",
  "ended",
  "paused",
  "recoveredTopicIds",
  "topicIds",
  "resolved",
  "reviewId",
  "revisionCycle",
  "work",
  "paperStudy",
  "task",
  "planId",
  "block",
] as const satisfies readonly (keyof Item<"session">)[];

export function hasLinkedSessionHistory(session: Item<"session">) {
  return Boolean(
    session.reviewId ||
      session.revisionCycle !== undefined ||
      session.work ||
      session.paperStudy ||
      session.task ||
      session.planId ||
      session.block,
  );
}

export function assertSessionIdentityPreserved(
  original: Item<"session">,
  proposed: Item<"session">,
) {
  if (!hasLinkedSessionHistory(original)) return;
  if (preservedSessionFields.some((key) => !equal(original[key], proposed[key])))
    throw new Error("Linked study history keeps its original topic, purpose, timing and academic links.");
  if (
    original.seconds === proposed.seconds
      ? !equal(original.intervals, proposed.intervals)
      : proposed.intervals !== undefined
  )
    throw new Error("Keep precise intervals unchanged, or remove them when correcting recorded duration.");
}

export function losesPreciseSessionIntervals(
  original: Item<"session">,
  nextSeconds: number,
) {
  return Boolean(original.intervals?.length && nextSeconds !== original.seconds);
}

export function assertLinkedSessionDurationFitsWindow(
  original: Item<"session">,
  nextSeconds: number,
) {
  const windowSeconds = (Date.parse(original.ended) - Date.parse(original.started)) / 1000;
  const availableSeconds = Math.max(0, Math.floor(windowSeconds - original.paused));
  if (nextSeconds > availableSeconds)
    throw new Error(`Duration exceeds the original session window after pauses (maximum ${Math.floor(availableSeconds / 60)} minutes). Reduce the duration or use a separate time-window correction.`);
}

export function sessionReviewHistoryRoute(session: Item<"session">) {
  if (!session.reviewId || !session.subject || !session.topic) return undefined;
  return "/syllabus/" + encodeURIComponent(session.subject) +
    "?topic=" + encodeURIComponent(session.topic);
}

export function sessionDeleteWarning(session: Item<"session">) {
  if (session.reviewId) return undefined;
  if (!hasLinkedSessionHistory(session)) return "Delete this study session?";
  return "Delete this linked session? Its actual study credit and linked evidence will be removed, and derived completion may change. Related records will not be deleted automatically.";
}
