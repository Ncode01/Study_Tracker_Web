import { describe, expect, it } from "vitest";
import {
  activeLeaves,
  alItems,
  coverageForTopic,
  defaultPreferences,
  examMetrics,
  LessonIndex,
  TopicIndex,
  learningOf,
  movePlan,
  nextTopicSchedule,
  planReviewBudget,
  recommendations,
  reviewChange,
  scopeSelection,
} from "../src/al";
import { combinedMath, colomboTime, dayKey, secondsForDay, shiftDay, totalSeconds } from "../src/calculations";
import {
  defaultSubjects,
  itemsOf,
  topicRelationshipIssues,
  validateGraph,
  type Item,
} from "../src/domain";
import { prepareImport } from "../src/backup";
import { starterPreview } from "../src/curriculum";
import { createTimer, freezeSession } from "../src/timer";

const today = "2026-12-13";
const created = today + "T00:00:00.000Z";
const track = "al-2028" as const;
const subjects = defaultSubjects();
const subject = subjects[0].id;
const topic = (
  id: string,
  order: number,
  extras: Partial<Item<"topic">> = {},
): Item<"topic"> => ({
  kind: "topic",
  id,
  order,
  title: id,
  track,
  subject,
  created,
  status: "Not started",
  mastery: "Untested",
  difficulty: "Medium",
  ...extras,
});
const chapter = topic("chapter", 0);
const topics = [
  chapter,
  topic("A", 0, { parent: chapter.id, learning: "Confident" }),
  topic("B", 1, { parent: chapter.id }),
  topic("C", 2),
  topic("D", 3),
];
const [, a, b, c, d] = topics;
const lesson = (
  id: string,
  ids: string[],
  source: Item<"lesson">["source"],
  extras: Partial<Item<"lesson">> = {},
): Item<"lesson"> => ({
  kind: "lesson",
  id,
  track,
  subject,
  created,
  date: today,
  source,
  topicIds: ids,
  attendance: "attended",
  caughtUpTopicIds: [],
  ...extras,
});
const exam: Item<"exam"> = {
  kind: "exam",
  id: "term",
  track,
  subject,
  created,
  title: "Term Test",
  date: "2026-12-20",
  scopeStatus: "confirmed",
  topicIds: ["A", "B", "D"],
};
const prefs = defaultPreferences([]);
const school = lesson("school", ["A", "C"], "school", { attendance: "missed" });
const tuition = lesson("tuition", ["A", "B"], "tuition");

