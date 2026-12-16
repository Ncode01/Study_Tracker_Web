import { describe, expect, it } from "vitest";
import { enrichConfirmedExamRecommendations } from "../src/academic-workload";
import {
  defaultPreferences,
  LessonIndex,
  recommendations,
  TopicIndex,
} from "../src/al";
import { defaultSubjects, type Item } from "../src/domain";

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
