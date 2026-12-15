import { z } from "zod";

export const tracks = {
  "al-2028": "A/L 2028",
  "ai-olympiads": "AI Olympiads",
} as const;
export const seedSubjects = {
  "al-2028": [
    "Pure Mathematics",
    "Applied Mathematics",
    "Physics",
    "Chemistry",
  ],
  "ai-olympiads": [
    "Python programming",
    "Algorithms",
    "Mathematics for AI",
    "Probability and statistics",
    "Machine learning fundamentals",
    "AI concepts",
    "Problem-solving",
    "Mock examinations",
  ],
};
export const trackSchema = z.enum(["al-2028", "ai-olympiads"]);
export type Track = keyof typeof tracks;
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const title = z.string().trim().min(1).max(200);
const body = z.string().max(20000);
const date = z.iso.date();
const moment = z.iso.datetime();
const minutes = z.number().int().min(1).max(1440);
const status = z.enum([
  "Not started",
  "Learning",
  "Practicing",
  "Revision needed",
  "Completed",
]);
const mastery = z.enum([
  "Untested",
  "Weak",
  "Developing",
  "Competent",
  "Strong",
]);
const difficulty = z.enum(["Easy", "Medium", "Hard"]);
const base = z.object({ id, created: moment });
const academic = base.extend({
  track: trackSchema,
  subject: id.optional(),
  topic: id.optional(),
});
const named = academic.extend({ title });
export const PAPERS = [
  "Class weekly paper",
  "School term test",
  "Class term test",
] as const;
export const TERMS = ["Term 1", "Term 2", "Term 3"] as const;
export const LEARNING = [
  "Not started",
  "Learning",
  "Practicing",
  "Confident",
] as const;
export const REVIEW_OUTCOMES = ["Forgot", "Struggled", "Confident"] as const;
export const DEFAULT_INTERVALS = [1, 3, 7, 14, 30, 60, 90] as const;
export const PURPOSES = ["Learning", "Practicing", "Revising"] as const;
export const ACTIVITY_TYPES = [
  "school",
  "live-class",
  "watch-recording",
  "self-study",
  "revision",
  "question-practice",
  "paper-practice",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export const activityTypeSchema = z.enum(ACTIVITY_TYPES);
export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  school: "School",
  "live-class": "Live class",
  "watch-recording": "Watch recording",
  "self-study": "Self-study",
  revision: "Revision",
  "question-practice": "Question practice",
  "paper-practice": "Paper practice",
};
const alTrack = z.literal("al-2028");
const interval = z.number().int().min(1).max(365);
export const intervalsSchema = z
  .tuple([interval, interval, interval, interval, interval, interval, interval])
  .refine(
    (days) => days[0] === 1 && days.slice(1).every((day, i) => day > days[i]),
    "Intervals must start at 1 and increase strictly.",
  );
export const scheduleSchema = z
  .object({
    stage: z.number().int().min(0).max(6),
    due: date,
    enrolled: date,
    lastEventId: id,
    lastReviewed: date.optional(),
  })
  .refine(
    (schedule) =>
      schedule.due >= schedule.enrolled &&
      (!schedule.lastReviewed || schedule.lastReviewed >= schedule.enrolled),
    "Schedule dates must be on or after enrollment.",
  );
const topicIds = (max: number, min = 0) =>
  z
    .array(id)
    .min(min)
    .max(max)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Topic selections must be unique.",
    );
