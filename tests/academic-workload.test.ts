import { describe, expect, it } from "vitest";
import { academicWorkload } from "../src/academic-workload";
import { defaultPreferences, TopicIndex } from "../src/al";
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
});
