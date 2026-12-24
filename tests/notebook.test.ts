import { expect, it } from "vitest";
import {
  monthDays,
  monthStudyData,
  squareSegments,
  subjectGroup,
} from "../src/notebook-data";
import {
  academicRelationshipIssues,
  defaultSubjects,
  type Item,
} from "../src/domain";
import {
  clearDateSearch,
  dateSearch,
  isNotebookDate,
  notebookDayEvidence,
} from "../src/notebook-day-detail";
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
      {
        ...session,
        id: "b",
        subject: "al-2028-subject-1",
        started: "2026-04-05T16:00:00Z",
        ended: "2026-04-05T17:00:00Z",
      },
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
      {
        ...session,
        id: "class",
        subject: "al-2028-subject-3",
        started: "2026-04-05T13:00:00Z",
        ended: "2026-04-05T14:00:00Z",
      },
      {
        ...session,
        id: "paper",
        subject: "al-2028-subject-2",
        started: "2026-04-05T16:00:00Z",
        ended: "2026-04-05T17:00:00Z",
      },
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
    ended: new Date(
      Date.parse(`2026-04-05T${String(hour).padStart(2, "0")}:00:00Z`) +
        duration * 1000,
    ).toISOString(),
    seconds: duration,
    paused: 0,
  });
  const result = monthStudyData(
    [
      at("independent", 5, 3600),
      at("class", 7, 7200),
      at("paper", 10, 3600),
      at("logistics", 12, 3600),
    ],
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
  expect(
    Object.values(result.totals).reduce((sum, seconds) => sum + seconds, 0),
  ).toBe(3600);
});

it("drills into the same overlap-aware Colombo day credit used by the month chart", () => {
  const crossMidnight: Item<"session"> = {
    ...session,
    id: "cross-midnight",
    started: "2026-04-05T17:00:00Z",
    ended: "2026-04-05T19:00:00Z",
    seconds: 5400,
    topic: "limits",
  };
  const exactOverlap: Item<"session"> = {
    ...session,
    id: "exact-overlap",
    started: "2026-04-05T17:30:00Z",
    ended: "2026-04-05T17:45:00Z",
    seconds: 900,
    intervals: [{ start: "2026-04-05T17:30:00Z", end: "2026-04-05T17:45:00Z" }],
  };
  const date = "2026-04-05";
  const detail = notebookDayEvidence(
    [crossMidnight, exactOverlap],
    date,
    "2026-04-06",
  );
  const month = monthStudyData([crossMidnight, exactOverlap], "2026-04");
  expect(detail?.future).toBe(false);
  if (!detail || detail.future) throw Error("Expected dated evidence");
  expect(detail.row.values.Maths).toBe(month.rows[4].values.Maths);
  expect(detail.row.total).toBe(4275);
  expect(detail.sessionCredits.reduce((sum, row) => sum + row.seconds, 0)).toBe(
    detail.row.total,
  );
  expect(
    detail.sessionCredits.find(({ session }) => session.id === "cross-midnight")
      ?.seconds,
  ).toBe(3375);
  expect(
    detail.sessionCredits.find(({ session }) => session.id === "exact-overlap")
      ?.seconds,
  ).toBe(900);
});

it("shows a valid recording occurrence balance separately without duplicating its session", () => {
  const recording: Item<"commitment"> = {
    kind: "commitment",
    id: "recording-series",
    track: "al-2028",
    created: "2026-04-01T00:00:00Z",
    title: "Required recording",
    subject: "al-2028-subject-0",
    activity: "required-recording",
    rules: [
      {
        from: "2026-04-05",
        durationMinutes: 60,
        maximumMinutes: 60,
        weekday: 7,
        fixed: true,
      },
    ],
  };
  const occurrence: Item<"occurrence"> = {
    kind: "occurrence",
    id: "recording-series-2026-04-05",
    track: "al-2028",
    created: "2026-04-01T00:00:00Z",
    series: recording.id,
    originalDate: "2026-04-05",
    outcome: "completed",
    outcomeOn: "2026-04-05",
    execution: [{ date: "2026-04-05", minutes: 60 }],
  };
  const linkedSession: Item<"session"> = {
    ...session,
    id: "recording-timed-part",
    started: "2026-04-05T01:30:00Z",
    ended: "2026-04-05T02:00:00Z",
    seconds: 1800,
    classification: "formal-class",
    work: { kind: "recording", id: occurrence.id },
  };
  const detail = notebookDayEvidence(
    [recording, occurrence, linkedSession],
    "2026-04-05",
    "2026-04-05",
  );
  expect(
    detail && !detail.future ? detail.row.byClassification["formal-class"] : 0,
  ).toBe(3600);
  expect(detail && !detail.future ? detail.sessionCredits : []).toHaveLength(1);
  expect(
    detail && !detail.future
      ? detail.occurrenceBalanceByClassification["formal-class"]
      : 0,
  ).toBe(1800);
  expect(
    academicRelationshipIssues([
      ...defaultSubjects(),
      recording,
      occurrence,
      linkedSession,
    ]),
  ).toEqual(new Map());
});

