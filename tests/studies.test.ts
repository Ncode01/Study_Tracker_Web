import { expect, test } from "vitest";
import { TopicIndex } from "../src/al";
import { defaultSubjects, itemSchema, PAPERS } from "../src/domain";
import {
  chaptersFor,
  isQuick,
  progress,
  quickLesson,
  type Topic,
} from "../src/syllabus-view";
const subject = defaultSubjects()[0];
const leaf: Topic = {
  ...subject,
  kind: "topic",
  title: "A topic",
  id: "x".repeat(100),
  subject: subject.id,
  status: "Not started",
  mastery: "Untested",
  order: 0,
  difficulty: "Medium",
};
test("organises nested syllabus headings without inventing grades for flat topics", () => {
  const entries: Topic[] = [
    { ...leaf, id: "g", title: "Grade 13" },
    { ...leaf, id: "term", parent: "g", title: "Second term" },
    { ...leaf, id: "ch", parent: "term", title: "Waves" },
    { ...leaf, id: "section", parent: "ch", title: "Energy" },
    { ...leaf, parent: "section", learning: "Confident" },
    { ...leaf, id: "flat", minutes: 120 },
  ];
  const chapters = chaptersFor(subject, new TopicIndex(entries));
  expect(chapters).toHaveLength(2);
  const waves = chapters.find((c) => c.id === "ch")!;
  expect(waves).toMatchObject({
    grade: "Grade 13",
    term: "Term 2",
    title: "Waves",
  });
  expect(waves.leaves).toEqual([entries[4]]);
  expect(progress(waves.leaves).percent).toBe(100);
  const flat = chapters.find((c) => !c.grade)!;
  expect(progress(flat.leaves).count).toBe(0);
});
test("quick lesson keys are stable, source-specific and valid for long IDs", async () => {
  const lesson = await quickLesson(leaf, "school", "2026-11-21");
  expect(itemSchema.parse(lesson)).toMatchObject({
    attendance: "unknown",
    topicIds: [leaf.id],
  });
  expect(lesson.id).toBe((await quickLesson(leaf, "school", "2026-11-22")).id);
  expect(lesson.id).not.toBe(
    (await quickLesson(leaf, "tuition", lesson.date)).id,
  );
  expect(isQuick(lesson)).toBe(true);
  for (const other of [
    { ...lesson, attendance: "missed" as const },
    { ...lesson, quickCoverage: undefined },
    { ...lesson, topicIds: [leaf.id, "other"] },
    { ...lesson, notes: "Keep" },
  ])
    expect(isQuick(other)).toBeFalsy();
});
test("assessment term validation preserves historical records", () => {
  const base = {
    ...subject,
    kind: "assessment",
    subject: subject.id,
    score: 8,
    maximum: 10,
    date: "2026-10-08",
  };
  expect(itemSchema.safeParse(base).success).toBe(true);
  for (const paper of PAPERS) {
    expect(itemSchema.safeParse({ ...base, paper }).success).toBe(
      paper === PAPERS[0],
    );
    expect(
      itemSchema.safeParse({ ...base, paper, term: "Term 2" }).success,
    ).toBe(paper !== PAPERS[0]);
  }
});
