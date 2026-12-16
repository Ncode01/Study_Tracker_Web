import { expect, it } from "vitest";
import {
  classifyStudyTime,
  countsAsStudyTime,
  secondsWithin,
} from "../src/study-time";

const session = {
  started: "2026-01-03T18:00:00Z",
  ended: "2026-01-03T19:00:00Z",
  seconds: 2700,
};

it("defaults historical records to included study and accepts explicit classes", () => {
  expect(classifyStudyTime(session)).toBe("independent-study");
  expect(classifyStudyTime(session, "formal-class")).toBe("formal-class");
  expect(countsAsStudyTime("supervised-paper")).toBe(true);
  expect(countsAsStudyTime("logistics")).toBe(false);
});

it("apportions across half-open intervals and safely ignores malformed ranges", () => {
  const start = Date.parse("2026-01-03T18:00:00Z");
  const middle = Date.parse("2026-01-03T18:30:00Z");
  const end = Date.parse("2026-01-03T19:00:00Z");
  expect(secondsWithin(session, start, middle)).toBe(1350);
  expect(secondsWithin(session, middle, end)).toBe(1350);
  expect(secondsWithin(session, end, end + 1000)).toBe(0);
  expect(
    secondsWithin({ ...session, ended: session.started }, start, end),
  ).toBe(0);
});
