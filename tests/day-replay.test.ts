import { describe, expect, it } from "vitest";
import { deriveDayReplay } from "../src/day-replay";
import { itemSchema, makeBase, type Item } from "../src/domain";

const base = () => ({ ...makeBase(), created: "2026-06-01T00:00:00.000Z" });
const session = (
  id: string,
  started: string,
  ended: string,
  seconds: number,
  extra: Record<string, unknown> = {},
) =>
  itemSchema.parse({
    ...base(),
    id,
    kind: "session",
    track: "al-2028",
    subject: "al-2028-subject-0",
    started,
    ended,
    seconds,
    paused: 0,
    mode: "Manual",
    activityType: "self-study",
    topicIds: ["topic-a", "topic-gone"],
    ...extra,
  });
const topic = itemSchema.parse({
  ...base(),
  kind: "topic",
  track: "al-2028",
  subject: "al-2028-subject-0",
  id: "topic-a",
  title: "Functions",
  status: "Learning",
  mastery: "Untested",
  difficulty: "Medium",
  order: 0,
});

describe("deriveDayReplay", () => {
  it("reports empty dates without synthetic evidence", () => {
    const replay = deriveDayReplay([], "2026-06-01");
    expect(replay.hasEvidence).toBe(false);
    expect(replay.measuredSeconds).toBe(0);
    expect(replay.sessions).toEqual([]);
    expect(() => deriveDayReplay([], "2026-02-31")).toThrow(
      "Choose a valid date.",
    );
  });

  it("deduplicates, allocates Colombo cross-midnight sessions and preserves multi-topic coverage", () => {
    const overnight = session(
      "overnight",
      "2026-06-01T18:00:00.000Z",
      "2026-06-01T19:00:00.000Z",
      3600,
    );
    const daytime = session(
      "daytime",
      "2026-06-01T04:30:00.000Z",
      "2026-06-01T05:30:00.000Z",
      1800,
      { subject: "al-2028-subject-2", topicIds: ["topic-a"] },
    );
    const otherTrack = itemSchema.parse({
      ...overnight,
      id: "other-track",
      track: "ai-olympiads",
      subject: "ai-subject",
      seconds: 3600,
      activityType: undefined,
      topicIds: undefined,
      purpose: undefined,
    });
    const replay = deriveDayReplay(
      [overnight, overnight, daytime, otherTrack, topic] as Item[],
      "2026-06-01",
    );
    expect(replay.sessions.map((x) => x.record.id)).toEqual([
      "daytime",
      "overnight",
    ]);
    expect(replay.measuredSeconds).toBe(3600);
    expect(replay.independentSeconds).toBe(3600);
    expect(replay.combinedMathematicsSeconds).toBe(1800);
    expect(replay.groups.Maths).toBe(1800);
    expect(replay.groups.Physics).toBe(1800);
    expect(replay.sessions[0].topicNames).toEqual(["Functions"]);
    expect(replay.sessions[1].topicNames).toEqual([
      "Functions",
      "Archived or unavailable topic",
    ]);
    expect(replay.sessions[1].seconds).toBe(1800);
  });

  it("uses scheduled slots once, keeps completed linked work and unknown durations unknown", () => {
    const task = itemSchema.parse({
      ...base(),
      kind: "task",
      track: "al-2028",
      subject: "al-2028-subject-0",
      title: "Review functions",
      date: "2026-06-01",
      priority: "Normal",
      completed: "2026-06-01T12:00:00.000Z",
    });
    const block = itemSchema.parse({
      ...base(),
      kind: "block",
      track: "al-2028",
      subject: "al-2028-subject-0",
      title: "Review slot",
      date: "2026-06-01",
      time: "09:00",
      minutes: 45,
      task: task.id,
    });
    const standalone = itemSchema.parse({
      ...base(),
      kind: "task",
      track: "al-2028",
      subject: "al-2028-subject-0",
      title: "Unestimated work",
      date: "2026-06-01",
      priority: "Normal",
    });
    const replay = deriveDayReplay(
      [task, block, standalone] as Item[],
      "2026-06-01",
    );
    expect(replay.plan).toHaveLength(2);
    expect(replay.plan.find((x) => x.item.id === task.id)).toMatchObject({
      estimatedMinutes: 45,
      completed: true,
    });
    expect(
      replay.plan.find((x) => x.item.id === standalone.id)?.estimatedMinutes,
    ).toBeUndefined();
  });

  it("keeps historical outcome dates bounded and excludes future retests", () => {
    const assessment = itemSchema.parse({
      ...base(),
      kind: "assessment",
      track: "al-2028",
      subject: "al-2028-subject-0",
      title: "Class test",
      date: "2026-06-01",
      score: 6,
      maximum: 10,
    });
    const mistake = itemSchema.parse({
      ...base(),
      kind: "mistake",
      track: "al-2028",
      subject: "al-2028-subject-0",
      title: "Sign error",
      assessment: assessment.id,
      date: "2026-06-01",
      category: "Careless",
    });
    const earlierRetest = itemSchema.parse({
      ...base(),
      kind: "retest",
      track: "al-2028",
      subject: "al-2028-subject-0",
      mistake: mistake.id,
      date: "2026-05-31",
      outcome: "Needs practice",
    });
    const laterRetest = itemSchema.parse({
      ...base(),
      kind: "retest",
      track: "al-2028",
      subject: "al-2028-subject-0",
      mistake: mistake.id,
      date: "2026-06-02",
      outcome: "Solved independently",
    });
    const replay = deriveDayReplay(
      [assessment, mistake, earlierRetest, laterRetest] as Item[],
      "2026-06-01",
    );
    expect(replay.assessments).toHaveLength(1);
    expect(replay.mistakes).toHaveLength(1);
    expect(replay.retests).toHaveLength(0);
    expect(replay.paperEvents.map((x) => x.kind)).toEqual([
      "assessment",
      "mistake",
    ]);
  });

  it("counts catch-up only when a linked catch-up task was completed on the selected Colombo date", () => {
    const lesson = itemSchema.parse({
      ...base(),
      kind: "lesson",
      id: "missed-lesson",
      track: "al-2028",
      subject: "al-2028-subject-0",
      source: "school",
      date: "2026-05-30",
      topicIds: ["topic-a"],
      attendance: "missed",
      caughtUpTopicIds: [],
    });
    const completed = itemSchema.parse({
      ...base(),
      kind: "task",
      id: "completed-catchup",
      track: "al-2028",
      subject: "al-2028-subject-0",
      title: "Catch up Functions",
      date: "2026-06-02",
      priority: "Normal",
      completed: "2026-06-01T18:40:00.000Z",
      backlogSource: {
        kind: "lesson-catchup",
        sourceId: lesson.id,
        topicId: "topic-a",
      },
    });
    const scheduled = itemSchema.parse({
      ...completed,
      id: "scheduled-catchup",
      completed: undefined,
    });
    expect(
      deriveDayReplay(
        [lesson, completed, scheduled] as Item[],
        "2026-06-02",
      ).catchUps.map((x) => x.id),
    ).toEqual([completed.id]);
  });
});
