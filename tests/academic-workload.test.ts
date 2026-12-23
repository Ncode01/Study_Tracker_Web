import { describe, expect, it } from "vitest";
import { currentStudyCapacity, enrichConfirmedExamRecommendations, pendingAcademicWork } from "../src/academic-workload";
import {
  defaultPreferences,
  LessonIndex,
  recommendations,
  TopicIndex,
} from "../src/al";
import { academicRelationshipIssues, defaultSubjects, itemSchema, type Item } from "../src/domain";

import { agendaForDay, recoveryRemaining, taskCompleted } from "../src/planning";
import { colomboTime, independentSecondsForDay } from "../src/calculations";
import { monthStudyData } from "../src/notebook-data";
import { occurrenceStudyCredits } from "../src/study-time";

const today = "2026-06-10";
const subject = defaultSubjects()[0].id;
const topic = (id: string, order: number): Item<"topic"> => ({
  kind: "topic",
  id,
  order,
  title: id,
  track: "al-2028",
  subject,
  created: "2026-01-01T00:00:00.000Z",
  status: "Learning",
  learning: "Learning",
  mastery: "Untested",
  difficulty: "Medium",
  schedule: {
    stage: 0,
    due: today,
    enrolled: "2026-06-01",
    lastEventId: "review-" + id,
  },
});
const exam = (
  id: string,
  topicId: string,
  date: string,
  scopeStatus: Item<"exam">["scopeStatus"],
  time?: string,
): Item<"exam"> => ({
  kind: "exam",
  id,
  track: "al-2028",
  subject,
  created: "2026-01-01T00:00:00.000Z",
  title: id,
  date,
  ...(time ? { time } : {}),
  scopeStatus,
  topicIds: [topicId],
});

const rankedFor = (topics: Item<"topic">[], exams: Item<"exam">[]) =>
  recommendations(
    new TopicIndex(topics),
    new LessonIndex([]),
    defaultPreferences([]),
    exams,
    today,
  );

describe("enrichConfirmedExamRecommendations", () => {
  it("promotes an earlier tentative exam when the confirmed exam improves urgency", () => {
    const target = topic("target", 0);
    const other = topic("other", 1);
    const exams = [
      exam("tentative-target", target.id, "2026-06-12", "tentative"),
      exam("confirmed-target", target.id, "2026-06-15", "confirmed"),
      exam("tentative-other", other.id, "2026-06-11", "tentative"),
    ];
    const baseline = rankedFor([target, other], exams);
    expect(baseline.map(({ topic: item }) => item.id)).toEqual([
      "other",
      "target",
    ]);

    const enriched = enrichConfirmedExamRecommendations(baseline, exams, today);
    expect(enriched.map(({ topic: item }) => item.id)).toEqual([
      "target",
      "other",
    ]);
    expect(enriched[0]).toMatchObject({
      reason: "exam-unready",
      exam: { id: "confirmed-target", scopeStatus: "confirmed" },
    });
    expect(enriched[0].reasons).toEqual(baseline[1].reasons);
    expect(enriched[0].purpose).toBe(baseline[1].purpose);
    expect(Object.keys(enriched[0])).toEqual(Object.keys(baseline[0]));
  });

  it("keeps the baseline selected confirmed exam ordered by same-day time then ID", () => {
    const target = topic("target", 0);
    const exams = [
      exam("z-nine", target.id, "2026-06-15", "confirmed", "09:00"),
      exam("a-seventeen", target.id, "2026-06-15", "confirmed", "17:00"),
      exam("a-nine", target.id, "2026-06-15", "confirmed", "09:00"),
    ];
    const baseline = rankedFor([target], exams);
    expect(baseline[0].exam?.id).toBe("a-nine");
    const enriched = enrichConfirmedExamRecommendations(baseline, exams, today);
    expect(enriched[0].exam?.id).toBe("a-nine");
    expect(enriched[0].exam?.time).toBe("09:00");
  });

  it("does not replace a near tentative exam with a distant confirmed exam of the same tier", () => {
    const target = topic("target", 0);
    const exams = [
      exam("near-tentative", target.id, "2026-06-11", "tentative"),
      exam("distant-confirmed", target.id, "2026-12-01", "confirmed"),
    ];
    const baseline = rankedFor([target], exams);
    expect(baseline[0].exam?.id).toBe("near-tentative");
    const enriched = enrichConfirmedExamRecommendations(baseline, exams, today);
    expect(enriched[0]).toEqual(baseline[0]);
  });

  it("keeps stable baseline ranking and values when no confirmed exam applies", () => {
    const topics = [topic("first", 0), topic("second", 1)];
    const exams = [exam("tentative", "first", "2026-06-12", "tentative")];
    const baseline = rankedFor(topics, exams);
    const enriched = enrichConfirmedExamRecommendations(baseline, exams, today);
    expect(enriched).toEqual(baseline);
  });
});

