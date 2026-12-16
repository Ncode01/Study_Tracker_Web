import type { Item } from "./domain";

/** Explicit classifications stay out of persisted records until the domain has a contract for them. */
export type StudyTimeClassification =
  | "independent-study"
  | "formal-class"
  | "supervised-paper"
  | "logistics";

export type StudyTimeInput = Pick<
  Item<"session">,
  "started" | "ended" | "seconds"
>;

/** Existing saved sessions remain included as historical independent study. */
export function classifyStudyTime(
  _session: StudyTimeInput,
  explicit?: StudyTimeClassification,
): StudyTimeClassification {
  return explicit ?? "independent-study";
}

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
