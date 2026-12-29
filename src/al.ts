import {
  DEFAULT_INTERVALS,
  defaultSubjects,
  isSubjectActiveOn,
  isTemporarySubjectId,
  itemsOf,
  sameTopicContext,
  temporarySubjects,
  validApprovedReviewDue,
  type Item,
} from "./domain";
import { dayKey, shiftDay } from "./calculations";

type Topic = Item<"topic">;
type Lesson = Item<"lesson">;
type Exam = Item<"exam">;
export type Preferences = Item<"preferences">;
export type Source = Lesson["source"];
export const sources = ["school", "tuition"] as const;
export const sourceLabels = { school: "School", tuition: "Class" };

const alSubjectIds = new Set(defaultSubjects().map((subject) => subject.id));
const tempWorkKinds = new Set<Item["kind"]>(["subject", "task", "block", "session"]);
export const isAlItem = (item: Item) =>
  item.track === "al-2028" &&
  (item.kind === "subject"
    ? alSubjectIds.has(item.id)
    : !("subject" in item) || !item.subject || alSubjectIds.has(item.subject));
export const alItems = (items: Item[]) => items.filter(isAlItem);
export const isTempSubjectItem = (item: Item) =>
  item.track === "al-2028" &&
  tempWorkKinds.has(item.kind) &&
  (item.kind === "subject"
    ? isTemporarySubjectId(item.id)
    : "subject" in item && isTemporarySubjectId(item.subject));
export const isWorkspaceItem = (item: Item) =>
  isAlItem(item) || isTempSubjectItem(item);
/** Active workspace records: A/L items plus temporary-subject time/plan work only (never syllabus/catch-up/reviews). */
export const workspaceItems = (items: Item[], date = dayKey()): Item[] => {
  const kept = items.filter(isWorkspaceItem);
  const existingIds = new Set(
    kept.filter((item) => item.kind === "subject").map((item) => item.id),
  );
  const activeTemp = temporarySubjects().filter(
    (subject) => !existingIds.has(subject.id) && isSubjectActiveOn(subject, date),
  );
  return activeTemp.length ? [...kept, ...activeTemp] : kept;
};
export function learningOf(topic: Topic): NonNullable<Topic["learning"]> {
  if (topic.learning) return topic.learning;
  if (topic.status === "Not started" || topic.status === "Learning")
    return topic.status;
  return topic.status === "Completed" && topic.mastery === "Strong"
    ? "Confident"
    : "Practicing";
}
export const learningStatus = (learning: NonNullable<Topic["learning"]>) =>
  learning === "Confident" ? "Completed" : learning;
const topicOrder = (a: Topic, b: Topic) =>
  a.order - b.order ||
  a.title.localeCompare(b.title) ||
  a.id.localeCompare(b.id);
export class TopicIndex {
  readonly byId: Map<string, Topic>;
  readonly children = new Map<string, Topic[]>();
  readonly leaves: Topic[];
  readonly leafIds: ReadonlySet<string>;
  private readonly byRoot = new Map<string, Topic[]>();
  constructor(topics: Topic[]) {
    this.byId = new Map(topics.map((topic) => [topic.id, topic]));
    for (const topic of [...topics].sort(topicOrder)) {
      if (topic.parent) {
        const parent = this.byId.get(topic.parent);
        if (!parent || !sameTopicContext(parent, topic)) continue;
      }
      const key = topic.parent ?? topic.subject;
      const siblings = this.children.get(key) ?? [];
      siblings.push(topic);
      this.children.set(key, siblings);
    }
    this.leaves = [...new Set(topics.map((topic) => topic.subject))]
      .sort()
      .flatMap((subject) => this.under(subject));
    this.leafIds = new Set(this.leaves.map((topic) => topic.id));
  }
  under(id: string, depth = 0): Topic[] {
    if (depth > 12) return [];
    const indexed = this.byRoot.get(id);
    if (indexed) return indexed;
    const topic = this.byId.get(id);
    if (topic?.archived) return [];
    const children = this.children.get(id);
    const leaves = children
      ? children.flatMap((child) => this.under(child.id, depth + 1))
      : topic
        ? [topic]
        : [];
    this.byRoot.set(id, leaves);
    return leaves;
  }
  breadcrumb(id: string) {
    const path: Topic[] = [];
    let topic = this.byId.get(id);
    while (topic && path.length < 12) {
      path.unshift(topic);
      topic = this.byId.get(topic.parent ?? "");
    }
    return path;
  }
}
type Topics = Topic[] | TopicIndex;
const indexOf = (topics: Topics) =>
  topics instanceof TopicIndex ? topics : new TopicIndex(topics);
