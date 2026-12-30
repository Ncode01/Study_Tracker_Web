import { describe, expect, it } from "vitest";
import { defaultPreferences } from "../src/al";
import type { Item } from "../src/domain";
import {
  computeJournalRangeStats,
  computeTodayPace,
} from "../src/journal-analytics";
import { subjectName } from "../src/notebook-analytics";

const makeSession = (
  id: string,
  subject: string,
  started: string,
  ended: string,
  seconds: number,
  overrides: Partial<Item<"session">> = {},
): Item<"session"> => ({
  id,
  kind: "session",
  track: "al-2028",
  subject,
  started,
  ended,
  seconds,
  paused: 0,
  mode: "Stopwatch",
  classification: "independent-study",
  created: ended,
  ...overrides,
});

describe("journal-analytics", () => {
  it("resolves temporary AI Olympiad subject name cleanly", () => {
    expect(subjectName("al-2028-temp-ai-olympiad")).toBe("AI Olympiad");
  });

  it("keeps Best day and Average invariant across day selection and includes live timer preview", () => {
    const today = "2026-12-29";
    const prefs = defaultPreferences([]);
    const sessions = [
      makeSession(
        "s-best",
        "al-2028-subject-2",
        "2026-12-25T10:30:00Z", // 16:00 Colombo
        "2026-12-25T16:30:00Z", // 22:00 Colombo (6h)
        6 * 3600,
      ),
      makeSession(
        "s-mid",
        "al-2028-subject-2",
        "2026-12-26T10:30:00Z",
        "2026-12-26T13:30:00Z", // 3h
        3 * 3600,
      ),
      makeSession(
        "s-low",
        "al-2028-subject-2",
        "2026-12-27T10:30:00Z",
        "2026-12-27T12:30:00Z", // 2h
        2 * 3600,
      ),
      // Future session must never distort Best/Avg
      makeSession(
        "s-future",
        "al-2028-subject-2",
        "2026-12-31T10:30:00Z",
        "2026-12-31T20:30:00Z",
        10 * 3600,
      ),
      // Incomplete today (1h) must not drag down completed-day average
      makeSession(
        "s-today",
        "al-2028-subject-2",
        "2026-12-29T03:00:00Z",
        "2026-12-29T04:00:00Z",
        3600,
      ),
    ];

    for (const day of ["2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", today]) {
      const pace = computeTodayPace({
        sessions,
        day,
        today,
        prefs,
        nowMinutesOverride: 18 * 60,
      });
      expect(pace.bestDayDate).toBe("2026-12-25");
      expect(pace.bestDayHours).toBe(6);
      expect(pace.activeDayCount).toBe(3);
      expect(pace.avgDayHours).toBeCloseTo(11 / 3, 2);
    }

    const live = computeTodayPace({
      sessions,
      day: today,
      today,
      prefs,
      nowMinutesOverride: 18 * 60,
      liveActiveSeconds: 1800,
    });
    expect(live.actualSoFarHours).toBeCloseTo(1.5, 2);
  });

  it("computes streak, focus purity, target hit, and academic breakdown", () => {
    const prefs = { ...defaultPreferences([]), dailyTargetMinutes: 120 };
    const items: Item[] = [
      makeSession(
        "s1",
        "al-2028-subject-2",
        "2026-12-27T10:30:00Z",
        "2026-12-27T12:30:00Z",
        7200,
        { paused: 1800 },
      ),
      makeSession(
        "s2",
        "al-2028-subject-3",
        "2026-12-28T10:30:00Z",
        "2026-12-28T11:30:00Z",
        3600,
        { classification: "formal-class" },
      ),
      makeSession(
        "s3",
        "al-2028-temp-ai-olympiad",
        "2026-12-28T12:00:00Z",
        "2026-12-28T13:00:00Z",
        3600,
      ),
    ];

    const stats = computeJournalRangeStats({
      items,
      from: "2026-12-27",
      to: "2026-12-28",
      today: "2026-12-28",
      prefs,
      matchesSubject: () => true,
    });
    expect(stats.currentStreakDays).toBe(2);
    expect(stats.bestStreakDays).toBe(2);
    expect(stats.targetHitDays).toBe(1);
    expect(stats.eligibleTargetDays).toBe(2);
    expect(stats.totalIndependentHours).toBeCloseTo(3, 2);
    expect(stats.totalFormalClassHours).toBeCloseTo(1, 2);
    expect(stats.totalAcademicHours).toBeCloseTo(4, 2);
    expect(stats.focusPurityPct).toBeCloseTo((14400 / 16200) * 100, 1);
  });
});
