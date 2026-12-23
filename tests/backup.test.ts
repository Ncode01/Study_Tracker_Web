import { describe, expect, it } from "vitest";
import { defaultPreferences, reviewChange } from "../src/al";
import {
  backupByteLimit,
  exportBackup,
  prepareImport,
  readBackup,
  writeImport,
} from "../src/backup";
import { shiftDay } from "../src/calculations";
import { defaultSubjects, type Item } from "../src/domain";
import { DEFAULT_PERSONAL_ROUTINE } from "../src/planning";

const track = "al-2028" as const;
const date = "2026-12-13";
const created = date + "T00:00:00.000Z";
const seeds = defaultSubjects();
const subject = seeds[0].id;
const chapter: Item<"topic"> = {
  id: "chapter",
  kind: "topic",
  created,
  track,
  subject,
  title: "Chapter",
  order: 0,
  status: "Not started",
  mastery: "Untested",
  difficulty: "Medium",
};
const topic = { ...chapter, id: "leaf", parent: chapter.id, title: "Leaf" };
const context = { track, created, subject, topic: topic.id };
const prefs = { ...defaultPreferences([]), created };
const review = reviewChange(
  topic,
  date,
  "Learned",
  "review-event",
  prefs.intervals,
);
const study: Item<"session"> = {
  ...context,
  id: "study",
  kind: "session",
  started: date + "T02:00:00Z",
  ended: date + "T02:15:00Z",
  seconds: 900,
  paused: 0,
  purpose: "Learning",
  mode: "Manual",
};
const records: Item[] = [
  ...seeds,
  chapter,
  { ...topic, schedule: review.after, revisionSeq: review.sequence },
  {
    ...context,
    id: "review-event",
    kind: "topicReview",
    date,
    outcome: "Learned",
    sequence: review.sequence,
    after: review.after,
    intervalDays: review.intervalDays,
    intervalsUsed: prefs.intervals,
  },
  study,
  prefs,
  {
    id: "lesson",
    created,
    track,
    subject,
    kind: "lesson",
    topicIds: [topic.id],
    date,
    source: "school",
    attendance: "missed",
    caughtUpTopicIds: [topic.id],
  },
  {
    id: "exam",
    created,
    track,
    subject,
    kind: "exam",
    topicIds: [topic.id],
    date,
    title: "Exam",
    scopeStatus: "confirmed",
  },
  {
    ...context,
    id: "paper",
    kind: "assessment",
    date,
    title: "Paper",
    score: 8,
    maximum: 10,
  },
  {
    ...context,
    id: "mistake",
    kind: "mistake",
    title: "Mistake",
    category: "Other",
  },
  {
    ...context,
    id: "retest",
    kind: "retest",
    mistake: "mistake",
    date,
    outcome: "Needs practice",
  },
  {
    ...context,
    id: "note",
    kind: "note",
    title: "Note",
    content: "Synthetic note",
    pinned: true,
  },
  {
    ...context,
    id: "task",
    kind: "task",
    title: "Task",
    priority: "High",
    date,
  },
  {
    ...context,
    id: "block",
    kind: "block",
    title: "Block",
    task: "task",
    category: "study",
    date,
    time: "19:00",
    minutes: 30,
  },
  {
    id: "milestone",
    created,
    track,
    subject,
    kind: "milestone",
    title: "Deadline",
    date,
    topicIds: [topic.id],
  },
];
const file = (records: Item[]) => ({ version: 2, records });
const byId = (records: Item[]) =>
  Object.fromEntries(records.map((record) => [record.id, record]));

