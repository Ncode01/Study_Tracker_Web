import { afterEach, describe, expect, it, vi } from "vitest";
import {
  attemptStats,
  colomboTime,
  combinedMath,
  dayKey,
  nextReview,
  percentage,
  secondsForDay,
  streak,
  syllabusProgress,
} from "../src/calculations";
import {
  backupSchema,
  defaultSubjects,
  personalRoutineSchema,
  validateHierarchy,
  type Item,
} from "../src/domain";
import { prepareImport } from "../src/backup";
import { createTimer, elapsed, recover } from "../src/timer";

const useTimer = createTimer("test", { requireOwnership: false });
import { validateSave } from "../src/store";
import { DEFAULT_PERSONAL_ROUTINE } from "../src/planning";

const created = "2026-01-01T00:00:00.000Z";
const track = "al-2028" as const;
const subject = defaultSubjects()[0].id;
const session: Item<"session"> = {
  kind: "session",
  id: "first",
  track,
  subject,
  created,
  started: colomboTime("2026-01-03", "23:59"),
  ended: colomboTime("2026-01-04", "00:01"),
  seconds: 120,
  paused: 0,
  mode: "Manual",
};
const topic: Item<"topic"> = {
  kind: "topic",
  id: "chapter",
  track,
  subject,
  created,
  title: "Chapter",
  status: "Completed",
  mastery: "Untested",
  difficulty: "Medium",
  order: 0,
};
describe("academic calculations", () => {
  it("splits midnight in Colombo and computes a two-day streak", () => {
    expect(dayKey(new Date("2026-01-03T18:30:00Z"))).toBe("2026-01-04");
    expect(secondsForDay([session], "2026-01-03")).toBe(60);
    expect(secondsForDay([session], "2026-01-04")).toBe(60);
    expect(streak([session], "2026-01-05")).toBe(2);
  });
  it("sums Pure and Applied without adding other subjects", () => {
    expect(
      combinedMath([
        session,
        { ...session, id: "applied", subject: defaultSubjects()[1].id, started: colomboTime("2026-01-04", "09:00"), ended: colomboTime("2026-01-04", "09:02") },
        { ...session, id: "physics", subject: defaultSubjects()[2].id, started: colomboTime("2026-01-04", "10:00"), ended: colomboTime("2026-01-04", "10:02") },
      ]),
    ).toBe(240);
  });
  it("counts leaves and rejects a circular hierarchy", () => {
    const child = {
      ...topic,
      id: "topic",
      parent: topic.id,
      status: "Learning" as const,
    };
    expect(syllabusProgress([topic, child])).toEqual({ complete: 0, total: 1 });
    expect(() =>
      validateHierarchy([
        ...defaultSubjects(),
        { ...topic, parent: child.id },
        child,
      ]),
    ).toThrow("Invalid syllabus");
  });
  it("validates marks and uses attempts rather than problem labels", () => {
    expect(percentage(38, 50)).toBe(76);
    const base = {
      kind: "attempt",
      track: "ai-olympiads",
      problem: "p",
      date: "2026-01-04",
      created,
      minutes: 10,
    } as const;
    expect(
      attemptStats([
        { ...base, id: "a", outcome: "Solved" },
        { ...base, id: "b", outcome: "Partial" },
      ]),
    ).toMatchObject({ attempted: 1, solved: 1, rate: 50 });
  });
  it("validates backups, skips duplicate IDs and preserves overlapping evidence", () => {
    expect(
      backupSchema.safeParse({
        version: 1,
        records: [{ ...session, seconds: -1 }],
      }).success,
    ).toBe(false);
    expect(
      prepareImport({ version: 1, records: [session, session] }, defaultSubjects()),
    ).toMatchObject({ fresh: [session], duplicates: 1, groups: [[session]] });
    expect(() => validateSave(session, [session])).not.toThrow();
    expect(() =>
      validateSave({ ...session, id: "another" }, [session]),
    ).not.toThrow();
    expect(secondsForDay([session, { ...session, id: "another" }], "2026-01-04")).toBe(60);
  });
  it("validates routine times and weekday overrides", () => {
    expect(personalRoutineSchema.safeParse(DEFAULT_PERSONAL_ROUTINE).success).toBe(true);
    expect(
      personalRoutineSchema.safeParse({
        ...DEFAULT_PERSONAL_ROUTINE,
        schoolWeekdays: [1, 1],
      }).success,
    ).toBe(false);
    expect(
      personalRoutineSchema.safeParse({
        ...DEFAULT_PERSONAL_ROUTINE,
        returnMinute: 970,
      }).success,
    ).toBe(false);
    expect(
      personalRoutineSchema.safeParse({
        ...DEFAULT_PERSONAL_ROUTINE,
        nonSchoolStudyStartMinute: 600,
      }).success,
    ).toBe(false);
  });
  it("schedules successful and failed reviews", () => {
    const first = nextReview(undefined, 4, "2026-01-04");
    expect(first).toMatchObject({
      repetitions: 1,
      interval: 1,
      due: "2026-01-05",
    });
    const previous = {
      ...first,
      kind: "review",
      id: "r",
      track,
      card: "c",
      created,
    } as const;
    expect(nextReview(previous, 4, "2026-01-05").interval).toBe(6);
    expect(nextReview(previous, 0, "2026-01-05").repetitions).toBe(0);
  });
});
describe("timer", () => {
  afterEach(() => {
    useTimer.getState().clear();
    vi.useRealTimers();
  });
  it("does not count paused time or duplicate a running timer", () => {
    vi.useFakeTimers({
      now: new Date(created),
      toFake: ["Date", "performance"],
    });
    const timer = useTimer.getState();
    timer.start("local");
    const id = useTimer.getState().active?.id;
    vi.advanceTimersByTime(2000);
    timer.pause();
    vi.advanceTimersByTime(5000);
    timer.resume();
    timer.start("local");
    vi.advanceTimersByTime(3000);
    const active = useTimer.getState().active!;
    expect(active.id).toBe(id);
    expect(elapsed(active, performance.now())).toBe(5000);
    expect(active.paused).toBe(5000);
  });
  it("counts elapsed time across reload only when accepted", () => {
    useTimer.getState().start("local");
    const active = useTimer.getState().active!;
    expect(recover(active, active.started + 12000, false).accumulated).toBe(0);
    expect(recover(active, active.started + 12000, true).accumulated).toBe(
      12000,
    );
    expect(recover(active, active.started - 12000, true).accumulated).toBe(0);
  });
  it("preserves a continuous active interval through a small wall-clock correction at checkpoint", () => {
    vi.useFakeTimers({ now: new Date(created), toFake: ["Date", "performance"] });
    const timer = useTimer.getState();
    timer.start("local");
    vi.advanceTimersByTime(2000);
    vi.setSystemTime(new Date(Date.now() - 500));
    timer.checkpoint();
    vi.advanceTimersByTime(3000);
    timer.freeze();
    expect(useTimer.getState().finish).toMatchObject({
      seconds: 5,
      studyIntervals: [{ start: created, end: new Date(Date.parse(created) + 5000).toISOString() }],
    });
  });
});
