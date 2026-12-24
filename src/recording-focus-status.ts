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
  "work" | "track" | "subject" | "classification" | "resolved" | "topic" | "topicIds"
>;

export type RecordingFocusStatus =
  | "manual-completed"
  | "manual-completed-needs-review"
  | "focus-completed"
  | "focus-viewing"
  | "needs-review"
  | "conflict";

export type RecordingFocusEvidence = {
  status?: RecordingFocusStatus;
  reviewTopicIds: string[];
  hasResolvedLinkedSession: boolean;
};

/** Derives display-only Focus evidence for the exact linked recording occurrence. */
export function recordingFocusEvidence(
  occurrenceId: string,
  occurrence: RecordingOccurrence | undefined,
  series: RecordingSeries,
  sessions: RecordingSession[],
  subjects: Item<"subject">[],
  topics: Item<"topic">[],
): RecordingFocusEvidence {
  const exactLinked = sessions.filter(
    (session) => session.work?.kind === "recording" && session.work.id === occurrenceId,
  );
  const hasResolvedLinkedSession = exactLinked.some((session) => session.resolved);
  const identityValid = series.activity.endsWith("-recording") &&
    (!occurrence || (series.id === occurrence.series && occurrence.id === occurrenceId && occurrence.track === series.track));
  if (!identityValid)
    return {
      status: exactLinked.length ? "needs-review" : undefined,
      reviewTopicIds: [],
      hasResolvedLinkedSession,
    };

  const subjectById = new Map(subjects.map((subject) => [subject.id, subject]));
  const subjectIds = new Set(
    subjects.filter((subject) =>
      subject.track === series.track && (series.subjectGroup === "combined-maths"
        ? /^(pure|applied) mathematics$/i.test(subject.title.trim())
        : subject.id === series.subject),
    ).map(({ id }) => id),
  );
  const topicById = new Map(topics.map((topic) => [topic.id, topic]));
  const sessionValid = (session: RecordingSession) => {
    if (
      session.track !== series.track ||
      session.classification !==
        (series.activity === "required-recording" ? "formal-class" : "independent-study")
    ) return false;

    const subject = subjectById.get(session.subject);
    if (!subject || subject.track !== series.track) return false;
    if (series.subjectGroup === "combined-maths")
      return /^(pure|applied) mathematics$/i.test(subject.title.trim());
    return series.subject !== undefined && session.subject === series.subject;
  };
  const matching = exactLinked.filter(sessionValid);
  const invalidExactLink = matching.length !== exactLinked.length;
  const validTopicIds = (ids: string[], subjectId?: string) => ids.filter((id) => {
    const topic = topicById.get(id);
    return topic && !topic.archived && topic.track === series.track &&
      subjectIds.has(topic.subject) && (!subjectId || topic.subject === subjectId);
  });
  const sessionTopicIds = (session: RecordingSession) => [
    ...validTopicIds(session.topic ? [session.topic] : [], session.subject),
    ...validTopicIds(session.topicIds ?? [], session.subject),
  ];
  const manualTopicIds = validTopicIds(occurrence?.topicIds ?? []);
  const resolved = matching.filter((session) => session.resolved);

  if (invalidExactLink) {
    return {
      status: occurrence?.outcome === "completed"
        ? "manual-completed-needs-review"
        : "needs-review",
      reviewTopicIds: occurrence?.outcome === "completed" ? [...new Set(manualTopicIds)] : [],
      hasResolvedLinkedSession,
    };
  }

  if (resolved.length && (occurrence?.cancelled || occurrence?.outcome === "skipped"))
    return {
      status: "conflict",
      reviewTopicIds: [...new Set(matching.flatMap(sessionTopicIds))],
      hasResolvedLinkedSession,
    };
  if (occurrence?.cancelled) return { reviewTopicIds: [], hasResolvedLinkedSession };
  if (occurrence?.outcome === "completed")
    return {
      status: "manual-completed",
      reviewTopicIds: [...new Set([
        ...manualTopicIds,
        ...matching.flatMap(sessionTopicIds),
      ])],
      hasResolvedLinkedSession,
    };
  if (resolved.length && (!occurrence?.outcome || occurrence.outcome === "partial")) {
    return {
      status: "focus-completed",
      reviewTopicIds: [...new Set(matching.flatMap(sessionTopicIds))],
      hasResolvedLinkedSession,
    };
  }
  if (matching.length && (!occurrence?.outcome || occurrence.outcome === "partial"))
    return { status: "focus-viewing", reviewTopicIds: [], hasResolvedLinkedSession };
  return { reviewTopicIds: [], hasResolvedLinkedSession };
}