const shortNote = z.string().max(500);
const recordingRate = z.union([z.literal(0.5), z.literal(0.75), z.literal(1), z.literal(1.25), z.literal(1.5), z.literal(1.75), z.literal(2)]);
export const paperStages = ["attempt", "marking", "correction"] as const;
export const paperStageSchema = z.enum(paperStages);
export type PaperStage = (typeof paperStages)[number];
export const backlogSourceSchema = z.object({
  kind: z.enum(["lesson", "lesson-recording", "lesson-catchup", "revision", "exam", "classroom", "weakness", "mistake", "continuing", "paper-marking", "paper-correction"]),
  sourceId: id,
  topicId: id.optional(),
  eventId: id.optional(),
});
export type BacklogSource = z.infer<typeof backlogSourceSchema>;
export const categories = [
  "study",
  "school",
  "tuition",
  "commute",
  "meal",
  "rest",
  "personal",
  "sleep",
] as const;
const startMinute = z.number().int().min(0).max(1439);
export const models = {
  subject: named,
  topic: named.extend({
    subject: id,
    parent: id.optional(),
    description: body.optional(),
    status,
    mastery,
    difficulty,
    minutes: minutes.optional(),
    order: z.number().int().min(0),
    revised: date.optional(),
    reference: z.url({ protocol: /^https?$/ }).optional(),
    learning: z.enum(LEARNING).optional(),
    studyNote: z.string().max(2000).optional(),
    practiceReference: shortNote.optional(),
    revisionSeq: z.number().int().nonnegative().optional(),
    schedule: scheduleSchema.optional(),
    curriculumKey: z.string().max(100).optional(),
    archived: z.boolean().optional(),
    reviewMinutes: z.number().int().min(1).max(120).optional(),
  }),
  session: academic.extend({
    subject: id,
    task: id.optional(),
    block: id.optional(),
    started: moment,
    ended: moment,
    seconds: z.number().int().positive(),
    paused: z.number().int().nonnegative(),
    mode: z.enum(["Stopwatch", "Countdown", "Pomodoro", "Manual", "Target", "Exam"]),
    recordingId: id.optional(),
    paperPracticeId: id.optional(),
    paperStage: paperStageSchema.optional(),
    targetSeconds: z.number().int().positive().max(2147483647).optional(),
    examDeadline: moment.optional(),
    rating: z.number().int().min(1).max(5).optional(),
    notes: body.optional(),
    purpose: z.enum(PURPOSES).optional(),
    activityType: activityTypeSchema.optional(),
    topicIds: topicIds(300, 1).optional(),
    planId: id.optional(),
    reviewId: id.optional(),
  }),
  plannerDay: base.extend({
    track: alTrack,
    date,
    startMinute,
    endMinute: minutes,
    focusBudgetMinutes: z.number().int().min(0).max(1440),
    blockMinutes: z.number().int().min(15).max(120),
    breakMinutes: z.number().int().min(0).max(30),
    prioritySubject: id.optional(),
  }),
  milestone: base.extend({
    track: alTrack,
    title,
    date,
    subject: id.optional(),
    topicIds: topicIds(300),
    notes: shortNote.optional(),
    completed: moment.optional(),
  }),
  task: named.extend({
    startMinute: startMinute.optional(),
    slotMinutes: minutes.optional(),
    purpose: z.enum(PURPOSES).optional(),
    activityType: activityTypeSchema.optional(),
    topicIds: topicIds(300, 1).optional(),
    backlogSource: backlogSourceSchema.optional(),
    recordingId: id.optional(),
    paperPracticeId: id.optional(),
    paperStage: paperStageSchema.optional(),
    locked: z.boolean().optional(),
    description: body.optional(),
    date: date.optional(),
    priority: z.enum(["Low", "Normal", "High"]),
    minutes: minutes.optional(),
    completed: moment.optional(),
    carriedFrom: date.optional(),
    order: z.number().int().nonnegative().optional(),
  }),
  block: named.extend({
    category: z.enum(categories).optional(),
    date,
    time: z.iso.time().length(5),
    minutes,
    task: id.optional(),
    seriesId: id.optional(),
  }),
  event: named.extend({
    date,
    time: z.iso.time().length(5).optional(),
    description: body.optional(),
    priority: z.enum(["Low", "Normal", "High"]),
    notes: body.optional(),
  }),
  assessment: named.extend({
    paper: z.enum(PAPERS).optional(),
    term: z.enum(TERMS).optional(),
    date,
    source: title.optional(),
    year: z.number().int().min(1900).max(2200).optional(),
    score: z.number().min(0),
    maximum: z.number().positive(),
    minutes: minutes.optional(),
    correct: z.number().int().nonnegative().optional(),
    incorrect: z.number().int().nonnegative().optional(),
    unanswered: z.number().int().nonnegative().optional(),
    topicIds: topicIds(300).optional(),
    notes: body.optional(),
  }),
  paperPractice: named.omit({ topic: true }).extend({
    track: alTrack,
    subject: id,
    topicIds: topicIds(300).optional(),
    source: title.optional(),
    year: z.number().int().min(1900).max(2200).optional(),
    term: z.enum(TERMS).optional(),
    paper: z.enum(PAPERS).optional(),
    intendedMinutes: minutes.optional(),
    attemptedAt: moment.optional(),
    assessmentId: id.optional(),
    correctionsReviewedAt: moment.optional(),
  }),
  problem: named.extend({
    source: title.optional(),
    reference: z.url({ protocol: /^https?$/ }).optional(),
    difficulty,
    status: z.enum([
      "Not attempted",
      "Attempted",
      "Partially solved",
      "Solved",
      "Revisit",
    ]),
    description: body.optional(),
    notes: body.optional(),
    date: date.optional(),
  }),
  attempt: academic.extend({
    problem: id,
    date,
    outcome: z.enum(["Unsolved", "Partial", "Solved"]),
    minutes,
    notes: body.optional(),
    error: title.optional(),
    score: z.number().min(0).optional(),
  }),
  mistake: named.extend({
    source: title.optional(),
    question: title.optional(),
    assessment: id.optional(),
    category: z.enum([
      "Conceptual",
      "Calculation",
      "Careless",
      "Wrong method",
      "Time management",
      "Incomplete solution",
      "Forgotten theory",
      "Programming logic",
      "Syntax",
      "Other",
    ]),
    description: body.optional(),
    cause: body.optional(),
    approach: body.optional(),
    date: date.optional(),
  }),
  retest: academic.extend({
    mistake: id,
    date,
    outcome: z.enum(["Needs practice", "Solved independently"]),
    notes: body.optional(),
  }),
  note: named.extend({
    content: body,
    pinned: z.boolean(),
    reference: z.url({ protocol: /^https?$/ }).optional(),
  }),
  deck: named,
  card: academic.extend({ deck: id, front: title, back: body.min(1) }),
  review: academic.extend({
    card: id,
    date,
    grade: z.number().int().min(0).max(5),
    ease: z.number().min(1.3),
    interval: z.number().int().min(1),
    repetitions: z.number().int().nonnegative(),
    due: date,
  }),
  goal: named.extend({
    metric: z.enum([
      "Daily study minutes",
      "Weekly study minutes",
      "Subject study time",
      "Topic completion",
      "Task completion",
      "Problem solving",
      "Assessment count",
    ]),
    target: z.number().int().positive(),
  }),
  lesson: academic.omit({ topic: true }).extend({
    quickCoverage: z.literal(true).optional(),
    track: alTrack,
    subject: id,
    source: z.enum(["school", "tuition"]),
    date,
    topicIds: topicIds(300, 1),
    attendance: z.enum(["attended", "missed", "unknown"]),
    attendanceMinutes: z.number().int().min(1).max(1440).optional(),
    caughtUpTopicIds: topicIds(300),
    notes: shortNote.optional(),
    blockId: id.optional(),
  }),
  exam: named.omit({ topic: true }).extend({
    track: alTrack,
    subject: id,
    series: z.string().max(100).optional(),
    date: date.optional(),
    time: z.iso.time().length(5).optional(),
    scopeStatus: z.enum(["unknown", "tentative", "confirmed"]),
    topicIds: topicIds(500),
    notes: shortNote.optional(),
    archived: z.boolean().optional(),
  }),
  topicReview: academic.extend({
    track: alTrack,
    subject: id,
    topic: id,
    date,
    outcome: z.enum(["Learned", ...REVIEW_OUTCOMES]),
    sequence: z.number().int().positive(),
    before: scheduleSchema.optional(),
    after: scheduleSchema,
    intervalDays: interval,
    intervalsUsed: intervalsSchema.optional(),
    minutes: minutes.optional(),
    sessionId: id.optional(),
    note: shortNote.optional(),
    correctionId: id.optional(),
  }),
  preferences: base.extend({
    track: alTrack,
    id: z.literal("al-preferences"),
    dailyTargetMinutes: z.number().int().min(0).max(1440),
    reviewBudgetMinutes: z.number().int().min(0).max(240),
    reviewEstimateMinutes: z.number().int().min(1).max(120),
    tuitionEnabled: z.record(id, z.boolean()),
    intervals: intervalsSchema,
  }),
  recording: base.extend({
    track: alTrack,
    lessonId: id,
    subject: id,
    title,
    url: z.url({ protocol: /^https?$/ }).optional(),
    durationSeconds: z.number().int().min(1).max(86400),
    playbackRate: recordingRate,
    extraLearningMinutes: z.number().int().min(0).max(1440),
    watchedSeconds: z.number().int().min(0).max(86400),
  }).superRefine((recording, ctx) => {
    if (recording.watchedSeconds > recording.durationSeconds) ctx.addIssue({ code: "custom", path: ["watchedSeconds"], message: "Playback progress cannot exceed the video duration." });
  }),
  commitmentSeries: base.extend({
    track: alTrack,
    title,
    category: z.enum(["school", "tuition", "commute", "meal", "rest", "personal", "sleep"]),
    subject: id.optional(),
    weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7).refine((days) => new Set(days).size === days.length, "Choose each weekday once."),
    startDate: date,
    endDate: date.optional(),
    startMinute,
    durationMinutes: z.number().int().min(1).max(1440),
    archived: z.boolean().optional(),
    skippedDates: z.array(date).max(366).refine((dates) => new Set(dates).size === dates.length, "Skipped dates must be unique.").optional(),
  }).superRefine((series, ctx) => {
    if (series.endDate && series.endDate < series.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must be on or after start date." });
    if (series.startMinute + series.durationMinutes > 1440) ctx.addIssue({ code: "custom", path: ["durationMinutes"], message: "Commitment must end by midnight." });
    if (series.subject && !["school", "tuition"].includes(series.category)) ctx.addIssue({ code: "custom", path: ["subject"], message: "Only school and tuition commitments can have a subject." });
  }),
};
export type Kind = keyof typeof models;
export type EditorKind = Exclude<
  Kind,
  "lesson" | "exam" | "topicReview" | "preferences" | "plannerDay" | "milestone" | "recording" | "commitmentSeries" | "paperPractice"