export const activeLeaves = (topics: Topics) => indexOf(topics).leaves;
export const leafIdsUnder = (id: string, topics: Topics) =>
  indexOf(topics)
    .under(id)
    .map((topic) => topic.id);
export const subjectLeafOrder = (subject: string, topics: Topics) =>
  indexOf(topics).under(subject);
export const breadcrumb = (id: string, topics: Topics) =>
  indexOf(topics)
    .breadcrumb(id)
    .map((topic) => topic.title)
    .join(" / ");
export function orderedTopicIds(
  subject: string,
  topics: TopicIndex,
  ids: string[],
) {
  const selected = new Set(ids);
  const available = topics
    .under(subject)
    .filter((topic) => selected.delete(topic.id))
    .map((topic) => topic.id);
  return [...available, ...selected];
}
export function scopeSelection(
  {
    subject,
    throughId,
    rootId,
    selectedIds,
    excludedIds = [],
  }: {
    subject: string;
    throughId?: string;
    rootId?: string;
    selectedIds?: string[];
    excludedIds?: string[];
  },
  topics: Topics,
) {
  const tree = indexOf(topics);
  const selected =
    selectedIds && new Set(selectedIds.flatMap((id) => leafIdsUnder(id, tree)));
  const excluded = new Set(excludedIds.flatMap((id) => leafIdsUnder(id, tree)));
  const ids = tree
    .under(rootId ?? subject)
    .filter((topic) => topic.subject === subject)
    .map((topic) => topic.id);
  const through = throughId
    ? ids.lastIndexOf(leafIdsUnder(throughId, tree).at(-1) ?? "")
    : ids.length - 1;
  return ids
    .slice(0, through + 1)
    .filter((id) => (!selected || selected.has(id)) && !excluded.has(id));
}

export const defaultPreferences = (items: Item[]): Preferences => {
  const goals = itemsOf(alItems(items), "goal").filter(
    (goal) =>
      goal.metric === "Daily study minutes" && !goal.subject && !goal.topic,
  );
  return {
    kind: "preferences",
    track: "al-2028",
    id: "al-preferences",
    created: "2000-01-01T00:00:00.000Z",
    dailyTargetMinutes:
      goals.length === 1 && goals[0].target <= 1440 ? goals[0].target : 0,
    reviewBudgetMinutes: 60,
    reviewEstimateMinutes: 10,
    intervals: [...DEFAULT_INTERVALS],
    tuitionEnabled: {},
  };
};
export class LessonIndex {
  readonly bySubject = new Map<string, Lesson[]>();
  readonly byTopic = new Map<string, Lesson[]>();
  constructor(lessons: Lesson[]) {
    for (const lesson of [...lessons].sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.created.localeCompare(a.created) ||
        a.id.localeCompare(b.id),
    )) {
      for (const [map, key] of [
        [this.bySubject, lesson.subject],
        ...lesson.topicIds.map((id) => [this.byTopic, id] as const),
      ] as const) {
        const group = map.get(key) ?? [];
        group.push(lesson);
        map.set(key, group);
      }
    }
  }
  forTopic(topic: Topic) {
    return (this.byTopic.get(topic.id) ?? []).filter((lesson) =>
      sameTopicContext(lesson, topic),
    );
  }
}
export function coverageForTopic(
  topic: Topic,
  lessons: Lesson[] | LessonIndex,
  prefs: Preferences,
) {
  const index =
    lessons instanceof LessonIndex ? lessons : new LessonIndex(lessons);
  const coverage = (source: Source) => {
    const latest = index.bySubject
      .get(topic.subject)
      ?.find((lesson) => lesson.source === source);
    const observations = index.forTopic(topic).filter(
      (lesson) => lesson.source === source,
    );
    const missed = observations.filter(
      (lesson) =>
        lesson.attendance === "missed" &&
        !lesson.recoveryDismissedOn &&
        !lesson.caughtUpTopicIds.includes(topic.id),
    );
    const status =
      source === "tuition" && prefs.tuitionEnabled[topic.subject] === false
        ? "not-applicable"
        : observations.length
          ? "covered"
          : latest
            ? "not-recorded"
            : "unknown";
    return { status, missed, latest, observations } as const;
  };
  return { school: coverage("school"), tuition: coverage("tuition") };
}
export const dayDistance = (from: string, to: string) =>
  (Date.parse(to) - Date.parse(from)) / 86400000;
export const upcomingExams = (exams: Exam[], today: string) =>
  exams
    .filter((exam) => !exam.archived && (!exam.date || exam.date >= today))
    .sort(
      (a, b) =>
        (a.date ?? "~").localeCompare(b.date ?? "~") ||
        (a.time ?? "~").localeCompare(b.time ?? "~") ||
        a.id.localeCompare(b.id),
    );
