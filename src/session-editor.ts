import type { Item } from "./domain";

const preservedSessionFields = [
  "track",
  "subject",
  "topic",
  "purpose",
  "classification",
  "started",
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

function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== "object" || typeof right !== "object")
    return false;
  if (Array.isArray(left) || Array.isArray(right))
    return Array.isArray(left) && Array.isArray(right) &&
      left.length === right.length && left.every((value, index) => sameValue(value, right[index]));
  const a = Object.keys(left).sort();
  const b = Object.keys(right).sort();
  return a.length === b.length && a.every((key, index) =>
    key === b[index] && sameValue(
      (left as Record<string, unknown>)[key],
      (right as Record<string, unknown>)[key],
    ));
}

export function assertSessionIdentityPreserved(
  original: Item<"session">,
  proposed: Item<"session">,
) {
  if (!hasLinkedSessionHistory(original)) return;
  if (preservedSessionFields.some((key) => !sameValue(original[key], proposed[key])))
    throw new Error("Linked study history keeps its original topic, purpose, timing and academic links.");
}

export function losesPreciseSessionIntervals(
  original: Item<"session">,
  nextSeconds: number,
) {
  return Boolean(original.intervals?.length && nextSeconds !== original.seconds);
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
