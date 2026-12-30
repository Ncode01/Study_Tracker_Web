import { z } from "zod";
import { equal } from "./equal";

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
const alTrack = z.literal("al-2028");
export const MAX_REVIEW_INTERVAL_DAYS = 365;
const interval = z.number().int().min(1).max(MAX_REVIEW_INTERVAL_DAYS);
export function validApprovedReviewDue(reviewedOn: string, approvedDue: string) {
  const days = (Date.parse(approvedDue) - Date.parse(reviewedOn)) / 86400000;
  return (
    date.safeParse(approvedDue).success &&
    days >= 1 &&
    days <= MAX_REVIEW_INTERVAL_DAYS
  );
}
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
    cycle: z.number().int().positive().optional(),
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
export const dayTypes = ["school", "absent", "holiday", "free", "rest", "custom"] as const;
export const dayTypeSchema = z.enum(dayTypes);
const routineMinute = z.number().int().min(0).max(1439);
export const personalRoutineSchema = z
  .object({
    schoolWeekdays: z
      .array(z.number().int().min(1).max(7))
      .max(7)
      .refine((days) => new Set(days).size === days.length, "Choose each school day once."),
    wakeMinute: routineMinute,
    leaveMinute: routineMinute,
    returnMinute: routineMinute,
    schoolStudyStartMinute: routineMinute,
    schoolStudyEndMinute: routineMinute,
    bedtimeMinute: routineMinute,
    nonSchoolStudyStartMinute: routineMinute.optional(),
    nonSchoolStudyEndMinute: routineMinute.optional(),
  })
  .superRefine((routine, ctx) => {
    if (
      !(
        routine.wakeMinute < routine.leaveMinute &&
        routine.leaveMinute < routine.returnMinute &&
        routine.returnMinute <= routine.schoolStudyStartMinute &&
        routine.schoolStudyStartMinute < routine.schoolStudyEndMinute &&
        routine.schoolStudyEndMinute <= routine.bedtimeMinute
      )
    )
      ctx.addIssue({
        code: "custom",
        path: ["schoolStudyStartMinute"],
        message: "Times must follow wake up, leave, return, study, and bedtime in order.",
      });
    const nonSchoolStart = routine.nonSchoolStudyStartMinute;
    const nonSchoolEnd = routine.nonSchoolStudyEndMinute;
    if ((nonSchoolStart === undefined) !== (nonSchoolEnd === undefined))
      ctx.addIssue({
        code: "custom",
        path: [
          nonSchoolStart === undefined
            ? "nonSchoolStudyStartMinute"
            : "nonSchoolStudyEndMinute",
        ],
        message: "Set both non-school study times or leave both blank.",
      });
    if (
      nonSchoolStart !== undefined &&
      nonSchoolEnd !== undefined &&
      !(routine.wakeMinute <= nonSchoolStart &&
        nonSchoolStart < nonSchoolEnd &&
        nonSchoolEnd <= routine.bedtimeMinute)
    )
      ctx.addIssue({
        code: "custom",
        path: ["nonSchoolStudyStartMinute"],
        message: "The non-school study window must fit between wake up and bedtime.",
      });
  });
