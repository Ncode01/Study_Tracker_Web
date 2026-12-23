import { describe, expect, it } from "vitest";
import { defaultSubjects, type Item } from "../src/domain";
import { pendingAcademicWork } from "../src/academic-workload";
import { directMissedLessonRows } from "../src/journey-direct-recovery";

const subject = defaultSubjects()[0];
const otherSubject = defaultSubjects()[1];
const today = "2026-06-10";
const base = { track: "al-2028" as const, created: "2026-06-01T00:00:00.000Z" };
const topic = (id: string, overrides: Partial<Item<"topic">> = {}): Item<"topic"> => ({
  ...base, kind: "topic", id, title: id, subject: subject.id, order: 0,
  status: "Learning", mastery: "Untested", difficulty: "Medium",
  schedule: { stage: 0, due: today, enrolled: today, lastEventId: `review-${id}` },
  ...overrides,
});
const lesson = (id: string, topicIds: string[], overrides: Partial<Item<"lesson">> = {}): Item<"lesson"> => ({
  ...base, kind: "lesson", id, subject: subject.id, source: "school", date: "2026-06-09",
  attendance: "missed", topicIds, caughtUpTopicIds: [], ...overrides,
});
const rowsFor = (selected: { nodeId: string; topic: Item<"topic"> }[], records: Item[], leafIds: string[]) =>
  directMissedLessonRows(selected, records, new Set(leafIds), pendingAcademicWork(records, today));

describe("direct Journey missed-lesson recovery", () => {
  it("shows direct missed work for a ready selected topic without prerequisites", () => {
    const target = topic("topic-a");
    const missed = lesson("lesson-a", [target.id]);
    const rows = rowsFor([{ nodeId: "journey-a", topic: target }], [subject, target, missed], [target.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ lesson: missed, targets: [{ nodeId: "journey-a", topic: target }] });
    expect(rows[0]?.obligation).toMatchObject({ work: { kind: "recovery", id: missed.id } });
  });

  it("groups selected topics from one lesson into one stable lesson row", () => {
    const a = topic("topic-a");
    const b = topic("topic-b");
    const c = topic("already-caught-up");
    const missed = lesson("lesson-shared", [a.id, b.id, c.id], {
      caughtUpTopicIds: [c.id],
    });
    const records = [subject, a, b, c, missed];
    const rows = rowsFor([
      { nodeId: "journey-a", topic: a },
      { nodeId: "journey-b", topic: b },
    ], records, [a.id, b.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.lesson.id).toBe("lesson-shared");
    expect(rows[0]?.targets.map((target) => target.nodeId)).toEqual(["journey-a", "journey-b"]);
    expect(rows[0]?.obligation.id).toBe("lesson-shared");
  });

  it("omits resolved, dismissed, archived, untracked, and ambiguous target work", () => {
    const active = topic("active");
    const archived = topic("archived", { archived: true });
    const resolved = lesson("resolved", [active.id], { caughtUpTopicIds: [active.id] });
    const dismissed = lesson("dismissed", [active.id], {
      recoveryDismissedOn: today,
      recoveryDismissalReason: "Already covered",
    });
    const stillMissed = lesson("still-missed", [active.id]);
    const records = [subject, active, archived, resolved, dismissed];
    const untracked = topic("not-in-records");
    expect(rowsFor([
      { nodeId: "resolved-node", topic: active },
      { nodeId: "archived-node", topic: archived },
      { nodeId: "untracked-node", topic: untracked },
    ], records, [active.id, archived.id, untracked.id])).toEqual([]);
    expect(rowsFor([
      { nodeId: "a", topic: active },
      { nodeId: "duplicate-map", topic: active },
    ], [...records, stillMissed], [active.id])).toEqual([]);
    const duplicateTask: Item<"task"> = {
      ...base, kind: "task", id: "recovery-copy", title: "Recovery", subject: subject.id,
      topic: active.id, purpose: "Learning", priority: "Normal",
      work: { kind: "recovery", id: stillMissed.id },
    };
    const secondDuplicate = { ...duplicateTask, id: "recovery-copy-2" };
    expect(rowsFor([
      { nodeId: "active-node", topic: active },
    ], [...records, stillMissed, duplicateTask, secondDuplicate], [active.id])).toEqual([]);
  });

  it("keeps subject context exact and only returns selected remaining topics", () => {
    const inSubject = topic("in-subject");
    const other = topic("other-subject", { subject: otherSubject.id });
    const missed = lesson("mixed", [inSubject.id, other.id]);
    const rows = rowsFor([
      { nodeId: "a", topic: inSubject },
      { nodeId: "b", topic: other },
    ], [subject, otherSubject, inSubject, other, missed], [inSubject.id, other.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.targets.map((target) => target.topic.id)).toEqual([inSubject.id]);
  });
});