describe("backups", () => {
  it("restores the same records from a current export and a version 1 backup", async () => {
    const exported = exportBackup(records);
    expect(exported).not.toHaveProperty("problem");
    const input = await readBackup(new Blob([exported.contents]));
    for (const backup of [input, { version: 1, records }]) {
      const restored: Item[] = [...seeds];
      const plan = prepareImport(backup, restored, "restore");
      expect(plan.unresolved).toEqual([]);
      expect(plan.warnings).toEqual([]);
      await writeImport(
        plan,
        async (group) => restored.push(...group) && group.length,
      );
      expect(byId(restored)).toEqual(byId(records));
      expect(prepareImport(backup, restored, "restore").duplicates).toBe(
        records.length,
      );
    }
  });

  it("keeps legacy backup versions readable and round-trips routine preferences as version 3", () => {
    const routinePreferences: Item<"preferences"> = {
      ...prefs,
      personalRoutine: {
        ...DEFAULT_PERSONAL_ROUTINE,
        nonSchoolStudyStartMinute: 600,
        nonSchoolStudyEndMinute: 840,
      },
      dayOverrides: { [date]: "absent" },
    };
    const legacyRecords = [...seeds, prefs];
    expect(exportBackup(legacyRecords)).not.toHaveProperty("problem");
    expect(JSON.parse(exportBackup(legacyRecords).contents)).toMatchObject({ version: 2 });
    for (const version of [1, 2])
      expect(prepareImport({ version, records: legacyRecords }, []).fresh).toHaveLength(
        legacyRecords.length,
      );

    const exported = exportBackup([...seeds, routinePreferences]);
    expect(exported).not.toHaveProperty("problem");
    const backup = JSON.parse(exported.contents);
    expect(backup.version).toBe(3);
    const restored = prepareImport(backup, [], "restore").fresh;
    expect(restored).toContainEqual(routinePreferences);
    expect(prepareImport(backup, restored, "restore").duplicates).toBe(
      restored.length,
    );
  });

  it("preserves a chosen revision date and validates the recommendation and history chain", () => {
    const reviewDate = shiftDay(date, 2);
    const approvedDue = shiftDay(reviewDate, 8);
    const enrolled = {
      ...topic,
      schedule: review.after,
      revisionSeq: review.sequence,
    };
    const chosen = reviewChange(
      enrolled,
      reviewDate,
      "Confident",
      "chosen",
      prefs.intervals,
      approvedDue,
    );
    const record: Item<"topicReview"> = {
      ...context,
      id: "chosen",
      kind: "topicReview",
      date: reviewDate,
      outcome: "Confident",
      sequence: chosen.sequence,
      before: chosen.before,
      after: chosen.after,
      intervalDays: chosen.intervalDays,
      intervalsUsed: prefs.intervals,
      approvedDue,
    };
    const nextDate = shiftDay(approvedDue, 1);
    const next = reviewChange(
      { ...enrolled, schedule: chosen.after, revisionSeq: chosen.sequence },
      nextDate,
      "Confident",
      "next",
      prefs.intervals,
    );
    const following: Item<"topicReview"> = {
      ...context,
      id: "next",
      kind: "topicReview",
      date: nextDate,
      outcome: "Confident",
      sequence: next.sequence,
      before: next.before,
      after: next.after,
      intervalDays: next.intervalDays,
    };
    const history = [
      ...records.filter(({ id }) => id !== topic.id),
      { ...enrolled, schedule: next.after, revisionSeq: next.sequence },
      following,
    ];
    expect(record.intervalDays).toBe(3);
    expect(record.after.due).toBe(approvedDue);
    expect(following.after.due).toBe(shiftDay(nextDate, 7));
    const exported = exportBackup([...history, record]);
    expect(exported).not.toHaveProperty("problem");
    const backup = JSON.parse(exported.contents);
    expect(backup.version).toBe(3);
    const plan = prepareImport(backup, [], "restore");
    expect(plan.unresolved).toEqual([]);
    expect(plan.fresh).toContainEqual(record);
    for (const corrupted of [
      { ...record, approvedDue: undefined },
      { ...record, approvedDue: shiftDay(reviewDate, 366) },
      { ...record, intervalDays: 8 },
    ]) {
      const plan = prepareImport(
        { version: 3, records: [...history, corrupted] },
        [],
        "restore",
      );
      expect(plan.unresolved).toContainEqual({
        id: record.id,
        problem: "The backup has inconsistent review history.",
      });
      expect(
        plan.fresh.some(({ id }) => id === topic.id || id === following.id),
      ).toBe(false);
    }
  });

  it("round-trips paper correction states and rejects malformed durations and dates", () => {
    const paper: Item<"assessment"> = {
      ...context,
      id: "weekly",
      kind: "assessment",
      title: "Weekly paper",
      paper: "Class weekly paper",
      date,
      score: 31,
      maximum: 40,
    };
    const pending = { ...paper, correction: {} };
    const finished: Item<"assessment"> = {
      ...paper,
      id: "reclassified",
      paper: "School term test",
      term: "Term 1",
      correction: { minutes: 35, completedOn: shiftDay(date, 2) },
    };
    const assessments = [
      ...seeds,
      chapter,
      topic,
      { ...paper, id: "old-weekly" },
      pending,
      finished,
      { ...paper, id: "finished-same-day", correction: { completedOn: date } },
      {
        ...context,
        id: "linked",
        kind: "mistake" as const,
        title: "Linked mistake",
        category: "Other" as const,
        assessment: finished.id,
      },
    ];
    const exported = exportBackup(assessments);
    expect(exported).not.toHaveProperty("problem");
    const backup = JSON.parse(exported.contents);
    expect(backup.version).toBe(3);
    const plan = prepareImport(backup, [], "restore");
    expect(plan.unresolved).toEqual([]);
    expect(byId(plan.fresh)).toEqual(byId(assessments));
    for (const correction of [
      { minutes: 0 },
      { minutes: 1.5 },
      { minutes: 1441 },
      { completedOn: "2026-02-31" },
    ]) {
      expect(() =>
        prepareImport(
          {
            version: 3,
            records: [...seeds, chapter, topic, { ...paper, correction }],
          },
          [],
        ),
      ).toThrow("Invalid backup record");
    }
    expect(() =>
      prepareImport(
        {
          version: 3,
          records: [
            ...seeds,
            chapter,
            topic,
            {
              ...paper,
              correction: { completedOn: shiftDay(date, -1) },
            },
          ],
        },
        [],
      ),
    ).toThrow(
      "Date written must be on or before the correction completion date",
    );
  });

  it("keeps overlapping history in restore mode and rejects it in merge", () => {
    const second = { ...study, id: "overlap", seconds: 60 };
    const backups = [...records, second];
    expect(exportBackup(backups)).not.toHaveProperty("problem");
    const plan = prepareImport(file(backups), seeds, "restore");
    expect(plan.warnings).toEqual([
      { id: "overlap", problem: "Study session overlaps study" },
    ]);
    expect(plan.fresh).toEqual(expect.arrayContaining([study, second]));
    expect(() => prepareImport(file([second]), records)).toThrow("overlaps");
  });

  it("reports conflicts and isolates invalid relationships without changing the input", () => {
    const lesson = records.find(
      (record): record is Item<"lesson"> => record.kind === "lesson",
    )!;
    const broken = { ...lesson, subject: seeds[1].id };
    const missing = {
      ...lesson,
      id: "missing-topic",
      topicIds: ["missing"],
      caughtUpTopicIds: [],
    };
    const archive = file([
      ...records.filter((record) => record.id !== lesson.id),
      broken,
      missing,
    ]);
    const exported = exportBackup(archive.records);
    expect(exported).toHaveProperty("problem");
    expect(JSON.parse(exported.contents)).toEqual(archive);
    const { fresh, unresolved } = prepareImport(archive, seeds, "restore");
    expect(unresolved.map(({ id }) => id)).toEqual([broken.id, missing.id]);
    expect(fresh.map(({ id }) => id)).toEqual(
      records
        .filter((x) => x.kind !== "subject" && x !== lesson)
        .map(({ id }) => id),
    );
    expect(() => prepareImport(archive, seeds)).toThrow("different subject");
    expect(() => prepareImport(file([broken]), records, "restore")).toThrow(
      "Conflicting record ID",
    );
    expect(() => prepareImport(file([lesson, broken]), [])).toThrow(
      "Conflicting record ID",
    );
    expect(prepareImport(file([lesson, lesson]), records).duplicates).toBe(2);
  });

  it("identifies unsupported versions, malformed records, and the exact byte limit", async () => {
    expect(() => prepareImport({}, [])).toThrow("version and records");
    expect(() => prepareImport({ version: 4, records: [] }, [])).toThrow(
      "unsupported",
    );
    expect(() =>
      prepareImport({ version: 2, records: [{ ...study, seconds: -1 }] }, []),
    ).toThrow("Invalid backup record 1");
    await expect(readBackup(new Blob(["{"]))).rejects.toThrow("valid JSON");
    const envelope = '{"version":2,"records":[]}';
    const padding = " ".repeat(backupByteLimit - envelope.length);
    await expect(readBackup(new Blob([envelope, padding]))).resolves.toEqual(
      file([]),
    );
    await expect(
      readBackup(new Blob([envelope, padding.slice(1), "é"])),
    ).rejects.toThrow("30 MB");
    const note = records.find(
      (item): item is Item<"note"> => item.kind === "note",
    )!;
    const large = Array.from({ length: 501 }, (_, index) => ({
      ...note,
      id: `n-${index}`,
      content: "猫".repeat(20_000),
    }));
    const result = exportBackup(large);
    expect(result).toHaveProperty(
      "problem",
      "This export exceeds the 30 MB restore limit.",
    );
    expect(JSON.parse(result.contents).records).toHaveLength(large.length);
  });

  it("reports the committed count and retries a partial restore without duplication", async () => {
    const restored: Item[] = [...seeds];
    const plan = prepareImport(file(records), restored, "restore");
    let groups = 0;
    await expect(
      writeImport(plan, async (group) => {
        if (groups++ === 1) throw Error("Connection lost");
        restored.push(...group);
        return group.length;
      }),
    ).rejects.toThrow("Saved 1 records before the import stopped");
    const retry = prepareImport(file(records), restored, "restore");
    await writeImport(retry, async (group) => {
      restored.push(...group);
      return group.length;
    });
    expect(restored).toHaveLength(records.length);
    expect(byId(restored)).toEqual(byId(records));
  });

  it("recovers an older orphaned mistake and its retest without changing either", () => {
    const mistake = records.find(
      (item): item is Item<"mistake"> => item.kind === "mistake",
    )!;
    const orphan = { ...mistake, assessment: "deleted-paper" };
    const backup = file(
      records.map((item) => (item.id === orphan.id ? orphan : item)),
    );
    const plan = prepareImport(backup, seeds, "restore");
    expect(plan.warnings).toEqual([
      { id: orphan.id, problem: "Assessment is unavailable (deleted-paper)" },
    ]);
    expect(plan.fresh).toContainEqual(orphan);
    expect(plan.fresh).toContainEqual(
      records.find((item) => item.kind === "retest"),
    );
    expect(() => prepareImport(backup, seeds, "merge")).toThrow(
      "Assessment is unavailable",
    );
  });
});