export type PersonalRoutine = z.infer<typeof personalRoutineSchema>;
export type DayType = z.infer<typeof dayTypeSchema>;
export const studyTimeClassifications = [
  "independent-study", "formal-class", "supervised-paper", "logistics",
] as const;
export const commitmentActivities = [
  "tuition", "paper", "required-recording", "optional-recording", "personal", "travel",
] as const;
const durationMinutes = minutes.optional();
const travelPart = z.number().int().min(0).max(720);
const travelEstimate = z.strictObject({
  estimateMinutes: travelPart,
  beforeMinutes: travelPart.optional(),
  afterMinutes: travelPart.optional(),
}).refine(
  (travel) => (travel.beforeMinutes ?? 0) + (travel.afterMinutes ?? 0) <= travel.estimateMinutes,
  "The travel split exceeds the total estimate.",
);
export const commitmentRuleSchema = z.strictObject({
  from: date,
  until: date.optional(),
  weekday: z.number().int().min(1).max(7).optional(),
  startMinute: startMinute.optional(),
  durationMinutes,
  maximumMinutes: durationMinutes,
  fixed: z.boolean(),
  hint: shortNote.optional(),
  travel: travelEstimate.optional(),
});
const placement = z.strictObject({
  date,
  startMinute: startMinute.optional(),
  durationMinutes,
});
const occurrenceOutcomes = ["attended", "missed", "written", "partial", "completed", "skipped"] as const;
const sourceWork = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("recovery"), id }),
  z.strictObject({ kind: z.literal("recording"), id }),
]);
export const models = {
  subject: named.extend({
    temporary: z.boolean().optional(),
    until: date.optional(),
  }),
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
    prerequisiteIds: topicIds(30).optional(),
  }),
  session: academic.extend({
    subject: id,
    task: id.optional(),
    block: id.optional(),
    started: moment,
    ended: moment,
    seconds: z.number().int().positive(),
    paused: z.number().int().nonnegative(),
    intervals: z.array(z.strictObject({ start: moment, end: moment })).min(1).optional(),
    work: sourceWork.optional(),
    paperStudy: z.strictObject({ assessment: id, activity: z.enum(["correction", "retest"]) }).optional(),
    resolved: z.literal(true).optional(),
    recoveredTopicIds: topicIds(300).optional(),
    topicIds: topicIds(300).optional(),
    mode: z.enum(["Stopwatch", "Countdown", "Pomodoro", "Manual"]),
    rating: z.number().int().min(1).max(5).optional(),
    notes: body.optional(),
    purpose: z.enum(PURPOSES).optional(),
    planId: id.optional(),
    reviewId: id.optional(),
    revisionCycle: z.number().int().nonnegative().optional(),
    classification: z.enum(studyTimeClassifications).optional(),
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
    locked: z.boolean().optional(),
    description: body.optional(),
    date: date.optional(),
    priority: z.enum(["Low", "Normal", "High"]),
    minutes: minutes.optional(),
    completed: moment.optional(),
    carriedFrom: date.optional(),
    order: z.number().int().nonnegative().optional(),
    assessment: id.optional(),
    retestOf: id.optional(),
    revisionCycle: z.number().int().nonnegative().optional(),
    work: sourceWork.optional(),
  }),
  block: named.extend({
    category: z.enum(categories).optional(),
    date,
    time: z.iso.time().length(5),
    minutes,
    task: id.optional(),
  }),
  event: named.extend({
    date,
    durationMinutes,
    time: z.iso.time().length(5).optional(),
    description: body.optional(),
    priority: z.enum(["Low", "Normal", "High"]),
    notes: body.optional(),
  }),
  assessment: named.extend({
    occurrence: id.optional(),
    paper: z.enum(PAPERS).optional(),
    term: z.enum(TERMS).optional(),
    date,
    source: title.optional(),
    year: z.number().int().min(1900).max(2200).optional(),
    score: z.number().min(0).optional(),
    maximum: z.number().positive().optional(),
    minutes: minutes.optional(),
    correct: z.number().int().nonnegative().optional(),
    incorrect: z.number().int().nonnegative().optional(),
    unanswered: z.number().int().nonnegative().optional(),
    topicIds: topicIds(300).optional(),
    notes: body.optional(),
    correction: z
      .strictObject({
        minutes: minutes.optional(),
        completedOn: date.optional(),
      })
      .optional(),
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
    previousAssessment: z.object({ id, title }).optional(),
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
    occurrence: id.optional(),
    quickCoverage: z.literal(true).optional(),
    track: alTrack,
    subject: id,
    source: z.enum(["school", "tuition"]),
    date,
    topicIds: topicIds(300),
    attendance: z.enum(["attended", "missed", "unknown"]),
    caughtUpTopicIds: topicIds(300),
    caughtUpDates: z.record(id, date).optional(),
    recoveryMinutes: minutes.optional(),
    recoveryDismissedOn: date.optional(),
    recoveryDismissalReason: shortNote.optional(),
    resource: z.url({ protocol: /^https?$/ }).optional(),
    notes: shortNote.optional(),
  }),
  exam: named.omit({ topic: true }).extend({
    track: alTrack,
    subject: id,
    series: z.string().max(100).optional(),
    date: date.optional(),
    time: z.iso.time().length(5).optional(),
    durationMinutes,
    scopeStatus: z.enum(["unknown", "tentative", "confirmed"]),
    dateStatus: z.enum(["tentative", "confirmed"]).optional(),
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
    approvedDue: date.optional(),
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
    personalRoutine: personalRoutineSchema.optional(),
    dayOverrides: z.record(date, dayTypeSchema).optional(),
  }),
  commitment: base.extend({
    id: id.max(80),
    track: alTrack,
    title,
    subject: id.optional(),
    subjectGroup: z.literal("combined-maths").optional(),
    activity: z.enum(commitmentActivities),
    rules: z.array(commitmentRuleSchema).min(1).max(100),
  }),
  learningEvidence: base.extend({
    track: alTrack,
    topicIdentity: id,
    curriculumKey: z.string().max(100).optional(),
    subject: id,
    previous: z.enum(LEARNING),
    resulting: z.enum(LEARNING),
    source: z.enum(["studies", "focus", "enrollment", "archive"]),
    sessionId: id.optional(),
  }),
  learningBaseline: base.extend({
    track: alTrack,
    id: z.literal("learning-baseline"),
    ready: z.array(z.string().max(100)).max(2000),
  }),
  academicTarget: base.extend({
    track: alTrack,
    target: id,
    previous: id.optional(),
    title,
    start: date,
    deadline: date,
    subjectScope: z.string().max(80),
    curriculumScope: z.string().max(100),
    curriculumVersion: z.string().max(60),
    weightVersion: z.string().max(60),
    scope: z.array(z.strictObject({
      key: z.string().min(1).max(100),
      subject: id,
      periods: z.number().positive().max(610).nullable(),
    })).min(1).max(2000),
    coverage: z.number().int().min(1).max(100),
    rounds: z.number().int().min(0).max(3),
    baselinePeriods: z.number().nonnegative(),
    baselineRevision: z.number().nonnegative().optional(),
    baselineSubjects: z.record(id, z.number().nonnegative()).optional(),
    plannedCapacity: z.array(z.strictObject({ date, minutes: z.number().nonnegative().max(1440) })).max(367).optional(),
    learningHours: z.number().positive().max(24),
    revisionHours: z.number().positive().max(24),
    buffer: z.number().int().min(0).max(100),
    observationDays: z.number().int().min(7).max(90),
    overrides: z.boolean(),
    archived: z.boolean(),
  }),
  occurrence: base.extend({
    track: alTrack,
    series: id.max(80),
    originalDate: date,
    placement: placement.optional(),
    cancelled: z.literal(true).optional(),
    outcome: z.enum(occurrenceOutcomes).optional(),
    actualMinutes: minutes.optional(),
    outcomeOn: date.optional(),
    topicIds: topicIds(100).optional(),
    execution: z.array(z.strictObject({ date, minutes })).min(1).max(100).optional(),
    resource: z.url({ protocol: /^https?$/ }).optional(),
  }),
};
export type Kind = keyof typeof models;
export type EditorKind = Exclude<
  Kind,
  "lesson" | "exam" | "topicReview" | "preferences" | "plannerDay" | "milestone" |
  "commitment" | "occurrence" | "learningEvidence" | "learningBaseline" | "academicTarget"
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
    models.commitment.extend({ kind: z.literal("commitment") }),
    models.learningEvidence.extend({ kind: z.literal("learningEvidence") }),
    models.learningBaseline.extend({ kind: z.literal("learningBaseline") }),
    models.academicTarget.extend({ kind: z.literal("academicTarget") }),
    models.occurrence.extend({ kind: z.literal("occurrence") }),
  ])
  .superRefine((item, ctx) => {
    const reject = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (item.kind === "learningEvidence" && item.previous === item.resulting)
      reject("Learning evidence requires a state transition.");
    if (item.kind === "learningBaseline" && new Set(item.ready).size !== item.ready.length)
      reject("Repeated baseline curriculum keys.");
    if (item.kind === "academicTarget" && (item.start > item.deadline ||
        new Set(item.scope.map(({ key }) => key)).size !== item.scope.length ||
        (item.plannedCapacity && (new Set(item.plannedCapacity.map(({ date }) => date)).size !== item.plannedCapacity.length ||
          item.plannedCapacity.some((day, i) => day.date < item.start || day.date > item.deadline ||
            (i > 0 && day.date <= item.plannedCapacity![i - 1].date)))) ||
        item.baselinePeriods > item.scope.reduce((total, row) => total + (row.periods ?? 0), 0) + 0.000001))
      reject("Invalid target dates, scope or baseline.");
    if (item.kind === "session" && item.recoveredTopicIds && item.work?.kind !== "recovery")
      reject("Recovered scope must reference the missed lesson.");
    if (item.kind === "lesson" && !item.topicIds.length &&
        (item.attendance === "attended" || item.quickCoverage || item.occurrence || item.recoveryDismissedOn))
      reject("Choose taught scope for this lesson.");
    if (item.kind === "task" && Number(Boolean(item.work)) + Number(Boolean(item.assessment)) + Number(Boolean(item.retestOf)) + Number(item.revisionCycle !== undefined) > 1)
      reject("A placement can reference one originating obligation.");
    if (item.kind === "session" && item.intervals) {
      let end = Date.parse(item.started);
      let duration = 0;
      for (const interval of item.intervals) {
        const start = Date.parse(interval.start);
        const next = Date.parse(interval.end);
        if (start < end || next <= start || next > Date.parse(item.ended))
          reject("Study intervals must be ordered, disjoint and inside the session.");
        duration += next - start;
        end = next;
      }
      if (Math.floor(duration / 1000) !== item.seconds)
        reject("Study intervals must agree with the active duration.");
    }
    if (
      item.kind === "commitment" &&
      ((item.subject && item.subjectGroup) || item.rules.some((rule, index) =>
        (index > 0 && item.rules[index - 1].from >= rule.from) ||
        (rule.until !== undefined && rule.until < rule.from) ||
        (rule.startMinute !== undefined &&
          (rule.weekday === undefined || rule.startMinute + (rule.durationMinutes ?? 0) > 1440)) ||
        (rule.maximumMinutes !== undefined &&
          (rule.durationMinutes === undefined || rule.maximumMinutes < rule.durationMinutes))
      ))
    )
      reject("Check the commitment's subject, effective dates and time estimates.");
    if (item.kind === "occurrence") {
      if (item.id !== item.series + "-" + item.originalDate)
        reject("The occurrence must retain its original series and date.");
      if ((item.outcome === undefined) !== (item.outcomeOn === undefined))
        reject("Record an outcome and its date together.");
      if (item.actualMinutes !== undefined && (!item.outcome || item.outcome === "missed" || item.outcome === "skipped"))
        reject("Record actual minutes only for work that took place.");
      if (item.execution && (
        item.actualMinutes !== undefined || !item.outcomeOn ||
        (item.outcome !== "partial" && item.outcome !== "completed") ||
        new Set(item.execution.map((entry) => entry.date)).size !== item.execution.length ||
        item.execution.some((entry) => entry.date > item.outcomeOn!)
      ))
        reject("Record one duration per viewing date up to the outcome date.");
      if (item.cancelled && (item.placement || item.outcome))
        reject("A cancelled occurrence cannot have a placement or an outcome.");
      if (item.placement?.startMinute !== undefined &&
        (item.placement.durationMinutes === undefined ||
          item.placement.startMinute + item.placement.durationMinutes > 1440))
        reject("Set both a start time and a duration within the day.");
    }
    if (item.kind === "lesson" && item.occurrence &&
      (item.source !== "tuition" || item.attendance !== "unknown"))
      reject("Linked lessons use their occurrence for attendance.");
    if ((item.kind === "exam" || item.kind === "event") && item.durationMinutes !== undefined) {
      const [hours, mins] = item.time?.split(":").map(Number) ?? [];
      if (!item.time || hours * 60 + mins + item.durationMinutes > 1440)
        reject("Set a timed commitment within the day.");
    }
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
      if (item.revisionCycle !== undefined && (!item.topic || item.purpose !== "Revising"))
        reject("Link a revision placement to its topic and cycle.");
      if (
        (item.startMinute !== undefined) !== (item.slotMinutes !== undefined) ||
        (item.locked && item.startMinute === undefined) ||
        (item.startMinute !== undefined &&
          (!item.date || item.startMinute + (item.slotMinutes ?? 0) > 1440))
      )
        reject("Choose a dated slot ending by midnight.");
      if (
        item.track !== "al-2028" &&
        [item.startMinute, item.locked, item.purpose].some(
          (v) => v !== undefined,
        )
      )
        reject("Planning is available for A/L only.");
    }
    if (item.kind === "block" && item.category) {
      const [h, m] = item.time.split(":").map(Number);
      if (item.track !== "al-2028" || h * 60 + m + item.minutes > 1440)
        reject("Commitments must end by midnight.");
      if (
        item.category !== "study" &&
        (item.task || item.subject || item.topic)
      )
        reject("Personal time cannot link to study.");
    }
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
      if (item.paper && !item.subject && !item.occurrence) reject("Choose a subject.");
      if (item.correction && item.track !== "al-2028")
        reject("Paper corrections belong to A/L assessments.");
      const completedOn = item.correction?.completedOn;
      if (completedOn && completedOn < item.date)
        ctx.addIssue({
          code: "custom",
          path: ["date"],
          message:
            "Date written must be on or before the correction completion date.",
        });
    }
    if (item.kind === "assessment" &&
      ((item.score === undefined) !== (item.maximum === undefined) ||
      (item.score !== undefined && item.maximum !== undefined && item.score > item.maximum)))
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
  z.object({ version: z.literal(3), records: backupRecords }),
]);
export const itemsOf = <K extends Kind>(items: Item[], kind: K): Item<K>[] =>
  items.filter((item): item is Item<K> => item.kind === kind);
