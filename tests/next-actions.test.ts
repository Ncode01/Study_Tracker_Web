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
    const task: Item<"task"> = { kind: "task", id: "planned", created, track: "al-2028", title: "Planned paper corrections", subject: physics.id, topic: "motion", topicIds: ["motion"], date, startMinute: 60, minutes: 30, priority: "High", activityType: "paper-practice", paperPracticeId: "paper-one", paperStage: "correction" };
    const expired: Item<"task"> = { ...task, id: "expired", title: "Elapsed slot", startMinute: 30, activityType: "self-study", paperPracticeId: undefined, paperStage: undefined };
    const future: Item<"task"> = { ...task, id: "future", title: "Future slot", startMinute: 80 };
    const olympiad: Item<"task"> = { kind: "task", id: "olympiad", created, track: "ai-olympiads", title: "Olympiad slot", subject: "algorithms", date, startMinute: 70, minutes: 15, priority: "High" };
    const block: Item<"block"> = { kind: "block", id: "linked-block", created, track: "al-2028", title: "Paper block", subject: physics.id, date, time: "01:00", minutes: 30, task: task.id };
    const paper: Item<"paperPractice"> = { kind: "paperPractice", id: "paper-one", created, track: "al-2028", title: "Weekly paper", subject: physics.id };
    const scheduled = [
      { task: expired, startMinute: 30, endMinute: 60, fixed: true },
      { task, startMinute: 60, endMinute: 90, fixed: false },
      { task: future, startMinute: 80, endMinute: 110, fixed: false },
    ];
    const selected = deriveNextActions([...defaultSubjects(), task, expired, future, olympiad, block, paper], { ...context, currentMinute: 75, scheduling: { date, availability: { date, available: [], fixedIntervals: [] }, fixedIntervals: [], scheduledActivities: [...scheduled, { task: olympiad, startMinute: 70, endMinute: 85, fixed: false }], flexibleProjections: [], freeIntervals: [], remainingWorkload: { totalMinutes: 0, bySubject: {} }, unallocatedActivities: [], warnings: [], explanations: [] } });
    expect(selected[0]).toMatchObject({ type: "scheduled-work", existingTaskId: "planned", title: "Planned paper corrections", estimatedMinutes: 15, sourceRecordIds: ["planned", "linked-block"], launchContext: { track: "al-2028", taskId: "planned", blockId: "linked-block", paperPracticeId: "paper-one", paperStage: "correction" } });
    const flexible = deriveNextActions([...defaultSubjects(), task, block, paper], { ...context, currentMinute: 75, scheduling: { date, availability: { date, available: [], fixedIntervals: [] }, fixedIntervals: [], scheduledActivities: [], flexibleProjections: [{ task, startMinute: 70, endMinute: 85, projectedMinutes: 15 }], freeIntervals: [], remainingWorkload: { totalMinutes: 0, bySubject: {} }, unallocatedActivities: [], warnings: [], explanations: [] } });
    expect(flexible[0]?.existingTaskId).toBe("planned");
  });
  it("uses canonical classroom and confirmed exam evidence deterministically", () => {
    const records: Item[] = [...defaultSubjects(), topic("scope", physics.id), { kind: "exam", id: "exam", created, track: "al-2028", subject: physics.id, title: "Final", date: "2026-12-20", scopeStatus: "confirmed", topicIds: ["scope"] }];
    expect(deriveNextActions(records, context)[0]).toMatchObject({ type: "exam-scope", destination: "exam-scope", topicIds: ["scope"], sourceRecordIds: ["exam", "scope"] });
    expect(deriveNextActions(records, context).map((action) => action.id)).toEqual(deriveNextActions(records, context).map((action) => action.id));
  });
  it("preserves distinct review, missed-class, and exam actions that share a topic", () => {
    const reviewed = topic("overlap", physics.id, { learning: "Learning", schedule: { stage: 0, due: "2026-12-14", enrolled: "2026-12-01", lastEventId: "old-review" } });
    const missed = lesson("overlap-missed", [reviewed.id]);
    const exam: Item<"exam"> = { kind: "exam", id: "overlap-exam", created, track: "al-2028", subject: physics.id, title: "Confirmed exam", date: "2026-12-20", scopeStatus: "confirmed", topicIds: [reviewed.id] };
    const actions = deriveNextActions([...defaultSubjects(), reviewed, missed, exam], context);
    expect(actions.map((action) => action.type)).toEqual(["exam-scope", "recording-details", "revision"]);
    expect(actions.map((action) => action.topicIds)).toEqual([["overlap"], ["overlap"], ["overlap"]]);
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
  it("uses latest retest outcomes when summarizing unresolved exam practice", () => {
    const scoped = topic("mistake-scope");
    const exam: Item<"exam"> = { kind: "exam", id: "mistake-exam", created, track: "al-2028", subject: physics.id, title: "Exam", date: "2026-12-20", scopeStatus: "confirmed", topicIds: [scoped.id] };
    const mistake: Item<"mistake"> = { kind: "mistake", id: "m1", created, track: "al-2028", subject: physics.id, topic: scoped.id, title: "Sign error", category: "Careless" };
    const retest = (id: string, date: string, outcome: Item<"retest">["outcome"]): Item<"retest"> => ({ kind: "retest", id, created: `${date}T12:00:00.000Z`, track: "al-2028", subject: physics.id, mistake: mistake.id, date, outcome });
    const records: Item[] = [...defaultSubjects(), scoped, exam, mistake, retest("old", "2026-12-12", "Solved independently"), retest("latest", "2026-12-14", "Needs practice")];
    expect(examScopeSummary(exam, new TopicIndex([scoped]), records, date).unresolvedPractice).toBe(1);
    const latestSolved = [...records.filter((entry) => entry.kind !== "retest"), retest("latest-solved", "2026-12-15", "Solved independently")];
    expect(examScopeSummary(exam, new TopicIndex([scoped]), latestSolved, date).unresolvedPractice).toBe(0);
  });
  it("keeps independent missed lessons and classifies recording recovery stages", () => {
    const l1 = lesson("missed1", ["a"]), l2 = lesson("missed2", ["b"], { date: "2026-12-11" });
    const recording: Item<"recording"> = { kind: "recording", id: "rec", created, track: "al-2028", lessonId: l1.id, subject: physics.id, title: "Motion class", durationSeconds: 100, playbackRate: 2, extraLearningMinutes: 15, watchedSeconds: 50 };
    const records: Item[] = [...defaultSubjects(), topic("a"), topic("b"), l1, l2, recording];
    expect(deriveRecordingRecovery(records, date).map((row) => row.stage)).toEqual(["in-progress", "no-recording"]);
    expect(deriveRecordingRecovery(records, date)[0]).toMatchObject({ playbackPositionSeconds: 50, playbackSpeed: 2, remainingStudyMinutes: 16 });
    expect(deriveNextActions(records, context).filter((action) => action.type === "recording" || action.type === "recording-details" || action.type === "lesson-catchup")).toHaveLength(2);
    expect(deriveNextActions(records, context).find((action) => action.recordingId === recording.id)).toMatchObject({ type: "recording", destination: "focus", launchContext: { recordingId: recording.id } });
    const resolved = [{ ...l1, caughtUpTopicIds: ["a"] }, l2, recording];
    expect(deriveRecordingRecovery([...defaultSubjects(), topic("a"), topic("b"), ...resolved], date).some((row) => row.lesson.id === l1.id)).toBe(false);
    const completeRecording = { ...recording, watchedSeconds: recording.durationSeconds };
    expect(deriveNextActions([...defaultSubjects(), topic("a"), l1, completeRecording], context)[0]).toMatchObject({ type: "lesson-catchup", destination: "planner" });
  });
  it("routes paper stages with their paper identity intact and sends unconfigured recording recovery to setup", () => {
    const missed = lesson("setup-missed", ["setup-topic"]);
    const noRecording = deriveNextActions([...defaultSubjects(), topic("setup-topic"), missed], context)[0];
    expect(noRecording).toMatchObject({ type: "recording-details", destination: "planner" });
    const paper: Item<"paperPractice"> = { kind: "paperPractice", id: "paper-one", created, track: "al-2028", subject: physics.id, title: "Weekly paper", attemptedAt: created };
    expect(deriveNextActions([...defaultSubjects(), paper], context)[0]).toMatchObject({ type: "paper-marking", destination: "focus", launchContext: { paperPracticeId: "paper-one", paperStage: "marking", activityType: "paper-practice" } });
  });
  it("consolidates only the same open task, exact topic scope, and activity purpose", () => {
    const lessonRecord = lesson("a-obligation-lesson", ["same-obligation-topic"]);
    const otherOne = lesson("b-obligation-lesson", ["other-topic-one"]);
    const otherTwo = lesson("c-obligation-lesson", ["other-topic-two"]);
    const task: Item<"task"> = {
      kind: "task", id: "same-obligation-task", created, track: "al-2028", title: "Catch up: school lesson · 2026-12-10",
      subject: physics.id, topic: "same-obligation-topic", topicIds: ["same-obligation-topic"], priority: "Normal", activityType: "self-study",
      backlogSource: { kind: "lesson-catchup", sourceId: lessonRecord.id, topicId: "same-obligation-topic" },
    };
    const result = deriveNextActions([...defaultSubjects(), topic("same-obligation-topic"), topic("other-topic-one"), topic("other-topic-two"), lessonRecord, otherOne, otherTwo, task], context);
    expect(result).toHaveLength(3);
    expect(result[0]?.existingTaskId).toBe(task.id);
    expect(result[0]).toMatchObject({ existingTaskId: task.id, sourceRecordIds: [lessonRecord.id, task.id] });
    expect(result[0]?.explanation).toContain("existing study task");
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
