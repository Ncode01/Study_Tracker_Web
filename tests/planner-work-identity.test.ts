import { describe, expect, it } from "vitest";
import { defaultSubjects, type Item } from "../src/domain";
import {
  canonicalPlannerTaskIdentity,
  currentPlannerRevisionCycle,
  plannerIdentityLocked,
  samePlannerTaskIdentity,
} from "../src/planner-work-identity";

const subject = defaultSubjects()[0];
const topic: Item<"topic"> = {
  kind: "topic", id: "topic-a", title: "Topic A", track: "al-2028", created: "2026-06-01T00:00:00.000Z",
  subject: subject.id, order: 0, status: "Learning", learning: "Learning", mastery: "Untested", difficulty: "Medium",
  revisionSeq: 2, schedule: { stage: 1, due: "2026-06-10", enrolled: "2026-06-01", lastEventId: "review-a" },
};
const task = (overrides: Partial<Item<"task">> = {}): Item<"task"> => ({
  kind: "task", id: "task-a", title: "Work", track: "al-2028", created: "2026-06-01T00:00:00.000Z",
  subject: subject.id, topic: topic.id, purpose: "Learning", priority: "Normal", ...overrides,
});

describe("Planner task identity", () => {
  it("freezes existing revision identity while allowing placement and title changes", () => {
    const revision = task({ purpose: "Revising", revisionCycle: 2, completed: "2026-06-10T12:00:00.000Z", date: "2026-06-10", startMinute: 600 });
    const edited = { ...revision, title: "New title", date: "2026-06-11", startMinute: 720 };
    expect(canonicalPlannerTaskIdentity(revision)).toMatchObject({
      purpose: "Revising", topic: topic.id, subject: subject.id, track: "al-2028", revisionCycle: 2,
    });
    expect(samePlannerTaskIdentity(revision, edited)).toBe(true);
    expect(samePlannerTaskIdentity(revision, { ...edited, revisionCycle: 1 })).toBe(false);
    expect(edited.completed).toBe(revision.completed);
  });

  it("freezes recovery, correction, and retest relationships", () => {
    const recovery = task({ purpose: "Learning", work: { kind: "recovery", id: "lesson-a" } });
    const correction = task({ purpose: "Practicing", assessment: "paper-a" });
    const retest = task({ purpose: "Practicing", retestOf: "paper-a", completed: "2026-06-10T12:00:00.000Z" });
    expect(canonicalPlannerTaskIdentity(recovery)?.work).toEqual({ kind: "recovery", id: "lesson-a" });
    expect(samePlannerTaskIdentity(recovery, { ...recovery, work: { kind: "recovery", id: "lesson-b" } })).toBe(false);
    expect(samePlannerTaskIdentity(correction, { ...correction, assessment: "paper-b" })).toBe(false);
    expect(samePlannerTaskIdentity(retest, { ...retest, retestOf: undefined })).toBe(false);
    expect(samePlannerTaskIdentity(retest, { ...retest, completed: undefined, date: "2026-06-12" })).toBe(true);
  });

  it("leaves ordinary tasks editable and rejects stale selected revision cycles", () => {
    const ordinary = task();
    expect(canonicalPlannerTaskIdentity(ordinary)).toBeUndefined();
    expect(plannerIdentityLocked(ordinary)).toBe(false);
    expect(plannerIdentityLocked(undefined, true)).toBe(true);
    expect(plannerIdentityLocked(task({ purpose: "Revising", revisionCycle: 2 }))).toBe(true);
    expect(samePlannerTaskIdentity(ordinary, { ...ordinary, purpose: "Revising", topic: "topic-b" })).toBe(true);
    expect(currentPlannerRevisionCycle(topic, 2)).toBe(2);
    expect(() => currentPlannerRevisionCycle(topic, 1)).toThrow(/cycle changed/i);
    expect(() => currentPlannerRevisionCycle({ ...topic, archived: true }, 2)).toThrow(/no longer enrolled/i);
  });
});