export const makeBase = () => ({
  id: crypto.randomUUID(),
  created: new Date().toISOString(),
});
export const AI_OLYMPIAD_SUBJECT_ID = "al-2028-temp-ai-olympiad";
export const AI_OLYMPIAD_UNTIL = "2027-01-24";
export const isTemporarySubjectId = (id?: string) =>
  id === AI_OLYMPIAD_SUBJECT_ID;
export const isSubjectActiveOn = (
  subject: Pick<Item<"subject">, "id" | "temporary" | "until">,
  date: string,
) => !subject.until || date <= subject.until;
export const temporarySubjects = (): Item<"subject">[] => [
  {
    kind: "subject",
    track: "al-2028",
    title: "AI Olympiad",
    id: AI_OLYMPIAD_SUBJECT_ID,
    created: "2026-12-29T00:00:00.000Z",
    temporary: true,
    until: AI_OLYMPIAD_UNTIL,
  },
];
export const defaultSubjects = (): Item<"subject">[] =>
  seedSubjects["al-2028"].map((title, index) => ({
    kind: "subject",
    track: "al-2028",
    title,
    id: "al-2028-subject-" + index,
    created: "2000-01-01T00:00:00.000Z",
  }));
export function hierarchyProblems(records: Item[]) {
  const subjects = new Map(itemsOf(records, "subject").map((x) => [x.id, x]));
  const topics = new Map(itemsOf(records, "topic").map((x) => [x.id, x]));
  const problems = new Map<string, string>();
  for (const topic of topics.values()) {
    if (subjects.get(topic.subject)?.track !== topic.track)
      problems.set(topic.id, "Each topic needs a subject in its academic track.");
    const visited = new Set([topic.id]);
    let parent = topic.parent;
    while (parent) {
      const node = topics.get(parent);
      if (
        !node ||
        node.subject !== topic.subject ||
        node.track !== topic.track ||
        visited.has(parent) ||
        visited.size >= 12
      ) {
        problems.set(
          topic.id,
          "Invalid syllabus hierarchy. Check parent links, cycles, and the 12-level limit.",
        );
        break;
      }
      if (node.archived && !topic.archived)
        problems.set(topic.id, "Archive the entire chapter, including its descendants.");
      visited.add(parent);
      parent = node.parent;
    }
  }
  return problems;
}
export function validateHierarchy(records: Item[]) {
  const problem = hierarchyProblems(records).values().next().value;
  if (problem) throw new Error(problem);
}
export function validateHierarchyChange(records: Item[], previous: Item[]) {
  rejectNewProblems(hierarchyProblems, records, previous);
}
export const topicReferences = (item: Item): string[] => [
  ...("topic" in item && item.topic ? [item.topic] : []),
  ...("topicIds" in item ? (item.topicIds ?? []) : []),
];