const fixtureBase = { track: "al-2028", created: "2026-06-01T00:00:00.000Z" } as const;
const tuition: Item<"commitment"> = {
  ...fixtureBase, kind: "commitment", id: "tuition", title: "Algebra class", subject,
  activity: "tuition", rules: [{ from: "2026-06-01", weekday: 3, fixed: true, startMinute: 930, durationMinutes: 90 }],
};
const fixtureSession: Item<"session"> = {
  ...fixtureBase, kind: "session", subject, id: "recovery-actual",
  started: colomboTime(today, "17:00"), ended: colomboTime(today, "17:10"),
  seconds: 600, paused: 0, mode: "Manual", purpose: "Learning",
};

it("moves one occurrence, carries weekly work, and preserves missed attendance through partial and completed recovery", () => {
  const originalDate = "2026-06-03";
  const missed: Item<"occurrence"> = {
    ...fixtureBase, kind: "occurrence", series: tuition.id, id: tuition.id + "-" + originalDate,
    originalDate, placement: { date: "2026-06-04" }, outcome: "missed", outcomeOn: "2026-06-04",
  };
  const a = { ...topic("limits", 0), schedule: undefined };
  const b = { ...topic("series", 1), schedule: undefined };
  const lesson: Item<"lesson"> = {
    ...fixtureBase, kind: "lesson", id: "lesson-" + missed.id, occurrence: missed.id,
    subject, attendance: "unknown", source: "tuition", date: missed.outcomeOn!,
    topicIds: [a.id, b.id], caughtUpTopicIds: [], recoveryMinutes: 30,
  };
  const work = { kind: "recovery", id: lesson.id } as const;
  const placement: Item<"task"> = {
    ...fixtureBase, kind: "task", id: "recover-placement", title: "Catch up", subject,
    priority: "Normal", purpose: "Learning", date: today, startMinute: 1020, slotMinutes: 30,
    work,
  };
  const items = [...defaultSubjects(), a, b, tuition, missed, lesson, placement];
  expect(agendaForDay(items, originalDate, today).some(({ item }) => item.id === missed.id)).toBe(false);
  expect(agendaForDay(items, "2026-06-04", today).some(({ item }) => item.id === missed.id)).toBe(true);
  expect(agendaForDay(items, today, today).some(({ item }) => item.id === "tuition-" + today)).toBe(true);
  expect(academicRelationshipIssues(items).size).toBe(0);
  const partial = { ...fixtureSession, work, recoveredTopicIds: [a.id] };
  expect(pendingAcademicWork([...items, partial], today).filter(({ id }) => id === lesson.id))
    .toMatchObject([{ minutes: 20, task: { id: "recover-placement" }, topic: b.id }]);
  const complete = { ...fixtureSession, id: "second", work, recoveredTopicIds: [b.id] };
  expect(recoveryRemaining(lesson, [...items, partial, complete])).toEqual([]);
  expect(taskCompleted(placement, [...items, partial, complete])).toBe(true);
  expect(missed.outcome).toBe("missed");
});

