import { describe, expect, it } from "vitest";
import { defaultSubjects, type Item } from "../src/domain";
import { draftJourneyTasks, journeyPlanSourceBaselines, journeyTaskId, shouldRevalidateJourneyFastPath, validateJourneyPlan } from "../src/journey-planning";

const today = "2026-06-10";
const subject = defaultSubjects()[0];
const base = { track: "al-2028", created: "2026-06-01T00:00:00.000Z" } as const;
const topic = (id: string): Item<"topic"> => ({
  ...base, kind: "topic", id, title: id, subject: subject.id, order: 0,
  status: "Learning", learning: "Learning", mastery: "Untested", difficulty: "Medium",
  schedule: { stage: 0, due: today, enrolled: today, lastEventId: "review-" + id },
});
const lesson = (id: string, topicIds: string[]): Item<"lesson"> => ({
  ...base, kind: "lesson", id, subject: subject.id, source: "school", date: "2026-06-09",
  attendance: "missed", topicIds, caughtUpTopicIds: [],
});
const recoveryTask = (id: string, workId: string, topicId?: string): Item<"task"> => ({
  ...base, kind: "task", id, title: "Recovery", subject: subject.id,
  ...(topicId ? { topic: topicId } : {}), purpose: "Learning", priority: "Normal",
  date: today, work: { kind: "recovery", id: workId },
});

