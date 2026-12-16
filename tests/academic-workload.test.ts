import { describe, expect, it } from "vitest";
import { academicWorkload } from "../src/academic-workload";
import {
  defaultPreferences,
  LessonIndex,
  recommendations,
  TopicIndex,
} from "../src/al";
import { defaultSubjects, type Item } from "../src/domain";

const subject = defaultSubjects()[0].id;
const topic: Item<"topic"> = {
  kind: "topic",
  id: "topic-1",
  order: 0,
  title: "Topic One",
  track: "al-2028",
  subject,
  created: "2026-01-01T00:00:00.000Z",
  status: "Not started",
  mastery: "Untested",
  difficulty: "Medium",
  learning: "Learning",
  schedule: {
    stage: 0,
    due: "2026-06-10",
    enrolled: "2026-06-01",
    lastEventId: "review-event",
  },
};
const exam = (
  id: string,
  date: string,
  scopeStatus: Item<"exam">["scopeStatus"],
): Item<"exam"> => ({
  kind: "exam",
  id,
  track: "al-2028",
  subject,
  created: "2026-01-01T00:00:00.000Z",
  title: id,
  date,
  scopeStatus,
  topicIds: [topic.id],
});

describe("academicWorkload", () => {
  it("keeps review separate, groups learning reasons, and surfaces confirmed exam authority", () => {
    const actions = academicWorkload({
      topics: new TopicIndex([topic]),
      lessons: [],
      preferences: defaultPreferences([]),
      exams: [
        exam("tentative", "2026-06-13", "tentative"),
        exam("confirmed", "2026-06-15", "confirmed"),
      ],
      today: "2026-06-10",
    });
    expect(actions.map(({ id }) => id).sort()).toEqual([
      "learning:topic-1",
      "review:topic-1",
    ]);
    expect(
      actions.find(({ category }) => category === "learning"),
    ).toMatchObject({
      sourceIds: ["topic-1", "confirmed"],
      exam: { id: "confirmed", certainty: "confirmed" },
    });
    expect(
      actions.filter(({ category }) => category === "learning"),
    ).toHaveLength(1);
  });

  it("preserves recommendation order and sorts due reviews by date then stable topic ID", () => {
    const later: Item<"topic"> = {
      ...topic,
      id: "topic-z",
      title: "Later topic",
      schedule: {
        stage: 0,
        due: "2026-06-12",
        enrolled: "2026-06-01",
        lastEventId: "review-z",
      },
    };
    const sameDate: Item<"topic"> = {
      ...topic,
      id: "topic-a",
      title: "Earlier stable ID",
      schedule: {
        stage: 0,
        due: "2026-06-10",
        enrolled: "2026-06-01",
        lastEventId: "review-a",
      },
    };
    const tree = new TopicIndex([later, topic, sameDate]);
    const lessons = new LessonIndex([]);
    const expected = recommendations(
      tree,
      lessons,
      defaultPreferences([]),
      [],
      "2026-06-13",
    ).map(({ topic: ranked }) => ranked.id);
    const actions = academicWorkload({
      topics: tree,
      lessons,
      preferences: defaultPreferences([]),
      exams: [],
      today: "2026-06-13",
    });
    expect(
      actions
        .filter(({ category }) => category === "learning")
        .map(({ topicId }) => topicId),
    ).toEqual(expected);
    expect(
      actions
        .filter(({ category }) => category === "review")
        .map(({ topicId }) => topicId),
    ).toEqual(["topic-1", "topic-a", "topic-z"]);
  });

  it("promotes the confirmed exam priority when an earlier tentative exam exists", () => {
    const other: Item<"topic"> = {
      ...topic,
      id: "topic-other",
      title: "Other topic",
      schedule: undefined,
    };
    const actions = academicWorkload({
      topics: new TopicIndex([topic, other]),
      lessons: [],
      preferences: defaultPreferences([]),
      exams: [
        exam("tentative-target", "2026-06-12", "tentative"),
        exam("confirmed-target", "2026-06-15", "confirmed"),
        {
          ...exam("tentative-other", "2026-06-11", "tentative"),
          topicIds: [other.id],
        },
      ],
      today: "2026-06-10",
    });
    expect(
      actions
        .filter(({ category }) => category === "learning")
        .map(({ topicId }) => topicId),
    ).toEqual(["topic-1", "topic-other"]);
    expect(actions[0]).toMatchObject({
      exam: { id: "confirmed-target", certainty: "confirmed" },
    });
  });
});