export function examMetrics(exam: Exam, topics: Topics, today: string) {
  const tree = indexOf(topics);
  const leaves = new Set(tree.under(exam.subject).map((topic) => topic.id));
  const counts = { "Not started": 0, Learning: 0, Practicing: 0, Confident: 0 };
  let unavailable = 0,
    due = 0;
  for (const id of exam.topicIds) {
    const topic = tree.byId.get(id);
    if (!topic || !leaves.has(id) || !sameTopicContext(exam, topic)) {
      unavailable++;
      continue;
    }
    counts[learningOf(topic)]++;
    if (topic.schedule && topic.schedule.due <= today) due++;
  }
  const active = exam.topicIds.length - unavailable;
  return {
    count: exam.topicIds.length,
    counts,
    due,
    unavailable,
    active,
    days: exam.date ? dayDistance(today, exam.date) : undefined,
    confidence:
      exam.scopeStatus !== "unknown" && active
        ? counts.Confident / active
        : undefined,
  };
}

export function nextTopicSchedule(
  stage: number,
  outcome: Exclude<Item<"topicReview">["outcome"], "Learned">,
  reviewedOn: string,
  intervals: readonly number[] = DEFAULT_INTERVALS,
) {
  const next =
    outcome === "Forgot"
      ? 0
      : outcome === "Struggled"
        ? Math.max(0, stage - 1)
        : Math.min(intervals.length - 1, stage + 1);
  return {
    stage: next,
    due: shiftDay(reviewedOn, intervals[next]),
    intervalDays: intervals[next],
  };
}
export function reviewChange(
  topic: Topic,
  date: string,
  outcome: Item<"topicReview">["outcome"],
  id: string,
  intervals: Preferences["intervals"],
  approvedDue?: string,
) {
  const before = topic.schedule;
  if (outcome === "Learned" ? before : !before)
    throw new Error(
      outcome === "Learned"
        ? "This topic is already enrolled."
        : "Mark this topic as learned first.",
    );
  if (
    before &&
    (date <= before.enrolled ||
      (before.lastReviewed && date <= before.lastReviewed))
  )
    throw new Error("This topic has already been enrolled or reviewed today.");
  if (
    approvedDue !== undefined &&
    !validApprovedReviewDue(date, approvedDue)
  )
    throw new Error(
      "Choose a next revision date within 365 days after the review.",
    );
  const next =
    outcome === "Learned"
      ? { stage: 0, due: shiftDay(date, 1), intervalDays: 1 }
      : nextTopicSchedule(before!.stage, outcome, date, intervals);
  const after = {
    stage: next.stage,
    due: approvedDue ?? next.due,
    enrolled: before?.enrolled ?? date,
    lastEventId: id,
    ...(outcome === "Learned" ? {} : { lastReviewed: date }),
  };
  const learning: NonNullable<Topic["learning"]> =
    outcome === "Confident" ||
    (outcome === "Learned" && learningOf(topic) === "Confident")
      ? "Confident"
      : "Practicing";
  return {
    before,
    after,
    learning,
    intervalDays: next.intervalDays,
    sequence: (topic.revisionSeq ?? 0) + 1,
  };
}
export const dueRevisions = (topics: Topics, today: string) =>
  activeLeaves(topics)
    .filter((topic) => topic.schedule && topic.schedule.due <= today)
    .sort((a, b) => a.schedule!.due.localeCompare(b.schedule!.due));
export const reviewEstimate = (topic: Topic, prefs: Preferences) =>
  topic.reviewMinutes ?? prefs.reviewEstimateMinutes;
export function planReviewBudget(
  topics: Topic[],
  prefs: Preferences,
  spentReviewSeconds = 0,
  currentCycleMinutes?: ReadonlyMap<string, number>,
  allowSuggestions = true,
) {
  const available = Math.max(
    0,
    prefs.reviewBudgetMinutes - Math.ceil(Math.max(0, spentReviewSeconds) / 60),
  );
  let remaining = available;
  const suggested: Topic[] = [];
  let overflow = 0;
  let overflowTopic: Topic | undefined;
  if (!allowSuggestions) {
    return { suggested, overflow, overflowTopic, available: 0, remaining: 0 };
  }
  for (const topic of topics) {
    const estimate = Math.max(
      0,
      currentCycleMinutes?.get(topic.id) ?? reviewEstimate(topic, prefs),
    );
    if (!estimate) continue;
    if (estimate <= remaining) {
      suggested.push(topic);
      remaining -= estimate;
    } else if (!overflowTopic) {
      overflow = estimate - remaining;
      overflowTopic = topic;
    }
  }
  return { suggested, overflow, overflowTopic, available, remaining };
}