it("shows actual topic-review outcomes on their record date, not a task's planned date", () => {
  const assessment: Item<"assessment"> = {
    kind: "assessment",
    id: "paper-1",
    track: "al-2028",
    created: "2026-04-05T00:00:00Z",
    title: "Unit paper",
    subject: "al-2028-subject-0",
    date: "2026-04-05",
  };
  const otherTrack = {
    ...assessment,
    id: "other-paper",
    track: "ai-olympiads" as const,
  };
  const plannedTask: Item<"task"> = {
    kind: "task",
    id: "review-1",
    track: "al-2028",
    created: "2026-04-01T00:00:00Z",
    title: "Review limits",
    subject: "al-2028-subject-0",
    topic: "limits",
    purpose: "Revising",
    date: "2026-04-05",
    completed: "2026-04-06T09:00:00Z",
    priority: "Normal",
  };
  const review: Item<"topicReview"> = {
    kind: "topicReview",
    id: "review-event-1",
    track: "al-2028",
    created: "2026-04-06T09:00:00Z",
    subject: "al-2028-subject-0",
    topic: "limits",
    date: "2026-04-06",
    outcome: "Struggled",
    sequence: 1,
    after: {
      stage: 1,
      due: "2026-04-07",
      enrolled: "2026-04-01",
      lastEventId: "review-event-1",
    },
    intervalDays: 1,
    sessionId: "review-session",
  };
  const linkedSession: Item<"session"> = {
    ...session,
    id: "review-session",
    started: "2026-04-06T03:00:00Z",
    ended: "2026-04-06T03:30:00Z",
    seconds: 1800,
    topic: "limits",
    reviewId: review.id,
  };
  const records = [assessment, otherTrack, plannedTask, review, linkedSession];
  const scheduledDay = notebookDayEvidence(records, "2026-04-05", "2026-04-06");
  expect(
    scheduledDay && !scheduledDay.future ? scheduledDay.topicReviewEvents : [],
  ).toEqual([]);
  expect(
    scheduledDay && !scheduledDay.future
      ? scheduledDay.assessments.map(({ id }) => id)
      : [],
  ).toEqual(["paper-1"]);
  const detail = notebookDayEvidence(records, "2026-04-06", "2026-04-06");
  expect(detail && !detail.future ? detail.assessments : []).toEqual([]);
  expect(
    detail && !detail.future
      ? detail.topicReviewEvents.map(({ id, outcome }) => ({ id, outcome }))
      : [],
  ).toEqual([{ id: "review-event-1", outcome: "Struggled" }]);
  expect(
    detail && !detail.future
      ? detail.topicReviewEvents[0].sessionId
      : undefined,
  ).toBe("review-session");
});

it("rejects malformed dates and leaves future or empty days without fabricated evidence", () => {
  expect(isNotebookDate("2026-02-30")).toBe(false);
  expect(notebookDayEvidence([], "2026-02-30", "2026-03-01")).toBeUndefined();
  expect(notebookDayEvidence([], "2026-04-06", "2026-04-05")).toMatchObject({
    future: true,
  });
  const emptyDay = notebookDayEvidence([], "2026-04-05", "2026-04-05");
  expect(emptyDay && !emptyDay.future ? emptyDay.row.total : undefined).toBe(0);
  expect(emptyDay && !emptyDay.future ? emptyDay.assessments : []).toEqual([]);
});

it("preserves progress query state while selecting or clearing a date", () => {
  expect(dateSearch("?tab=assessments&source=notebook", "2026-04-05")).toBe(
    "tab=assessments&source=notebook&date=2026-04-05",
  );
  expect(clearDateSearch("?tab=month&date=2026-04-05")).toBe("tab=month");
});