it("keeps one active review identity across dates and resolves the earlier placement", () => {
  const leaf = { ...topic("dynamics", 0), revisionSeq: 1 };
  const plan: Item<"task"> = {
    ...fixtureBase, kind: "task", id: "planned-review", title: leaf.title, topic: leaf.id, subject,
    priority: "Normal", purpose: "Revising", revisionCycle: 1, date: "2026-06-12",
    startMinute: 900, slotMinutes: 30,
  };
  const items = [...defaultSubjects(), leaf, plan];
  expect(pendingAcademicWork(items, today)).toMatchObject([{ id: "revision-dynamics-1", placed: "2026-06-12", revisionCycle: 1 }]);
  expect(agendaForDay(items, today, today).some(({ item }) => item.id === "revision-dynamics-1")).toBe(false);
  const advanced = { ...leaf, revisionSeq: 2, schedule: { ...leaf.schedule!, due: "2026-06-13" } };
  const corrected = { ...advanced, revisionSeq: 3, schedule: { ...advanced.schedule, cycle: 2 } };
  expect(pendingAcademicWork([corrected], today)).toMatchObject([{ id: "revision-dynamics-2", revisionCycle: 2 }]);
  expect(taskCompleted(plan, [advanced, plan])).toBe(true);
  expect(pendingAcademicWork([advanced, plan], today)).toMatchObject([{ id: "revision-dynamics-2" }]);
  const partial: Item<"session"> = {
    ...fixtureSession, id: "partial-review", topic: leaf.id, purpose: "Revising",
    revisionCycle: 1, seconds: 7 * 60,
  };
  expect(pendingAcademicWork([...items, partial], today).find(({ id }) => id === "revision-dynamics-1")?.minutes).toBe(3);
  expect(pendingAcademicWork([...items, partial], today, {
    ...defaultPreferences([]), reviewEstimateMinutes: 14,
  }).find(({ id }) => id === "revision-dynamics-1")?.minutes).toBe(7);
  expect(academicRelationshipIssues([...items, { ...plan, id: "duplicate" }]).size).toBe(2);
});

it("uses confirmed study availability over a rest-day routine and respects confirmed zero", () => {
  const preferences = {
    ...defaultPreferences([]),
    dayOverrides: { [today]: "rest" as const },
  };
  const now = new Date(colomboTime(today, "07:00"));
  const confirmed: Item<"plannerDay"> = {
    ...fixtureBase,
    id: "confirmed-rest-day",
    kind: "plannerDay",
    date: today,
    startMinute: 360,
    endMinute: 600,
    focusBudgetMinutes: 30,
    blockMinutes: 25,
    breakMinutes: 5,
  };
  expect(currentStudyCapacity([preferences], now)).toBe(0);
  expect(currentStudyCapacity([preferences, confirmed], now)).toBe(30);
  expect(currentStudyCapacity([preferences, { ...confirmed, focusBudgetMinutes: 0 }], now)).toBe(0);
});

it("preserves old recording requirements and separates partial viewing from resolution", () => {
  const recording: Item<"commitment"> = { ...tuition, id: "recording", activity: "required-recording",
    rules: [{ from: "2026-06-01", weekday: 1, fixed: false, durationMinutes: 40 }] };
  const occurrence: Item<"occurrence"> = {
    ...fixtureBase, kind: "occurrence", series: recording.id, originalDate: "2026-06-01",
    id: "recording-2026-06-01",
  };
  const items = [...defaultSubjects(), recording, occurrence];
  const later = "2026-07-08";
  const part: Item<"session"> = { ...fixtureSession, classification: "formal-class",
    work: { kind: "recording", id: occurrence.id } };
  expect(pendingAcademicWork(items, later).find(({ id }) => id === occurrence.id)?.minutes).toBe(40);
  expect(pendingAcademicWork([...items, part], later).find(({ id }) => id === occurrence.id)?.minutes).toBe(30);
  expect(academicRelationshipIssues([...items, part]).size).toBe(0);
  expect(pendingAcademicWork([...items, { ...part, resolved: true }], later).some(({ id }) => id === occurrence.id)).toBe(false);
});

