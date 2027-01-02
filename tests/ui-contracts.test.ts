import { describe, expect, it } from "vitest";
import { createTimer, elapsed, initialTimer } from "../src/timer";

describe("Focus timer UI contracts", () => {
  it("adjusts break duration within 1..60 minutes when idle and active", () => {
    const store = createTimer("ui-contract-rest", { requireOwnership: false });
    expect(store.getState().config.rest).toBe(5);

    store.getState().adjustRest(-10);
    expect(store.getState().config.rest).toBe(1);

    store.getState().adjustRest(100);
    expect(store.getState().config.rest).toBe(60);

    store.getState().adjustRest(-55);
    expect(store.getState().config.rest).toBe(5);

    store.getState().start("ui-contract-rest");
    expect(store.getState().active?.rest).toBe(5);

    store.getState().adjustRest(10);
    expect(store.getState().active?.rest).toBe(15);

    store.getState().adjustRest(-30);
    expect(store.getState().active?.rest).toBe(1);

    store.getState().adjustRest(90);
    expect(store.getState().active?.rest).toBe(60);
  });

  it("switches between focus and break phases and resumes from a frozen finish draft", () => {
    const store = createTimer("ui-contract-phases", { requireOwnership: false });
    store.getState().switchMode("Pomodoro");
    expect(store.getState().config.focus).toBe(25);
    store.getState().start("ui-contract-phases");

    const startedActive = store.getState().active!;
    store.setState({
      active: {
        ...startedActive,
        accumulated: 3_000,
        runMono: performance.now() - 2_000,
        runWall: Date.now() - 2_000,
      },
    });

    // Clamps negative clock deltas to >= 0
    expect(elapsed(store.getState().active!, (store.getState().active!.runMono ?? 0) - 500)).toBe(3_000);

    store.getState().switchPhase("break");
    const onBreak = store.getState().active!;
    expect(onBreak.phase).toBe("break");
    expect(onBreak.accumulated).toBeGreaterThanOrEqual(4_900);
    expect(onBreak.runMono).not.toBeNull();

    // Skipping break returns to focus phase and records break pause time
    store.setState({
      active: {
        ...onBreak,
        runMono: performance.now() - 1_500,
        runWall: Date.now() - 1_500,
      },
    });
    store.getState().switchPhase("focus");
    const backToFocus = store.getState().active!;
    expect(backToFocus.phase).toBe("focus");
    expect(backToFocus.roundStart).toBe(backToFocus.accumulated);
    expect(backToFocus.paused).toBeGreaterThanOrEqual(1_400);

    // Freeze and resume studying from finish draft
    store.getState().freeze();
    expect(store.getState().finish).not.toBeNull();
    expect(store.getState().active?.runMono).toBeNull();

    store.getState().resumeFromFinish();
    expect(store.getState().finish).toBeNull();
    expect(store.getState().active?.phase).toBe("focus");
    expect(store.getState().active?.runMono).not.toBeNull();
  });

  it("updates unlocked session context and clears stale linked fields on context change or discard", () => {
    const store = createTimer("ui-contract-context", { requireOwnership: false });
    store.getState().setConfig({
      subject: "al-2028-subject-0",
      topic: "topic-a",
      purpose: "Revising",
      goal: "Initial goal",
      task: "task-1",
      planId: "plan-1",
      block: "block-1",
      work: { kind: "recovery", id: "lesson-1" },
      revisionExpected: 2,
      reviewCycle: 1,
    });
    store.getState().start("ui-contract-context");

    // Changing purpose away from Revising clears reviewCycle while preserving same topic
    store.getState().updateContext({ purpose: "Practicing", goal: "Updated goal" });
    expect(store.getState().active?.purpose).toBe("Practicing");
    expect(store.getState().active?.goal).toBe("Updated goal");
    expect(store.getState().active?.reviewCycle).toBeUndefined();
    expect(store.getState().active?.planId).toBe("plan-1");

    // Changing subject/topic clears linked task/plan/block/work metadata
    store.getState().updateContext({
      subject: "al-2028-subject-2",
      topic: undefined,
      purpose: "Learning",
    });
    expect(store.getState().active?.subject).toBe("al-2028-subject-2");
    expect(store.getState().active?.topic).toBeUndefined();
    expect(store.getState().active?.task).toBeUndefined();
    expect(store.getState().active?.planId).toBeUndefined();
    expect(store.getState().active?.block).toBeUndefined();
    expect(store.getState().active?.work).toBeUndefined();
    expect(store.getState().active?.revisionExpected).toBeUndefined();

    // Discard cleanup resets active/finish and stale config links
    store.getState().clear();
    store.getState().setConfig({
      ...initialTimer,
      work: undefined,
      revisionExpected: undefined,
      reviewCycle: undefined,
    });
    expect(store.getState().active).toBeNull();
    expect(store.getState().finish).toBeNull();
    expect(store.getState().config.work).toBeUndefined();
    expect(store.getState().config.revisionExpected).toBeUndefined();
    expect(store.getState().config.reviewCycle).toBeUndefined();
  });
});
