import { describe, expect, it } from "vitest";
import { defaultSubjects, type Item } from "../src/domain";
import { recordingFocusEvidence } from "../src/recording-focus-status";

const subjects = defaultSubjects();
const physics = subjects.find(({ title }) => title === "Physics")!;
const pure = subjects.find(({ title }) => title === "Pure Mathematics")!;
const applied = subjects.find(({ title }) => title === "Applied Mathematics")!;
const series: Item<"commitment"> = {
  id: "recording-series",
  created: "2026-01-01T00:00:00.000Z",
  kind: "commitment",
  track: "al-2028",
  title: "Recorded lesson",
  subject: physics.id,
  activity: "required-recording",
  rules: [{ from: "2026-01-05", durationMinutes: 45, maximumMinutes: 60, fixed: false }],
};
const occurrence: Item<"occurrence"> = {
  id: "recording-occurrence",
  created: "2026-01-05T00:00:00.000Z",
  kind: "occurrence",
  track: "al-2028",
  series: series.id,
  originalDate: "2026-01-05",
};

function session(
  id: string,
  changes: Partial<Item<"session">> = {},
): Item<"session"> {
  return {
    id,
    created: "2026-01-05T08:00:00.000Z",
    kind: "session",
    track: "al-2028",
    subject: physics.id,
    started: "2026-01-05T08:00:00.000Z",
    ended: "2026-01-05T08:20:00.000Z",
    seconds: 1200,
    paused: 0,
    mode: "Stopwatch",
    classification: "formal-class",
    work: { kind: "recording", id: occurrence.id },
    ...changes,
  };
}

describe("recording Focus display evidence", () => {
  it("shows Focus completion for missing or partial manual outcomes", () => {
    for (const change of [undefined, { ...occurrence, outcome: "partial" as const }]) {
      const evidence = recordingFocusEvidence(
        occurrence.id,
        change,
        series,
        [session("resolved", { resolved: true, topicIds: ["topic-a"] })],
        subjects,
      );
      expect(evidence.status).toBe("focus-completed");
      expect(evidence.reviewTopicIds).toEqual(["topic-a"]);
    }
  });

  it("shows viewing evidence without treating estimates or partial work as completion", () => {
    expect(recordingFocusEvidence(occurrence.id, undefined, series, [session("viewing")], subjects))
      .toEqual({ status: "focus-viewing", reviewTopicIds: [] });
    expect(recordingFocusEvidence(
      occurrence.id,
      { ...occurrence, outcome: "partial" },
      series,
      [],
      subjects,
    ).status).toBeUndefined();
  });

  it("keeps explicit completion distinct and reports contradictory resolved outcomes", () => {
    const resolved = session("resolved", { resolved: true });
    expect(recordingFocusEvidence(
      occurrence.id,
      { ...occurrence, outcome: "completed", topicIds: ["manual-topic"] },
      series,
      [resolved],
      subjects,
    )).toEqual({ status: "manual-completed", reviewTopicIds: ["manual-topic"] });
    expect(recordingFocusEvidence(
      occurrence.id,
      { ...occurrence, cancelled: true },
      series,
      [resolved],
      subjects,
    ).status).toBe("conflict");
    expect(recordingFocusEvidence(
      occurrence.id,
      { ...occurrence, outcome: "skipped" },
      series,
      [resolved],
      subjects,
    ).status).toBe("conflict");
    expect(recordingFocusEvidence(
      occurrence.id,
      { ...occurrence, outcome: "skipped" },
      series,
      [session("not-resolved")],
      subjects,
    ).status).toBeUndefined();
  });

  it("ignores unrelated work IDs, kinds, tracks, subjects, and classifications", () => {
    const unrelated = [
      session("wrong-id", { resolved: true, work: { kind: "recording", id: "other" } }),
      session("wrong-kind", { resolved: true, work: { kind: "recovery", id: occurrence.id } }),
      session("wrong-track", { resolved: true, track: "personal" as Item<"session">["track"] }),
      session("wrong-subject", { resolved: true, subject: pure.id }),
      session("wrong-class", { resolved: true, classification: "independent-study" }),
    ];
    const nonRecordingSeries = { ...series, activity: "paper" as const };
    expect(recordingFocusEvidence(occurrence.id, undefined, series, unrelated, subjects).status)
      .toBeUndefined();
    expect(recordingFocusEvidence(occurrence.id, undefined, nonRecordingSeries, [
      session("resolved", { resolved: true }),
    ], subjects).status).toBeUndefined();
  });

  it("accepts valid mixed Combined Mathematics subject sessions and links only recorded scope", () => {
    const combined = {
      ...series,
      subject: undefined,
      subjectGroup: "combined-maths" as const,
      activity: "optional-recording" as const,
    };
    const pureSession = session("pure", {
      subject: pure.id,
      classification: "independent-study",
      resolved: true,
      topicIds: ["pure-topic", "shared-topic"],
    });
    const appliedSession = session("applied", {
      subject: applied.id,
      classification: "independent-study",
      resolved: true,
      topicIds: ["applied-topic", "shared-topic"],
    });
    const evidence = recordingFocusEvidence(
      occurrence.id,
      undefined,
      combined,
      [pureSession, appliedSession],
      subjects,
    );
    expect(evidence.status).toBe("focus-completed");
    expect(evidence.reviewTopicIds).toEqual(["pure-topic", "shared-topic", "applied-topic"]);
  });
});
