import { describe, expect, it } from "vitest";
import { catchUpEvidence, manualCatchUpForSave, rawLessonForEdit } from "../src/coverage-evidence";
import type { Item } from "../src/domain";

const topicId = "topic-a";
const lesson: Item<"lesson"> = {
  id: "lesson-a", kind: "lesson", track: "al-2028", created: "2026-06-10T00:00:00Z",
  subject: "subject-a", source: "school", date: "2026-06-10", topicIds: [topicId],
  attendance: "missed", caughtUpTopicIds: [],
};
const recovery: Item<"session"> = {
  id: "focus-recovery", kind: "session", track: "al-2028", created: "2026-06-10T00:00:00Z",
  subject: "subject-a", started: "2026-06-10T10:00:00Z", ended: "2026-06-10T10:10:00Z",
  seconds: 600, paused: 0, mode: "Manual", work: { kind: "recovery", id: lesson.id },
  recoveredTopicIds: [topicId],
};

describe("coverage catch-up evidence", () => {
  it("keeps projected Focus catch-up out of the raw coverage edit baseline", () => {
    const projected = { ...lesson, caughtUpTopicIds: [topicId] };
    const baseline = rawLessonForEdit(projected, [lesson, recovery]);

    expect(baseline).toBe(lesson);
    expect(baseline?.caughtUpTopicIds).toEqual([]);
    expect(manualCatchUpForSave(baseline, "school", "missed", undefined, [topicId])).toEqual([]);
    expect(catchUpEvidence(baseline, [lesson, recovery], topicId)).toEqual({
      manual: false,
      focus: true,
    });
  });

  it("lets Focus recovery remain after clearing a manual catch-up marker", () => {
    const raw = { ...lesson, caughtUpTopicIds: [topicId] };
    const records: Item[] = [raw, recovery];
    expect(manualCatchUpForSave(raw, "school", "missed", undefined, [topicId])).toEqual([topicId]);
    expect(catchUpEvidence(raw, records, topicId)).toEqual({ manual: true, focus: true });

    const cleared = { ...raw, caughtUpTopicIds: [] };
    expect(catchUpEvidence(cleared, [cleared, recovery], topicId)).toEqual({
      manual: false,
      focus: true,
    });
  });

  it("identifies a manual-only marker without inventing Focus evidence", () => {
    const raw = { ...lesson, caughtUpTopicIds: [topicId] };
    expect(catchUpEvidence(raw, [raw], topicId)).toEqual({ manual: true, focus: false });
  });

  it("preserves linked manual markers and does not infer Focus recovery without session evidence", () => {
    const raw: Item<"lesson"> = {
      ...lesson, attendance: "unknown", occurrence: "occurrence-a",
      caughtUpTopicIds: [topicId],
    };
    const projected: Item<"lesson"> = {
      ...raw, attendance: "missed", caughtUpTopicIds: [topicId],
    };
    const occurrence: Item<"occurrence"> = {
      id: "occurrence-a", kind: "occurrence", track: "al-2028",
      created: "2026-06-10T00:00:00Z", series: "series-a", originalDate: "2026-06-10",
      outcome: "missed", outcomeOn: "2026-06-10",
    };

    expect(rawLessonForEdit(projected, [raw, occurrence])).toBe(raw);
    expect(rawLessonForEdit(projected, [occurrence])).toBeUndefined();
    expect(manualCatchUpForSave(raw, "school", "unknown", occurrence.outcome, [topicId]))
      .toEqual([topicId]);
    expect(catchUpEvidence(raw, [raw, occurrence], topicId))
      .toEqual({ manual: true, focus: false });

    const linkedRecovery = { ...recovery, id: "linked-focus", work: { kind: "recovery" as const, id: raw.id } };
    expect(catchUpEvidence(raw, [raw, occurrence, linkedRecovery], topicId))
      .toEqual({ manual: true, focus: true });
  });

  it("does not infer Focus recovery from a stale projection when its occurrence is missing", () => {
    const raw: Item<"lesson"> = { ...lesson, occurrence: "missing-occurrence" };
    const projected = { ...raw, caughtUpTopicIds: [topicId] };

    expect(rawLessonForEdit(projected, [raw])).toBe(raw);
    expect(catchUpEvidence(raw, [raw, recovery], topicId)).toEqual({ manual: false, focus: false });
  });
});
