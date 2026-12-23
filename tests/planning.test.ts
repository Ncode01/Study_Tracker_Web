import { expect, it } from "vitest";
import { itemSchema, type Item } from "../src/domain";
import { prepareImport } from "../src/backup";
import { defaultPreferences } from "../src/al";
import { weekStart } from "../src/calculations";
import {
  availableSlots,
  agendaForDay,
  minuteOfDayColombo,
  proposeReplan,
  remainingTaskMinutes,
  validatePlanChanges,
  planBaselines,
  DEFAULT_PERSONAL_ROUTINE,
  routineAvailability,
  routineDayType,
} from "../src/planning";
const date = "2026-12-13";
const now = new Date("2026-12-13T01:31Z");
const base = { date, created: now.toISOString(), track: "al-2028" } as const;
const day: Item<"plannerDay"> = {
  ...base,
  id: "planner-day-" + date,
  kind: "plannerDay",
  startMinute: 360,
  endMinute: 600,
  blockMinutes: 60,
  breakMinutes: 5,
  focusBudgetMinutes: 90,
};
const task: Item<"task"> = {
  ...base,
  kind: "task",
  title: "Practice",
  priority: "Normal",
  id: "a",
  minutes: 100,
};
const meal: Item<"block"> = {
  ...base,
  kind: "block",
  title: "Lunch",
  id: "b",
  time: "07:30",
  minutes: 30,
  category: "meal",
};
const session: Item<"session"> = {
  ...base,
  id: "s",
  kind: "session",
  started: "2026-12-13T00:00:00Z",
  ended: "2026-12-13T01:00:00Z",
  seconds: 3600,
  paused: 0,
  subject: "al-2028-subject-0",
  mode: "Manual",
  task: "a",
  planId: "a",
};
const run = (items: Item[], time = now) =>
  proposeReplan({ date, items, now: time });
