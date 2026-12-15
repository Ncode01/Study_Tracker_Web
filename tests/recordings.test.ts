import { describe, expect, it } from "vitest";
import { backupSchema, defaultSubjects, itemSchema, prepareImport, type Item } from "../src/domain";
import { estimatedStudyMinutes, playbackProgress, remainingStudyMinutes } from "../src/recordings";

const created = "2026-12-15T00:00:00.000Z";
const [math, physics] = defaultSubjects();
const topic: Item<"topic"> = { kind: "topic", id: "recording-topic", created, track: "al-2028", subject: physics.id, title: "Motion", order: 0, status: "Learning", mastery: "Developing", difficulty: "Medium" };
const lesson: Item<"lesson"> = { kind: "lesson", id: "recording-lesson", created, track: "al-2028", subject: physics.id, source: "tuition", date: "2026-12-14", topicIds: [topic.id], attendance: "missed", caughtUpTopicIds: [] };
const recording: Item<"recording"> = { kind: "recording", id: "recording-one", created, track: "al-2028", lessonId: lesson.id, subject: physics.id, title: "Missed Motion class", durationSeconds: 3600, playbackRate: 1.5, extraLearningMinutes: 20, watchedSeconds: 900 };

describe("recording contracts and estimates", () => {
  it("calculates full and remaining estimated minutes without treating extra study as playback", () => {
    expect(estimatedStudyMinutes(recording)).toBe(60);
    expect(remainingStudyMinutes(recording)).toBe(50);
    expect(playbackProgress(recording)).toBe(0.25);
    expect(remainingStudyMinutes({ ...recording, watchedSeconds: 3600 })).toBe(20);
    expect(playbackProgress({ ...recording, watchedSeconds: 3600 })).toBe(1);
    expect(remainingStudyMinutes({ ...recording, durationSeconds: 0, watchedSeconds: 0 })).toBe(0);
  });
  it("rejects unsafe links, progress, rates and duration", () => {
    for (const change of [{ url: "javascript:alert(1)" }, { watchedSeconds: 3601 }, { playbackRate: 1.1 }, { durationSeconds: 86401 }])
      expect(itemSchema.safeParse({ ...recording, ...change }).success).toBe(false);
    expect(itemSchema.safeParse({ ...recording, url: "https://video.example/watch" }).success).toBe(true);
    for (const playbackRate of [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2])
      expect(itemSchema.safeParse({ ...recording, playbackRate }).success).toBe(true);
  });
  it("checks lesson linkage and preserves recording configuration in backups", () => {
    const records: Item[] = [math, physics, topic, lesson, recording];
    expect(() => prepareImport(backupSchema.parse({ version: 2, records }), [])).not.toThrow();
    const mismatched = { ...recording, subject: math.id };
    expect(() => prepareImport({ version: 2, records: [...records.slice(0, -1), mismatched] }, [])).toThrow(/match an existing lesson/);
    expect(() => prepareImport({ version: 2, records: [...records, { ...recording, id: "recording-duplicate" }] }, [])).toThrow(/Only one recording/);
    expect(() => prepareImport({ version: 2, records: [...records.slice(0, -2), recording] }, [])).toThrow(/existing lesson/);
  });
});
