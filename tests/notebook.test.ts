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
      { ...session, id: "b", subject: "al-2028-subject-1", started: "2026-04-05T16:00:00Z", ended: "2026-04-05T17:00:00Z" },
      { ...session, id: "ai", track: "ai-olympiads" },
    ],
    "2026-04",
  );
  expect(result.total).toBe(5400);
  expect(result.days).toBe(2);
  expect(result.rows[4].values.Maths).toBe(4050);
  expect(result.totals.Maths).toBe(result.total);
  expect(squareSegments(result.rows[4].values, 30)[0].squares).toBe(2.25);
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
it("keeps historical sessions and reports explicit classes without counting logistics", () => {
  const result = monthStudyData(
    [
      session,
      { ...session, id: "class", subject: "al-2028-subject-3", started: "2026-04-05T13:00:00Z", ended: "2026-04-05T14:00:00Z" },
      { ...session, id: "paper", subject: "al-2028-subject-2", started: "2026-04-05T16:00:00Z", ended: "2026-04-05T17:00:00Z" },
      { ...session, id: "travel", subject: "al-2028-subject-2" },
    ],
    "2026-04",
    {
      class: "formal-class",
      paper: "supervised-paper",
      travel: "logistics",
    },
  );
  expect(result.total).toBe(2700);
  expect(result.classificationTotals).toEqual({
    "independent-study": 2700,
    "formal-class": 2700,
    "supervised-paper": 2700,
    logistics: 0,
  });
  expect(result.rows[4].values.Maths).toBe(1350);
  expect(result.rows[4].values.Chemistry).toBe(0);
  expect(Object.values(result.totals).reduce((a, b) => a + b, 0)).toBe(
    result.total,
  );
});
it("separates recorded study total from independent study without counting logistics", () => {
  const at = (id: string, hour: number, duration: number): Item<"session"> => ({
    ...session,
    id,
    started: `2026-04-05T${String(hour).padStart(2, "0")}:00:00Z`,
    ended: new Date(Date.parse(`2026-04-05T${String(hour).padStart(2, "0")}:00:00Z`) + duration * 1000).toISOString(),
    seconds: duration,
    paused: 0,
  });
  const result = monthStudyData(
    [at("independent", 5, 3600), at("class", 7, 7200), at("paper", 10, 3600), at("logistics", 12, 3600)],
    "2026-04",
    {
      class: "formal-class",
      paper: "supervised-paper",
      logistics: "logistics",
    },
  );
  expect(result.recordedStudyTotal).toBe(4 * 3600);
  expect(result.classificationTotals["independent-study"]).toBe(3600);
  expect(result.total).toBe(3600);
  expect(Object.values(result.totals).reduce((sum, seconds) => sum + seconds, 0)).toBe(3600);
});
