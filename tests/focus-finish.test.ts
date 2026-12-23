import { describe, expect, it } from "vitest";
import type { Item } from "../src/domain";
import { freezeOrdinaryFinish } from "../src/focus-finish";
import type { Active, FinishDraft } from "../src/timer";

const topic: Item<"topic"> = {
  id: "topic-a", created: "2026-12-20T00:00:00.000Z", kind: "topic",
  track: "al-2028", subject: "subject-a", title: "Topic A", status: "Learning",
  mastery: "Developing", difficulty: "Medium", order: 0, learning: "Learning",
};
const task: Item<"task"> = {
  id: "task-a", created: "2026-12-20T00:00:00.000Z", kind: "task",
  track: "al-2028", subject: "subject-a", title: "Correct paper", priority: "Normal",
  assessment: "assessment-a", purpose: "Practicing",
};
const assessment: Item<"assessment"> = {
  id: "assessment-a", created: "2026-12-20T00:00:00.000Z", kind: "assessment",
  track: "al-2028", subject: "subject-a", title: "Term paper", date: "2026-12-20",
  correction: { minutes: 30 },
};
const active: Active = {
  id: "session-a", workspace: "owner-a", started: Date.parse("2026-12-23T01:00:00.000Z"),
  accumulated: 60000, paused: 5000, phase: "focus", roundStart: 0, runWall: null,
  runMono: null, pauseWall: null, spans: [], track: "al-2028", subject: "subject-a",
  topic: topic.id, task: task.id, planId: task.id, goal: "Paper corrections", purpose: "Practicing",
  mode: "Stopwatch", focus: 60, rest: 5,
};
const finish: FinishDraft = {
  sessionId: active.id, ended: "2026-12-23T01:01:05.000Z", seconds: 60, paused: 5,
  notes: "One note", studyIntervals: [{ start: "2026-12-23T01:00:00.000Z", end: "2026-12-23T01:01:00.000Z" }],
  learning: "Confident", completePlan: true,
};

describe("atomic Focus finish payload", () => {
  it("freezes measured evidence, placement, topic learning, and exact baselines together", () => {
    const bundle = freezeOrdinaryFinish({
      active, draft: finish, goal: active.goal, archived: false,
      leafTopicIds: new Set([topic.id]), allRecords: [topic, task, assessment],
    });
    expect(bundle.session).toMatchObject({
      id: "session-a", started: "2026-12-23T01:00:00.000Z", ended: finish.ended,
      seconds: 60, paused: 5, intervals: finish.studyIntervals, task: task.id,
      paperStudy: { assessment: assessment.id, activity: "correction" },
      notes: "Paper corrections\nOne note",
    });
    expect(bundle.changes).toEqual([
      bundle.session,
      { ...assessment, correction: { minutes: 30, completedOn: "2026-12-23" } },
      { ...topic, learning: "Confident", status: "Completed" },
    ]);
    expect(bundle.baselines).toEqual([assessment, topic]);
    expect(JSON.parse(JSON.stringify({ ...finish, commitBundle: bundle })).commitBundle).toEqual(bundle);
  });

  it("keeps the measured-only retry limited to the same frozen session", () => {
    const bundle = freezeOrdinaryFinish({
      active, draft: finish, goal: active.goal, archived: false,
      leafTopicIds: new Set([topic.id]), allRecords: [topic, task, assessment],
    });
    const currentTopic = { ...topic, learning: "Practicing" as const, status: "Practicing" as const };
    expect(bundle.baselines.find((item) => item.id === topic.id)).toEqual(topic);
    expect(currentTopic).not.toEqual(bundle.baselines.find((item) => item.id === topic.id));
    expect([bundle.session]).toEqual([bundle.changes[0]]);
    expect(bundle.session.id).toBe(active.id);
  });

});