export const sameTopicContext = (
  item: { track: Track; subject?: string },
  topic: Item<"topic">,
) =>
  item.track === topic.track &&
  (item.subject === undefined || item.subject === topic.subject);

export function requiresLeaf(item: Item) {
  return (
    item.kind === "lesson" ||
    item.kind === "occurrence" ||
    item.kind === "exam" ||
    item.kind === "topicReview" ||
    item.kind === "milestone" ||
    (item.kind === "assessment" && item.topicIds !== undefined) ||
    (item.kind === "task" && item.track === "al-2028") ||
    (item.kind === "session" && Boolean(item.purpose || item.reviewId))
  );
}

export function topicLinkProblem(
  item: Item,
  topic: Item | undefined,
  hasChildren: boolean,
) {
  if (topic?.kind !== "topic") return "Topic is missing";
  if (!sameTopicContext(item, topic)) return "Topic belongs to a different subject or track";
  if (hasChildren && requiresLeaf(item)) return "Topic has subtopics";
}

export function newTopicReferences(item: Item, old?: Item) {
  const sameContext = old?.kind === item.kind &&
    old.track === item.track &&
    ("subject" in old ? old.subject : undefined) === ("subject" in item ? item.subject : undefined) &&
    (!requiresLeaf(item) || requiresLeaf(old));
  const previous = new Set(sameContext ? topicReferences(old) : []);
  return [...new Set(topicReferences(item))].filter((id) => !previous.has(id));
}