export const gapLabels = {
  "prerequisite": "Required for a current lesson or exam topic",
  "current-lesson": "Needed for your current or next lesson",
  "target-gap": "Behind the saved catch-up target",
  "exam-unready": "Exam scope needs study",
  "exam-review": "Exam scope review due",
  "school-backlog": "School coverage needs study",
  "tuition-backlog": "Class coverage needs study",
  "missed-school": "Missed school lesson",
  "missed-tuition": "Missed class lesson",
  weak: "Needs practice",
  "review-due": "Review due",
  continue: "Continue learning",
  "ahead-school": "Ahead of recorded school coverage",
  "ahead-tuition": "Ahead of recorded class coverage",
};
export type Gap = keyof typeof gapLabels;
export function topicGaps(
  topic: Topic,
  lessons: Lesson[] | LessonIndex,
  prefs: Preferences,
  today: string,
  exam?: Exam,
): Gap[] {
  const gaps: Gap[] = [];
  const learning = learningOf(topic);
  const unready = learning === "Not started" || learning === "Learning";
  const due = topic.schedule && topic.schedule.due <= today;
  if (exam?.topicIds.includes(topic.id) && sameTopicContext(exam, topic)) {
    if (learning !== "Confident") gaps.push("exam-unready");
    if (due) gaps.push("exam-review");
  }
  const coverage = coverageForTopic(topic, lessons, prefs);
  for (const source of sources) {
    const { status, missed } = coverage[source];
    if (status === "covered" && unready)
      gaps.push(source === "school" ? "school-backlog" : "tuition-backlog");
    if (status === "covered" && missed.length && learning !== "Confident")
      gaps.push(source === "school" ? "missed-school" : "missed-tuition");
    if (status === "not-recorded" && !unready)
      gaps.push(source === "school" ? "ahead-school" : "ahead-tuition");
  }
  if (due) gaps.push("review-due");
  if (learning === "Practicing") gaps.push("weak");
  if (learning === "Learning") gaps.push("continue");
  return gaps;
}
export function recommendations(
  topics: Topics,
  lessons: LessonIndex,
  prefs: Preferences,
  exams: Exam[],
  today: string,
) {
  const rank = ["Not started", "Learning", "Practicing", "Confident"];
  const examByTopic = new Map<string, Exam>();
  for (const exam of upcomingExams(exams, today)) {
    for (const id of exam.topicIds)
      if (!examByTopic.has(id)) examByTopic.set(id, exam);
  }
  return activeLeaves(topics)
    .flatMap((topic, order) => {
      const exam = examByTopic.get(topic.id);
      const reasons = topicGaps(topic, lessons, prefs, today, exam);
      const examDays = exam?.date ? dayDistance(today, exam.date) : Infinity;
      const urgent = examDays <= 21;
      const tiers: [number, Gap[]][] = [
        ...(exam?.scopeStatus === "confirmed" && exam.dateStatus !== "tentative"
          ? urgent
            ? ([
                [0, ["exam-unready"]],
                [1, ["exam-review"]],
              ] as [number, Gap[]][])
            : ([[2, ["exam-unready"]]] as [number, Gap[]][])
          : urgent
            ? ([[2, ["exam-unready", "exam-review"]]] as [number, Gap[]][])
            : []),
        [
          3,
          [
            "missed-school",
            "missed-tuition",
            "school-backlog",
            "tuition-backlog",
          ],
        ],
        [4, ["review-due"]],
        [5, ["weak", "continue"]],
      ];
      for (const [tier, candidates] of tiers) {
        const reason = candidates.find((candidate) =>
          reasons.includes(candidate),
        );
        if (!reason) continue;
        const learning = rank.indexOf(learningOf(topic));
        const purpose: NonNullable<Item<"session">["purpose"]> =
          reasons.includes("review-due") &&
          !(reason === "exam-unready" && learning < 2)
            ? "Revising"
            : learning < 2
              ? "Learning"
              : "Practicing";
        return [
          {
            topic,
            tier,
            reason,
            reasons,
            exam,
            examDays,
            order,
            learning,
            purpose,
          },
        ];
      }
      return [];
    })
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        a.examDays - b.examDays ||
        (a.topic.schedule?.due ?? "~").localeCompare(
          b.topic.schedule?.due ?? "~",
        ) ||
        a.learning - b.learning ||
        a.order - b.order ||
        a.topic.id.localeCompare(b.topic.id),
    );
}
export const movePlan = (task: Item<"task">, date: string): Item<"task"> => ({
  ...task,
  date,
  ...(date !== task.date
    ? { startMinute: undefined, slotMinutes: undefined, locked: undefined }
    : {}),
  carriedFrom: task.carriedFrom ?? task.date,
});
