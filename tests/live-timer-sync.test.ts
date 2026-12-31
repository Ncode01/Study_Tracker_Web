import { describe, expect, it } from "vitest";
import { decodeLiveActive, encodeLiveActive } from "../src/live-timer-sync";
import type { Active } from "../src/timer";

const baseActive = (overrides: Partial<Active> = {}): Active => ({
  id: "session-123",
  workspace: "uid-nadula",
  track: "al-2028",
  subject: "al-2028-subject-2",
  topic: "topic-abc",
  goal: "Practice wave optics",
  purpose: "Practicing",
  mode: "Stopwatch",
  focus: 60,
  rest: 5,
  started: 1_700_000_000_000,
  accumulated: 600_000,
  paused: 30_000,
  phase: "focus",
  roundStart: 0,
  runWall: 1_700_000_630_000,
  runMono: 1000,
  pauseWall: null,
  spans: [
    [1_700_000_000_000, 1_700_000_300_000],
    [1_700_000_330_000, 1_700_000_630_000],
  ],
  ...overrides,
});

describe("live timer sync codecs", () => {
  it("encodes spans as Firestore-safe maps (never nested arrays) and clamps bounds", () => {
    const encoded = encodeLiveActive(
      baseActive({
        focus: 999,
        rest: 0,
        roundStart: 999_999,
        goal: "x".repeat(600),
      }),
      "Optics",
    );
    expect(encoded.focus).toBe(360);
    expect(encoded.rest).toBe(1);
    expect(encoded.roundStart).toBe(600_000);
    expect(encoded.goal.length).toBe(500);
    expect(encoded.topicTitle).toBe("Optics");
    expect(encoded.spans).toEqual([
      { start: 1_700_000_000_000, end: 1_700_000_300_000 },
      { start: 1_700_000_330_000, end: 1_700_000_630_000 },
    ]);
  });

  it("omits malformed work objects so firestore.rules validation always passes", () => {
    const validWork = encodeLiveActive(
      baseActive({ work: { kind: "recovery", id: "lesson-1" } }),
    );
    expect(validWork.work).toEqual({ kind: "recovery", id: "lesson-1" });

    const invalidWork = encodeLiveActive(
      baseActive({
        work: { kind: "recovery", id: "bad id with spaces!" } as Active["work"],
      }),
    );
    expect(invalidWork.work).toBeUndefined();
  });

  it("round-trips running state with server clock offset compensation", () => {
    const now = Date.now();
    // Simulate remote device started running 20s ago in server time while local clock lags by 5s
    const serverOffsetMs = 5_000;
    const remoteServerNow = now + serverOffsetMs;
    const encoded = encodeLiveActive(
      baseActive({
        runWall: remoteServerNow - 20_000,
        pauseWall: null,
      }),
    );
    const decoded = decodeLiveActive(encoded, "uid-nadula", serverOffsetMs);
    expect(decoded.runWall).not.toBeNull();
    expect(decoded.runMono).not.toBeNull();
    expect(decoded.pauseWall).toBeNull();
    const elapsedSinceRun = Date.now() - (decoded.runWall ?? 0);
    expect(elapsedSinceRun).toBeGreaterThanOrEqual(19_500);
    expect(elapsedSinceRun).toBeLessThan(22_000);
    expect(decoded.spans).toEqual([
      [1_700_000_000_000, 1_700_000_300_000],
      [1_700_000_330_000, 1_700_000_630_000],
    ]);
  });
});
