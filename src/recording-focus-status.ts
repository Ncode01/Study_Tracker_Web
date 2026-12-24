import type { Item } from "./domain";

type RecordingSeries = Pick<
  Item<"commitment">,
  "id" | "track" | "activity" | "subject" | "subjectGroup"
>;
type RecordingOccurrence = Pick<
  Item<"occurrence">,
  "id" | "series" | "track" | "outcome" | "cancelled" | "topicIds"
>;
type RecordingSession = Pick<
  Item<"session">,
  "work" | "track" | "subject" | "classification" | "resolved" | "topicIds"
>;

export type RecordingFocusStatus =
  | "manual-completed"
  | "focus-completed"
  | "focus-viewing"
  | "conflict";

export type RecordingFocusEvidence = {
  status?: RecordingFocusStatus;
  reviewTopicIds: string[];
};

/** Derives display-only Focus evidence for the exact linked recording occurrence. */
export function recordingFocusEvidence(
  occurrenceId: string,
  occurrence: RecordingOccurrence | undefined,
  series: RecordingSeries,
  sessions: RecordingSession[],
  subjects: Item<"subject">[],
): RecordingFocusEvidence {
  if (
    !series.activity.endsWith("-recording") ||
    (occurrence !== undefined && series.id !== occurrence.series) ||
    occurrence && (occurrence.id !== occurrenceId || occurrence.track !== series.track)
  ) return { reviewTopicIds: [] };

  const subjectById = new Map(subjects.map((subject) => [subject.id, subject]));
  const matching = sessions.filter((session) => {
    if (
      session.work?.kind !== "recording" ||
      session.work.id !== occurrenceId ||
      session.track !== series.track ||
      session.classification !==
        (series.activity === "required-recording" ? "formal-class" : "independent-study")
    ) return false;

    const subject = subjectById.get(session.subject);
    if (!subject || subject.track !== series.track) return false;
    if (series.subjectGroup === "combined-maths")
      return /^(pure|applied) mathematics$/i.test(subject.title.trim());
    return series.subject !== undefined && session.subject === series.subject;
  });
  const resolved = matching.filter((session) => session.resolved);

  if (resolved.length && (occurrence?.cancelled || occurrence?.outcome === "skipped"))
    return { status: "conflict", reviewTopicIds: [] };
  if (occurrence?.cancelled) return { reviewTopicIds: [] };
  if (occurrence?.outcome === "completed")
    return { status: "manual-completed", reviewTopicIds: occurrence.topicIds ?? [] };
  if (resolved.length && (!occurrence?.outcome || occurrence.outcome === "partial")) {
    return {
      status: "focus-completed",
      reviewTopicIds: [...new Set(resolved.flatMap((session) => session.topicIds ?? []))],
    };
  }
  if (matching.length && (!occurrence?.outcome || occurrence.outcome === "partial"))
    return { status: "focus-viewing", reviewTopicIds: [] };
  return { reviewTopicIds: [] };
}
