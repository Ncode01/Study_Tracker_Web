import { describe, expect, it } from "vitest";
import { defaultPreferences, LessonIndex, TopicIndex } from "../src/al";
import {
  curriculumWeights,
  selectCurriculum,
  weightVersion,
} from "../src/curriculum-weights";
import { defaultSubjects, itemSchema, type Item } from "../src/domain";
import { curriculumVersion, journeySubjects } from "../src/journey-catalog";
import { topicDraft } from "../src/journey-evidence";
import {
  coverageRows,
  indexNotebook,
  notebookHistory,
  periodsOf,
  scopeForTarget,
  summarizeCoverage,
} from "../src/notebook-analytics";
import {
  defaultAssumptions,
  forecastTarget,
  targetCapacity,
  targetWorkload,
} from "../src/notebook-targets";

const track = "al-2028" as const;
const today = "2026-12-24";
const timestamp = (date: string, hour = "09:00") => `${date}T${hour}:00.000Z`;
const physics = journeySubjects.find((row) => row.code === "physics")!.id;
const scope = selectCurriculum(physics, "t1");
const [first, second, third, fourth] = scope;
const topics = scope.slice(0, 4).map((row, i): Item<"topic"> => ({
  ...topicDraft(row.node, timestamp("2026-12-20")),
  learning: i === 1 || i === 3 ? "Practicing" : "Not started",
}));
const lesson = (
  id: string,
  date: string,
  source: "school" | "tuition",
  topicIds: string[],
  occurrence?: string,
): Item<"lesson"> => ({
  kind: "lesson",
  track,
  id,
  created: timestamp(date),
  date,
  source,
  topicIds,
  occurrence,
  subject: physics,
  attendance: source === "school" ? "missed" : "attended",
  caughtUpTopicIds: [],
});
const review = (
  id: string,
  date: string,
  outcome: Item<"topicReview">["outcome"],
): Item<"topicReview"> => ({
  kind: "topicReview",
  id,
  track,
  subject: physics,
  topic: topics[1].id,
  date,
  created: timestamp(date),
  outcome,
  sequence: 1,
  intervalDays: 1,
  after: { stage: 0, due: "2026-12-25", enrolled: "2026-12-20" },
});
function index(items: Item[] = [], personal = topics) {
  return indexNotebook(
    items,
    new TopicIndex(personal),
    new LessonIndex(items.filter((row) => row.kind === "lesson")),
    today,
  );
}
function target(
  overrides: Partial<Item<"academicTarget">> = {},
): Item<"academicTarget"> {
  return {
    kind: "academicTarget",
    id: "target-test-1",
    target: "test",
    track,
    created: timestamp(today),
    title: "Physics target",
    start: today,
    deadline: "2026-12-26",
    subjectScope: physics,
    curriculumScope: "t1",
    curriculumVersion,
    weightVersion,
    scope: [first, second, third].map((row) => ({
      key: row.key,
      subject: physics,
      periods: row.periods,
    })),
    coverage: 100,
    rounds: 1,
    baselinePeriods: 0,
    ...defaultAssumptions,
    overrides: true,
    archived: false,
    ...overrides,
  };
}