export function topicRelationshipIssues(records: Item[]) {
  const byId = new Map(records.map((item) => [item.id, item]));
  const parents = new Set(itemsOf(records, "topic").map((topic) => topic.parent));
  return records.flatMap((item) =>
    [...new Set(topicReferences(item))].flatMap((id) => {
      const problem = topicLinkProblem(item, byId.get(id), parents.has(id));
      return problem ? [{ id: item.id, topic: id, problem }] : [];
    }),
  );
}

export function validateTopicIdentity(
  topic: Item<"topic">,
  previous: Item<"topic">,
  tracked: boolean,
) {
  if (
    (topic.subject !== previous.subject || topic.track !== previous.track) &&
    (tracked || hasTopicHistory(previous))
  )
    throw new Error(
      "This topic has study history or linked records. Keep it in its original subject and create a new topic if needed.",
    );
}

export function hasTopicHistory(topic: Item<"topic">) {
  return Boolean(
    topic.schedule ||
    topic.revisionSeq ||
    topic.revised ||
    topic.studyNote?.trim() ||
    topic.practiceReference?.trim() ||
    (topic.learning ? topic.learning !== "Not started" : topic.status !== "Not started") ||
    topic.mastery !== "Untested",
  );
}

export function assessmentLinkProblem(mistake: Item<"mistake">, assessment?: Item) {
  if (!mistake.assessment) return;
  if (assessment?.kind !== "assessment") return "Assessment is unavailable";
  if (
    assessment.track !== mistake.track ||
    (assessment.subject && mistake.subject && assessment.subject !== mistake.subject)
  )
    return "Assessment belongs to another subject or track";
}

export function changedAssessmentLink(item: Item<"mistake">, old?: Item) {
  return !!item.assessment && (
    old?.kind !== "mistake" || old.assessment !== item.assessment ||
    old.track !== item.track || old.subject !== item.subject
  );
}

export function detachAssessment(mistake: Item<"mistake">, assessment: Item<"assessment">) {
  const { assessment: linked, ...record } = mistake;
  if (linked !== assessment.id) return mistake;
  return { ...record, previousAssessment: { id: assessment.id, title: assessment.title } };
}

export function revisionCycleOf(topic: Item<"topic">) {
  return topic.schedule?.cycle ?? topic.revisionSeq ?? 0;
}
export function sameSchedule(
  a: Item<"topic">["schedule"],
  b: Item<"topic">["schedule"],
) {
  return (
    a?.stage === b?.stage &&
    a?.due === b?.due &&
    a?.enrolled === b?.enrolled &&
    a?.lastEventId === b?.lastEventId &&
    a?.lastReviewed === b?.lastReviewed &&
    a?.cycle === b?.cycle
  );
}