describe("Journey plan validation", () => {
  it("does not revalidate exact-result retries that still carry the committed changes", () => {
    const task = recoveryTask("committed", "lesson-a");
    expect(shouldRevalidateJourneyFastPath([task])).toBe(false);
    expect(shouldRevalidateJourneyFastPath([])).toBe(true);
  });
  it("deduplicates recovery identity for concepts sharing a missed lesson", async () => {
    expect(await journeyTaskId({ kind: "recovery", lessonId: "lesson-a", date: today, selectedTopicIds: ["a", "b"] }))
      .toBe(await journeyTaskId({ kind: "recovery", lessonId: "lesson-a", date: "2026-06-12", selectedTopicIds: ["b"] }));
    expect(await journeyTaskId({ kind: "recovery", lessonId: "lesson-b", date: today, selectedTopicIds: ["a"] }))
      .not.toBe(await journeyTaskId({ kind: "recovery", lessonId: "lesson-a", date: today, selectedTopicIds: ["a"] }));
  });

  it("drafts one recovery task per lesson and leaves placed work untouched", async () => {
    const a = topic("a");
    const b = topic("b");
    const missed = lesson("lesson-a", [a.id, b.id]);
    const result = await draftJourneyTasks([
      { kind: "recovery", lessonId: missed.id, date: today, selectedTopicIds: [a.id] },
      { kind: "recovery", lessonId: missed.id, date: today, selectedTopicIds: [b.id] },
    ], [...defaultSubjects(), a, b, missed]);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0]).toMatchObject({ work: { kind: "recovery", id: missed.id }, topic: undefined });
    const placed = recoveryTask("placed", missed.id, a.id);
    const unchanged = await draftJourneyTasks([
      { kind: "recovery", lessonId: missed.id, date: "2026-06-14", selectedTopicIds: [a.id] },
    ], [...defaultSubjects(), a, missed, placed]);
    expect(unchanged.changes).toEqual([]);
    expect(unchanged.receipts).toEqual([{ kind: "recovery", id: "placed", status: "placed" }]);
    const conflicting = draftJourneyTasks([
      { kind: "recovery", lessonId: missed.id, date: today, selectedTopicIds: [a.id] },
      { kind: "recovery", lessonId: missed.id, date: "2026-06-12", selectedTopicIds: [b.id] },
    ], [...defaultSubjects(), a, b, missed]);
    await expect(conflicting).rejects.toThrow(/conflicting dates/i);
    const merged = await draftJourneyTasks([
      { kind: "recovery", lessonId: missed.id, date: today, selectedTopicIds: [a.id] },
      { kind: "recovery", lessonId: missed.id, date: today, selectedTopicIds: [b.id] },
    ], [...defaultSubjects(), a, b, missed]);
    expect(merged.changes).toHaveLength(1);
  });

  it("rejects stale revision cycles and resolved recovery before writing", () => {
    const leaf = { ...topic("topic-a"), revisionSeq: 2 };
    const revision: Item<"task"> = {
      ...base, kind: "task", id: "revision", title: leaf.title, topic: leaf.id, subject: subject.id,
      purpose: "Revising", revisionCycle: 1, priority: "Normal", date: today,
    };
    expect(() => validateJourneyPlan([revision], [], [...defaultSubjects(), leaf], {
      selectedTopicIds: [leaf.id], activeWork: [{ kind: "revision", topicId: leaf.id, revisionCycle: 1 }],
    }, today)).toThrow(/cycle changed/i);
    const missed = lesson("lesson-a", [leaf.id]);
    const resolved = { ...missed, caughtUpTopicIds: [leaf.id] };
    expect(() => validateJourneyPlan([recoveryTask("recover", missed.id)], [],
      [...defaultSubjects(), leaf, resolved], {
        selectedTopicIds: [leaf.id], activeWork: [{ kind: "recovery", lessonId: missed.id, selectedTopicIds: [leaf.id] }],
      }, today)).toThrow(/no longer has recovery/i);
  });

  it("keeps placed tasks unchanged and rejects generic duplicates", () => {
    const leaf = topic("topic-a");
    const placed: Item<"task"> = {
      ...base, kind: "task", id: "placed", title: leaf.title, topic: leaf.id, subject: subject.id,
      purpose: "Revising", revisionCycle: 0, priority: "Normal", date: today, startMinute: 600, slotMinutes: 30,
    };
    const changed = { ...placed, date: "2026-06-12" };
    expect(() => validateJourneyPlan([changed], [placed], [...defaultSubjects(), leaf, placed], {
      selectedTopicIds: [leaf.id], activeWork: [{ kind: "revision", topicId: leaf.id, revisionCycle: 0 }],
    }, today)).toThrow(/cannot be rescheduled/i);
    const generic = { ...placed, id: "generic", purpose: "Learning" as const, revisionCycle: undefined, startMinute: undefined, slotMinutes: undefined };
    const existingGeneric = { ...generic, id: "generic-existing" };
    expect(() => validateJourneyPlan([generic], [], [...defaultSubjects(), leaf, existingGeneric], {
      selectedTopicIds: [leaf.id], independentGeneric: true,
    }, today)).toThrow(/already has a learning task/i);
  });

  it("accepts a new topic and its explicit generic task together", () => {
    const leaf = { ...topic("topic-new"), schedule: undefined };
    const generic: Item<"task"> = {
      ...base, kind: "task", id: "generic-new", title: leaf.title, topic: leaf.id, subject: subject.id,
      purpose: "Learning", priority: "Normal", date: today,
    };
    expect(() => validateJourneyPlan([leaf, generic], [], defaultSubjects(), {
      selectedTopicIds: [leaf.id], independentGeneric: true,
    }, today)).not.toThrow();
  });

  it("gives new generic work a stable generation after prior completion", async () => {
    const leaf = topic("topic-repeat");
    const completed: Item<"task"> = {
      ...base, kind: "task", id: "journey-generic-old", title: leaf.title, topic: leaf.id,
      subject: subject.id, purpose: "Learning", priority: "Normal", completed: "2026-06-08T00:00:00.000Z",
    };
    const request = { kind: "generic", topicId: leaf.id, date: today, minutes: 25 } as const;
    const first = await draftJourneyTasks([request], [...defaultSubjects(), leaf, completed]);
    const again = await draftJourneyTasks([request], [...defaultSubjects(), leaf, completed]);
    expect(first.changes[0].id).toBe(again.changes[0].id);
    expect(first.changes[0].id).not.toBe(await journeyTaskId(request));
    expect(first.receipts).toEqual([{ kind: "generic", id: first.changes[0].id, status: "scheduled" }]);
  });

  it("keeps an unrelated practice task separate from generic learning", async () => {
    const leaf = topic("topic-modes");
    const practice: Item<"task"> = {
      ...base, kind: "task", id: "practice-existing", title: leaf.title, topic: leaf.id,
      subject: subject.id, purpose: "Practicing", priority: "Normal", minutes: 40,
    };
    const result = await draftJourneyTasks([
      { kind: "generic", topicId: leaf.id, date: today, minutes: 25 },
    ], [...defaultSubjects(), leaf, practice]);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0]).toMatchObject({ purpose: "Learning", date: today });
    expect(result.changes[0].id).not.toBe(practice.id);
    expect(result.receipts[0]).toMatchObject({ id: result.changes[0].id, status: "scheduled" });
    expect(result.separateExisting).toEqual([practice]);
    expect(() => validateJourneyPlan(result.changes, [], [...defaultSubjects(), leaf, practice], {
      selectedTopicIds: [leaf.id], independentPurposes: ["Learning"],
    }, today)).not.toThrow();
    const learning: Item<"task"> = {
      ...practice, id: "learning-existing", purpose: "Learning", date: undefined,
    };
    expect(() => validateJourneyPlan(result.changes, [], [...defaultSubjects(), leaf, practice, learning], {
      selectedTopicIds: [leaf.id], independentPurposes: ["Learning"],
    }, today)).toThrow(/already has a learning task/i);
    const practiceRequest = { kind: "generic", topicId: leaf.id, date: today, minutes: 25, purpose: "Practicing" as const };
    expect(await journeyTaskId(practiceRequest)).not.toBe(await journeyTaskId({ ...practiceRequest, purpose: "Learning" }));
    const undatedPractice = { ...practice, date: undefined };
    const assigned = await draftJourneyTasks([practiceRequest], [...defaultSubjects(), leaf, undatedPractice]);
    expect(assigned.changes).toMatchObject([{ id: practice.id, purpose: "Practicing", date: today }]);
  });

  it("keeps separately selected missed lessons as separate tasks", async () => {
    const a = topic("lesson-topic-a");
    const b = topic("lesson-topic-b");
    const first = lesson("missed-one", [a.id]);
    const second = lesson("missed-two", [b.id]);
    const result = await draftJourneyTasks([
      { kind: "recovery", lessonId: first.id, date: "2026-06-11", selectedTopicIds: [a.id] },
      { kind: "recovery", lessonId: second.id, date: "2026-06-11", selectedTopicIds: [b.id] },
    ], [...defaultSubjects(), a, b, first, second]);
    expect(result.changes).toHaveLength(2);
    expect(result.receipts.map((receipt) => receipt.status)).toEqual(["scheduled", "scheduled"]);
    expect(result.changes.map((task) => task.work?.kind === "recovery" ? task.work.id : undefined).sort())
      .toEqual([first.id, second.id].sort());
  });

  it("drafts multiple current revision cycles and rejects dates before review", async () => {
    const first = { ...topic("cycle-one"), revisionSeq: 1 };
    const second = { ...topic("cycle-two"), revisionSeq: 3 };
    const records = [...defaultSubjects(), first, second];
    const drafted = await draftJourneyTasks([
      { kind: "revision", topicId: first.id, revisionCycle: 1, date: "2026-06-11" },
      { kind: "revision", topicId: second.id, revisionCycle: 3, date: "2026-06-12" },
    ], records);
    expect(drafted.changes).toHaveLength(2);
    expect(drafted.changes.map(({ topic, revisionCycle }) => [topic, revisionCycle])).toEqual([
      [first.id, 1], [second.id, 3],
    ]);
    await expect(draftJourneyTasks([
      { kind: "revision", topicId: first.id, revisionCycle: 1, date: today },
    ], records)).rejects.toThrow(/after the last review or enrollment/i);
  });

  it("validates every selected recovery scope and freezes source records", () => {
    const a = topic("scope-a");
    const b = topic("scope-b");
    const missed = lesson("lesson-scope", [a.id, b.id]);
    const occurrence: Item<"occurrence"> = {
      ...base, kind: "occurrence", id: "occurrence-scope", series: "series-scope", originalDate: missed.date,
      outcome: "missed", outcomeOn: missed.date,
    };
    const linked = { ...missed, source: "tuition" as const, occurrence: occurrence.id, attendance: "unknown" as const };
    const existing = recoveryTask("existing-recovery", linked.id);
    const records = [...defaultSubjects(), a, b, linked, occurrence, existing];
    const intent = { selectedTopicIds: [a.id], activeWork: [{ kind: "recovery" as const, lessonId: linked.id, selectedTopicIds: [a.id] }] };
    const frozen = journeyPlanSourceBaselines(records, intent);
    expect(frozen.map(({ id }) => id).sort()).toEqual([linked.id, occurrence.id].sort());
    expect(() => validateJourneyPlan([], frozen, records, intent, today)).not.toThrow();
    const recovered = { ...linked, caughtUpTopicIds: [a.id] };
    expect(() => validateJourneyPlan([], frozen, [...defaultSubjects(), a, b, recovered, occurrence, existing], intent, today))
      .toThrow(/selected missed lesson changed/i);
  });

  it("preserves a valid historical recovery topic when assigning only a date", () => {
    const a = topic("old-topic");
    const b = topic("remaining-topic");
    const missed = lesson("lesson-history", [a.id, b.id]);
    const task = { ...recoveryTask("legacy-recovery", missed.id, a.id), date: undefined };
    const changed = { ...task, date: today };
    const records = [...defaultSubjects(), a, b, { ...missed, caughtUpTopicIds: [a.id] }, task];
    const intent = { selectedTopicIds: [b.id], activeWork: [{ kind: "recovery" as const, lessonId: missed.id, selectedTopicIds: [b.id] }] };
    const baselines = journeyPlanSourceBaselines(records, intent, [task]);
    expect(() => validateJourneyPlan([changed], baselines, records, intent, today)).not.toThrow();
    expect(changed.topic).toBe(a.id);
  });
});
