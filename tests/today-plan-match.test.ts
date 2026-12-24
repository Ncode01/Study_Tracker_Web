import { describe, expect, it } from "vitest";
import { defaultSubjects, type Item } from "../src/domain";
import { planMatchesRecommendation } from "../src/today-plan-match";

const subjects = defaultSubjects();
const physics = subjects.find(({ title }) => title === "Physics")!;
const chemistry = subjects.find(({ title }) => title === "Chemistry")!;
const topic: Item<"topic"> = {
  id: "topic-one",
  created: "2026-01-01T00:00:00.000Z",
  kind: "topic",
  track: "al-2028",
  subject: physics.id,
  title: "Topic one",
  order: 0,
  status: "Learning",
  learning: "Learning",
  mastery: "Developing",
  difficulty: "Medium",
  revisionSeq: 2,
  schedule: {
    stage: 1,
    due: "2026-03-01",
    enrolled: "2026-01-01",
    lastEventId: "review-one",
    cycle: 3,
    lastReviewed: "2026-02-01",
  },
};
const otherTopic = { ...topic, id: "topic-two" };
const baseTask: Item<"task"> = {
  id: "task-one",
  created: "2026-01-01T00:00:00.000Z",
  kind: "task",
  track: "al-2028",
  subject: physics.id,
  topic: topic.id,
  title: topic.title,
  priority: "Normal",
  purpose: "Learning",
};
const standaloneBlock: Item<"block"> = {
  id: "block-one",
  created: "2026-01-01T00:00:00.000Z",
  kind: "block",
  track: "al-2028",
  subject: physics.id,
  topic: topic.id,
  title: "Topic one",
  date: "2026-02-01",
  time: "14:00",
  minutes: 30,
};
const taskPurpose = (purpose: Item<"task">["purpose"]): Item<"task"> => ({
  ...baseTask,
  purpose,
});

describe("Today recommendation and planned Focus identity", () => {
  it("matches only ordinary topic, subject, track, and purpose context", () => {
    expect(planMatchesRecommendation(baseTask, [baseTask], topic, "Learning")).toBe(true);
    expect(planMatchesRecommendation(taskPurpose("Practicing"), [taskPurpose("Practicing")], topic, "Practicing")).toBe(true);
    expect(planMatchesRecommendation(baseTask, [baseTask], topic, "Practicing")).toBe(false);
    expect(planMatchesRecommendation({ ...baseTask, topic: otherTopic.id }, [otherTopic], topic, "Learning")).toBe(false);
    expect(planMatchesRecommendation({ ...baseTask, subject: chemistry.id }, [baseTask], topic, "Learning")).toBe(false);
    expect(planMatchesRecommendation({ ...baseTask, track: "ai-olympiads" }, [baseTask], topic, "Learning")).toBe(false);
  });

  it("accepts compatible standalone and linked study blocks but rejects orphaned or conflicting links", () => {
    expect(planMatchesRecommendation(standaloneBlock, [standaloneBlock], topic, "Learning")).toBe(true);
    expect(planMatchesRecommendation(standaloneBlock, [standaloneBlock], topic, "Practicing")).toBe(false);
    const linkedBlock: Item<"block"> = { ...standaloneBlock, task: baseTask.id };
    expect(planMatchesRecommendation(linkedBlock, [linkedBlock, baseTask], topic, "Learning")).toBe(true);
    expect(planMatchesRecommendation({ ...linkedBlock, task: "missing" }, [linkedBlock], topic, "Learning")).toBe(false);
    expect(planMatchesRecommendation({ ...linkedBlock, subject: chemistry.id }, [linkedBlock, baseTask], topic, "Learning")).toBe(false);
    expect(planMatchesRecommendation({ ...standaloneBlock, category: "personal" }, [standaloneBlock], topic, "Learning")).toBe(false);
  });

  it("keeps canonical recovery, recording, correction, and retest plans out of ordinary recommendations", () => {
    const canonical = [
      { ...baseTask, work: { kind: "recovery" as const, id: "lesson-one" } },
      { ...baseTask, work: { kind: "recording" as const, id: "occurrence-one" } },
      { ...baseTask, assessment: "assessment-one" },
      { ...baseTask, retestOf: "assessment-one" },
    ];
    for (const plan of canonical)
      expect(planMatchesRecommendation(plan, [plan], topic, "Learning")).toBe(false);
  });

  it("requires the current revision cycle and an active Revising plan", () => {
    const current: Item<"task"> = {
      ...baseTask,
      purpose: "Revising",
      revisionCycle: 3,
    };
    expect(planMatchesRecommendation(current, [topic, current], topic, "Revising")).toBe(true);
    expect(planMatchesRecommendation({ ...current, revisionCycle: 2 }, [
      topic,
      { ...current, revisionCycle: 2 },
    ], topic, "Revising")).toBe(false);
    expect(planMatchesRecommendation(taskPurpose("Revising"), [taskPurpose("Revising")], topic, "Revising")).toBe(false);
    expect(planMatchesRecommendation({ ...current, completed: "2026-02-01T00:00:00.000Z" }, [
      { ...current, completed: "2026-02-01T00:00:00.000Z" },
    ], topic, "Revising")).toBe(false);
    expect(planMatchesRecommendation(current, [topic, current], { ...topic, archived: true }, "Revising")).toBe(false);
    expect(planMatchesRecommendation(current, [topic, current], { ...topic, schedule: undefined }, "Revising")).toBe(false);
  });

  it("rejects completed tasks and block/task track disagreement", () => {
    const completed = { ...baseTask, completed: "2026-02-01T00:00:00.000Z" };
    expect(planMatchesRecommendation(completed, [completed], topic, "Learning")).toBe(false);
    const linkedBlock: Item<"block"> = { ...standaloneBlock, task: baseTask.id };
    const crossTrack = { ...baseTask, track: "ai-olympiads" as const };
    expect(planMatchesRecommendation(linkedBlock, [linkedBlock, crossTrack], topic, "Learning")).toBe(false);
  });
});