export const weekdayOf = (date: string) =>
  new Date(date + "T00:00:00Z").getUTCDay() || 7;

export function commitmentRuleFor(series: Item<"commitment">, date: string) {
  const rule = series.rules.filter((rule) => rule.from <= date).at(-1);
  return rule && (!rule.until || date <= rule.until) ? rule : undefined;
}

export function commitmentOccurrenceRule(series: Item<"commitment">, date: string) {
  const weekday = weekdayOf(date);
  return series.rules.filter((rule) =>
    rule.from <= date && (!rule.until || date <= rule.until) &&
    (rule.weekday ?? 1) === weekday).at(-1);
}

function subjectName(subject: Item | undefined) {
  return subject?.kind === "subject" ? subject.title.trim().toLowerCase() : "";
}

function allowedOutcome(activity: Item<"commitment">["activity"], outcome: Item<"occurrence">["outcome"]) {
  if (!outcome) return true;
  if (outcome === "skipped") return activity === "paper" || activity.endsWith("-recording");
  switch (activity) {
    case "tuition": return outcome === "attended" || outcome === "missed";
    case "paper": return outcome === "written" || outcome === "missed";
    case "required-recording":
    case "optional-recording": return outcome === "partial" || outcome === "completed";
    default: return outcome === "completed";
  }
}

