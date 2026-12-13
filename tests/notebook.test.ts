import { expect, it } from "vitest";
import {
  monthDays,
  monthStudyData,
  squareSegments,
  subjectGroup,
} from "../src/notebook-data";
import type { Item } from "../src/domain";
const session: Item<"session"> = {
  kind: "session",
  id: "s",
  subject: "al-2028-subject-0",
  created: "2026-04-05T12:00:00Z",
  started: "2026-04-05T18:00:00Z",
  ended: "2026-04-05T19:00:00Z",
  paused: 900,
  seconds: 2700,
  mode: "Manual",
  track: "al-2028",
};
it("draws the calendar with empty future days", () => {
  expect(
    ["2024-02", "2026-02", "2026-04", "2026-05"].map(
      (m) => monthDays(m).length,
    ),
  ).toEqual([29, 28, 30, 31]);
  expect(monthStudyData([], "2027-01")).toMatchObject({
    days: 0,
    total: 0,
    average: 0,
    max: 36000,
  });
});
it("splits midnight sessions and groups both maths subjects once", () => {
  const result = monthStudyData(
    [
      session,
      { ...session, id: "b", subject: "al-2028-subject-1" },
      { ...session, id: "ai", track: "ai-olympiads" },
    ],
    "2026-04",
  );
  expect(result.total).toBe(5400);
  expect(result.days).toBe(2);
  expect(result.rows[4].values.Maths).toBe(2700);
  expect(result.totals.Maths).toBe(result.total);
  expect(squareSegments(result.rows[4].values, 30)[0].squares).toBe(1.5);
  expect(subjectGroup("missing")).toBe("Other");
});
it("expands beyond ten hours", () => {
  const result = monthStudyData(
    [
      {
        ...session,
        started: "2026-04-05T01:00:00Z",
        ended: "2026-04-05T12:00:00Z",
        seconds: 39600,
        paused: 0,
      },
    ],
    "2026-04",
  );
  expect(result.max).toBe(39600);
});
