import { describe, expect, it } from "vitest";
import { defaultSubjects, type Item } from "../src/domain";
import { deriveNextActions, dueRevisionBatch, examScopeSummary, isUpcomingExamAtTime } from "../src/next-actions";
import { TopicIndex } from "../src/al";
import { deriveRecordingRecovery } from "../src/recording-recovery";
import { deriveRevisionRescue } from "../src/revision-rescue";

const created = "2026-12-15T00:00:00.000Z";
const date = "2026-12-15";
const [math, physics] = defaultSubjects();
const topic = (id: string, subject = physics.id, patch: Partial<Item<"topic">> = {}): Item<"topic"> => ({ kind: "topic", id, created, track: "al-2028", subject, title: id, status: "Not started", mastery: "Untested", difficulty: "Medium", order: 0, ...patch });
const lesson = (id: string, topicIds: string[], patch: Partial<Item<"lesson">> = {}): Item<"lesson"> => ({ kind: "lesson", id, created, track: "al-2028", subject: physics.id, date: "2026-12-10", source: "school", topicIds, attendance: "missed", caughtUpTopicIds: [], ...patch });
const prefs: Item<"preferences"> = { kind: "preferences", id: "al-preferences", created, track: "al-2028", dailyTargetMinutes: 0, reviewBudgetMinutes: 20, reviewEstimateMinutes: 10, intervals: [1, 3, 7, 14, 30, 60, 90], tuitionEnabled: {} };
const context = { date, currentTime: new Date("2026-12-15T06:00:00.000Z") };

describe("academic next actions", () => {
  it("handles empty records and operational precedence", () => {
    expect(deriveNextActions([], context)).toEqual([]);
    expect(deriveNextActions([], { ...context, pendingCompletion: true })[0]?.type).toBe("complete-session");
    expect(deriveNextActions([], { ...context, pendingCompletion: true, activeExecution: { active: true, sessionId: "s1" } })[0]?.type).toBe("resume-session");
  });
  it("respects due scheduled work before backlog and resumes its existing task", () => {
    const task: Item<"task"> = { kind: "task", id: "planned", created, track: "al-2028", title: "Planned mechanics", subject: physics.id, topic: "motion", topicIds: ["motion"], date, startMinute: 300, minutes: 30, priority: "High" };
    const selected = deriveNextActions([task], { ...context, currentMinute: 320, scheduling: { date, availability: { date, available: [], fixedIntervals: [] }, fixedIntervals: [], scheduledActivities: [{ task, startMinute: 300, endMinute: 330, fixed: false }], flexibleProjections: [], freeIntervals: [], remainingWorkload: { totalMinutes: 0, bySubject: {} }, unallocatedActivities: [], warnings: [], explanations: [] } });
    expect(selected[0]).toMatchObject({ type: "scheduled-work", existingTaskId: "planned", title: "Planned mechanics" });
  });
  it("uses canonical classroom and confirmed exam evidence deterministically", () => {
    const records: Item[] = [...defaultSubjects(), topic("scope", physics.id), { kind: "exam", id: "exam", created, track: "al-2028", subject: physics.id, title: "Final", date: "2026-12-20", scopeStatus: "confirmed", topicIds: ["scope"] }];
    expect(deriveNextActions(records, context)[0]).toMatchObject({ type: "exam-scope", topicIds: ["scope"], sourceRecordIds: ["exam", "scope"] });
    expect(deriveNextActions(records, context).map((action) => action.id)).toEqual(deriveNextActions(records, context).map((action) => action.id));
  });
  it("expands and deduplicates parent exam scope using syllabus leaves", () => {
    const parent: Item<"topic"> = { ...topic("chapter"), title: "Chapter", parent: undefined };
    const child = { ...topic("leaf"), parent: parent.id, learning: "Practicing" as const };
    const exam: Item<"exam"> = { kind: "exam", id: "group-exam", created, track: "al-2028", subject: physics.id, title: "Grouped scope", date, scopeStatus: "confirmed", topicIds: [parent.id, child.id] };
    expect(examScopeSummary(exam, new TopicIndex([parent, child]), [], date)).toMatchObject({ topicIds: ["leaf"], counts: { Practicing: 1 }, due: 0 });
  });
  it("handles same-day exam time boundaries in Colombo minutes", () => {
    const exam: Item<"exam"> = { kind: "exam", id: "today-exam", created, track: "al-2028", subject: physics.id, title: "This morning", date, time: "09:00", scopeStatus: "unknown", topicIds: [] };
    expect(isUpcomingExamAtTime(exam, date, 8 * 60 + 59)).toBe(true);
    expect(isUpcomingExamAtTime(exam, date, 9 * 60 + 1)).toBe(false);
    expect(isUpcomingExamAtTime({ ...exam, time: undefined }, date, 23 * 60)).toBe(true);
  });
  it("keeps independent missed lessons and classifies recording recovery stages", () => {
    const l1 = lesson("missed1", ["a"]), l2 = lesson("missed2", ["b"], { date: "2026-12-11" });
    const recording: Item<"recording"> = { kind: "recording", id: "rec", created, track: "al-2028", lessonId: l1.id, subject: physics.id, title: "Motion class", durationSeconds: 100, playbackRate: 2, extraLearningMinutes: 15, watchedSeconds: 50 };
    const records: Item[] = [...defaultSubjects(), topic("a"), topic("b"), l1, l2, recording];
    expect(deriveRecordingRecovery(records, date).map((row) => row.stage)).toEqual(["in-progress", "no-recording"]);
    expect(deriveRecordingRecovery(records, date)[0]).toMatchObject({ playbackPositionSeconds: 50, playbackSpeed: 2, remainingStudyMinutes: 16 });
    expect(deriveNextActions(records, context).filter((action) => action.type === "recording" || action.type === "lesson-catchup")).toHaveLength(2);
    const resolved = [{ ...l1, caughtUpTopicIds: ["a"] }, l2, recording];
    expect(deriveRecordingRecovery([...defaultSubjects(), topic("a"), topic("b"), ...resolved], date).some((row) => row.lesson.id === l1.id)).toBe(false);
  });
  it("separates overdue and due today and selects a bounded multi-subject review batch", () => {
    const records: Item[] = [...defaultSubjects(),
      topic("old", physics.id, { schedule: { stage: 0, due: "2026-12-14", enrolled: "2026-12-01", lastEventId: "e1" }, reviewMinutes: 12 }),
      topic("today", math.id, { schedule: { stage: 0, due: date, enrolled: "2026-12-01", lastEventId: "e2" }, reviewMinutes: 8 }), prefs];
    const rescue = deriveRevisionRescue(records, date, prefs);
    expect(rescue.overdue.map((entry) => entry.id)).toEqual(["old"]);
    expect(rescue.dueToday.map((entry) => entry.id)).toEqual(["today"]);
    expect(rescue.suggested).toHaveLength(2);
    expect(rescue.estimatedMinutes).toBe(20);
    expect(dueRevisionBatch(records, date, 10).remaining).toHaveLength(1);
  });
});