it("keeps historical explicit rule dates and labels virtual outcomes as unrecorded", () => {
  const historical: Item<"commitment"> = {
    ...tuition, id: "historical-required", activity: "required-recording",
    rules: [{ from: "2026-04-02", weekday: 4, fixed: false, durationMinutes: 40 }],
  };
  const papers: Item<"commitment"> = {
    ...tuition, id: "bounded-paper", activity: "paper",
    rules: [
      { from: "2026-04-02", until: "2026-04-15", weekday: 4, fixed: false, durationMinutes: 40 },
      { from: "2026-05-20", weekday: 3, fixed: false, durationMinutes: 40 },
    ],
  };
  const optional: Item<"commitment"> = {
    ...tuition, id: "optional-recording", activity: "optional-recording",
    rules: [{ from: "2026-04-02", weekday: 4, fixed: false, durationMinutes: 40 }],
  };
  const work = pendingAcademicWork([...defaultSubjects(), historical, papers, optional], today);
  expect(work.find(({ id }) => id === "historical-required-2026-04-09")).toMatchObject({
    reason: "Outcome unrecorded · Required recording",
    work: { kind: "recording", id: "historical-required-2026-04-09" },
  });
  expect(work.find(({ id }) => id === "bounded-paper-2026-04-09")?.reason)
    .toBe("Outcome unrecorded · Paper");
  expect(work.some(({ id }) => id === "bounded-paper-2026-04-16")).toBe(false);
  expect(work.some(({ id }) => id === "bounded-paper-2026-05-21")).toBe(false);
  expect(work.some(({ id }) => id === "bounded-paper-2026-05-20")).toBe(true);
  expect(work.some(({ id }) => id.startsWith("optional-recording-") && id !== "optional-recording-2026-04-09")).toBe(false);
  expect(work.some(({ id }) => id === "optional-recording-2026-04-09")).toBe(false);
});

it("keeps moved occurrence identity and excludes terminal recurring outcomes", () => {
  const series: Item<"commitment"> = {
    ...tuition, id: "moved-paper", activity: "paper",
    rules: [{ from: "2026-06-03", weekday: 3, fixed: false, durationMinutes: 40 }],
  };
  const recording: Item<"commitment"> = {
    ...tuition, id: "completed-recording", activity: "required-recording",
    rules: [{ from: "2026-06-17", weekday: 3, fixed: false, durationMinutes: 40 }],
  };
  const moved: Item<"occurrence"> = {
    ...fixtureBase, kind: "occurrence", id: "moved-paper-2026-06-03", series: series.id,
    originalDate: "2026-06-03", placement: { date: "2026-08-05" },
  };
  const terminalPaper = ([date, outcome]: [string, "written" | "skipped"]): Item<"occurrence"> => ({
    ...fixtureBase, kind: "occurrence", id: `moved-paper-${date}`, series: series.id,
    originalDate: date, outcome, outcomeOn: date,
  });
  const written = terminalPaper(["2026-06-10", "written"]);
  const skipped = terminalPaper(["2026-06-24", "skipped"]);
  const cancelled: Item<"occurrence"> = {
    ...fixtureBase, kind: "occurrence", id: "moved-paper-2026-07-01", series: series.id,
    originalDate: "2026-07-01", cancelled: true,
  };
  const completed: Item<"occurrence"> = {
    ...fixtureBase, kind: "occurrence", id: "completed-recording-2026-06-17", series: recording.id,
    originalDate: "2026-06-17", outcome: "completed", outcomeOn: "2026-06-17",
  };
  const items = [...defaultSubjects(), series, recording, moved, written, skipped, cancelled, completed];
  for (const occurrence of [moved, written, skipped, cancelled, completed])
    expect(itemSchema.safeParse(occurrence).success).toBe(true);
  const work = pendingAcademicWork(items, today);
  expect(work.filter(({ id }) => id === moved.id)).toHaveLength(1);
  expect(work.find(({ id }) => id === moved.id)).toMatchObject({ date: moved.originalDate, reason: "Paper pending" });
  expect(work.some(({ id }) => id === "moved-paper-2026-06-10")).toBe(false);
  expect(work.some(({ id }) => id === "moved-paper-2026-06-17")).toBe(true);
  expect(work.some(({ id }) => id === "moved-paper-2026-06-24")).toBe(false);
  expect(work.some(({ id }) => id === "moved-paper-2026-07-01")).toBe(false);
  expect(work.some(({ id }) => id === "completed-recording-2026-06-17")).toBe(false);
});