describe("Notebook Intelligence contracts", () => {
  it("conserves each published parent allocation on unique curriculum leaves", () => {
    const groups = new Map<string, { sum: number; original: number }>();
    for (const row of curriculumWeights) {
      expect(row.node.kind).toBe("concept");
      if (row.periods === null) continue;
      expect(row.periods).toBeGreaterThan(0);
      const group = groups.get(row.group) ?? {
        sum: 0,
        original: row.allocatedPeriods!,
      };
      group.sum += row.periods;
      groups.set(row.group, group);
    }
    expect(new Set(curriculumWeights.map((row) => row.key)).size).toBe(
      curriculumWeights.length,
    );
    for (const { sum, original } of groups.values())
      expect(sum).toBeCloseTo(original);
    expect(
      selectCurriculum(physics, "t1t2").reduce(
        (sum, row) => sum + periodsOf(row),
        0,
      ),
    ).toBeCloseTo(200);
    expect(
      selectCurriculum("maths", "t1t2").reduce(
        (sum, row) => sum + periodsOf(row),
        0,
      ),
    ).toBeCloseTo(198);
    expect(
      selectCurriculum(
        journeySubjects.find((row) => row.code === "chemistry")!.id,
        "t1t2",
      ).reduce((sum, row) => sum + periodsOf(row), 0),
    ).toBeCloseTo(244);
  });

  it("deduplicates overlapping sources and distinguishes recall, attendance and independent readiness", () => {
    const items = [
      lesson("school", "2026-12-21", "school", [topics[0].id, topics[1].id]),
      lesson("tuition", "2026-12-22", "tuition", [topics[0].id, topics[2].id]),
      lesson("tuition-again", "2026-12-23", "tuition", [topics[0].id]),
      review("forgot", "2026-12-21", "Forgot"),
      review("struggled", "2026-12-22", "Struggled"),
      review("confident", "2026-12-23", "Confident"),
    ];
    const rows = coverageRows(
      [first, second, third, fourth],
      index(items),
      "all",
    );
    const summary = summarizeCoverage(rows, defaultPreferences([]), today, 2);
    expect(summary.school).toBeCloseTo(periodsOf(first) + periodsOf(second));
    expect(summary.tuition).toBeCloseTo(periodsOf(first) + periodsOf(third));
    expect(summary.independent).toBeCloseTo(
      periodsOf(second) + periodsOf(fourth),
    );
    expect(summary.debt).toBeCloseTo(periodsOf(first) + periodsOf(third));
    expect(summary.revised).toEqual([periodsOf(second), 0, 0]);
    expect(summary.laterDebt).toBeCloseTo(periodsOf(second));
  });

  it("keeps pre-baseline history unknown and gives gross progress only once after a regression", () => {
    const baseline: Item<"learningBaseline"> = {
      kind: "learningBaseline",
      track,
      id: "learning-baseline",
      created: timestamp("2026-12-20"),
      ready: [second.key],
    };
    const event = (
      date: string,
      ready: boolean,
      sessionId?: string,
    ): Item<"learningEvidence"> => ({
      kind: "learningEvidence",
      track,
      id: `evidence-${date}`,
      created: timestamp(date),
      topicIdentity: topics[0].id,
      subject: physics,
      curriculumKey: first.key,
      source: sessionId ? "focus" : "studies",
      previous: ready ? "Learning" : "Practicing",
      resulting: ready ? "Practicing" : "Learning",
      sessionId,
    });
    const session: Item<"session"> = {
      kind: "session",
      track,
      id: "focus-one",
      created: timestamp("2026-12-21"),
      subject: physics,
      topic: topics[0].id,
      started: timestamp("2026-12-21", "08:00"),
      ended: timestamp("2026-12-21", "09:00"),
      seconds: 1800,
      paused: 1800,
      purpose: "Learning",
      mode: "Stopwatch",
    };
    const state = index(
      [
        baseline,
        event("2026-12-21", true, session.id),
        event("2026-12-22", false),
        event("2026-12-23", true),
        session,
        { ...session, id: "same-time", topicIds: [topics[0].id, topics[1].id] },
      ],
      topics.map((topic, i) =>
        i === 0 ? { ...topic, learning: "Practicing" } : topic,
      ),
    );
    const rows = coverageRows([first, second], state, "all");
    const history = notebookHistory(
      rows,
      state,
      "2026-12-19",
      today,
      physics,
      false,
    );
    expect(history[0].independent).toBeNull();
    expect(history[1].independent).toBeCloseTo(periodsOf(second));
    expect(history[1].newly).toBeNull();
    expect(history[2].hours + history[2].unmatchedHours).toBeCloseTo(0.5);
    expect(history[2].newly).toBeCloseTo(periodsOf(first));
    expect(history[2].ratio).toBeCloseTo(periodsOf(first) / 0.5);
    expect(history[3].net).toBeCloseTo(-periodsOf(first));
    expect(history[4].newly).toBe(0);
  });

  it("keeps saved weights stable and runs isolated, date-aware capacity scenarios", () => {
    const value = itemSchema.parse(
      target({
        scope: [{ key: first.key, subject: physics, periods: 5 }],
        rounds: 0,
      }),
    );
    if (value.kind !== "academicTarget") throw Error("Expected target.");
    expect(scopeForTarget(value)[0].periods).toBe(5);
    const inputs: Item[] = [
      ...defaultSubjects(),
      {
        kind: "plannerDay",
        id: "planner-day-" + today,
        track,
        created: timestamp(today),
        date: today,
        startMinute: 900,
        endMinute: 1320,
        focusBudgetMinutes: 120,
        blockMinutes: 30,
        breakMinutes: 5,
      },
      {
        kind: "block",
        id: "class-block",
        track,
        created: timestamp(today),
        title: "Tuition",
        date: today,
        time: "16:30",
        minutes: 90,
        category: "tuition",
      },
    ];
    const state = index(inputs);
    const work = targetWorkload(
      value,
      state,
      inputs,
      defaultPreferences(inputs),
    );
    const before = JSON.stringify(inputs);
    const capacity = targetCapacity(
      inputs,
      state,
      work,
      new Date(`${today}T15:00:00+05:30`),
      value.deadline,
    );
    expect(capacity[0].available).toBe(120);
    expect(capacity.filter((day) => !day.known)).toHaveLength(2);
    const zero = forecastTarget(value, work, capacity, today, 0);
    const extra = forecastTarget(value, work, capacity, today, 180);
    expect(zero.completion).toBeUndefined();
    expect(zero.scenario).toBeUndefined();
    expect(extra.scenario).toBe(today);
    expect(JSON.stringify(inputs)).toBe(before);
  });
});