>;
type RecordUnion = {
  [P in Kind]: z.infer<(typeof models)[P]> & { kind: P };
}[Kind];
export type Item<K extends Kind = Kind> = Extract<RecordUnion, { kind: K }>;
export const itemSchema = z
  .discriminatedUnion("kind", [
    models.subject.extend({ kind: z.literal("subject") }),
    models.topic.extend({ kind: z.literal("topic") }),
    models.session.extend({ kind: z.literal("session") }),
    models.task.extend({ kind: z.literal("task") }),
    models.block.extend({ kind: z.literal("block") }),
    models.event.extend({ kind: z.literal("event") }),
    models.assessment.extend({ kind: z.literal("assessment") }),
    models.paperPractice.extend({ kind: z.literal("paperPractice") }),
    models.problem.extend({ kind: z.literal("problem") }),
    models.attempt.extend({ kind: z.literal("attempt") }),
    models.mistake.extend({ kind: z.literal("mistake") }),
    models.retest.extend({ kind: z.literal("retest") }),
    models.note.extend({ kind: z.literal("note") }),
    models.deck.extend({ kind: z.literal("deck") }),
    models.card.extend({ kind: z.literal("card") }),
    models.review.extend({ kind: z.literal("review") }),
    models.goal.extend({ kind: z.literal("goal") }),
    models.lesson.extend({ kind: z.literal("lesson") }),
    models.exam.extend({ kind: z.literal("exam") }),
    models.topicReview.extend({ kind: z.literal("topicReview") }),
    models.plannerDay.extend({ kind: z.literal("plannerDay") }),
    models.milestone.extend({ kind: z.literal("milestone") }),
    models.preferences.extend({ kind: z.literal("preferences") }),
    models.recording.extend({ kind: z.literal("recording") }),
    models.commitmentSeries.extend({ kind: z.literal("commitmentSeries") }),
  ])
  .superRefine((item, ctx) => {
    const reject = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (
      item.kind === "plannerDay" &&
      (item.id !== "planner-day-" + item.date ||
        item.endMinute <= item.startMinute ||
        item.focusBudgetMinutes > item.endMinute - item.startMinute)
    )
      reject("Check availability and focus budget.");
    if (item.kind === "milestone" && !item.subject && item.topicIds.length)
      reject("Choose a subject for these topics.");
    if (item.kind === "task") {
      if (
        (item.startMinute !== undefined) !== (item.slotMinutes !== undefined) ||
        (item.locked && item.startMinute === undefined) ||
        (item.startMinute !== undefined &&
          (!item.date || item.startMinute + (item.slotMinutes ?? 0) > 1440))
      )
        reject("Choose a dated slot ending by midnight.");
      if (
        item.track !== "al-2028" &&
        [item.startMinute, item.locked, item.purpose, item.activityType, item.topicIds, item.backlogSource, item.recordingId, item.paperPracticeId, item.paperStage].some(
          (v) => v !== undefined,
        )
      )
        reject("Planning is available for A/L only.");
    }
    if ((item.kind === "task" || item.kind === "session") &&
      (item.activityType !== undefined || item.topicIds !== undefined) &&
      item.track !== "al-2028")
      reject("Academic activity metadata is available for A/L only.");
    if ((item.kind === "task" || item.kind === "session") &&
      item.topicIds !== undefined && !item.subject)
      reject("Choose a subject for these topics.");
    if ((item.kind === "task" || item.kind === "session") &&
      item.topicIds !== undefined && item.topic !== undefined &&
      !item.topicIds.includes(item.topic))
      ctx.addIssue({
        code: "custom",
        path: ["topicIds"],
        message: "Include the selected legacy topic in the topic selections.",
      });
    if ((item.kind === "task" || item.kind === "session") &&
      Boolean(item.paperPracticeId) !== Boolean(item.paperStage))
      reject("Paper practice links require a stage.");
    if ((item.kind === "task" || item.kind === "session") && item.paperPracticeId &&
      (item.track !== "al-2028" || item.activityType !== "paper-practice"))
      reject("Paper practice links require the A/L Paper practice activity.");
    if (item.kind === "session" &&
      ((item.mode === "Target" && (!item.targetSeconds || item.targetSeconds <= 0)) ||
       (item.mode !== "Target" && item.targetSeconds !== undefined) ||
       (item.mode === "Exam" && !item.examDeadline) ||
       (item.mode !== "Exam" && item.examDeadline !== undefined)))
      reject("Target sessions need a positive target and Exam sessions need a fixed deadline.");
    if (item.kind === "session" &&
      ((item.recordingId !== undefined && (item.track !== "al-2028" || item.activityType !== "watch-recording")) ||
       (item.mode === "Exam" && item.examDeadline !== undefined && !Number.isFinite(Date.parse(item.examDeadline)))))
      reject("Check the session recording or exam deadline.");
    if (item.kind === "lesson" && item.attendanceMinutes !== undefined && item.attendance !== "attended")
      reject("Attendance duration is only valid for attended lessons.");
    if (item.kind === "block" && item.category) {
      const [h, m] = item.time.split(":").map(Number);
      if (item.track !== "al-2028" || h * 60 + m + item.minutes > 1440)
        reject("Commitments must end by midnight.");
      if (item.category !== "study" && (item.task || item.topic || (item.subject && !["school", "tuition"].includes(item.category))))
        reject("Personal time cannot link to study.");
    }
    if (item.kind === "block" && item.seriesId && (item.track !== "al-2028" || item.category === "study"))
      reject("Recurring commitments must be A/L scheduled commitments.");
    if (item.kind === "task" && item.recordingId && (item.track !== "al-2028" || item.activityType !== "watch-recording"))
      reject("Recording plans require the A/L Watch recording activity.");
    if (
      item.kind === "lesson" &&
      item.caughtUpTopicIds.some((id) => !item.topicIds.includes(id))
    )
      ctx.addIssue({
        code: "custom",
        path: ["caughtUpTopicIds"],
        message: "Catch-up topics must be covered by the lesson.",
      });
    if (
      item.kind === "exam" &&
      (item.scopeStatus === "unknown") !== (item.topicIds.length === 0)
    )
      ctx.addIssue({
        code: "custom",
        path: ["topicIds"],
        message: "Select topics for a tentative or confirmed scope.",
      });
    if (item.kind === "assessment") {
      const termTest = item.paper !== undefined && item.paper !== PAPERS[0];
      if (termTest !== Boolean(item.term))
        reject("Only term tests require a term.");
      if (item.paper && !item.subject) reject("Choose a subject.");
    }
    if (item.kind === "assessment" && item.score > item.maximum)
      ctx.addIssue({
        code: "custom",
        path: ["score"],
        message: "Score cannot exceed maximum marks.",
      });
    if (
      item.kind === "session" &&
      (Date.parse(item.ended) - Date.parse(item.started)) / 1000 <
        item.seconds + item.paused
    )
      ctx.addIssue({
        code: "custom",
        path: ["ended"],
        message: "The time window must contain focus and paused time.",
      });
    if (item.kind === "problem" && item.track !== "ai-olympiads")
      ctx.addIssue({
        code: "custom",
        path: ["track"],
        message: "Problems belong to AI Olympiads.",
      });
  });