export function academicRelationshipIssues(records: Item[]) {
  const issues = new Map<string, string>();
  const byId = new Map(records.map((item) => [item.id, item]));
  const correctionTasks = new Map<string, string>();
  const revisionTasks = new Map<string, string>();
  const workPlacements = new Map<string, string>();
  const prerequisiteCounts = new Map<string, number>();
  const nextTopics = new Map<string, string[]>();
  const parentTopics = new Set(itemsOf(records, "topic").map((item) => item.parent));
  for (const item of records) {
    if (item.kind === "topic" && item.prerequisiteIds?.length) {
      prerequisiteCounts.set(item.id, item.prerequisiteIds.length);
      for (const id of item.prerequisiteIds) {
        const target = byId.get(id);
        if (target?.kind !== "topic" || target.track !== item.track || target.archived)
          issues.set(item.id, "Choose active prerequisite topics in the same track");
        const next = nextTopics.get(id) ?? [];
        next.push(item.id);
        nextTopics.set(id, next);
      }
    }
    if (item.kind === "commitment" && item.subject) {
      const subject = byId.get(item.subject);
      if (subject?.kind !== "subject" || subject.track !== item.track)
        issues.set(item.id, "The commitment's subject is missing");
    }
    if (item.kind === "occurrence") {
      const series = byId.get(item.series);
      if (series?.kind !== "commitment" || !commitmentOccurrenceRule(series, item.originalDate))
        issues.set(item.id, "The original occurrence does not belong to this series");
      else if (!allowedOutcome(series.activity, item.outcome))
        issues.set(item.id, "The outcome does not match this type of commitment");
      else if ((item.execution || item.topicIds?.length) && !series.activity.endsWith("-recording"))
        issues.set(item.id, "Viewing history and scope belong to recordings");
      else if (item.topicIds?.some((id) => {
        const topic = byId.get(id);
        const subject = topic?.kind === "topic" ? topic.subject : undefined;
        const name = subjectName(byId.get(subject ?? ""));
        return parentTopics.has(id) || topic?.kind !== "topic" || topic.track !== series.track ||
          (series.subjectGroup ? name !== "pure mathematics" && name !== "applied mathematics" : subject !== series.subject);
      }))
        issues.set(item.id, "Recording scope must use leaf topics in the commitment's subject");
    }
    if ((item.kind === "lesson" || item.kind === "assessment") && item.occurrence) {
      const occurrence = byId.get(item.occurrence);
      const series = occurrence?.kind === "occurrence" ? byId.get(occurrence.series) : undefined;
      const name = subjectName(byId.get(item.subject ?? ""));
      const math = name === "pure mathematics" ? "lp-" : name === "applied mathematics" ? "la-" : undefined;
      const prefix = item.kind === "assessment" ? "result-" :
        series?.kind === "commitment" && series.subjectGroup ? math : "lesson-";
      if (
        occurrence?.kind !== "occurrence" || occurrence.cancelled ||
        series?.kind !== "commitment" || series.track !== item.track ||
        item.id !== prefix + occurrence.id ||
        (series.subjectGroup
          ? !math && (item.kind !== "assessment" || item.subject !== undefined)
          : series.subject !== item.subject) ||
        (item.kind === "assessment"
          ? series.activity !== "paper" || occurrence.outcome !== "written" ||
            item.date !== occurrence.outcomeOn || item.minutes !== undefined
          : series.activity !== "tuition")
      )
        issues.set(item.id, "The academic record does not match its linked occurrence");
    }
    if ((item.kind === "task" || item.kind === "session") && item.work) {
      const source = byId.get(item.work.id);
      if (item.work.kind === "recovery") {
        if (source?.kind !== "lesson" || (item.track !== source.track || item.subject !== source.subject) ||
            (item.topic && !source.topicIds.includes(item.topic)) ||
            (item.kind === "session" && item.recoveredTopicIds?.some((id) => !source.topicIds.includes(id))))
          issues.set(item.id, "Recovery must reference the original lesson and its scope");
      } else {
        const series = source?.kind === "occurrence" ? byId.get(source.series) : undefined;
        const name = subjectName(byId.get(item.subject ?? ""));
        if (series?.kind !== "commitment" || !series.activity.endsWith("-recording") ||
            series.track !== item.track ||
            (series.subjectGroup ? name !== "pure mathematics" && name !== "applied mathematics" : item.subject !== series.subject) ||
            (item.kind === "session" && item.classification !==
              (series.activity === "required-recording" ? "formal-class" : "independent-study")))
          issues.set(item.id, "Recording work must match its class and study classification");
      }
      if (item.kind === "task") {
        const key = item.work.kind + ":" + item.work.id;
        const duplicate = workPlacements.get(key);
        if (duplicate) {
          issues.set(duplicate, "This work already has a placement");
          issues.set(item.id, "This work already has a placement");
        }
        workPlacements.set(key, item.id);
      }
    }
    if (item.kind === "task" && item.revisionCycle !== undefined) {
      const topic = byId.get(item.topic!);
      if (topic?.kind !== "topic" || !sameTopicContext(item, topic) ||
          item.revisionCycle > (topic.revisionSeq ?? 0))
        issues.set(item.id, "The revision placement must reference an existing cycle");
      if (topic?.kind === "topic" && topic.schedule && revisionCycleOf(topic) === item.revisionCycle && !item.completed) {
        const key = item.topic + ":" + item.revisionCycle;
        const duplicate = revisionTasks.get(key);
        if (duplicate) {
          issues.set(duplicate, "This review already has a placement");
          issues.set(item.id, "This review already has a placement");
        }
        revisionTasks.set(key, item.id);
      }
    }
    if (item.kind === "session" && item.paperStudy) {
      const paper = byId.get(item.paperStudy.assessment);
      if (paper?.kind !== "assessment" || paper.track !== item.track || item.purpose !== "Practicing" ||
          (paper.subject && paper.subject !== item.subject))
        issues.set(item.id, "Paper study must match its original assessment");
    }
    if (item.kind === "task" && item.retestOf) {
      const paper = byId.get(item.retestOf);
      if (paper?.kind !== "assessment" || item.track !== paper.track ||
          item.subject !== paper.subject || item.purpose !== "Practicing")
        issues.set(item.id, "The retest must match the original paper");
    }
    if (item.kind === "task" && item.assessment) {
      const assessment = byId.get(item.assessment);
      const occurrence = assessment?.kind === "assessment" && assessment.occurrence ? byId.get(assessment.occurrence) : undefined;
      const series = occurrence?.kind === "occurrence" ? byId.get(occurrence.series) : undefined;
      const math = subjectName(byId.get(item.subject ?? ""));
      const aggregateSubject = series?.kind === "commitment" && series.subjectGroup === "combined-maths" &&
        (math === "pure mathematics" || math === "applied mathematics");
      if (assessment?.kind !== "assessment" || assessment.track !== item.track ||
        (assessment.subject !== item.subject && !aggregateSubject) || item.purpose !== "Practicing")
        issues.set(item.id, "The correction task must match its assessment");
      const duplicate = correctionTasks.get(item.assessment);
      if (duplicate) {
        issues.set(duplicate, "This assessment already has a correction task");
        issues.set(item.id, "This assessment already has a correction task");
      }
      correctionTasks.set(item.assessment, item.id);
    }
  }
  const queue = [...nextTopics.keys()].filter((id) => !prerequisiteCounts.has(id));
  for (const id of queue)
    for (const dependent of nextTopics.get(id) ?? []) {
      const remaining = prerequisiteCounts.get(dependent)! - 1;
      if (!remaining) {
        prerequisiteCounts.delete(dependent);
        queue.push(dependent);
      } else prerequisiteCounts.set(dependent, remaining);
    }
  for (const id of prerequisiteCounts.keys())
    if (!issues.has(id)) issues.set(id, "Prerequisite relationships must be acyclic");
  return issues;
}

export function validateCommitmentEdit(
  item: Item<"commitment">,
  previous: Item<"commitment">,
  today: string,
) {
  if (item.activity !== previous.activity || item.subject !== previous.subject ||
    item.subjectGroup !== previous.subjectGroup || item.created !== previous.created)
    throw Error("The commitment's academic identity cannot change.");
  // Preserve every past rule, including the effective range before today's
  // boundary. Future revisions are independent of recorded occurrences.
  const past = (series: Item<"commitment">) => series.rules
    .filter(({ from }) => from < today)
    .map((rule) => ({ ...rule, until: rule.until && rule.until < today ? rule.until : undefined }));
  if (!equal(past(item), past(previous)))
    throw Error("Edit a future occurrence or add a new effective date.");
}