describe("A/L study map", () => {
  it("accepts only a valid future Colombo date within the review override window", () => {
    const enrolled = reviewChange(
      b,
      shiftDay(today, -2),
      "Learned",
      "enroll",
      prefs.intervals,
    );
    const scheduled = {
      ...b,
      schedule: enrolled.after,
      revisionSeq: enrolled.sequence,
    };
    const revise = (approvedDue?: string) =>
      reviewChange(
        scheduled,
        today,
        "Confident",
        "review",
        prefs.intervals,
        approvedDue,
      );
    expect(revise().after.due).toBe(shiftDay(today, 3));
    for (const days of [1, 365]) {
      const due = shiftDay(today, days);
      expect(revise(due)).toMatchObject({
        after: { due, stage: 1 },
        intervalDays: 3,
      });
    }
    for (const invalid of [today, shiftDay(today, 366), "2026-12-32"])
      expect(() => revise(invalid)).toThrow("next revision date");
  });

  it("moves unused topics and protects tracked identities across a subtree", () => {
    const records = [...subjects, ...topics, exam, school];
    const destination = subjects[1].id;
    const check = (...changes: Item[]) =>
      validateGraph(
        [...records.filter((record) => !changes.some((x) => x.id === record.id)), ...changes],
        changes,
        records,
      );
    expect(() => check(topic("unused", 0, { subject: destination }))).not.toThrow();
    const unused = topic("unused", 0);
    const moved = { ...unused, subject: destination };
    expect(() => validateGraph([...records, moved], [moved], [...records, unused])).not.toThrow();
    expect(() =>
      validateGraph([...records, moved], [moved], [...records, { ...unused, studyNote: "Existing study note" }]),
    ).toThrow("study history");
    expect(() => check({ ...a, parent: undefined, subject: destination })).toThrow("study history");
    expect(() => check({ ...chapter, subject: destination })).toThrow("Invalid syllabus");
    expect(() =>
      check(...[chapter, a, b].map((node) => ({ ...node, subject: destination }))),
    ).toThrow("study history");
    expect(() =>
      check({ ...a, parent: undefined, title: "Updated", order: 9, description: "Context" }),
    ).not.toThrow();
  });

  it("reports old cross-subject links and preserves their original attribution", () => {
    const moved = { ...a, parent: undefined, subject: subjects[1].id };
    const records = [...subjects, chapter, moved, b, c, d, school, exam];
    expect(topicRelationshipIssues(records)).toEqual([
      expect.objectContaining({ id: school.id, topic: a.id }),
      expect.objectContaining({ id: exam.id, topic: a.id }),
    ]);
    expect(coverageForTopic(moved, [school], prefs).school.observations).toEqual([]);
    expect(coverageForTopic(c, [school], prefs).school.observations).toEqual([school]);
    expect(examMetrics(exam, [moved, chapter, b, c, d], today).unavailable).toBe(1);
    const revised = { ...school, notes: "Original lesson" };
    expect(() => validateGraph(records.map((x) => x.id === revised.id ? revised : x), [revised], records)).not.toThrow();
    const newLesson = { ...school, id: "new-lesson" };
    expect(() => validateGraph([...records, newLesson], [newLesson], records)).toThrow("Choose a topic");
    expect(school.topicIds).toEqual([a.id, c.id]);
    expect(exam.topicIds).toContain(a.id);
  });

  it("seeds four subjects and round trips legacy tracks", () => {
    expect(subjects.map((subject) => subject.id)).toEqual(
      [0, 1, 2, 3].map((i) => "al-2028-subject-" + i),
    );
    const legacy = {
      ...subjects[0],
      id: "legacy",
      track: "ai-olympiads" as const,
    };
    const legacyAl = {
      ...subjects[0],
      id: "other-al",
      title: "Historical subject",
    };
    const records: Item<"session">[] = [...subjects.slice(0, 3), legacy].map(
      (entry, index) => ({
        kind: "session",
        id: "session-" + index,
        created,
        track: entry.track,
        subject: entry.id,
        started: today + "T0" + index + ":00:00Z",
        ended: today + "T0" + index + ":01:00Z",
        seconds: 60,
        paused: 0,
        mode: "Manual",
      }),
    );
    const result = prepareImport(
      {
        version: 1,
        records: [...subjects, legacy, legacy, legacyAl, ...records],
      },
      [],
    );
    expect(result.duplicates).toBe(1);
    expect(result.fresh).toContainEqual(legacy);
    expect(itemsOf(alItems(result.fresh), "subject")).toEqual(subjects);
    const activeSessions = itemsOf(alItems(result.fresh), "session");
    expect(totalSeconds(activeSessions)).toBe(180);
    expect(combinedMath(activeSessions)).toBe(120);
  });

  it("uses explicit leaf scope and keeps archived references visible", () => {
    expect(activeLeaves(topics).map((row) => row.id)).toEqual([
      "A",
      "B",
      "C",
      "D",
    ]);
    expect(scopeSelection({ subject, throughId: "B" }, topics)).toEqual([
      "A",
      "B",
    ]);
    expect(
      scopeSelection({ subject, selectedIds: ["chapter", "D"] }, topics),
    ).toEqual(exam.topicIds);
    expect(examMetrics(exam, [...topics, topic("E", 4)], today)).toMatchObject({
      active: 3,
      confidence: 1 / 3,
    });
    expect(
      examMetrics(
        exam,
        [...topics.slice(0, -1), { ...d, archived: true }],
        today,
      ).unavailable,
    ).toBe(1);
    expect(
      examMetrics(
        { ...exam, scopeStatus: "unknown", topicIds: [] },
        topics,
        today,
      ).confidence,
    ).toBeUndefined();
    const records = [...subjects, ...topics, exam];
    const child = topic("child", 0, { parent: a.id });
    expect(() => validateGraph([...records, child], [child], records)).toThrow(
      "study history",
    );
  });

  it("preserves missed history through attendance and explicit catch-up", () => {
    expect(coverageForTopic(c, [school, tuition], prefs).school.missed).toEqual(
      [school],
    );
    expect(coverageForTopic(b, [school, tuition], prefs).school.status).toBe(
      "not-recorded",
    );
    expect(coverageForTopic(d, [], prefs).tuition.status).toBe("unknown");
    expect(
      coverageForTopic(
        c,
        [school, lesson("different", ["C"], "tuition")],
        prefs,
      ).school.missed,
    ).toEqual([school]);
    expect(
      coverageForTopic(c, [school, lesson("later", ["C"], "school")], prefs)
        .school.missed,
    ).toEqual([school]);
    expect(
      coverageForTopic(c, [{ ...school, caughtUpTopicIds: ["C"] }], prefs)
        .school.missed,
    ).toEqual([]);
    expect(school.attendance).toBe("missed");
  });

  it("adds the starter outline once and preserves customized titles and exam scope", () => {
    const first = starterPreview(subject, new TopicIndex([]), created);
    expect(first.fresh.map((entry) => entry.id)).toContain(
      "al-template-v1-pure-2-3-1",
    );
    const customized = first.fresh.map((entry) =>
      entry.id === first.fresh[0].id
        ? { ...entry, title: "My real numbers" }
        : entry,
    );
    expect(
      starterPreview(subject, new TopicIndex(customized), created).fresh,
    ).toEqual([]);
    const scope = { ...exam, topicIds: [first.fresh[0].id] };
    expect(() => prepareImport(
      { version: 2, records: [...first.fresh, scope] },
      [...subjects, ...customized],
    )).toThrow("Conflicting record ID");
    const completed = prepareImport({ version: 2, records: [scope] }, [...subjects, ...customized]);
    expect(completed.fresh).toEqual([scope]);
    expect(customized[0].title).toBe("My real numbers");
  });
});