const backupRecords = z.array(itemSchema).max(20000);
export const backupSchema = z.discriminatedUnion("version", [
  z.object({ version: z.literal(1), records: backupRecords }),
  z.object({ version: z.literal(2), records: backupRecords }),
]);
export const itemsOf = <K extends Kind>(items: Item[], kind: K): Item<K>[] =>
  items.filter((item): item is Item<K> => item.kind === kind);
export const makeBase = () => ({
  id: crypto.randomUUID(),
  created: new Date().toISOString(),
});
export const defaultSubjects = (): Item<"subject">[] =>
  seedSubjects["al-2028"].map((title, index) => ({
    kind: "subject",
    track: "al-2028",
    title,
    id: "al-2028-subject-" + index,
    created: "2000-01-01T00:00:00.000Z",
  }));
export function validateHierarchy(records: Item[]) {
  const subjects = new Map(itemsOf(records, "subject").map((x) => [x.id, x]));
  const topics = new Map(itemsOf(records, "topic").map((x) => [x.id, x]));
  for (const topic of topics.values()) {
    if (subjects.get(topic.subject)?.track !== topic.track)
      throw new Error("Each topic needs a subject in its academic track.");
    const visited = new Set([topic.id]);
    let parent = topic.parent;
    while (parent) {
      const node = topics.get(parent);
      if (
        !node ||
        node.subject !== topic.subject ||
        visited.has(parent) ||
        visited.size >= 12
      )
        throw new Error(
          "Invalid syllabus hierarchy. Check parent links, cycles, and the 12-level limit.",
        );
      visited.add(parent);
      parent = node.parent;
    }
  }
}
export function prepareImport(input: unknown, existing: Item[]) {
  const { records } = backupSchema.parse(input);
  const known = new Set(existing.map((x) => x.id));
  const fresh = records.filter((x) => {
    if (known.has(x.id)) return false;
    known.add(x.id);
    return true;
  });
  const merged = [...existing, ...fresh];
  validateGraph(merged, fresh, existing, true);
  const sessions = itemsOf(merged, "session").sort((a, b) =>
    a.started.localeCompare(b.started),
  );
  const newIds = new Set(fresh.map((item) => item.id));
  let lastEnd = "",
    lastImportedEnd = "";
  for (const session of sessions) {
    const imported = newIds.has(session.id);
    if (session.started < (imported ? lastEnd : lastImportedEnd))
      throw new Error("Backup contains overlapping study sessions.");
    if (session.ended > lastEnd) lastEnd = session.ended;
    if (imported && session.ended > lastImportedEnd)
      lastImportedEnd = session.ended;
  }
  const freshById = new Map(fresh.map((item) => [item.id, item]));
  const root = new Map(fresh.map((item) => [item.id, item.id]));
  const find = (id: string): string => {
    const parent = root.get(id);
    if (!parent) return id;
    if (parent === id) return id;
    const representative = find(parent);
    root.set(id, representative);
    return representative;
  };
  const connect = (a?: string, b?: string) => {
    if (a && b && freshById.has(a) && freshById.has(b)) root.set(find(a), find(b));
  };
  for (const item of fresh) {
    if (item.kind === "topicReview") {
      connect(item.id, item.topic);
      connect(item.id, item.sessionId);
    }
    if (item.kind === "topic") connect(item.id, item.parent);
    if (item.kind === "topic" && item.schedule) connect(item.id, item.schedule.lastEventId);
    if (item.kind === "session") {
      connect(item.id, item.reviewId);
      connect(item.id, item.paperPracticeId);
      connect(item.id, item.recordingId);
    }
    if (item.kind === "task") {
      connect(item.id, item.paperPracticeId);
      connect(item.id, item.recordingId);
    }
    if (item.kind === "paperPractice") connect(item.id, item.assessmentId);
    if (item.kind === "recording") connect(item.id, item.lessonId);
    if (item.kind === "lesson") connect(item.id, item.blockId);
    if (item.kind === "block") connect(item.id, item.seriesId);
    if (item.kind === "assessment") {
      const paper = itemsOf(fresh, "paperPractice").find((candidate) => candidate.assessmentId === item.id);
      connect(item.id, paper?.id);
    }
    if (item.kind === "task" && item.backlogSource) {
      connect(item.id, item.backlogSource.sourceId);
      connect(item.id, item.backlogSource.eventId);
    }
  }
  const components = new Map<string, Item[]>();
  for (const item of fresh) {
    const representative = find(item.id);
    const component = components.get(representative) ?? [];
    component.push(item);
    components.set(representative, component);
  }
  if ([...components.values()].some((group) => group.length > 400))
    throw new Error("A linked academic history exceeds the 400-record import limit.");
  const groups = [...components.values()].filter((group) => group.length > 1);
  const groupedIds = new Set(groups.flatMap((group) => group.map((item) => item.id)));
  const standaloneTopics = itemsOf(fresh, "topic").filter((topic) => !groupedIds.has(topic.id) && !topic.schedule);
  const subjectItems = itemsOf(fresh, "subject");
  const standaloneTopicIds = new Set(standaloneTopics.map((item) => item.id));
  const independent = fresh.filter((item) => !groupedIds.has(item.id) && !standaloneTopicIds.has(item.id));
  const subjects = subjectItems;
  const depth = (topic: Item<"topic">): number =>
    topic.parent
      ? 1 +
        (topicById.has(topic.parent) ? depth(topicById.get(topic.parent)!) : 0)
      : 0;
  const topicById = new Map(
    itemsOf(merged, "topic").map((topic) => [topic.id, topic]),
  );
  standaloneTopics.sort((a, b) => depth(a) - depth(b));
  const componentDepth = (group: Item[]) => Math.min(...group
    .filter((item): item is Item<"topic"> => item.kind === "topic")
    .map(depth), Number.MAX_SAFE_INTEGER);
  groups.sort((a, b) => componentDepth(a) - componentDepth(b));
  const rest = independent.filter((item) => item.kind !== "subject");
  const batch = (items: Item[]) =>
    Array.from({ length: Math.ceil(items.length / 400) }, (_, index) =>
      items.slice(index * 400, (index + 1) * 400),
    );
  const ruleReferences = (item: Item) => {
    const ids = new Set<string>();
    const add = (value?: string) => { if (value) ids.add(value); };
    if (item.kind === "paperPractice") { add(item.subject); add(item.assessmentId); }
    if (item.kind === "task" || item.kind === "session") {
      add(item.recordingId); add(item.paperPracticeId);
      if (item.kind === "task" && item.backlogSource) {
        add(item.backlogSource.sourceId); add(item.backlogSource.eventId);
      }
      if (item.kind === "session") add(item.reviewId);
    }
    if (item.kind === "topicReview") add(item.sessionId);
    if (item.kind === "lesson") add(item.blockId);
    if (item.kind === "recording") add(item.lessonId);
    if (item.kind === "block") add(item.seriesId);
    if (item.kind === "commitmentSeries") add(item.subject);
    return ids;
  };
  const plannedGroups = [...batch(subjects), ...batch(standaloneTopics), ...groups, ...batch(rest)];
  for (const group of plannedGroups) {
    const references = new Set(group.flatMap((item) => [...ruleReferences(item)]));
    if (references.size > 20 || group.some((item) => ruleReferences(item).size > 10))
      throw new Error("A linked academic history exceeds Firestore's transaction security-rule access limit. Reduce the import group size and retry before saving.");
  }
  return {
    fresh,
    duplicates: records.length - fresh.length,
    groups: plannedGroups,
  };
}
export const topicReferences = (item: Item): string[] => [...new Set([
  ...( "topic" in item && item.topic ? [item.topic] : []),
  ...( "topicIds" in item ? (item.topicIds ?? []) : []),
])];

