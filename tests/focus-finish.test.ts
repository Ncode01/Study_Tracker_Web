import { describe, expect, it } from "vitest";
import type { Item } from "../src/domain";
import { focusWorkProblem, freezeOrdinaryFinish, inspectFrozenFinish, measuredFocusSession, samePersistedItem, validateFocusOutcome } from "../src/focus-finish";
import type { Active, FinishDraft } from "../src/timer";
import { taskCompleted } from "../src/planning";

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
  it("blocks stale work and saves measured time separately from recovery scope", () => {
    const lesson: Item<"lesson"> = {
      id: "missed-a", kind: "lesson", track: "al-2028", subject: topic.subject,
      created: topic.created, date: "2026-12-24", source: "school", attendance: "missed",
      topicIds: [topic.id, "topic-b"], caughtUpTopicIds: [],
    };
    const work = { kind: "recovery" as const, id: lesson.id };
    expect(taskCompleted({ ...task, assessment: undefined, work }, [{ ...lesson, topicIds: [] }]))
      .toBe(false);
    const selection = { ...active, work, purpose: "Learning" as const, task: undefined, planId: undefined };
    const bundle = freezeOrdinaryFinish({
      active: selection, draft: { ...finish, recoveredTopicIds: [topic.id], completePlan: false, learning: undefined },
      goal: "", archived: false, leafTopicIds: new Set([topic.id]), allRecords: [lesson, topic],
    });
    expect(focusWorkProblem(selection, [lesson, topic])).toBeUndefined();
    expect(() => validateFocusOutcome(bundle.session, [lesson, topic])).not.toThrow();
    const updated = { ...lesson, caughtUpTopicIds: [topic.id] };
    expect(focusWorkProblem(selection, [updated, topic])).toMatch(/scope has changed/);
    expect(() => validateFocusOutcome(bundle.session, [updated, topic])).toThrow(/scope changed/);
    const measured = measuredFocusSession(bundle.session);
    expect(measured).toMatchObject({ id: active.id, work, seconds: finish.seconds });
    expect(measured.recoveredTopicIds).toBeUndefined();
    expect(inspectFrozenFinish(bundle, [measured])).toBe("session-saved-optional-diff");
  });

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
    expect(bundle.baselines).toEqual([task, assessment, topic]);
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

  it("canonicalizes undefined fields and recognizes the same persisted record", () => {
    const bundle = freezeOrdinaryFinish({
      active, draft: finish, goal: active.goal, archived: false,
      leafTopicIds: new Set([topic.id]), allRecords: [topic, task, assessment],
    });
    const persisted = bundle.changes.map((item) => JSON.parse(JSON.stringify(item)) as Item);
    expect(samePersistedItem(persisted[0], bundle.session)).toBe(true);
    expect(samePersistedItem(persisted[0], {
      ...bundle.session,
      block: undefined,
      recoveredTopicIds: undefined,
      topicIds: undefined,
    })).toBe(true);
    expect(inspectFrozenFinish(bundle, persisted)).toBe("all-saved");
    const optionalEdited = persisted.map((item) => item.id === topic.id
      ? { ...item, learning: "Practicing", status: "Practicing" }
      : item);
    expect(inspectFrozenFinish(bundle, [persisted[0], ...optionalEdited.slice(1)])).toBe("session-saved-optional-diff");
    expect(inspectFrozenFinish(bundle, [{ ...persisted[0], notes: "different" }, ...persisted.slice(1)])).toBe("session-conflict");
  });

  it("retains paper links from completed tasks and historical topic context", () => {
    const completedAssessment = { ...assessment, correction: { completedOn: "2026-12-22" } };
    const historicalTopic = { ...topic, archived: true };
    const bundle = freezeOrdinaryFinish({
      active,
      draft: { ...finish, completePlan: true, learning: "Confident" },
      goal: active.goal,
      archived: false,
      leafTopicIds: new Set<string>(),
      allRecords: [historicalTopic, task, completedAssessment],
    });
    expect(bundle.session.topic).toBe(topic.id);
    expect(bundle.session.paperStudy).toEqual({ assessment: assessment.id, activity: "correction" });
    expect(bundle.changes).toEqual([bundle.session]);
    expect(bundle.blockedOptional).toContain("plan entry");
  });

  it("does not silently drop a selected learning update for a now unavailable topic", () => {
    const historicalTopic = { ...topic, archived: true };
    const bundle = freezeOrdinaryFinish({
      active,
      draft: { ...finish, completePlan: false, learning: "Confident" },
      goal: active.goal,
      archived: false,
      leafTopicIds: new Set<string>(),
      allRecords: [historicalTopic, task, assessment],
    });
    expect(bundle.session.topic).toBe(topic.id);
    expect(bundle.changes).toEqual([bundle.session]);
    expect(bundle.blockedOptional).toContain("requested learning status was not applied");
  });

});
