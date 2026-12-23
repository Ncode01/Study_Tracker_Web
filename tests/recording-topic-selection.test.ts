import { describe, expect, it } from "vitest";
import { itemSchema, type Item } from "../src/domain";
import { replaceSubjectTopicIds } from "../src/recording-topic-selection";

const subjects = new Map([
  ["pure-one", "pure-mathematics"],
  ["pure-two", "pure-mathematics"],
  ["applied-one", "applied-mathematics"],
  ["physics-one", "physics"],
]);
const subjectForTopic = (id: string) => subjects.get(id);

describe("recording topic selection by subject", () => {
  it("replaces one Combined Mathematics subject subset and preserves the other", () => {
    const applied = replaceSubjectTopicIds(
      ["pure-one"], "applied-mathematics", ["applied-one"], subjectForTopic,
    );
    expect(applied).toEqual(["pure-one", "applied-one"]);
    expect(replaceSubjectTopicIds(
      applied, "pure-mathematics", ["pure-two"], subjectForTopic,
    )).toEqual(["applied-one", "pure-two"]);
  });

  it("clears only the selected subject and never duplicates retained IDs", () => {
    expect(replaceSubjectTopicIds(
      ["pure-one", "applied-one", "applied-one"],
      "pure-mathematics",
      [],
      subjectForTopic,
    )).toEqual(["applied-one"]);
  });

  it("preserves ordinary single-subject replacement behavior", () => {
    expect(replaceSubjectTopicIds(
      ["pure-one", "pure-two"], "pure-mathematics", ["pure-two"], subjectForTopic,
    )).toEqual(["pure-two"]);
    expect(replaceSubjectTopicIds(
      ["pure-one", "pure-two"], "pure-mathematics", [], subjectForTopic,
    )).toEqual([]);
  });

  it("rejects new mismatched topic IDs and preserves prior out-of-group IDs", () => {
    const current = ["pure-one", "physics-one"];
    expect(() => replaceSubjectTopicIds(
      current, "pure-mathematics", ["applied-one"], subjectForTopic,
    )).toThrow(/this subject only/);
    expect(current).toEqual(["pure-one", "physics-one"]);
    expect(replaceSubjectTopicIds(
      current, "pure-mathematics", [], subjectForTopic,
    )).toEqual(["physics-one"]);
  });

  it("keeps occurrence identity and outcome when applying a scope-only patch", () => {
    const occurrence: Item<"occurrence"> = {
      kind: "occurrence",
      id: "recording-2026-06-10",
      track: "al-2028",
      created: "2026-06-10T12:00:00.000Z",
      series: "recording",
      originalDate: "2026-06-10",
      outcome: "partial",
      outcomeOn: "2026-06-10",
      actualMinutes: 25,
      resource: "https://example.test/recording",
      topicIds: ["pure-one"],
    };
    const nextTopicIds = replaceSubjectTopicIds(
      occurrence.topicIds ?? [], "applied-mathematics", ["applied-one"], subjectForTopic,
    );
    const updated: Item<"occurrence"> = { ...occurrence, topicIds: nextTopicIds };
    expect(itemSchema.safeParse(updated).success).toBe(true);
    expect(updated).toMatchObject({
      id: occurrence.id,
      series: occurrence.series,
      originalDate: occurrence.originalDate,
      outcome: "partial",
      outcomeOn: occurrence.outcomeOn,
      actualMinutes: occurrence.actualMinutes,
      resource: occurrence.resource,
      topicIds: ["pure-one", "applied-one"],
    });
  });
});
