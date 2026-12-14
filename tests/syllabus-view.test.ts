import { it, expect } from "vitest";
import { TopicIndex } from "../src/al";
import type { Item } from "../src/domain";
import { projectTopics, visibleTopics } from "../src/syllabus-view";
it("projects repeated chapters, competencies and custom leaves without mutating the graph", () => {
  const node = (id: string, title: string, parent?: string, archived = false) =>
    ({ id, title, parent, subject: "s", archived, order: 0 }) as Item<"topic">;
  const data = [
    node("g", " Grade 12 "),
    node("a", "term 1", "g"),
    node("b", "Term 2", "g"),
    node("x", "Motion", "a"),
    node("y", "Motion", "b"),
    node("z", "Skills", "y"),
    node("1", "Velocity", "x"),
    node("2", "Velocity", "z"),
    node("c", "Grade 13 workshop"),
    node("3", "Extra", "c"),
    node("4", "Hidden", undefined, true),
  ];
  const before = structuredClone(data);
  const rows = projectTopics(new TopicIndex(data), "s");
  expect(visibleTopics(rows, "Grade 12", "Term 1").ids).toEqual(["1"]);
  expect([
    ...visibleTopics(rows, "", "Term 1", "motion").groups.keys(),
  ]).toEqual(["x", "y"]);
  expect(visibleTopics(rows, "", "Term 1", "skills velocity").ids).toEqual([
    "2",
  ]);
  expect(visibleTopics(rows, "Unassigned").ids).toEqual(["3"]);
  expect(rows).toHaveLength(3);
  expect(data).toEqual(before);
});
