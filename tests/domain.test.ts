import { afterEach, describe, expect, it, vi } from "vitest";
import {
  attemptStats,
  colomboTime,
  combinedMath,
  dayKey,
  nextReview,
  percentage,
  secondsForDay,
  streak,
  syllabusProgress,
} from "../src/calculations";
import {
  backupSchema,
  itemSchema,
  defaultSubjects,
  prepareImport,
  topicReferences,
  validateGraph,
  validateHierarchy,
  type Item,
} from "../src/domain";
import { createTimer, elapsed, recover } from "../src/timer";

const useTimer = createTimer("test");
import { validateSave } from "../src/store";
import { getActivityTopicIds, getActivityType } from "../src/activity";

const created = "2026-01-01T00:00:00.000Z";
const track = "al-2028" as const;
const subject = defaultSubjects()[0].id;
const session: Item<"session"> = {
  kind: "session",
  id: "first",
  track,
  subject,
  created,
  started: colomboTime("2026-01-03", "23:59"),
  ended: colomboTime("2026-01-04", "00:01"),
  seconds: 120,
  paused: 0,
  mode: "Manual",
};
const topic: Item<"topic"> = {
  kind: "topic",
  id: "chapter",
  track,
  subject,
  created,
  title: "Chapter",
  status: "Completed",
  mastery: "Untested",
  difficulty: "Medium",
  order: 0,
};
describe("academic calculations", () => {
  it("splits midnight in Colombo and computes a two-day streak", () => {
    expect(dayKey(new Date("2026-01-03T18:30:00Z"))).toBe("2026-01-04");
    expect(secondsForDay([session], "2026-01-03")).toBe(60);
    expect(secondsForDay([session], "2026-01-04")).toBe(60);
    expect(streak([session], "2026-01-05")).toBe(2);
  });
  it("sums Pure and Applied without adding other subjects", () => {
    expect(
      combinedMath([
        session,
        { ...session, subject: defaultSubjects()[1].id },
        { ...session, subject: defaultSubjects()[2].id },
      ]),
    ).toBe(240);
  });
  it("counts leaves and rejects a circular hierarchy", () => {
    const child = {
      ...topic,
      id: "topic",
      parent: topic.id,
      status: "Learning" as const,
    };
    expect(syllabusProgress([topic, child])).toEqual({ complete: 0, total: 1 });
    expect(() =>
      validateHierarchy([
        ...defaultSubjects(),
        { ...topic, parent: child.id },
        child,
      ]),
    ).toThrow("Invalid syllabus");
  });
  it("validates marks and uses attempts rather than problem labels", () => {
    expect(percentage(38, 50)).toBe(76);
    const base = {
      kind: "attempt",
      track: "ai-olympiads",
      problem: "p",
      date: "2026-01-04",
      created,
      minutes: 10,
    } as const;
    expect(
      attemptStats([
        { ...base, id: "a", outcome: "Solved" },
        { ...base, id: "b", outcome: "Partial" },
      ]),
    ).toMatchObject({ attempted: 1, solved: 1, rate: 50 });
  });
  it("validates backups, skips duplicate IDs and rejects overlaps during entry", () => {
    expect(
      backupSchema.safeParse({
        version: 1,
        records: [{ ...session, seconds: -1 }],
      }).success,
    ).toBe(false);
    expect(
      prepareImport({ version: 1, records: [session, session] }, []),
    ).toEqual({ fresh: [session], duplicates: 1, groups: [[session]] });
    expect(() => validateSave(session, [session])).not.toThrow();
    expect(() =>
      validateSave({ ...session, id: "another" }, [session]),
    ).toThrow("overlaps");
  });
  it("schedules successful and failed reviews", () => {
    const first = nextReview(undefined, 4, "2026-01-04");
    expect(first).toMatchObject({
      repetitions: 1,
      interval: 1,
      due: "2026-01-05",
    });
    const previous = {
      ...first,
      kind: "review",
      id: "r",
      track,
      card: "c",
      created,
    } as const;
    expect(nextReview(previous, 4, "2026-01-05").interval).toBe(6);
    expect(nextReview(previous, 0, "2026-01-05").repetitions).toBe(0);
  });
});
describe("academic activity metadata", () => {
  const subjects = defaultSubjects();
  const topicA: Item<"topic"> = { ...topic, id: "leaf-a" };
  const topicB: Item<"topic"> = { ...topic, id: "leaf-b", subject: subjects[1].id };
  const task: Item<"task"> = {
    kind: "task", id: "activity-task", created, track, title: "Study",
    priority: "Normal", subject, topic: topicA.id,
  };
  it("accepts legacy records and all seven explicit activity types", () => {
    expect(itemSchema.safeParse(task).success).toBe(true);
    for (const activityType of ["school", "live-class", "watch-recording", "self-study", "revision", "question-practice", "paper-practice"] as const) {
      expect(itemSchema.safeParse({ ...task, activityType }).success).toBe(true);
    }
    const generic = { ...task, subject: undefined, topic: undefined, activityType: "self-study" as const };
    expect(itemSchema.safeParse(generic).success).toBe(true);
    expect(() => validateGraph([...subjects, generic], [generic], subjects)).not.toThrow();
  });
  it("validates explicit topic IDs and their subject and active leaf references", () => {
    expect(itemSchema.safeParse({ ...task, topicIds: [topicA.id] }).success).toBe(true);
    expect(itemSchema.safeParse({ ...task, topicIds: [topicB.id] }).success).toBe(false);
    expect(itemSchema.safeParse({ ...task, topicIds: [] }).success).toBe(false);
    expect(itemSchema.safeParse({ ...task, topicIds: [topicA.id, topicA.id] }).success).toBe(false);
    expect(itemSchema.safeParse({ ...task, topicIds: Array.from({ length: 301 }, (_, index) => `id-${index}`), topic: undefined }).success).toBe(false);
    expect(itemSchema.safeParse({ ...task, topicIds: ["invalid id"], topic: undefined }).success).toBe(false);
    expect(itemSchema.safeParse({ ...task, track: "ai-olympiads", activityType: "self-study" }).success).toBe(false);
    expect(itemSchema.safeParse({ ...task, subject: undefined, topic: undefined, topicIds: [topicA.id] }).success).toBe(false);
    expect(() => validateGraph([...subjects, topicA, topicB, task, { ...task, id: "wrong-subject", subject, topicIds: [topicB.id] }], [{ ...task, id: "wrong-subject", subject, topicIds: [topicB.id] }], [...subjects, topicA, topicB, task])).toThrow("Choose a topic");
  });
  it("keeps prior archived references but rejects newly selected archived topics", () => {
    const archived = { ...topicA, archived: true };
    const prior = { ...task, topicIds: [archived.id] };
    const records = [...subjects, archived, prior];
    expect(() => validateGraph(records, [{ ...prior, title: "Edited" }], records)).not.toThrow();
    expect(() => validateGraph(records, [{ ...prior, activityType: "revision" }], records, true)).not.toThrow();
    expect(() => validateGraph([...subjects, archived, task, { ...task, id: "new-archived", topicIds: [archived.id] }], [{ ...task, id: "new-archived", topicIds: [archived.id] }], [...subjects, archived, task])).toThrow("Choose a topic");
    const legacySession: Item<"session"> = { kind: "session", id: "legacy-archived-session", created, track, subject, topic: archived.id, started: created, ended: "2026-12-15T00:01:00.000Z", seconds: 60, paused: 0, mode: "Manual" };
    expect(() => validateGraph([...subjects, archived, legacySession], [legacySession], [...subjects, archived], true)).not.toThrow();
    const missingSession = { ...legacySession, topic: "missing-topic" };
    expect(() => validateGraph([...subjects, missingSession], [missingSession], subjects, true)).toThrow("Choose a topic");
  });
  it("imports archived topic references in historical activities with measured duration", () => {
    const archived = { ...topicA, archived: true };
    const sibling = { ...topicB, subject: topicA.subject };
    const multi = { ...task, topicIds: [topicA.id, sibling.id], topic: topicA.id };
    const session: Item<"session"> = {
      kind: "session", id: "historical-session", created, track, subject,
      topic: topicA.id, topicIds: [topicA.id, sibling.id], started: created,
      ended: "2026-12-14T10:25:00.000Z", seconds: 1500, paused: 0, mode: "Manual",
    };
    const backup = backupSchema.parse({ version: 2, records: [...subjects, archived, sibling, multi, session] });
    const imported = prepareImport(backup, []);
    expect(imported.fresh.find((item) => item.kind === "task")).toMatchObject({ topicIds: [topicA.id, sibling.id] });
    expect(imported.fresh.find((item) => item.kind === "session")).toMatchObject({ topicIds: [topicA.id, sibling.id], seconds: 1500 });
  });
  it("validates structured backlog source metadata", () => {
    expect(itemSchema.safeParse({ ...task, backlogSource: { kind: "lesson", sourceId: "lesson-1", topicId: topicA.id } }).success).toBe(true);
    expect(itemSchema.safeParse({ ...task, backlogSource: { kind: "unknown", sourceId: "lesson-1" } }).success).toBe(false);
  });
  it("preserves metadata through backup parsing and deduplicates topic references", () => {
    const selected = { ...task, topicIds: [topicA.id] };
    const parsed = backupSchema.parse({ version: 2, records: [...subjects, topicA, selected] });
    expect(parsed.records.at(-1)).toMatchObject({ topicIds: [topicA.id] });
    expect(parsed.records.at(-1)).not.toHaveProperty("activityType");
    expect(prepareImport({ version: 2, records: [...subjects, topicA, { ...selected, activityType: "revision" }] }, []).fresh.at(-1)).toMatchObject({ activityType: "revision", topicIds: [topicA.id] });
    expect(topicReferences({ ...selected, topicIds: [topicA.id, "other"] })).toEqual([topicA.id, "other"]);
  });
  it("resolves historical metadata without mutating records", () => {
    const legacy = { ...task, purpose: "Revising" as const };
    expect(getActivityType(legacy)).toBe("revision");
    expect(getActivityType({ ...legacy, purpose: "Practicing" })).toBe("question-practice");
    expect(getActivityType({ ...legacy, activityType: "live-class" })).toBe("live-class");
    expect(getActivityTopicIds(legacy)).toEqual([topicA.id]);
    const multi = { ...legacy, topicIds: [topicA.id, "second"] };
    const resolved = getActivityTopicIds(multi);
    resolved.pop();
    expect(multi.topicIds).toEqual([topicA.id, "second"]);
  });
});
describe("timer", () => {
  afterEach(() => {
    useTimer.getState().clear();
    vi.useRealTimers();
  });
  it("does not count paused time or duplicate a running timer", () => {
    vi.useFakeTimers({
      now: new Date(created),
      toFake: ["Date", "performance"],
    });
    const timer = useTimer.getState();
    timer.start("local");
    const id = useTimer.getState().active?.id;
    vi.advanceTimersByTime(2000);
    timer.pause();
    vi.advanceTimersByTime(5000);
    timer.resume();
    timer.start("local");
    vi.advanceTimersByTime(3000);
    const active = useTimer.getState().active!;
    expect(active.id).toBe(id);
    expect(elapsed(active, performance.now())).toBe(5000);
    expect(active.paused).toBe(5000);
  });
  it("counts elapsed time across reload only when accepted", () => {
    useTimer.getState().start("local");
    const active = useTimer.getState().active!;
    expect(recover(active, active.started + 12000, false).accumulated).toBe(0);
    expect(recover(active, active.started + 12000, true).accumulated).toBe(
      12000,
    );
    expect(recover(active, active.started - 12000, true).accumulated).toBe(0);
  });
});
