import { describe, expect, it } from "vitest";
import { defaultSubjects, type Item } from "../src/domain";
import { pendingAcademicWork } from "../src/academic-workload";
import {
  directMissedLessonRows,
  directRecoveryConflicts,
  directRecoveryProjection,
  examUrgencyLabel,
} from "../src/journey-direct-recovery";
import { readyForStudy } from "../src/academic-graph";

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
    const target = topic("topic-a", { learning: "Confident" });
    expect(readyForStudy(target)).toBe(true);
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

  it("routes duplicate canonical recovery placements to review instead of a generic start", () => {
    const target = topic("topic-a");
    const missed = lesson("lesson-a", [target.id]);
    const task: Item<"task"> = {
      ...base, kind: "task", id: "recovery-a", title: "Recovery", subject: subject.id,
      topic: target.id, purpose: "Learning", priority: "Normal",
      work: { kind: "recovery", id: missed.id },
    };
    const records = [subject, target, missed, task, { ...task, id: "recovery-b" }];
    const selected = [{ nodeId: "journey-a", topic: target }];
    expect(rowsFor(selected, records, [target.id])).toEqual([]);
    expect(directRecoveryConflicts(selected, records, new Set([target.id]), pendingAcademicWork(records, today)))
      .toMatchObject([{ lesson: missed, target: { nodeId: "journey-a" } }]);
  });

  it("preserves a valid direct lesson beside a conflicting lesson for the same node", () => {
    const target = topic("topic-a");
    const conflicting = lesson("lesson-conflict", [target.id]);
    const valid = lesson("lesson-valid", [target.id], { date: "2026-06-08" });
    const task: Item<"task"> = {
      ...base, kind: "task", id: "recovery-a", title: "Recovery", subject: subject.id,
      topic: target.id, purpose: "Learning", priority: "Normal",
      work: { kind: "recovery", id: conflicting.id },
    };
    const records = [subject, target, conflicting, valid, task, { ...task, id: "recovery-b" }];
    const selected = [{ nodeId: "journey-a", topic: target }];
    const workload = pendingAcademicWork(records, today);
    const projection = directRecoveryProjection(selected, records, new Set([target.id]), workload);
    expect(projection.rows
      .map((row) => row.lesson.id)).toEqual(["lesson-valid"]);
    expect(projection.conflicts
      .map((row) => row.lesson.id)).toEqual(["lesson-conflict"]);
  });

  it("refuses a direct recovery start when a duplicate appears in the current records", () => {
    const target = topic("topic-a");
    const missed = lesson("lesson-a", [target.id]);
    const task: Item<"task"> = {
      ...base, kind: "task", id: "recovery-a", title: "Recovery", subject: subject.id,
      topic: target.id, purpose: "Learning", priority: "Normal",
      work: { kind: "recovery", id: missed.id },
    };
    const selected = [{ nodeId: "journey-a", topic: target }];
    const records = [subject, target, missed, task];
    expect(directRecoveryProjection(selected, records, new Set([target.id]), pendingAcademicWork(records, today))
      .rows.map((row) => row.lesson.id)).toEqual(["lesson-a"]);
    const current = [...records, { ...task, id: "recovery-b" }];
    expect(directRecoveryProjection(selected, current, new Set([target.id]), pendingAcademicWork(current, today))
      .rows).toEqual([]);
  });

  it("labels confirmed and explicit tentative exam urgency, never unknown certainty", () => {
    const target = topic("topic-a");
    const exam = (id: string, dateStatus: Item<"exam">["dateStatus"], scopeStatus: Item<"exam">["scopeStatus"]) =>
      ({ ...base, kind: "exam" as const, id, title: id, track: "al-2028" as const,
        subject: subject.id, date: "2026-06-20", durationMinutes: 60, dateStatus,
        scopeStatus, topicIds: ["topic-a"] });
    expect(examUrgencyLabel(target, today, [exam("confirmed", "confirmed", "confirmed")]))
      .toBe("Important · confirmed exam");
    expect(examUrgencyLabel(target, today, [exam("tentative", "tentative", "confirmed")]))
      .toBe("Tentative · exam scope or date");
    expect(examUrgencyLabel(target, today, [exam("unknown-date", undefined, "confirmed")])).toBeUndefined();
    expect(examUrgencyLabel(target, today, [exam("unknown-scope", "confirmed", "unknown")])).toBeUndefined();
    expect(examUrgencyLabel(target, today, [
      { ...exam("other-subject", "confirmed", "confirmed"), subject: otherSubject.id },
    ])).toBeUndefined();
    expect(examUrgencyLabel(target, today, [
      { ...exam("archived", "confirmed", "confirmed"), archived: true },
    ])).toBeUndefined();
  });
});
