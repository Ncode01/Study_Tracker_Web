import { describe, expect, it } from "vitest";
import { defaultSubjects, type Item } from "../src/domain";
import { draftJourneyTasks, journeyTaskId, validateJourneyPlan } from "../src/journey-planning";

const today = "2026-06-10";
const subject = defaultSubjects()[0];
const base = { track: "al-2028", created: "2026-06-01T00:00:00.000Z" } as const;
const topic = (id: string): Item<"topic"> => ({
  ...base, kind: "topic", id, title: id, subject: subject.id, order: 0,
  status: "Learning", learning: "Learning", mastery: "Untested", difficulty: "Medium",
  schedule: { stage: 0, due: today, enrolled: today, lastEventId: "review-" + id },
});
const lesson = (id: string, topicIds: string[]): Item<"lesson"> => ({
  ...base, kind: "lesson", id, subject: subject.id, source: "school", date: "2026-06-09",
  attendance: "missed", topicIds, caughtUpTopicIds: [],
});
const recoveryTask = (id: string, workId: string, topicId?: string): Item<"task"> => ({
  ...base, kind: "task", id, title: "Recovery", subject: subject.id,
  ...(topicId ? { topic: topicId } : {}), purpose: "Learning", priority: "Normal",
  date: today, work: { kind: "recovery", id: workId },
});

describe("Journey plan validation", () => {
  it("deduplicates recovery identity for concepts sharing a missed lesson", async () => {
    expect(await journeyTaskId({ kind: "recovery", lessonId: "lesson-a", date: today, selectedTopicIds: ["a", "b"] }))
      .toBe(await journeyTaskId({ kind: "recovery", lessonId: "lesson-a", date: "2026-06-12", selectedTopicIds: ["b"] }));
    expect(await journeyTaskId({ kind: "recovery", lessonId: "lesson-b", date: today, selectedTopicIds: ["a"] }))
      .not.toBe(await journeyTaskId({ kind: "recovery", lessonId: "lesson-a", date: today, selectedTopicIds: ["a"] }));
  });

  it("drafts one recovery task per lesson and leaves placed work untouched", async () => {
    const a = topic("a");
    const b = topic("b");
    const missed = lesson("lesson-a", [a.id, b.id]);
    const result = await draftJourneyTasks([
      { kind: "recovery", lessonId: missed.id, date: today, selectedTopicIds: [a.id] },
      { kind: "recovery", lessonId: missed.id, date: "2026-06-12", selectedTopicIds: [b.id] },
    ], [...defaultSubjects(), a, b, missed]);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0]).toMatchObject({ work: { kind: "recovery", id: missed.id }, topic: undefined });
    const placed = recoveryTask("placed", missed.id, a.id);
    const unchanged = await draftJourneyTasks([
      { kind: "recovery", lessonId: missed.id, date: "2026-06-14", selectedTopicIds: [a.id] },
    ], [...defaultSubjects(), a, missed, placed]);
    expect(unchanged).toEqual({ changes: [], baselines: [] });
  });

  it("rejects stale revision cycles and resolved recovery before writing", () => {
    const leaf = { ...topic("topic-a"), revisionSeq: 2 };
    const revision: Item<"task"> = {
      ...base, kind: "task", id: "revision", title: leaf.title, topic: leaf.id, subject: subject.id,
      purpose: "Revising", revisionCycle: 1, priority: "Normal", date: today,
    };
    expect(() => validateJourneyPlan([revision], [], [...defaultSubjects(), leaf], {
      selectedTopicIds: [leaf.id], activeWork: { kind: "revision", topicId: leaf.id, revisionCycle: 1 },
    }, today)).toThrow(/cycle changed/i);
    const missed = lesson("lesson-a", [leaf.id]);
    const resolved = { ...missed, caughtUpTopicIds: [leaf.id] };
    expect(() => validateJourneyPlan([recoveryTask("recover", missed.id)], [],
      [...defaultSubjects(), leaf, resolved], {
        selectedTopicIds: [leaf.id], activeWork: { kind: "recovery", lessonIds: [missed.id] },
      }, today)).toThrow(/no longer has recovery/i);
  });

  it("keeps placed tasks unchanged and rejects generic duplicates", () => {
    const leaf = topic("topic-a");
    const placed: Item<"task"> = {
      ...base, kind: "task", id: "placed", title: leaf.title, topic: leaf.id, subject: subject.id,
      purpose: "Revising", revisionCycle: 0, priority: "Normal", date: today, startMinute: 600, slotMinutes: 30,
    };
    const changed = { ...placed, date: "2026-06-12" };
    expect(() => validateJourneyPlan([changed], [placed], [...defaultSubjects(), leaf, placed], {
      selectedTopicIds: [leaf.id], activeWork: { kind: "revision", topicId: leaf.id, revisionCycle: 0 },
    }, today)).toThrow(/cannot be rescheduled/i);
    const generic = { ...placed, id: "generic", purpose: "Learning" as const, revisionCycle: undefined, startMinute: undefined, slotMinutes: undefined };
    const existingGeneric = { ...generic, id: "generic-existing" };
    expect(() => validateJourneyPlan([generic], [], [...defaultSubjects(), leaf, existingGeneric], {
      selectedTopicIds: [leaf.id], independentGeneric: true,
    }, today)).toThrow(/already has a generic/i);
  });

  it("accepts a new topic and its explicit generic task together", () => {
    const leaf = { ...topic("topic-new"), schedule: undefined };
    const generic: Item<"task"> = {
      ...base, kind: "task", id: "generic-new", title: leaf.title, topic: leaf.id, subject: subject.id,
      purpose: "Learning", priority: "Normal", date: today,
    };
    expect(() => validateJourneyPlan([leaf, generic], [], defaultSubjects(), {
      selectedTopicIds: [leaf.id], independentGeneric: true,
    }, today)).not.toThrow();
  });
});
