import { describe, expect, it } from "vitest";
import { buildBacklog } from "../src/backlog";
import { defaultSubjects, type Item } from "../src/domain";

const created = "2026-01-01T00:00:00.000Z";
const today = "2026-12-15";
const [physics, chemistry] = defaultSubjects();
const topic = (id: string, subject = physics.id, patch: Partial<Item<"topic">> = {}): Item<"topic"> => ({
  kind: "topic", id, created, track: "al-2028", subject, title: id,
  status: "Not started", mastery: "Untested", difficulty: "Medium", order: 0, ...patch,
});
const lesson = (id: string, topicIds: string[], patch: Partial<Item<"lesson">> = {}): Item<"lesson"> => ({
  kind: "lesson", id, created, track: "al-2028", subject: physics.id,
  date: "2026-12-10", source: "school", topicIds, attendance: "missed",
  caughtUpTopicIds: [], ...patch,
});
const base: Item[] = [...defaultSubjects()];

describe("derived academic backlog", () => {
  it("returns an empty deterministic result without mutating the workspace", () => {
    const records = [...base];
    expect(buildBacklog(records, today)).toEqual([]);
    expect(records).toEqual(base);
  });
  it("groups unresolved missed lesson topics and keeps confident attendance unresolved", () => {
    const records: Item[] = [...base, topic("a", physics.id, { learning: "Confident" }), topic("b"), lesson("missed", ["a", "b"])];
    const backlog = buildBacklog(records, today);
    const recovery = backlog.filter((item) => item.reason === "missed-lesson");
    expect(recovery).toHaveLength(1);
    expect(recovery[0]).toMatchObject({ topicIds: ["a", "b"], sourceRefs: ["missed"], activityType: "self-study", priorityTier: 1 });
  });
  it("resolves caught-up and later-attended topics, honors disabled tuition and ignores archived topics", () => {
    const records: Item[] = [
      ...base,
      topic("caught"), topic("later"), topic("disabled"), topic("archived", physics.id, { archived: true }),
      lesson("catchup", ["caught"], { caughtUpTopicIds: ["caught"] }),
      lesson("old", ["later"], { date: "2026-12-01" }),
      lesson("attended", ["later"], { attendance: "attended", date: "2026-12-03" }),
      lesson("tuition", ["disabled"], { source: "tuition" }),
      lesson("archived-missed", ["archived"]),
      { kind: "preferences", id: "al-preferences", created, track: "al-2028", dailyTargetMinutes: 0, reviewBudgetMinutes: 60, reviewEstimateMinutes: 10, tuitionEnabled: { [physics.id]: false }, intervals: [1, 3, 7, 14, 30, 60, 90] },
    ];
    expect(buildBacklog(records, today).filter((item) => item.reason === "missed-lesson")).toEqual([]);
  });
  it("ranks overdue and due-today revisions with existing estimates", () => {
    const records: Item[] = [
      ...base,
      topic("overdue", physics.id, { schedule: { stage: 0, due: "2026-12-14", enrolled: "2026-12-01", lastEventId: "event1" }, reviewMinutes: 12 }),
      topic("due", physics.id, { schedule: { stage: 0, due: today, enrolled: "2026-12-01", lastEventId: "event2" } }),
    ];
    expect(buildBacklog(records, today).filter((item) => item.reason === "revision-due")).toMatchObject([
      { topicIds: ["overdue"], priorityTier: 2, estimatedMinutes: 12 },
      { topicIds: ["due"], priorityTier: 4, estimatedMinutes: 10 },
    ]);
  });
  it("uses recorded exam scope and distinguishes confirmed, tentative and unknown", () => {
    const records: Item[] = [
      ...base,
      topic("confirmed"), topic("tentative"), topic("unknown"),
      { kind: "exam", id: "confirmed-exam", created, track: "al-2028", subject: physics.id, title: "Final", date: "2026-12-20", scopeStatus: "confirmed", topicIds: ["confirmed"] },
      { kind: "exam", id: "tentative-exam", created, track: "al-2028", subject: physics.id, title: "Mock", date: "2026-12-20", scopeStatus: "tentative", topicIds: ["tentative"] },
      { kind: "exam", id: "unknown-exam", created, track: "al-2028", subject: physics.id, title: "Later", date: "2026-12-20", scopeStatus: "unknown", topicIds: [] },
    ];
    const examItems = buildBacklog(records, today).filter((item) => item.reason === "exam-readiness");
    expect(examItems.find((item) => item.topicIds[0] === "confirmed")?.priorityTier).toBe(0);
    expect(examItems.find((item) => item.topicIds[0] === "tentative")?.priorityTier).toBe(2);
    expect(examItems.some((item) => item.topicIds.includes("unknown"))).toBe(false);
  });
  it("prefers a confirmed exam scope over a nearer tentative scope for Backlog", () => {
    const scoped = topic("scope-topic");
    const records: Item[] = [
      ...base, scoped,
      { kind: "exam", id: "tentative-sooner", created, track: "al-2028", subject: physics.id, title: "Soon tentative", date: "2026-12-16", scopeStatus: "tentative", topicIds: [scoped.id] },
      { kind: "exam", id: "confirmed-later", created, track: "al-2028", subject: physics.id, title: "Confirmed", date: "2026-12-24", scopeStatus: "confirmed", topicIds: [scoped.id] },
    ];
    const item = buildBacklog(records, today).find((entry) => entry.reason === "exam-readiness");
    expect(item).toMatchObject({ title: "Confirmed: scope-topic", sourceRefs: ["confirmed-later", "scope-topic"], priorityTier: 1 });
  });
  it("shows evidenced classroom gaps and demonstrated weaknesses", () => {
    const records: Item[] = [
      ...base,
      topic("covered"), topic("weak", physics.id, { status: "Completed", mastery: "Developing", learning: "Practicing" }),
      lesson("attended", ["covered"], { attendance: "attended" }),
    ];
    expect(buildBacklog(records, today)).toMatchObject([
      { reason: "classroom-readiness", topicIds: ["covered"], priorityTier: 1 },
      { reason: "weak-topic", topicIds: ["weak"], priorityTier: 5 },
    ]);
  });
  it("excludes solved mistakes and completed tasks, retaining existing unscheduled tasks", () => {
    const unresolved: Item<"mistake"> = { kind: "mistake", id: "m1", created, track: "al-2028", subject: physics.id, title: "Sign error", category: "Careless" };
    const resolved = { ...unresolved, id: "m2", title: "Resolved" };
    const records: Item[] = [
      ...base, topic("practice", physics.id, { status: "Completed", mastery: "Strong", learning: "Confident" }),
      unresolved, resolved,
      { kind: "retest", id: "r1", created, track: "al-2028", mistake: "m2", date: today, outcome: "Solved independently" },
      { kind: "task", id: "undated", created, track: "al-2028", title: "Existing", priority: "Normal" },
      { kind: "task", id: "done", created, track: "al-2028", title: "Done", priority: "Normal", completed: created },
    ];
    const backlog = buildBacklog(records, today);
    expect(backlog.some((item) => item.sourceRefs.includes("m1"))).toBe(true);
    expect(backlog.some((item) => item.sourceRefs.includes("m2"))).toBe(false);
    expect(backlog.find((item) => item.reason === "unscheduled-study" && item.sourceRefs[0] === "undated")).toBeTruthy();
    expect(backlog.some((item) => item.sourceRefs.includes("done"))).toBe(false);
  });
  it("matches only exact existing open plans and keeps stable order and IDs", () => {
    const records: Item[] = [
      ...base, topic("a", physics.id, { status: "Completed", mastery: "Developing", learning: "Practicing" }),
      { kind: "task", id: "planned", created, track: "al-2028", title: "Practice a", priority: "Normal", subject: physics.id, topic: "a", activityType: "question-practice" },
      { kind: "task", id: "generic", created, track: "al-2028", title: "General", priority: "Normal", subject: physics.id },
      { kind: "mistake", id: "m", created, track: "al-2028", subject: physics.id, topic: "a", title: "Error", category: "Conceptual" },
    ];
    const first = buildBacklog(records, today);
    const second = buildBacklog(records, today);
    expect(first.map((item) => item.id)).toEqual(second.map((item) => item.id));
    expect(first.map((item) => item.id)).toEqual([...first].sort((a, b) => a.priorityTier - b.priorityTier || (a.dueDate ?? "~").localeCompare(b.dueDate ?? "~") || a.id.localeCompare(b.id)).map((item) => item.id));
    expect(first.find((item) => item.reason === "weak-topic")?.matchingOpenTaskIds).toEqual(["planned"]);
    expect(first.find((item) => item.reason === "mistake-practice")?.matchingOpenTaskIds).toEqual([]);
  });
  it("marks a precisely matching topic as partly planned without hiding missed lesson work", () => {
    const title = "Catch up: school lesson · 2026-12-10";
    const records: Item[] = [
      ...base, topic("a"), topic("b"), lesson("lesson", ["a", "b"]),
      { kind: "task", id: "planned-b", created, track: "al-2028", title, priority: "Normal", subject: physics.id, topic: "b", activityType: "self-study" },
      { kind: "task", id: "generic-a", created, track: "al-2028", title: "General study", priority: "Normal", subject: physics.id, topic: "a", activityType: "self-study" },
    ];
    const recovery = buildBacklog(records, today).find((item) => item.reason === "missed-lesson");
    expect(recovery).toMatchObject({ topicIds: ["a", "b"], matchingOpenTaskIds: ["planned-b"] });
  });
  it("uses stable source IDs after task titles change and leaves same-day lesson legacy matches ambiguous", () => {
    const weak = topic("provenance", physics.id, { learning: "Practicing", status: "Completed", mastery: "Developing" });
    const task: Item<"task"> = { kind: "task", id: "renamed", created, track: "al-2028", title: "My renamed practice", priority: "Normal", subject: physics.id, topic: weak.id, activityType: "question-practice", backlogSource: { kind: "weakness", sourceId: weak.id, topicId: weak.id } };
    const lessonRecords: Item[] = [
      ...base, topic("missed-topic"), lesson("missed-one", ["missed-topic"]), lesson("missed-two", ["missed-topic"]),
      { kind: "task", id: "ambiguous-legacy", created, track: "al-2028", title: `Catch up: school lesson · 2026-12-10`, priority: "Normal", subject: physics.id, topic: "missed-topic", activityType: "self-study" },
      weak, task,
    ];
    const backlog = buildBacklog(lessonRecords, today);
    expect(backlog.filter((item) => item.reason === "missed-lesson")).toHaveLength(2);
    expect(backlog.filter((item) => item.reason === "missed-lesson").every((item) => item.matchingOpenTaskIds.length === 0)).toBe(true);
    expect(backlog.find((item) => item.reason === "weak-topic")?.matchingOpenTaskIds).toEqual(["renamed"]);
  });
  it("substitutes configured unfinished recordings and keeps playback separate from catch-up", () => {
    const missed = lesson("recorded-missed", ["recording-topic"]);
    const recording: Item<"recording"> = { kind: "recording", id: "recording-config", created, track: "al-2028", lessonId: missed.id, subject: physics.id, title: "Missed class recording", durationSeconds: 3600, playbackRate: 2, extraLearningMinutes: 15, watchedSeconds: 1800 };
    const records: Item[] = [...base, topic("recording-topic"), missed, recording];
    expect(buildBacklog(records, today)).toMatchObject([{ reason: "missed-lesson", activityType: "watch-recording", recordingId: recording.id, estimatedMinutes: 30 }]);
    const completedPlayback = { ...recording, watchedSeconds: recording.durationSeconds };
    const suggestion = buildBacklog([...base, topic("recording-topic"), missed, completedPlayback], today)[0];
    expect(suggestion).toMatchObject({ reason: "missed-lesson", activityType: "self-study", estimatedMinutes: 15 });
    expect(suggestion).not.toHaveProperty("completed");
  });
  it("supports multiple subjects without crossing topic references", () => {
    const records: Item[] = [...base, topic("phys", physics.id), topic("chem", chemistry.id)];
    expect(buildBacklog(records, today).every((item) => item.subject === physics.id || item.subject === chemistry.id)).toBe(true);
  });
});