export function sameSchedule(
  a: Item<"topic">["schedule"],
  b: Item<"topic">["schedule"],
) {
  return (
    a?.stage === b?.stage &&
    a?.due === b?.due &&
    a?.enrolled === b?.enrolled &&
    a?.lastEventId === b?.lastEventId &&
    a?.lastReviewed === b?.lastReviewed
  );
}

export function validateGraph(
  records: Item[],
  changes: Item[],
  previous: Item[],
  importing = false,
) {
  validateHierarchy(records);
  const byId = new Map(records.map((item) => [item.id, item]));
  const recordingLessons = new Set<string>();
  for (const recording of itemsOf(records, "recording")) {
    const lesson = byId.get(recording.lessonId);
    if (lesson?.kind !== "lesson" || lesson.track !== recording.track || lesson.subject !== recording.subject)
      throw new Error("A recording must match an existing lesson and subject.");
    if (recordingLessons.has(recording.lessonId)) throw new Error("Only one recording configuration can be active for a lesson.");
    recordingLessons.add(recording.lessonId);
  }
  const papers = itemsOf(records, "paperPractice");
  const linkedAssessments = new Set<string>();
  for (const paper of papers) {
    const subject = byId.get(paper.subject);
    if (subject?.kind !== "subject" || subject.track !== paper.track)
      throw new Error("A paper practice record must reference a subject in its track.");
    for (const topicId of paper.topicIds ?? []) {
      const topic = byId.get(topicId);
      if (topic?.kind !== "topic" || topic.subject !== paper.subject || topic.track !== paper.track)
        throw new Error("Paper practice topics must belong to its subject.");
    }
    if (paper.assessmentId) {
      const assessment = byId.get(paper.assessmentId);
      if (assessment?.kind !== "assessment" || assessment.track !== paper.track || assessment.subject !== paper.subject || linkedAssessments.has(assessment.id))
        throw new Error("A paper practice assessment link is missing, incompatible, or already claimed.");
      linkedAssessments.add(assessment.id);
    }
  }
  for (const item of [...itemsOf(records, "task"), ...itemsOf(records, "session")])
    if (item.paperPracticeId) {
      const paper = byId.get(item.paperPracticeId);
      if (paper?.kind !== "paperPractice" || paper.track !== item.track || paper.subject !== item.subject ||
        item.activityType !== "paper-practice" || !item.paperStage ||
        (paper.topicIds !== undefined && (item.topicIds ?? (item.topic ? [item.topic] : [])).some((topicId) => !paper.topicIds!.includes(topicId))))
        throw new Error("A paper practice activity must match its linked attempt and selected topics.");
    }
  for (const session of itemsOf(records, "session")) if (session.recordingId) {
    const recording = byId.get(session.recordingId);
    if (recording?.kind !== "recording" || recording.track !== session.track || recording.subject !== session.subject || session.activityType !== "watch-recording")
      throw new Error("A recording session must match its linked recording and subject.");
  }
  for (const series of itemsOf(records, "commitmentSeries")) if (series.subject) {
    const subject = byId.get(series.subject);
    if (subject?.kind !== "subject" || subject.track !== series.track)
      throw new Error("Choose a subject in the same academic track.");
  }
  for (const block of itemsOf(records, "block")) {
    if (block.subject) {
      const subject = byId.get(block.subject);
      if (subject?.kind !== "subject" || subject.track !== block.track || !["study", "school", "tuition"].includes(block.category ?? ""))
        throw new Error("Only a school or tuition commitment can reference a subject.");
    }
    if (block.seriesId && itemsOf(records, "commitmentSeries").every((series) => series.id !== block.seriesId))
      throw new Error("This recurring commitment series is no longer available.");
  }
  const attendanceBlocks = new Set<string>();
  for (const lesson of itemsOf(records, "lesson")) if (lesson.blockId) {
    const block = byId.get(lesson.blockId);
    if (block?.kind !== "block" || !["school", "tuition"].includes(block.category ?? "") ||
      block.date !== lesson.date || block.subject !== lesson.subject ||
      (block.category === "school" ? "school" : "tuition") !== lesson.source || attendanceBlocks.has(block.id))
      throw new Error("A lesson's scheduled class reference is incompatible or already used.");
    attendanceBlocks.add(block.id);
  }
  for (const task of itemsOf(records, "task")) if (task.recordingId) {
    const recording = byId.get(task.recordingId);
    if (recording?.kind !== "recording" || recording.subject !== task.subject)
      throw new Error("A task must reference a recording in the same subject.");
  }
  const oldById = new Map(previous.map((item) => [item.id, item]));
  const openPaperObligations = new Set<string>();
  for (const task of itemsOf(records, "task"))
    if (!task.completed && task.backlogSource &&
      (task.backlogSource.kind === "paper-marking" || task.backlogSource.kind === "paper-correction")) {
      const obligationKey = `${task.backlogSource.sourceId}:${task.backlogSource.kind}`;
      if (openPaperObligations.has(obligationKey))
        throw new Error("Only one open task can represent each paper marking or correction obligation.");
      openPaperObligations.add(obligationKey);
    }
  const deletedIds = new Set(
    previous
      .filter((item) => !byId.has(item.id))
      .map((item) => item.id),
  );
  if (
    itemsOf(records, "task").some(
      (task) =>
        (task.backlogSource &&
          (deletedIds.has(task.backlogSource.sourceId) ||
            (task.backlogSource.eventId &&
              deletedIds.has(task.backlogSource.eventId)))) ||
        (task.recordingId && deletedIds.has(task.recordingId)) ||
        (task.paperPracticeId && deletedIds.has(task.paperPracticeId)),
    )
  )
    throw new Error(
      "Cannot delete an academic record while a task references it. Update or detach the task first.",
    );
  const parents = new Set<string>();
  const oldTracked = new Set(previous.flatMap(topicReferences));
  for (const topic of itemsOf(records, "topic")) {
    if (topic.parent) parents.add(topic.parent);
    if (topic.parent && !topic.archived) {
      const parent = byId.get(topic.parent);
      if (parent?.kind === "topic" && parent.archived)
        throw new Error(
          "Archive the entire chapter, including its descendants.",
        );
    }
  }
  for (const item of changes) {
    const old = oldById.get(item.id);
    if (item.kind === "session" && item.topicIds?.length &&
      (old?.kind !== "session" || old.topic !== item.topic || (old.topicIds ?? []).join("\0") !== item.topicIds.join("\0"))) {
      if (!importing && ((item.topicIds.length === 1 && item.topic !== item.topicIds[0]) || (item.topicIds.length > 1 && item.topic !== undefined)))
        throw new Error("Use topicIds as the session selection; keep legacy topic only for a single topic.");
    }
    if (item.kind === "task" && item.backlogSource) {
      const source = byId.get(item.backlogSource.sourceId);
      const topicSource = ["revision", "classroom", "weakness", "continuing"].includes(item.backlogSource.kind);
      const obligation = ["exam", "lesson", "lesson-recording", "lesson-catchup", "mistake", "paper-marking", "paper-correction"].includes(item.backlogSource.kind);
      const compatibleTopics = source?.kind === "lesson" || source?.kind === "exam" || source?.kind === "paperPractice"
        ? source.topicIds ?? []
        : source?.kind === "mistake" && source.topic ? [source.topic] : [];
      if ((["lesson", "lesson-recording", "lesson-catchup"].includes(item.backlogSource.kind) && source?.kind !== "lesson") ||
        (item.backlogSource.kind === "exam" && source?.kind !== "exam") ||
        (item.backlogSource.kind === "mistake" && source?.kind !== "mistake") ||
        (["paper-marking", "paper-correction"].includes(item.backlogSource.kind) && (source?.kind !== "paperPractice" || source.track !== item.track || source.subject !== item.subject || item.activityType !== "paper-practice" || item.paperPracticeId !== source.id || item.paperStage !== (item.backlogSource.kind === "paper-marking" ? "marking" : "correction"))) ||
        (item.backlogSource.kind === "lesson-recording" && item.activityType !== "watch-recording") ||
        (item.backlogSource.kind === "lesson-catchup" && item.activityType === "watch-recording") ||
        (item.backlogSource.kind === "lesson-recording" && (item.recordingId === undefined || byId.get(item.recordingId)?.kind !== "recording" || (byId.get(item.recordingId) as Item<"recording">).lessonId !== item.backlogSource.sourceId)) ||
        (topicSource && (source?.kind !== "topic" || source.track !== item.track || source.subject !== item.subject || !topicReferences(item).includes(source.id))) ||
        (obligation && source && "subject" in source && source.subject !== item.subject) ||
        (obligation && compatibleTopics.length > 0 && topicReferences(item).some((topicId) => !compatibleTopics.includes(topicId))) ||
        (item.backlogSource.topicId && !topicReferences(item).includes(item.backlogSource.topicId)) ||
        (item.backlogSource.eventId && !records.some((record) => record.kind === "topicReview" && record.id === item.backlogSource!.eventId)))
        throw new Error("This task's academic backlog source is no longer available.");
    }
    if (
      item.kind === "topic" &&
      item.parent &&
      (old?.kind !== "topic" || old.parent !== item.parent)
    ) {
      const parent = oldById.get(item.parent);
      if (
        parent?.kind === "topic" &&
        (parent.schedule || oldTracked.has(parent.id)) &&
        !previous.some(
          (record) => record.kind === "topic" && record.parent === parent.id,
        )
      ) {
        throw new Error(
          "This topic already has study history. Create a sibling or add a subtopic elsewhere.",
        );
      }
    }
    if (item.kind === "plannerDay" && item.prioritySubject) {
      const subject = byId.get(item.prioritySubject);
      if (subject?.kind !== "subject" || subject.track !== item.track)
        throw new Error("Choose an A/L priority subject.");
    }
    if (
      item.kind === "block" &&
      item.task &&
      item.track === "al-2028" &&
      (!importing || item.category)
    ) {
      const task = byId.get(item.task);
      if (
        (old?.kind !== "block" ||
          old.task !== item.task ||
          old.date !== item.date) &&
        (task?.kind !== "task" ||
          task.track !== item.track ||
          task.date !== item.date ||
          task.startMinute !== undefined)
      )
        throw new Error("Link an untimed task for this date.");
    }
    if (
      item.kind === "task" &&
      item.track === "al-2028" &&
      !importing &&
      (old?.kind !== "task" ||
        old.date !== item.date ||
        old.startMinute !== item.startMinute) &&
      records.some(
        (x) =>
          x.kind === "block" &&
          x.task === item.id &&
          (item.startMinute !== undefined || x.date !== item.date),
      )
    )
      throw new Error("Edit the linked fixed block first.");
    const hasNewActivityMetadata =
      (item.kind === "task" || item.kind === "session") &&
      (item.activityType !== undefined || item.topicIds !== undefined);
    const modern =
      (item.kind === "milestone" && !!item.subject) ||
      (item.kind === "task" &&
        !!(item.subject || item.topic) &&
        !importing &&
        item.track === "al-2028" &&
        (old?.kind !== "task" ||
          old.subject !== item.subject ||
          old.topic !== item.topic)) ||
      ((item.kind === "task" || item.kind === "session") && topicReferences(item).length > 0) ||
      item.kind === "lesson" ||
      item.kind === "exam" ||
      item.kind === "topicReview" ||
      (item.kind === "assessment" && item.topicIds !== undefined) ||
      (item.kind === "session" && Boolean(item.purpose || item.reviewId)) ||
      (hasNewActivityMetadata &&
        (!!item.subject ||
          ("topicIds" in item && item.topicIds !== undefined)));
    if (
      item.kind === "preferences" &&
      Object.keys(item.tuitionEnabled).some((id) => {
        const subject = byId.get(id);
        return subject?.kind !== "subject" || subject.track !== item.track;
      })
    )
      throw new Error("Class preferences must refer to A/L subjects.");
    if (!modern || !("subject" in item)) continue;
    const subject = byId.get(item.subject ?? "");
    if (subject?.kind !== "subject" || subject.track !== item.track)
      throw new Error("Choose a subject in the same academic track.");
    const oldRefs = old ? topicReferences(old) : [];
    for (const id of topicReferences(item)) {
      const topic = byId.get(id);
      const historical =
        importing ||
        (oldRefs.includes(id) &&
          "subject" in old! &&
          old.subject === item.subject);
      if (
        topic?.kind !== "topic" ||
        topic.subject !== subject.id ||
        (parents.has(id) && (importing || !historical)) ||
        (!historical && topic.archived)
      )
        throw new Error(
          "Choose a topic in this subject that has no subtopics.",
        );
    }
  }

  for (const item of changes) {
    const old = oldById.get(item.id);
    const sourceIdentityChanged =
      (item.kind === "lesson" && old?.kind === "lesson" && (item.subject !== old.subject || item.source !== old.source || item.topicIds.join(",") !== old.topicIds.join(","))) ||
      (item.kind === "exam" && old?.kind === "exam" && (item.subject !== old.subject || item.topicIds.join(",") !== old.topicIds.join(","))) ||
      (item.kind === "mistake" && old?.kind === "mistake" && (item.subject !== old.subject || item.topic !== old.topic)) ||
      (item.kind === "topic" && old?.kind === "topic" && (item.subject !== old.subject || item.track !== old.track)) ||
      (item.kind === "recording" && old?.kind === "recording" && (item.subject !== old.subject || item.lessonId !== old.lessonId));
    if (!sourceIdentityChanged) continue;
    const dependents = itemsOf(records, "task").filter((task) =>
      (task.backlogSource?.sourceId === item.id || (item.kind === "recording" && task.recordingId === item.id)));
    for (const task of dependents) {
      const updated = changes.find((change) => change.id === task.id);
      if (updated?.kind !== "task")
        throw new Error("Update or explicitly detach open tasks before changing the academic source they reference.");
      validateGraph(records, [updated], previous, importing);
    }
  }

  const events = new Map<string, Item<"topicReview">[]>();
  for (const event of itemsOf(records, "topicReview")) {
    const topic = byId.get(event.topic);
    const session = event.sessionId ? byId.get(event.sessionId) : undefined;
    if (
      topic?.kind !== "topic" ||
      topic.subject !== event.subject ||
      topic.track !== event.track ||
      event.after.lastEventId !== event.id ||
      parents.has(event.topic) ||
      (event.sessionId &&
        (session?.kind !== "session" ||
          session.subject !== topic.subject ||
          session.track !== topic.track ||
          session.purpose !== "Revising" ||
          !topicReferences(session).includes(topic.id)))
    )
      throw new Error(
        "The backup has an incompatible topic review or session link.",
      );
    const group = events.get(topic.id) ?? [];
    group.push(event);
    events.set(topic.id, group);
  }
  for (const topic of itemsOf(records, "topic")) {
    const group = (events.get(topic.id) ?? []).sort(
      (a, b) => a.sequence - b.sequence,
    );
    const last = group.at(-1);
    if (!topic.schedule && !last) continue;
    if (
      !last ||
      !sameSchedule(topic.schedule, last.after) ||
      topic.revisionSeq !== last.sequence
    )
      throw new Error("The topic schedule conflicts with its review history.");
    let prior: Item<"topicReview"> | undefined;
    for (const event of group) {
      const expectedStage =
        event.outcome === "Confident"
          ? Math.min(6, (prior?.after.stage ?? 0) + 1)
          : event.outcome === "Struggled"
            ? Math.max(0, (prior?.after.stage ?? 0) - 1)
            : 0;
      const expectedDue = new Date(
        Date.parse(event.date) + event.intervalDays * 86400000,
      )
        .toISOString()
        .slice(0, 10);
      if (
        (event.outcome === "Learned") !== !prior ||
        !sameSchedule(event.before, prior?.after) ||
        (prior &&
          (event.date <= prior.date || event.sequence <= prior.sequence)) ||
        event.after.enrolled !== (prior?.after.enrolled ?? event.date) ||
        event.after.lastReviewed !== (prior ? event.date : undefined) ||
        event.after.stage !== expectedStage ||
        event.after.due !== expectedDue ||
        event.intervalDays !==
          (event.intervalsUsed ?? DEFAULT_INTERVALS)[expectedStage]
      )
        throw new Error("The backup has inconsistent review history.");
      prior = event;
    }
  }
  for (const session of itemsOf(records, "session")) {
    if (!session.reviewId) continue;
    const event = byId.get(session.reviewId);
    if (event?.kind !== "topicReview" || event.sessionId !== session.id)
      throw new Error("The backup has a session without its review.");
  }
}
