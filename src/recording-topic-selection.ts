export function replaceSubjectTopicIds(
  current: string[],
  subjectId: string,
  next: string[],
  subjectForTopic: (topicId: string) => string | undefined,
) {
  if (next.some((id) => subjectForTopic(id) !== subjectId))
    throw new Error("Choose topics from this subject only.");
  const preserved = current.filter((id) => subjectForTopic(id) !== subjectId);
  return [...new Set([...preserved, ...next])];
}
