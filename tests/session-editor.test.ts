import { describe, expect, it } from "vitest";
import { itemSchema, type Item } from "../src/domain";
import {
  assertLinkedSessionDurationFitsWindow,
  assertSessionIdentityPreserved,
  hasLinkedSessionHistory,
  losesPreciseSessionIntervals,
  sessionDeleteWarning,
  sessionReviewHistoryRoute,
} from "../src/session-editor";

const session: Item<"session"> = {
  kind: "session",
  id: "session-one",
  track: "al-2028",
  created: "2026-06-10T12:00:00.000Z",
  subject: "physics",
  topic: "mechanics",
  purpose: "Revising",
  revisionCycle: 2,
  started: "2026-06-10T12:00:00.000Z",
  ended: "2026-06-10T12:20:00.000Z",
  seconds: 1200,
  paused: 0,
  intervals: [{ start: "2026-06-10T12:00:00.000Z", end: "2026-06-10T12:20:00.000Z" }],
  mode: "Stopwatch",
  classification: "independent-study",
};

describe("linked session editing", () => {
  it("blocks reassignment of partial revision history without a reviewId", () => {
    expect(session.reviewId).toBeUndefined();
    expect(hasLinkedSessionHistory(session)).toBe(true);
    expect(() => assertSessionIdentityPreserved(session, {
      ...session,
      topic: "new-topic",
      revisionCycle: 2,
    })).toThrow(/original topic, purpose, timing and academic links/);
    expect(() => assertSessionIdentityPreserved(session, {
      ...session,
      revisionCycle: 3,
    })).toThrow();
  });

  it("allows notes-only changes while preserving identity and precise intervals", () => {
    const edited = { ...session, notes: "Clarified proof" };
    expect(() => assertSessionIdentityPreserved(session, edited)).not.toThrow();
    expect(edited.intervals).toEqual(session.intervals);
    expect(edited.topic).toBe(session.topic);
    expect(edited.revisionCycle).toBe(session.revisionCycle);
  });

  it("leaves ordinary manually logged sessions editable", () => {
    const manual = { ...session, purpose: undefined, revisionCycle: undefined, topic: undefined };
    expect(hasLinkedSessionHistory(manual)).toBe(false);
    expect(() => assertSessionIdentityPreserved(manual, {
      ...manual,
      subject: "chemistry",
      topic: "organic-chemistry",
      purpose: "Learning",
      classification: "formal-class",
    })).not.toThrow();
  });

  it("signals interval loss on duration changes and keeps the exact start", () => {
    expect(losesPreciseSessionIntervals(session, 1200)).toBe(false);
    expect(losesPreciseSessionIntervals(session, 1800)).toBe(true);
    expect(() => assertSessionIdentityPreserved(session, {
      ...session,
      seconds: 1800,
      intervals: undefined,
    })).not.toThrow();
    expect(() => assertSessionIdentityPreserved(session, {
      ...session,
      started: "2026-06-10T12:01:00.000Z",
    })).toThrow();
  });

  it("corrects active duration inside a paused session's original window", () => {
    const paused: Item<"session"> = {
      ...session,
      started: "2026-06-10T12:00:00.000Z",
      ended: "2026-06-10T12:35:00.000Z",
      seconds: 1800,
      paused: 300,
      intervals: [
        { start: "2026-06-10T12:00:00.000Z", end: "2026-06-10T12:15:00.000Z" },
        { start: "2026-06-10T12:20:00.000Z", end: "2026-06-10T12:35:00.000Z" },
      ],
    };
    const corrected: Item<"session"> = {
      ...paused,
      seconds: 1500,
      intervals: undefined,
      notes: "Corrected measured active duration",
    };
    expect(itemSchema.safeParse(paused).success).toBe(true);
    assertLinkedSessionDurationFitsWindow(paused, corrected.seconds);
    assertSessionIdentityPreserved(paused, corrected);
    expect(itemSchema.safeParse(corrected).success).toBe(true);
    expect(corrected.started).toBe(paused.started);
    expect(corrected.ended).toBe(paused.ended);
    expect(corrected.paused).toBe(paused.paused);
  });

  it("rejects a linked duration beyond the original window after pauses", () => {
    const paused = {
      ...session,
      started: "2026-06-10T12:00:00.000Z",
      ended: "2026-06-10T12:35:00.000Z",
      seconds: 1800,
      paused: 300,
    };
    expect(() => assertLinkedSessionDurationFitsWindow(paused, 1860))
      .toThrow(/maximum 30 minutes.*Reduce the duration/);
    expect(itemSchema.safeParse({ ...paused, seconds: 1860, intervals: undefined }).success).toBe(false);
  });

  it("keeps persisted identifiers and derived evidence immutable", () => {
    const evidence = {
      ...session,
      topicIds: ["mechanics"],
      recoveredTopicIds: undefined,
      resolved: true as const,
    };
    for (const changed of [
      { ...evidence, id: "other-id" },
      { ...evidence, created: "2026-06-11T12:00:00.000Z" },
      { ...evidence, mode: "Manual" as const },
      { ...evidence, topicIds: ["other-topic"] },
      { ...evidence, resolved: undefined },
    ])
      expect(() => assertSessionIdentityPreserved(evidence, changed)).toThrow();
  });

  it("routes review-linked sessions to topic history instead of deletion", () => {
    const reviewed = { ...session, reviewId: "review-123" };
    expect(sessionReviewHistoryRoute(reviewed)).toBe("/syllabus/physics?topic=mechanics");
    expect(sessionDeleteWarning(reviewed)).toBeUndefined();
    expect(sessionDeleteWarning(session)).toContain("actual study credit and linked evidence");
  });
});