export function validateGraph(
  records: Item[],
  changes: Item[],
  previous: Item[],
) {
  validateHierarchyChange(records, previous);
  const byId = new Map(records.map((item) => [item.id, item]));
  const oldById = new Map(previous.map((item) => [item.id, item]));
  const parents = new Set<string>();
  const oldTracked = new Set(previous.flatMap(topicReferences));
  for (const topic of itemsOf(records, "topic")) {
    if (topic.parent) parents.add(topic.parent);
  }
  for (const item of changes) {
    const old = oldById.get(item.id);
    if (old && old.kind !== item.kind)
      throw Error("A record ID already belongs to a different record type.");
    if (item.kind === "mistake" && changedAssessmentLink(item, old)) {
      const problem = assessmentLinkProblem(item, byId.get(item.assessment!));
      if (problem) throw Error(problem + ".");
    }
    if (item.kind === "topic" && old?.kind === "topic")
      validateTopicIdentity(item, old, oldTracked.has(item.id));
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
      item.track === "al-2028"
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
    const needsSubject =
      (item.kind === "milestone" && !!item.subject) ||
      (item.kind === "task" &&
        !!(item.subject || item.topic) &&
        item.track === "al-2028" &&
        (old?.kind !== "task" ||
          old.subject !== item.subject ||
          old.topic !== item.topic)) ||
      item.kind === "lesson" ||
      item.kind === "exam" ||
      item.kind === "topicReview" ||
      (item.kind === "assessment" && item.topicIds !== undefined) ||
      (item.kind === "session" && Boolean(item.purpose || item.reviewId));
    if (
      item.kind === "preferences" &&
      Object.keys(item.tuitionEnabled).some((id) => {
        const subject = byId.get(id);
        return subject?.kind !== "subject" || subject.track !== item.track;
      })
    )
      throw new Error("Class preferences must refer to A/L subjects.");
    const subjectId = "subject" in item ? item.subject : undefined;
    const previousSubject = old && "subject" in old ? old.subject : undefined;
    const sameContext =
      old?.kind === item.kind && old.track === item.track &&
      previousSubject === subjectId;
    if (needsSubject && !sameContext) {
      const subject = byId.get(subjectId ?? "");
      if (subject?.kind !== "subject" || subject.track !== item.track)
        throw new Error("Choose a subject in the same academic track.");
    }
    for (const id of newTopicReferences(item, old)) {
      const topic = byId.get(id);
      if (
        topicLinkProblem(item, topic, parents.has(id)) ||
        (topic?.kind === "topic" && topic.archived)
      )
        throw new Error(
          requiresLeaf(item)
            ? "Choose a topic in this subject that has no subtopics."
            : "Choose a topic in the same subject and academic track.",
        );
    }
  }

  rejectNewProblems(reviewProblems, records, previous);
  rejectNewProblems(academicRelationshipIssues, records, previous);
}

function rejectNewProblems(
  inspect: (records: Item[]) => Map<string, string>,
  records: Item[],
  previous: Item[],
) {
  const issues = inspect(records);
  if (!issues.size) return;
  const old = inspect(previous);
  for (const [id, issue] of issues)
    if (old.get(id) !== issue) throw new Error(issue);
}

export function reviewProblems(records: Item[]) {
  const byId = new Map(records.map((item) => [item.id, item]));
  const topics = itemsOf(records, "topic");
  const parents = new Set(topics.map((item) => item.parent));
  const problems = new Map<string, string>();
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
          session.reviewId !== event.id ||
          session.topic !== topic.id ||
          session.subject !== topic.subject ||
          session.track !== topic.track ||
          (event.outcome === "Learned" ? session.purpose === "Revising" : session.purpose !== "Revising")))
    ) {
      problems.set(
        event.id,
        "The backup has an incompatible topic review or session link.",
      );
      if (topic?.kind !== "topic") continue;
    }
    const group = events.get(topic.id) ?? [];
    group.push(event);
    events.set(topic.id, group);
  }
  for (const topic of topics) {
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
      problems.set(topic.id, "The topic schedule conflicts with its review history.");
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
        (event.approvedDue !== undefined &&
          !validApprovedReviewDue(event.date, event.approvedDue)) ||
        event.after.due !== (event.approvedDue ?? expectedDue) ||
        event.intervalDays !==
          (event.intervalsUsed ?? DEFAULT_INTERVALS)[expectedStage]
      )
        problems.set(event.id, "The backup has inconsistent review history.");
      prior = event;
    }
  }
  for (const session of itemsOf(records, "session")) {
    if (!session.reviewId) continue;
    const event = byId.get(session.reviewId);
    if (event?.kind !== "topicReview" || event.sessionId !== session.id)
      problems.set(session.id, "The backup has a session without its review.");
  }
  return problems;
}
