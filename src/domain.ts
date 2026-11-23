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
  }),
  session: academic.extend({
    subject: id,
    task: id.optional(),
    block: id.optional(),
    started: moment,
    ended: moment,
    seconds: z.number().int().positive(),
    paused: z.number().int().nonnegative(),
    mode: z.enum(["Stopwatch", "Countdown", "Pomodoro", "Manual"]),
    rating: z.number().int().min(1).max(5).optional(),
    notes: body.optional(),
  }),
  task: named.extend({
    description: body.optional(),
    date: date.optional(),
    priority: z.enum(["Low", "Normal", "High"]),
    minutes: minutes.optional(),
    completed: moment.optional(),
  }),
  block: named.extend({
    date,
    time: z.iso.time().length(5),
    minutes,
    task: id.optional(),
  }),
  event: named.extend({
    date,
    time: z.iso.time().length(5).optional(),
    description: body.optional(),
    priority: z.enum(["Low", "Normal", "High"]),
    notes: body.optional(),
  }),
  assessment: named.extend({
    date,
    source: title.optional(),
    year: z.number().int().min(1900).max(2200).optional(),
    score: z.number().min(0),
    maximum: z.number().positive(),
    minutes: minutes.optional(),
    correct: z.number().int().nonnegative().optional(),
    incorrect: z.number().int().nonnegative().optional(),
    unanswered: z.number().int().nonnegative().optional(),
    notes: body.optional(),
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
};
export type Kind = keyof typeof models;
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
  ])
  .superRefine((item, ctx) => {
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
export const backupSchema = z.object({
  version: z.literal(1),
  records: z.array(itemSchema).max(20000),
});
export const itemsOf = <K extends Kind>(items: Item[], kind: K): Item<K>[] =>
  items.filter((item): item is Item<K> => item.kind === kind);
export const makeBase = () => ({
  id: crypto.randomUUID(),
  created: new Date().toISOString(),
});
export const defaultSubjects = (): Item<"subject">[] =>
  Object.entries(seedSubjects).flatMap(([track, names]) =>
    names.map((title, index) => ({
      kind: "subject",
      track: track as Track,
      title,
      id: track + "-subject-" + index,
      created: "2000-01-01T00:00:00.000Z",
    })),
  );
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
  validateHierarchy(merged);
  const sessions = itemsOf(merged, "session").sort((a, b) =>
    a.started.localeCompare(b.started),
  );
  for (let i = 1; i < sessions.length; i++) {
    if (sessions[i].started < sessions[i - 1].ended)
      throw new Error("Backup contains overlapping study sessions.");
  }
  return { fresh, duplicates: records.length - fresh.length };
}
