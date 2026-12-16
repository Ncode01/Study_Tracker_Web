import {
  dueRevisions,
  LessonIndex,
  recommendations,
  upcomingExams,
  type Preferences,
  type TopicIndex,
} from "./al";
import { sameTopicContext, type Item } from "./domain";

export type WorkloadCategory = "learning" | "review";
export type WorkloadAction = {
  id: string;
  category: WorkloadCategory;
  subject: string;
  topicId: string;
  title: string;
  reason: string;
  sourceIds: string[];
  purpose: NonNullable<Item<"session">["purpose"]>;
  exam?: {
    id: string;
    title: string;
    certainty: "confirmed" | "tentative" | "unknown";
    date?: string;
  };
};

/** A display projection over authoritative records; it never creates or saves work. */
export function academicWorkload({
  topics,
  lessons,
  preferences,
  exams: examRecords,
  today,
}: {
  topics: TopicIndex;
  lessons: Item<"lesson">[] | LessonIndex;
  preferences: Preferences;
  exams: Item<"exam">[];
  today: string;
}): WorkloadAction[] {
  const exams = upcomingExams(examRecords, today);
  const lessonIndex =
    lessons instanceof LessonIndex ? lessons : new LessonIndex(lessons);
  const lessonRecords =
    lessons instanceof LessonIndex
      ? [
          ...new Map(
            [...lessons.bySubject.values()]
              .flat()
              .map((lesson) => [lesson.id, lesson]),
          ).values(),
        ]
      : lessons;
  const ranked = recommendations(
    topics,
    lessonIndex,
    preferences,
    exams,
    today,
  );
  const strongestConfirmed = new Map<string, Item<"exam">>();
  for (const exam of exams) {
    if (exam.scopeStatus !== "confirmed" || !exam.date) continue;
    for (const id of exam.topicIds) {
      const topic = topics.byId.get(id);
      if (!topic || !sameTopicContext(exam, topic)) continue;
      const previous = strongestConfirmed.get(id);
      if (
        !previous ||
        exam.date < previous.date! ||
        (exam.date === previous.date && exam.id < previous.id)
      )
        strongestConfirmed.set(id, exam);
    }
  }
  const learning = ranked.map(({ topic, reason, reasons, purpose, exam }) => {
    const confirmed = strongestConfirmed.get(topic.id);
    const selectedExam = confirmed ?? exam;
    return {
      id: `learning:${topic.id}`,
      category: "learning" as const,
      subject: topic.subject,
      topicId: topic.id,
      title: topic.title,
      reason: [...new Set([reason, ...reasons])]
        .map((gap) => gap.replaceAll("-", " "))
        .join(" · "),
      sourceIds: [
        topic.id,
        ...lessonRecords
          .filter(
            (lesson) =>
              lesson.topicIds.includes(topic.id) &&
              sameTopicContext(lesson, topic),
          )
          .map((lesson) => lesson.id)
          .sort(),
        ...(selectedExam ? [selectedExam.id] : []),
      ],
      purpose,
      ...(selectedExam
        ? {
            exam: {
              id: selectedExam.id,
              title: selectedExam.title,
              certainty: selectedExam.scopeStatus,
              date: selectedExam.date,
            },
          }
        : {}),
    } satisfies WorkloadAction;
  });
  const reviews = dueRevisions(topics, today).map((topic) => ({
    id: `review:${topic.id}`,
    category: "review" as const,
    subject: topic.subject,
    topicId: topic.id,
    title: topic.title,
    reason: `Review due ${topic.schedule!.due}`,
    sourceIds: [
      topic.id,
      ...(topic.schedule!.lastEventId ? [topic.schedule!.lastEventId] : []),
    ],
    purpose: "Revising" as const,
  }));
  // A due review is a separate obligation. Learning reasons for one topic remain one action.
  // Keep the established recommendation ranking. Only a confirmed exam priority
  // can promote an item; due reviews keep their own due-date order.
  const confirmedFirst = learning
    .map((action, index) => ({ action, index }))
    .sort((a, b) => {
      const aConfirmed =
        a.action.exam?.certainty === "confirmed" &&
        a.action.exam.date &&
        a.action.reason.includes("exam")
          ? a.action.exam.date
          : undefined;
      const bConfirmed =
        b.action.exam?.certainty === "confirmed" &&
        b.action.exam.date &&
        b.action.reason.includes("exam")
          ? b.action.exam.date
          : undefined;
      if (aConfirmed && bConfirmed)
        return aConfirmed.localeCompare(bConfirmed) || a.index - b.index;
      if (aConfirmed) return -1;
      if (bConfirmed) return 1;
      return a.index - b.index;
    })
    .map(({ action }) => action);
  reviews.sort(
    (a, b) =>
      a.reason
        .slice("Review due ".length)
        .localeCompare(b.reason.slice("Review due ".length)) ||
      a.subject.localeCompare(b.subject) ||
      a.topicId.localeCompare(b.topicId) ||
      a.id.localeCompare(b.id),
  );
  return [...confirmedFirst, ...reviews];
}
