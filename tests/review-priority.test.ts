import { describe, expect, it } from "vitest";
import { defaultSubjects, type Item } from "../src/domain";
import { prioritizeDueReviews } from "../src/review-priority";

const today = "2026-06-10";
const subject = defaultSubjects()[0].id;
const otherSubject = defaultSubjects()[1].id;
const topic = (
  id: string,
  due = today,
  extras: Partial<Item<"topic">> = {},
): Item<"topic"> => ({
  kind: "topic",
  id,
  title: id,
  created: "2026-01-01T00:00:00.000Z",
  track: "al-2028",
  subject,
  order: 0,
  status: "Learning",
  mastery: "Untested",
  difficulty: "Medium",
  schedule: {
    stage: 0,
    due,
    enrolled: "2026-06-01",
    lastEventId: "enroll-" + id,
  },
  ...extras,
});
const exam = (
  id: string,
  topicIds: string[],
  date: string | undefined,
  scopeStatus: Item<"exam">["scopeStatus"],
  dateStatus: Item<"exam">["dateStatus"],
  extras: Partial<Item<"exam">> = {},
): Item<"exam"> => ({
  kind: "exam",
  id,
  title: id,
  created: "2026-01-01T00:00:00.000Z",
  track: "al-2028",
  subject,
  date,
  dateStatus,
  scopeStatus,
  topicIds,
  durationMinutes: 180,
  ...extras,
});

describe("prioritizeDueReviews", () => {
  it("puts imminent confirmed date and scope before a closer tentative match", () => {
    const tentative = topic("tentative");
    const confirmed = topic("confirmed");
    const result = prioritizeDueReviews(
      [tentative, confirmed],
      [
        exam("tentative exam", [tentative.id], "2026-06-11", "tentative", "tentative"),
        exam("confirmed exam", [confirmed.id], "2026-06-20", "confirmed", "confirmed"),
      ],
      today,
    );
    expect(result.map(({ topic: row }) => row.id)).toEqual(["confirmed", "tentative"]);
    expect(result[0]?.reason).toBe("confirmed exam · confirmed date and scope · in 10 days");
    expect(result[1]?.reason).toContain("tentative date, tentative scope");
  });

  it("does not promote unknown, far, or date-uncertain confirmed-scope exams", () => {
    const unknown = topic("unknown");
    const far = topic("far");
    const legacy = topic("legacy-date");
    const result = prioritizeDueReviews(
      [unknown, far, legacy],
      [
        exam("unknown date", [unknown.id], undefined, "confirmed", "confirmed"),
        exam("far date", [far.id], "2026-07-02", "confirmed", "confirmed"),
        exam("date certainty absent", [legacy.id], "2026-06-12", "confirmed", undefined),
      ],
      today,
    );
    expect(result.map(({ topic: row }) => row.id)).toEqual(["unknown", "far", "legacy-date"]);
    expect(result.every((row) => row.tier === "ordinary" && !row.reason)).toBe(true);
  });

  it("requires explicit certainty for both date and scope", () => {
    const legacyDate = topic("legacy-date-tentative-scope");
    const unknownConfirmedDate = topic("unknown-scope-confirmed-date");
    const unknownTentativeDate = topic("unknown-scope-tentative-date");
    const result = prioritizeDueReviews(
      [legacyDate, unknownConfirmedDate, unknownTentativeDate],
      [
        exam("legacy date", [legacyDate.id], "2026-06-11", "tentative", undefined),
        exam("unknown scope confirmed date", [unknownConfirmedDate.id], "2026-06-12", "unknown", "confirmed"),
        exam("unknown scope tentative date", [unknownTentativeDate.id], "2026-06-13", "unknown", "tentative"),
      ],
      today,
    );
    expect(result.map(({ topic: row }) => row.id)).toEqual([
      "legacy-date-tentative-scope",
      "unknown-scope-confirmed-date",
      "unknown-scope-tentative-date",
    ]);
    expect(result.every((row) => row.tier === "ordinary" && !row.reason)).toBe(true);
  });

  it("includes day 21 and excludes day 22", () => {
    const boundary = topic("day-21");
    const beyond = topic("day-22");
    const result = prioritizeDueReviews(
      [beyond, boundary],
      [
        exam("day 22", [beyond.id], "2026-07-02", "confirmed", "confirmed"),
        exam("day 21", [boundary.id], "2026-07-01", "confirmed", "confirmed"),
      ],
      today,
    );
    expect(result.map(({ topic: row }) => row.id)).toEqual(["day-21", "day-22"]);
    expect(result.map((row) => row.tier)).toEqual(["confirmed", "ordinary"]);
  });

  it("keeps date and scope certainty separate and reports tentative reasons honestly", () => {
    const tentativeDate = topic("tentative-date");
    const tentativeScope = topic("tentative-scope");
    const noDateStatus = topic("no-date-status");
    const result = prioritizeDueReviews(
      [noDateStatus, tentativeDate, tentativeScope],
      [
        exam("scope exam", [tentativeScope.id], "2026-06-12", "tentative", "confirmed"),
        exam("date exam", [tentativeDate.id], "2026-06-13", "confirmed", "tentative"),
        exam("legacy exam", [noDateStatus.id], "2026-06-11", "confirmed", undefined),
      ],
      today,
    );
    expect(result.map(({ topic: row }) => row.id)).toEqual([
      "tentative-scope",
      "tentative-date",
      "no-date-status",
    ]);
    expect(result[0]?.reason).not.toContain("date exam");
    expect(result[0]?.reason).toContain("confirmed date, tentative scope");
    expect(result[0]?.reason).toContain("tentative scope");
    expect(result[1]?.reason).toContain("tentative date, confirmed scope");
    expect(result[2]?.tier).toBe("ordinary");
  });

  it("requires an exact active topic, subject, and track match", () => {
    const target = topic("target");
    const archivedTopic = topic("archived-topic", today, { archived: true });
    const other = topic("other");
    const exams = [
      exam("wrong topic", [other.id], "2026-06-11", "confirmed", "confirmed"),
      exam("wrong subject", [target.id], "2026-06-11", "confirmed", "confirmed", {
        subject: otherSubject,
      }),
      exam("archived", [target.id], "2026-06-11", "confirmed", "confirmed", {
        archived: true,
      }),
      {
        ...exam("wrong track", [target.id], "2026-06-11", "confirmed", "confirmed"),
        track: "ai-olympiads",
      },
      exam("archived topic scope", [archivedTopic.id], "2026-06-11", "confirmed", "confirmed"),
    ];
    expect(prioritizeDueReviews([target, archivedTopic], exams, today)).toEqual([
      { topic: target, tier: "ordinary" },
      { topic: archivedTopic, tier: "ordinary" },
    ]);
  });

  it("sorts by nearest exam date, then due date and stable input order", () => {
    const laterExam = topic("later-exam", "2026-06-12");
    const sameExamB = topic("same-b", "2026-06-11");
    const sameExamA = topic("same-a", "2026-06-11");
    const exams = [
      exam("later", [laterExam.id], "2026-06-20", "confirmed", "confirmed"),
      exam("same", [sameExamB.id, sameExamA.id], "2026-06-15", "confirmed", "confirmed"),
    ];
    expect(prioritizeDueReviews([laterExam, sameExamB, sameExamA], exams, today)
      .map(({ topic: row }) => row.id)).toEqual(["same-b", "same-a", "later-exam"]);
  });
});
