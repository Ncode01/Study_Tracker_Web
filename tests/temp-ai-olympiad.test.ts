import { describe, expect, it } from "vitest";
import {
  alItems,
  isAlItem,
  isTempSubjectItem,
  isWorkspaceItem,
  workspaceItems,
} from "../src/al";
import {
  AI_OLYMPIAD_SUBJECT_ID,
  AI_OLYMPIAD_UNTIL,
  defaultSubjects,
  isSubjectActiveOn,
  itemSchema,
  itemsOf,
  temporarySubjects,
  type Item,
} from "../src/domain";
import { independentSecondsForDay } from "../src/calculations";
import { dayStudy } from "../src/notebook-data";
import { freezeOrdinaryFinish } from "../src/focus-finish";
import type { Active } from "../src/timer";

describe("Temporary AI Olympiad subject", () => {
  const aiSubject = temporarySubjects()[0];
  const aiTask: Item<"task"> = {
    id: "ai-task-1",
    kind: "task",
    track: "al-2028",
    subject: AI_OLYMPIAD_SUBJECT_ID,
    title: "Practice dynamic programming",
    date: "2026-12-30",
    priority: "High",
    startMinute: 1080,
    slotMinutes: 60,
    created: "2026-12-29T10:00:00.000Z",
  };
  const aiSession: Item<"session"> = {
    id: "ai-session-1",
    kind: "session",
    track: "al-2028",
    subject: AI_OLYMPIAD_SUBJECT_ID,
    started: "2026-12-29T11:00:00.000Z",
    ended: "2026-12-29T12:00:00.000Z",
    seconds: 3600,
    paused: 0,
    mode: "Stopwatch",
    classification: "independent-study",
    created: "2026-12-29T12:00:00.000Z",
  };
  const aiTopic: Item<"topic"> = {
    id: "ai-topic-blocked",
    kind: "topic",
    track: "al-2028",
    subject: AI_OLYMPIAD_SUBJECT_ID,
    title: "Should not appear in A/L syllabus",
    status: "Not started",
    mastery: "Untested",
    difficulty: "Medium",
    order: 0,
    created: "2026-12-29T10:00:00.000Z",
  };
  const aiLesson: Item<"lesson"> = {
    id: "ai-lesson-blocked",
    kind: "lesson",
    track: "al-2028",
    subject: AI_OLYMPIAD_SUBJECT_ID,
    source: "school",
    date: "2026-12-29",
    attendance: "missed",
    topicIds: [],
    caughtUpTopicIds: [],
    created: "2026-12-29T10:00:00.000Z",
  };

  it("validates temporary subject metadata and expiry boundary", () => {
    expect(itemSchema.safeParse(aiSubject).success).toBe(true);
    expect(aiSubject.id).toBe(AI_OLYMPIAD_SUBJECT_ID);
    expect(aiSubject.until).toBe(AI_OLYMPIAD_UNTIL);
    expect(isSubjectActiveOn(aiSubject, "2026-12-29")).toBe(true);
    expect(isSubjectActiveOn(aiSubject, "2027-01-24")).toBe(true);
    expect(isSubjectActiveOn(aiSubject, "2027-01-25")).toBe(false);
  });

  it("keeps A/L syllabus/catch-up clean while exposing temp subject tasks, blocks, and sessions", () => {
    const all: Item[] = [...defaultSubjects(), aiTask, aiSession, aiTopic, aiLesson];

    expect(isAlItem(aiSubject)).toBe(false);
    expect(isAlItem(aiTask)).toBe(false);
    expect(isAlItem(aiSession)).toBe(false);
    expect(isTempSubjectItem(aiTask)).toBe(true);
    expect(isTempSubjectItem(aiSession)).toBe(true);
    expect(isTempSubjectItem(aiTopic)).toBe(false);
    expect(isTempSubjectItem(aiLesson)).toBe(false);
    expect(isWorkspaceItem(aiTopic)).toBe(false);
    expect(isWorkspaceItem(aiLesson)).toBe(false);

    // Strictly A/L list excludes AI Olympiad completely
    expect(itemsOf(alItems(all), "task")).toHaveLength(0);
    expect(itemsOf(alItems(all), "session")).toHaveLength(0);

    // Active workspace injects AI Olympiad until 2027-01-24 and keeps only work/time items
    const activeWs = workspaceItems(all, "2026-12-30");
    expect(itemsOf(activeWs, "subject").some((s) => s.id === AI_OLYMPIAD_SUBJECT_ID)).toBe(true);
    expect(itemsOf(activeWs, "task").map((t) => t.id)).toEqual(["ai-task-1"]);
    expect(itemsOf(activeWs, "session").map((s) => s.id)).toEqual(["ai-session-1"]);
    expect(itemsOf(activeWs, "topic")).toHaveLength(0);
    expect(itemsOf(activeWs, "lesson")).toHaveLength(0);

    // After 2027-01-24, AI Olympiad is no longer injected as an active selectable subject,
    // while historical sessions remain intact for total time accounting.
    const expiredWs = workspaceItems(all, "2027-01-25");
    expect(itemsOf(expiredWs, "subject").some((s) => s.id === AI_OLYMPIAD_SUBJECT_ID)).toBe(false);
    expect(itemsOf(expiredWs, "session").map((s) => s.id)).toEqual(["ai-session-1"]);
  });

  it("counts AI Olympiad focus sessions in total study time under Other", () => {
    const day = "2026-12-29";
    expect(independentSecondsForDay([aiSession], day)).toBe(3600);
    const study = dayStudy([aiSession], day);
    expect(study.total).toBe(3600);
    expect(study.values.Other).toBe(3600);
    expect(study.values.Maths).toBe(0);
    expect(study.values.Physics).toBe(0);
    expect(study.values.Chemistry).toBe(0);
  });

  it("freezes temporary focus finish without topic/purpose and allows ticking the planned task done", () => {
    const active: Active = {
      id: "temp-finish-1",
      workspace: "uid-1",
      track: "al-2028",
      subject: AI_OLYMPIAD_SUBJECT_ID,
      task: aiTask.id,
      planId: aiTask.id,
      goal: "",
      mode: "Stopwatch",
      focus: 60,
      rest: 5,
      started: Date.parse("2026-12-29T10:00:00.000Z"),
      accumulated: 1800000,
      paused: 0,
      phase: "focus",
      roundStart: 0,
      runWall: null,
      runMono: null,
      pauseWall: null,
    };
    const bundle = freezeOrdinaryFinish({
      active,
      draft: {
        sessionId: active.id,
        ended: "2026-12-29T10:30:00.000Z",
        seconds: 1800,
        paused: 0,
        completePlan: true,
        learned: true,
        learning: "Confident",
      },
      goal: "",
      archived: false,
      leafTopicIds: new Set(),
      allRecords: [...defaultSubjects(), aiTask],
    });
    expect(bundle.session.subject).toBe(AI_OLYMPIAD_SUBJECT_ID);
    expect(bundle.session.topic).toBeUndefined();
    expect(bundle.session.purpose).toBeUndefined();
    expect(bundle.session.classification).toBe("independent-study");
    expect(bundle.blockedOptional).toBeUndefined();
    const completedTask = bundle.changes.find((c) => c.kind === "task" && c.id === aiTask.id);
    expect(completedTask?.kind === "task" && completedTask.completed).toBe("2026-12-29T10:30:00.000Z");
  });
});