it("uses Colombo dates and merged half-open intervals", () => {
  expect(minuteOfDayColombo(new Date("2026-12-12T18:30Z"))).toBe(0);
  expect(weekStart(date)).toBe("2026-12-07");
  expect(
    availableSlots({ start: 0, end: 60 }, [
      { start: 10, end: 25 },
      { start: 5, end: 15 },
      { start: 25, end: 35 },
    ]),
  ).toEqual([
    { start: 0, end: 5 },
    { start: 35, end: 60 },
  ]);
});
it("derives routine day types and honest independent availability", () => {
  const prefs = {
    ...defaultPreferences([]),
    created: now.toISOString(),
    personalRoutine: DEFAULT_PERSONAL_ROUTINE,
    dayOverrides: { [date]: "absent" as const },
  };
  const weekday = "2026-12-14";
  const weekend = "2026-12-19";
  expect(routineDayType(weekday, DEFAULT_PERSONAL_ROUTINE)).toBe("school");
  expect(routineDayType(weekend, DEFAULT_PERSONAL_ROUTINE)).toBe("free");
  expect(routineAvailability([prefs], weekday, "2026-12-13")).toMatchObject({
    dayType: "school",
    window: { start: 960, end: 1320 },
    potentialMinutes: 360,
    requiresConfirmation: false,
  });
  const absent = routineAvailability([prefs], date, "2026-12-13");
  expect(absent).toMatchObject({
    dayType: "absent",
    requiresConfirmation: true,
  });
  expect(absent).not.toHaveProperty("window");
  expect(
    routineAvailability([prefs], weekend, "2026-12-13").requiresConfirmation,
  ).toBe(true);
  const historical = routineAvailability([prefs], "2026-12-12", "2026-12-13");
  expect(historical).toMatchObject({
    historical: true,
  });
  expect(historical).not.toHaveProperty("window");
});
it("clips routine availability to merged commitments and keeps rest tasks", () => {
  const date = "2026-12-14";
  const prefs = {
    ...defaultPreferences([]),
    created: now.toISOString(),
    personalRoutine: {
      ...DEFAULT_PERSONAL_ROUTINE,
      nonSchoolStudyStartMinute: 600,
      nonSchoolStudyEndMinute: 840,
    },
    dayOverrides: { [date]: "rest" as const },
  };
  const commitment: Item<"block"> = {
    ...meal,
    id: "commitment",
    date,
    time: "10:00",
    minutes: 90,
    category: "personal",
  };
  const overlapping: Item<"block"> = {
    ...commitment,
    id: "overlapping",
    time: "10:30",
    minutes: 60,
  };
  const existingTask = { ...task, date, id: "existing-task" };
  const result = routineAvailability(
    [prefs, commitment, overlapping, existingTask],
    date,
    "2026-12-13",
  );
  expect(result).toMatchObject({
    dayType: "rest",
    window: { start: 600, end: 840 },
    potentialMinutes: 240,
    freeMinutes: 150,
    budgetSuggestion: 0,
  });
  expect(
    agendaForDay([commitment, overlapping, existingTask], date).map(
      (row) => row.item.id,
    ),
  ).toContain("existing-task");
  const custom = routineAvailability([prefs], date, "2026-12-13", "custom");
  expect(custom).toMatchObject({
    dayType: "custom",
    requiresConfirmation: true,
  });
  expect(custom).not.toHaveProperty("window");
});
it("protects fixed time, rounds late starts, preserves estimates and budgets", () => {
  const items = [day, task, meal, session, { ...task, id: "c" }];
  expect(remainingTaskMinutes(task, [session, session])).toBe(40);
  const result = run(items);
  expect(
    result.rows.map((r) => [r.task.startMinute, r.task.slotMinutes]),
  ).toEqual([
    [425, 25],
    [480, 5],
  ]);
  expect(result.rows[0].task.minutes).toBe(100);
  expect(task.startMinute).toBeUndefined();
  expect(run(items)).toEqual(result);
  expect(run(items, new Date("2026-12-11")).rows[0].task.startMinute).toBe(360);
  expect(() => run(items, new Date("2026-12-14"))).toThrow();
  expect(() => run([task])).toThrow();
  expect(run([{ ...day, focusBudgetMinutes: 0 }, task]).rows).toEqual([]);
});
it("keeps manual timed study and adds no recommendations at a zero budget", () => {
  const manual = { ...task, startMinute: 420, slotMinutes: 60 };
  const topic: Item<"topic"> = {
    kind: "topic",
    track: "al-2028",
    subject: session.subject,
    created: now.toISOString(),
    id: "suggested-topic",
    title: "Suggested topic",
    status: "Learning",
    mastery: "Untested",
    difficulty: "Medium",
    order: 0,
  };
  const subject: Item<"subject"> = {
    kind: "subject",
    track: "al-2028",
    created: now.toISOString(),
    title: "Maths",
    id: topic.subject,
  };
  const candidate = {
    topic,
    reason: "continue",
    reasons: ["continue"],
    purpose: "Learning",
    exam: undefined,
    examDays: Infinity,
    order: 0,
    tier: 1,
    learning: 1,
  } as const;
  const cases = [
    { day: { ...day, focusBudgetMinutes: 0 }, sessions: [] as Item[] },
    {
      day: { ...day, focusBudgetMinutes: 60 },
      sessions: [{ ...session, id: "budget-spent", seconds: 3600 }],
    },
  ];
  for (const scenario of cases) {
    const result = proposeReplan({
      date,
      now,
      items: [scenario.day, manual, subject, topic, ...scenario.sessions],
      ranked: [candidate],
    });
    expect(result.rows).toEqual([]);
    expect(result.unscheduled).toEqual([
      "Practice · No remaining budget; existing scheduled time kept",
    ]);
    expect(
      result.unscheduled.some((entry) => entry.includes(topic.title)),
    ).toBe(false);
  }
  expect(manual).toMatchObject({ startMinute: 420, slotMinutes: 60 });
});
it("clears a conflicting later manual slot when a positive preview budget runs out", () => {
  const available = { ...day, focusBudgetMinutes: 30 };
  const highPriority: Item<"task"> = {
    ...task,
    id: "higher-priority",
    title: "Higher priority",
    priority: "High",
    minutes: 30,
  };
  const timed: Item<"task"> = {
    ...task,
    id: "manual-timed",
    title: "Manual timed work",
    minutes: 60,
    startMinute: 420,
    slotMinutes: 60,
  };
  const items: Item[] = [available, highPriority, timed];
  const result = proposeReplan({ date, now, items });
  expect(result.rows.map(({ task: changed }) => [
    changed.id,
    changed.startMinute,
    changed.slotMinutes,
  ])).toEqual([
    [highPriority.id, 425, 30],
    [timed.id, undefined, undefined],
  ]);
  expect(() =>
    validatePlanChanges(
      items,
      result.rows.map(({ task: changed }) => changed),
      planBaselines(items, date, result.rows.map(({ task: changed }) => changed)),
      now,
    ),
  ).not.toThrow();
});
it("credits only linked sessions compatible with the task's recorded context", () => {
  const described = {
    ...task,
    subject: session.subject,
    topic: "planned-topic",
    purpose: "Practicing" as const,
    minutes: 120,
  };
  const matching: Item<"session"> = {
    ...session,
    id: "matching-session",
    task: described.id,
    planId: described.id,
    subject: session.subject,
    topic: described.topic,
    purpose: described.purpose,
    seconds: 2400,
  };
  const linkedButDifferent: Item<"session">[] = [
    { ...matching, id: "different-subject", subject: "other-subject" },
    { ...matching, id: "different-topic", topic: "other-topic" },
    { ...matching, id: "different-purpose", purpose: "Revising" },
    { ...matching, id: "missing-topic", topic: undefined },
    { ...matching, id: "missing-purpose", purpose: undefined },
    { ...matching, id: "different-track", track: "ai-olympiads" },
    { ...matching, id: "conflicting-links", planId: "other-task" },
  ];
  expect(remainingTaskMinutes(described, [matching, ...linkedButDifferent])).toBe(
    80,
  );

  const legacyTask = {
    ...task,
    minutes: 60,
    subject: undefined,
    topic: undefined,
    purpose: undefined,
  };
  const legacySession: Item<"session"> = {
    ...session,
    id: "legacy-session",
    task: legacyTask.id,
    planId: undefined,
    topic: undefined,
    purpose: undefined,
    seconds: 1200,
  };
  expect(remainingTaskMinutes(legacyTask, [legacySession])).toBe(40);
  expect(remainingTaskMinutes(described, [{ ...legacySession, id: "unknown-topic-context" }])).toBe(120);
});
it("requires exact cycle evidence for explicit revision tasks while preserving legacy links", () => {
  const review: Item<"task"> = {
    ...task, id: "review-cycle-4", minutes: 30, topic: "planned-topic",
    purpose: "Revising", revisionCycle: 4,
  };
  const linked: Item<"session"> = {
    ...session, id: "linked-legacy-review", task: review.id, planId: review.id,
    topic: review.topic, purpose: "Revising", seconds: 600,
  };
  const exact: Item<"session"> = {
    ...linked, id: "exact-review-cycle", revisionCycle: 4, seconds: 600,
  };
  const legacyReview: Item<"task"> = { ...review, id: "legacy-review", revisionCycle: undefined };
  const legacyLinked: Item<"session"> = {
    ...linked, id: "legacy-review-session", task: legacyReview.id, planId: legacyReview.id,
  };

  expect(remainingTaskMinutes(review, [linked])).toBe(30);
  expect(remainingTaskMinutes(review, [exact])).toBe(20);
  expect(remainingTaskMinutes(legacyReview, [legacyLinked])).toBe(20);
});
it("keeps linked work once and never moves completed, active or locked tasks", () => {
  const fixed = { ...meal, category: undefined, task: "a" };
  const items = [
    day,
    fixed,
    task,
    { ...task, id: "c", completed: now.toISOString() },
    { ...task, id: "d", locked: true, startMinute: 515, slotMinutes: 60 },
  ];
  expect(agendaForDay(items, date)).toHaveLength(3);
  expect(run(items).rows).toHaveLength(0);
  expect(
    proposeReplan({ date, now, items: [day, task], activeId: "a" }).rows,
  ).toHaveLength(0);
  expect(run([day, { ...task, minutes: undefined }]).unscheduled).toHaveLength(
    1,
  );
  expect(run([day, { ...task, purpose: "Revising" }]).rows).toHaveLength(0);
});
it("rejects stale previews and invalid slots, reads both backup versions", () => {
  const items = [day, task];
  const baseline = planBaselines(items, date);
  const changes = run(items).rows.map((r) => r.task);
  validatePlanChanges(items, changes, baseline, now);
  expect(() =>
    validatePlanChanges([...items, meal], changes, baseline, now),
  ).toThrow();
  expect(() =>
    validatePlanChanges(
      items,
      changes,
      baseline,
      new Date("2026-12-13T04:00Z"),
    ),
  ).toThrow();
  for (const bad of [
    { ...task, locked: true },
    { ...task, startMinute: 10 },
    { ...day, id: "x" },
    { ...meal, subject: "math" },
  ])
    expect(itemSchema.safeParse(bad).success).toBe(false);
  for (const version of [1, 2])
    expect(
      prepareImport({ version, records: [day, meal, ...changes] }, []).fresh,
    ).toHaveLength(3);
});
it("deduplicates reviews, respects recorded review time and preserves urgent ordering", () => {
  const topic: Item<"topic"> = {
    kind: "topic",
    track: "al-2028",
    subject: session.subject,
    created: now.toISOString(),
    id: "review",
    title: "Practice",
    status: "Practicing",
    learning: "Practicing",
    difficulty: "Easy",
    mastery: "Developing",
    order: 0,
    schedule: {
      due: date,
      enrolled: "2026-12-11",
      stage: 0,
      lastEventId: "initial",
    },
  };
  const subject: Item<"subject"> = {
    kind: "subject",
    track: "al-2028",
    created: now.toISOString(),
    title: "Maths",
    id: topic.subject,
  };
  const due = {
    topic,
    reason: "review-due",
    purpose: "Revising",
    exam: undefined,
    examDays: Infinity,
    order: 0,
    learning: 2,
    tier: 4,
  } as const;
  const candidate = { ...due, reasons: [due.reason] };
  const ranked = [candidate, candidate];
  const items = [day, subject, topic];
  expect(proposeReplan({ now, date, items, ranked }).rows).toHaveLength(1);
  expect(
    proposeReplan({
      now,
      date,
      items: [...items, { ...session, purpose: "Revising" }],
      ranked,
    }).rows,
  ).toHaveLength(0);
  expect(
    proposeReplan({
      now,
      date,
      items: [
        ...items,
        { ...task, topic: topic.id, minutes: 10, purpose: "Revising" },
      ],
      ranked,
    }).rows,
  ).toHaveLength(1);
  const urgent = {
    ...candidate,
    tier: 0,
    purpose: "Learning" as const,
    examDays: 1,
    topic: { ...topic, id: "urgent", schedule: undefined },
  };
  expect(
    proposeReplan({
      now,
      date,
      items: [...items, urgent.topic],
      ranked: [candidate, urgent],
    }).rows[0].task.topic,
  ).toBe("urgent");
});