it("subtracts canonical partial and overlapping recording views from each execution date", () => {
  const recording: Item<"commitment"> = {
    ...tuition, id: "multi-day-recording", activity: "required-recording",
    rules: [{ from: "2026-06-01", weekday: 3, fixed: false, durationMinutes: 120 }],
  };
  const occurrence: Item<"occurrence"> = {
    ...fixtureBase, kind: "occurrence", id: "multi-day-recording-" + today,
    series: recording.id, originalDate: today, outcome: "partial", outcomeOn: today,
    execution: [
      { date: "2026-06-09", minutes: 30 },
      { date: today, minutes: 60 },
    ],
  };
  const previousStart = colomboTime("2026-06-09", "17:00");
  const previous: Item<"session"> = {
    ...fixtureSession, id: "partial-previous-day", work: { kind: "recording", id: occurrence.id },
    started: previousStart, ended: colomboTime("2026-06-09", "17:30"), seconds: 900,
    intervals: [{ start: previousStart, end: colomboTime("2026-06-09", "17:15") }],
  };
  const todayStart = colomboTime(today, "17:00");
  const overlapping: Item<"session"> = {
    ...fixtureSession, id: "overlap-one", work: { kind: "recording", id: occurrence.id },
    started: todayStart, ended: colomboTime(today, "17:30"), seconds: 1800,
  };
  const items: Item[] = [...defaultSubjects(), recording, occurrence, previous, overlapping,
    { ...overlapping, id: "overlap-two" }];

  expect(pendingAcademicWork(items, today).find(({ id }) => id === occurrence.id)?.minutes).toBe(30);
});

it("keeps an unmarked written paper linked to one correction and out of independent study", () => {
  const series: Item<"commitment"> = { ...tuition, id: "week-paper", activity: "paper" };
  const written: Item<"occurrence"> = {
    ...fixtureBase, kind: "occurrence", id: "week-paper-" + today, series: series.id,
    originalDate: today, outcome: "written", outcomeOn: today, actualMinutes: 40,
  };
  const paper = itemSchema.parse({
    ...fixtureBase, kind: "assessment", id: "result-" + written.id, date: today, title: series.title,
    subject, occurrence: written.id, paper: "Class weekly paper", correction: {},
  });
  if (paper.kind !== "assessment") throw Error("Unexpected fixture kind");
  const items = [...defaultSubjects(), series, written, paper, fixtureSession];
  expect(academicRelationshipIssues(items).size).toBe(0);
  expect(pendingAcademicWork(items, today).filter(({ assessment }) => assessment === paper.id)).toHaveLength(1);
  const marked = { ...paper, score: 72, maximum: 100, correction: { completedOn: today } };
  expect(pendingAcademicWork([...items.filter(({ id }) => id !== paper.id), marked], today)
    .some(({ assessment }) => assessment === paper.id)).toBe(false);
  const month = monthStudyData([fixtureSession], "2026-06", {}, occurrenceStudyCredits(items));
  expect(month.total).toBe(independentSecondsForDay(items, today));
  expect(month.classificationTotals["supervised-paper"]).toBe(2400);
});

it("uses authentic active intervals for midnight allocation and credits overlapping evidence once", () => {
  const spans: Item<"session"> = { ...fixtureSession, id: "paused",
    started: "2026-06-10T18:22:00Z", ended: "2026-06-10T18:42:00Z",
    seconds: 600, paused: 600, intervals: [
      { start: "2026-06-10T18:22:00Z", end: "2026-06-10T18:28:00Z" },
      { start: "2026-06-10T18:38:00Z", end: "2026-06-10T18:42:00Z" },
    ],
  };
  expect(itemSchema.safeParse(spans).success).toBe(true);
  expect(independentSecondsForDay([spans, { ...spans, id: "duplicate-evidence" }], today)).toBe(360);
  expect(independentSecondsForDay([spans], "2026-06-11")).toBe(240);
  expect(monthStudyData([spans], "2026-06").total).toBe(600);
});