describe("Topic reviews", () => {
  it("enrolls explicitly and applies each outcome on the actual date", () => {
    expect(learningOf({ ...b, status: "Completed", mastery: "Strong" })).toBe(
      "Confident",
    );
    expect(learningOf({ ...b, status: "Revision needed" })).toBe("Practicing");
    expect(b.schedule).toBeUndefined();
    const learned = reviewChange(
      b,
      today,
      "Learned",
      "learned",
      prefs.intervals,
    );
    expect(learned.after.due).toBe("2026-12-14");
    expect(() =>
      reviewChange(
        { ...b, schedule: learned.after },
        today,
        "Confident",
        "retry",
        prefs.intervals,
      ),
    ).toThrow("today");
    expect(nextTopicSchedule(2, "Forgot", today)).toMatchObject({
      stage: 0,
      due: "2026-12-14",
    });
    expect(nextTopicSchedule(2, "Struggled", today)).toMatchObject({
      stage: 1,
      due: "2026-12-16",
    });
    expect(nextTopicSchedule(2, "Confident", today)).toMatchObject({
      stage: 3,
      due: "2026-12-27",
    });
    expect(nextTopicSchedule(6, "Confident", today)).toMatchObject({
      stage: 6,
      intervalDays: 90,
    });
    expect(dayKey(new Date("2026-12-13T18:30:00Z"))).toBe("2026-12-14");
  });

  it("orders urgent exam gaps first and leaves budget overflow due", () => {
    const due = {
      ...c,
      schedule: {
        stage: 0,
        due: today,
        enrolled: "2026-12-12",
        lastEventId: "enrollment",
      },
    };
    const ranked = recommendations(
      [a, b, due, d, chapter],
      new LessonIndex([school, tuition]),
      prefs,
      [exam],
      today,
    );
    expect(ranked.map(({ topic }) => topic.id)).toEqual(["B", "D", "C"]);
    expect(
      planReviewBudget([due, b], { ...prefs, reviewBudgetMinutes: 5 }),
    ).toEqual({ suggested: [], overflow: 5, overflowTopic: due, available: 5, remaining: 5 });
    const task: Item<"task"> = {
      kind: "task",
      id: "plan",
      track,
      created,
      title: "Study",
      priority: "Normal",
      date: today,
      completed: created,
    };
    expect(movePlan(movePlan(task, "2026-12-14"), "2026-12-15")).toMatchObject({
      completed: created,
      carriedFrom: today,
    });
  });

  it("subtracts measured Colombo review time and fits only remaining cycle estimates", () => {
    const first = topic("review-first", 0, { reviewMinutes: 8 });
    const second = topic("review-second", 1, { reviewMinutes: 6 });
    const session: Item<"session"> = {
      kind: "session", id: "review-span", created, track, subject,
      started: colomboTime(today, "23:55"),
      ended: colomboTime(shiftDay(today, 1), "00:05"),
      seconds: 600, paused: 0, mode: "Manual", purpose: "Revising",
      classification: "independent-study",
    };
    const duplicate = { ...session };
    const formal = {
      ...session,
      id: "formal-review-span",
      started: colomboTime(today, "12:00"),
      ended: colomboTime(today, "12:10"),
      classification: "formal-class" as const,
    };
    const actualSeconds = secondsForDay([session, duplicate, formal], today);
    expect(actualSeconds).toBe(300);
    const result = planReviewBudget(
      [first, second],
      { ...prefs, reviewBudgetMinutes: 20 },
      actualSeconds,
      new Map([[first.id, 7], [second.id, 6]]),
    );
    expect(result).toMatchObject({
      suggested: [first, second],
      available: 15,
      remaining: 2,
      overflow: 0,
    });
    const tooSmall = planReviewBudget(
      [first, second],
      { ...prefs, reviewBudgetMinutes: 6 },
      actualSeconds,
      new Map([[first.id, 7], [second.id, 6]]),
    );
    expect(tooSmall).toMatchObject({
      suggested: [],
      available: 1,
      overflow: 6,
      overflowTopic: first,
      remaining: 1,
    });
  });

  it("continues past an oversized review and respects an explicit zero day budget", () => {
    const oversized = topic("review-oversized", 0, { reviewMinutes: 8 });
    const fitting = topic("review-fitting", 1, { reviewMinutes: 3 });
    const result = planReviewBudget(
      [oversized, fitting],
      { ...prefs, reviewBudgetMinutes: 5 },
    );
    expect(result).toMatchObject({
      suggested: [fitting],
      overflow: 3,
      overflowTopic: oversized,
      available: 5,
      remaining: 2,
    });
    expect(
      planReviewBudget([fitting], { ...prefs, reviewBudgetMinutes: 5 }, 0, undefined, false),
    ).toMatchObject({ suggested: [], available: 0, remaining: 0, overflow: 0 });
  });

  it("imports an entire linked review or rejects an orphan", () => {
    const change = reviewChange(b, today, "Learned", "enroll", prefs.intervals);
    const saved = {
      ...b,
      schedule: change.after,
      revisionSeq: change.sequence,
    };
    const event: Item<"topicReview"> = {
      kind: "topicReview",
      track,
      subject,
      topic: b.id,
      created,
      id: "enroll",
      date: today,
      sequence: change.sequence,
      outcome: "Learned",
      after: change.after,
      intervalDays: 1,
      intervalsUsed: prefs.intervals,
    };
    const existing = [...subjects, chapter];
    expect(
      prepareImport({ version: 2, records: [saved, event] }, existing).groups,
    ).toEqual([[saved, event]]);
    expect(() =>
      prepareImport({ version: 2, records: [saved] }, existing),
    ).toThrow("conflicts");
  });

  it("freezes one stable finish and does not resume during a save retry", () => {
    const timer = createTimer("freeze-test", { requireOwnership: false });
    timer.getState().start("freeze-test");
    const active = timer.getState().active!;
    const wall = active.started + 2300;
    const draft = freezeSession(active, wall, active.runMono! + 2300);
    expect(draft).toEqual({
      studyIntervals: [{ start: new Date(active.started).toISOString(), end: new Date(wall).toISOString() }],
      sessionId: active.id,
      seconds: 2,
      paused: 0,
      ended: new Date(wall).toISOString(),
    });
    timer.setState({
      active: { ...active, runMono: null, runWall: null },
      finish: draft,
    });
    timer.getState().resume();
    expect(timer.getState().active?.runMono).toBeNull();
    expect(timer.getState().finish).toBe(draft);
  });
});
