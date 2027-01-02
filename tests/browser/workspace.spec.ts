import { quickLesson } from "../../src/syllabus-view";
import { defaultPreferences } from "../../src/al";
import { readFile } from "node:fs/promises";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDocs, writeBatch } from "firebase/firestore";
import { test, expect, type Page } from "@playwright/test";
import { colomboTime, dayKey, shiftDay, weekStart } from "../../src/calculations";
import { defaultSubjects, itemSchema, weekdayOf, type Item } from "../../src/domain";
import { DEFAULT_PERSONAL_ROUTINE } from "../../src/planning";

const uid = process.env.VITE_FIREBASE_NADULA_UID!;
const hesaraUid = process.env.VITE_FIREBASE_HESARA_UID!;
const pure = defaultSubjects()[0].id;
const today = dayKey();
const created = today + "T00:00:00.000Z";
const track = "al-2028" as const;
const baseTopic = (id: string, title: string): Item<"topic"> => ({
  id,
  title,
  created,
  track,
  kind: "topic",
  subject: pure,
  order: 0,
  status: "Not started",
  mastery: "Untested",
  difficulty: "Medium",
});
async function fixtureFor(targetUid: string, records: Item[]) {
  const environment = await initializeTestEnvironment({
    projectId: "demo-studyforge",
  });
  try {
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      for (let i = 0; i < records.length; i += 350) {
        const batch = writeBatch(db);
        for (const record of records.slice(i, i + 350))
          batch.set(doc(db, "users", targetUid, "records", record.id), record);
        await batch.commit();
      }
    });
  } finally {
    await environment.cleanup();
  }
}
async function fixture(records: Item[]) {
  return fixtureFor(uid, records);
}
function dueTopic(
  id: string,
  title: string,
): [Item<"topic">, Item<"topicReview">] {
  const enrolled = shiftDay(today, -2),
    due = shiftDay(enrolled, 1);
  const schedule = { stage: 0, due, enrolled, lastEventId: id + "-enroll" };
  return [
    {
      ...baseTopic(id, title),
      status: "Practicing",
      learning: "Practicing",
      schedule,
      revisionSeq: 1,
    },
    {
      id: schedule.lastEventId,
      kind: "topicReview",
      track,
      subject: pure,
      topic: id,
      created: enrolled + "T00:00:00.000Z",
      date: enrolled,
      outcome: "Learned",
      sequence: 1,
      after: schedule,
      intervalDays: 1,
      intervalsUsed: [1, 3, 7, 14, 30, 60, 90],
    },
  ];
}
test.beforeEach(async ({ request }) => {
  const cleared = await request.delete(
    "http://127.0.0.1:8180/emulator/v1/projects/demo-studyforge/databases/(default)/documents",
  );
  expect(cleared.ok()).toBe(true);
});
async function choose(
  control: import("@playwright/test").Locator,
  label: string,
) {
  await control.click();
  await control
    .locator("..")
    .getByRole("option", { name: label, exact: true })
    .click();
}
async function signIn(page: Page, username: string) {
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill("emulator-fixture");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
async function openWorkspace(page: Page, path = "/") {
  await page.goto(path);
  await signIn(page, "nadula");
  await expect(
    page.getByRole("link", { name: "Synced", exact: true }),
  ).toBeVisible();
}
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Main navigation" });
const subjectPath = "/syllabus/" + pure;
async function exportBackup(page: Page) {
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup" }).click();
  const saved = await file;
  expect(saved.suggestedFilename()).toMatch(/^studyforge-.*\.json$/);
  return {
    path: await saved.path(),
    backup: JSON.parse(await readFile(await saved.path(), "utf8")) as {
      version: number;
      records: Item[];
    },
  };
}

test("assessment deletion detaches mistakes and preserves retests and backup history", async ({ page }) => {
  const paper = (id: string): Item<"assessment"> => ({
    kind: "assessment", id, track, created, subject: pure, date: today,
    title: "Paper " + id, score: 8, maximum: 10,
  });
  const papers = [paper("empty"), paper("single"), paper("multiple")];
  const mistake = (id: string, assessment: string): Item<"mistake"> => ({
    kind: "mistake", id, track, created, subject: pure, assessment,
    title: "Mistake " + id, category: "Other",
  });
  const mistakes = [mistake("m-one", "single"), mistake("m-two", "multiple"), mistake("m-three", "multiple"), mistake("orphan", "missing")];
  const retest: Item<"retest"> = {
    kind: "retest", id: "retest", track, created, mistake: "m-two", date: today,
    outcome: "Solved independently", notes: "Synthetic retest",
  };
  await fixture([...defaultSubjects(), ...papers, ...mistakes, retest]);
  await openWorkspace(page, "/settings");
  await page.evaluate(async ({ uid, papers }) => {
    const { cloudRepository } = await import("/src/store.ts");
    const repo = cloudRepository(uid);
    const single = { ...papers[1], score: 9 };
    await repo.put(single, papers[1]);
    for (const assessment of [papers[0], single, papers[2]])
      await repo.commitChanges([], [assessment], [assessment.id]);
  }, { uid, papers });
  await page.reload();
  await expect(page.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  const { backup } = await exportBackup(page);
  expect(backup.records.filter((item) => item.kind === "assessment")).toEqual([]);
  expect(backup.records.find((item) => item.id === retest.id)).toEqual(retest);
  for (const { assessment, ...record } of mistakes.slice(0, 3)) {
    expect(backup.records.find((item) => item.id === record.id)).toEqual({
      ...record, previousAssessment: { id: assessment, title: "Paper " + assessment },
    });
  }
  expect(backup.records.find((item) => item.id === "orphan")).toEqual(mistakes[3]);
});

async function holdCommit(page: Page, recordId: string, compete: () => Promise<void>) {
  let competed = false;
  await page.route("**/documents:commit*", async (route) => {
    const request = route.request().postData() ?? "";
    if (competed || !request.includes("/records/" + recordId)) {
      await route.continue();
      return;
    }
    competed = true;
    try {
      await compete();
    } finally {
      await route.continue();
    }
  });
  return () => expect(competed).toBe(true);
}

test("topic move retries when another tab links history after its server query", async ({ page, context }) => {
  const topic = baseTopic("moving", "Moving topic");
  const lesson: Item<"lesson"> = {
    kind: "lesson", id: "new-history", created, track, subject: pure,
    source: "school", date: today, attendance: "attended",
    topicIds: [topic.id], caughtUpTopicIds: [],
  };
  await fixture([...defaultSubjects(), topic]);
  await openWorkspace(page, "/settings");
  const other = await context.newPage();
  await other.goto("/settings");
  await expect(other.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  const competed = await holdCommit(page, topic.id, () => other.evaluate(async ({ uid, lesson }) => {
    const { cloudRepository } = await import("/src/store.ts");
    await cloudRepository(uid).put(lesson);
  }, { uid, lesson }));
  const result = await page.evaluate(async ({ uid, topic, destination }) => {
    const { cloudRepository } = await import("/src/store.ts");
    try {
      await cloudRepository(uid).put({ ...topic, subject: destination }, topic);
      return "saved";
    } catch (error) {
      return (error as Error).message;
    }
  }, { uid, topic, destination: defaultSubjects()[1].id });
  competed();
  expect(result).toContain("study history");
  await page.reload();
  await expect(page.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  const { backup } = await exportBackup(page);
  expect(backup.records.find((item) => item.id === topic.id)).toEqual(topic);
  expect(backup.records.find((item) => item.id === lesson.id)).toEqual(lesson);
  const archiveResult = await page.evaluate(async ({ uid, topic, lesson }) => {
    const { cloudRepository } = await import("/src/store.ts");
    const repo = cloudRepository(uid);
    await repo.commitChanges([{ ...topic, archived: true }], [topic]);
    try {
      await repo.put({ ...lesson, id: "post-archive-lesson" });
      return "saved";
    } catch (error) {
      return (error as Error).message;
    }
  }, { uid, topic, lesson });
  expect(archiveResult).toContain("Topic is archived");
});

test("assessment deletion retries and detaches a mistake linked after its server query", async ({ page, context }) => {
  const assessment: Item<"assessment"> = {
    kind: "assessment", id: "deleting", created, track,
    subject: pure, title: "Mock paper", date: today, score: 8, maximum: 10,
  };
  const mistake: Item<"mistake"> = {
    kind: "mistake", id: "new-mistake", created, track, subject: pure,
    assessment: assessment.id, title: "New mistake", category: "Conceptual",
  };
  await fixture([...defaultSubjects(), assessment]);
  await openWorkspace(page, "/settings");
  const other = await context.newPage();
  await other.goto("/settings");
  await expect(other.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  const competed = await holdCommit(page, assessment.id, () => other.evaluate(async ({ uid, mistake }) => {
    const { cloudRepository } = await import("/src/store.ts");
    await cloudRepository(uid).put(mistake);
  }, { uid, mistake }));
  await page.evaluate(async ({ uid, assessment }) => {
    const { cloudRepository } = await import("/src/store.ts");
    await cloudRepository(uid).commitChanges([], [assessment], [assessment.id]);
  }, { uid, assessment });
  competed();
  await page.reload();
  await expect(page.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  const { backup } = await exportBackup(page);
  expect(backup.records.some((item) => item.id === assessment.id)).toBe(false);
  const { assessment: id, ...detached } = mistake;
  expect(backup.records.find((item) => item.id === mistake.id)).toEqual({
    ...detached, previousAssessment: { id, title: assessment.title },
  });
});

test("a child cannot replace a leaf after another tab records its first revision", async ({ page, context }) => {
  const topic = baseTopic("parent-race", "Original leaf");
  const child = { ...baseTopic("new-child", "New child"), parent: topic.id };
  await fixture([...defaultSubjects(), topic]);
  await openWorkspace(page, "/settings");
  const other = await context.newPage();
  await other.goto("/settings");
  await expect(other.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  const competed = await holdCommit(page, child.id, () => other.evaluate(async ({ uid, topic, today }) => {
    const { cloudRepository } = await import("/src/store.ts");
    await cloudRepository(uid).commitReview({
      topicId: topic.id, expected: 0, eventId: "first-event",
      outcome: "Learned", date: today, intervals: [1, 3, 7, 14, 30, 60, 90],
    });
  }, { uid, topic, today }));
  const result = await page.evaluate(async ({ uid, child }) => {
    const { cloudRepository } = await import("/src/store.ts");
    try {
      await cloudRepository(uid).put(child);
      return "saved";
    } catch (error) {
      return (error as Error).message;
    }
  }, { uid, child });
  competed();
  expect(result).toContain("study history");
  await page.reload();
  await expect(page.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  const { backup } = await exportBackup(page);
  expect(backup.records.some((item) => item.id === child.id)).toBe(false);
  expect(backup.records.find((item) => item.id === topic.id)).toMatchObject({
    schedule: { lastEventId: "first-event" }, revisionSeq: 1,
  });
  expect(backup.records.find((item) => item.id === "first-event")).toMatchObject({ topic: topic.id });
});

test("an import group stops when a referenced topic moves during its transaction", async ({ page, context }) => {
  const topic = baseTopic("import-topic", "Unused topic");
  const seeds = defaultSubjects();
  const lesson: Item<"lesson"> = {
    kind: "lesson", id: "imported-lesson", created, track, subject: pure,
    source: "school", date: today, attendance: "attended",
    topicIds: [topic.id], caughtUpTopicIds: [],
  };
  await fixture([...seeds, topic]);
  await openWorkspace(page, "/settings");
  const other = await context.newPage();
  await other.goto("/settings");
  await expect(other.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  const destination = seeds[1].id;
  const competed = await holdCommit(page, lesson.id, () => other.evaluate(async ({ uid, topic, destination }) => {
    const { cloudRepository } = await import("/src/store.ts");
    await cloudRepository(uid).put({ ...topic, subject: destination }, topic);
  }, { uid, topic, destination }));
  const result = await page.evaluate(async ({ uid, seeds, topic, lesson }) => {
    const { cloudRepository } = await import("/src/store.ts");
    try {
      await cloudRepository(uid).batch([lesson], {
        expected: new Map([...seeds, topic].map((item) => [item.id, item])),
        historicalAssessmentLinks: new Map(),
      });
      return "saved";
    } catch (error) {
      return (error as Error).message;
    }
  }, { uid, seeds, topic, lesson });
  competed();
  expect(result).toContain("Linked record import-topic changed");
  await page.reload();
  await expect(page.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  const { backup } = await exportBackup(page);
  expect(backup.records.find((item) => item.id === topic.id)).toEqual({ ...topic, subject: destination });
  expect(backup.records.some((item) => item.id === lesson.id)).toBe(false);
});

test("Settings restores overlapping sessions and an orphaned mistake into a seeded workspace", async ({ page }) => {
  const topic = baseTopic("restored-topic", "Restored topic");
  const first: Item<"session"> = {
    kind: "session", id: "one", created, track, subject: pure, topic: topic.id,
    started: today + "T02:00:00Z", ended: today + "T02:15:00Z",
    seconds: 900, paused: 0, purpose: "Learning", mode: "Manual",
  };
  const second = { ...first, id: "two", seconds: 120 };
  const mistake: Item<"mistake"> = {
    kind: "mistake", id: "historical-orphan", created, track, subject: pure, topic: topic.id,
    assessment: "deleted-paper", title: "Historical mistake", category: "Conceptual",
  };
  const original = [...defaultSubjects(), topic, first, second, mistake];
  await fixture(original);
  await openWorkspace(page, "/settings");
  const { path } = await exportBackup(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, "hesara");
  await expect(page.getByRole("button", { name: "Export backup" })).toBeVisible();
  await page.getByLabel("Choose backup").setInputFiles(path);
  await expect(page.getByText("4 new records · 4 duplicates skipped")).toBeVisible();
  await expect(page.getByText("2 historical warnings")).toBeVisible();
  await page.getByRole("button", { name: "Restore records" }).click();
  await expect(page.getByText("Saved 4 records.", { exact: false })).toBeVisible();
  const { backup } = await exportBackup(page);
  expect(backup.records).toEqual([...original].sort((a, b) => a.id.localeCompare(b.id)));
});

test("configured accounts have isolated workspaces", async ({ page }) => {
  await page.goto("/settings");
  await signIn(page, "unknown");
  await expect(page.getByRole("alert")).toHaveText(
    "Incorrect username or password.",
  );
  await signIn(page, "nadula");
  await expect(
    page.getByRole("link", { name: "Synced", exact: true }),
  ).toBeVisible();
  await fixture([baseTopic("private", "Private topic")]);
  await page.goto(subjectPath);
  await expect(
    page.getByRole("button", { name: "Private topic", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, "hesara");
  await expect(
    page.getByRole("link", { name: "Synced", exact: true }),
  ).toBeVisible();
  await page.goto(subjectPath);
  await expect(
    page.getByRole("button", { name: "Load starter outline" }),
  ).toBeVisible();
  await expect(page.getByText("Private topic")).toHaveCount(0);
  await expect(nav(page).getByRole("link", { name: "Syllabus" })).toBeVisible();
  await page.goto("/planner");
  await expect(page).toHaveURL(/#plan$/);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Personal routine" })).toHaveCount(0);
});

test("academic setup review is lazy, read-only, and owner-only", async ({ page }) => {
  await fixture(defaultSubjects());
  await openWorkspace(page, "/settings");
  const review = page.getByText("Review academic setup", { exact: true });
  await expect(review).toBeVisible();
  await expect(page.getByRole("heading", { name: "Subjects and recorded evidence" })).toHaveCount(0);
  const before = (await exportBackup(page)).backup.records;

  await review.click();
  await expect(page.getByRole("heading", { name: "Subjects and recorded evidence" })).toBeVisible();
  await expect(page.getByText("No personal routine is saved.", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open this week in Planner" })).toHaveAttribute(
    "href",
    new RegExp("^/planner\\?view=week&date=" + today + "$"),
  );
  await page.getByRole("link", { name: "Open study preferences" }).click();
  await expect(page).toHaveURL(/\/settings#study-preferences$/);
  await expect(page.getByRole("heading", { name: "Study preferences" })).toBeVisible();
  expect((await exportBackup(page)).backup.records).toEqual(before);

  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, "hesara");
  await expect(page.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByText("Review academic setup", { exact: true })).toHaveCount(0);
});

test("Nadula routine and date overrides persist without fabricating academic records", async ({ page }) => {
  const date = shiftDay(weekStart(today), 7);
  const firstCommitment: Item<"block"> = {
    id: "routine-commitment-a",
    kind: "block",
    track,
    created,
    date,
    title: "Family commitment",
    category: "personal",
    time: "17:00",
    minutes: 120,
  };
  const overlap: Item<"block"> = {
    ...firstCommitment,
    id: "routine-commitment-b",
    title: "Overlapping commitment",
    time: "18:00",
    minutes: 60,
  };
  await fixture([firstCommitment, overlap]);
  await openWorkspace(page, "/settings");
  const routine = page.getByRole("heading", { name: "Personal routine" });
  await expect(routine).toBeVisible();
  await expect(page.getByLabel("Wake up")).toHaveValue("05:00");
  await expect(page.getByLabel("Leave home")).toHaveValue("06:00");
  await expect(page.getByLabel("Return home")).toHaveValue("15:00");
  await expect(page.getByLabel("School-day study starts")).toHaveValue("16:00");
  await page.getByLabel("Set a non-school-day study window").check();
  await page.getByLabel("Non-school study starts").fill("10:00");
  await page.getByLabel("Non-school study ends").fill("14:00");
  await page.getByRole("button", { name: "Save personal routine" }).click();
  await expect(page.getByRole("status")).toContainText("Personal routine saved");
  await page.reload();
  await expect(page.getByLabel("Non-school study starts")).toHaveValue("10:00");

  await page.goto("/planner");
  await page.getByLabel("Choose date").fill(date);
  const dateLabel = new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  await page.getByRole("button", { name: new RegExp("^" + dateLabel + ",") }).click();
  await page.locator("#planner-day-controls summary").click();
  const routinePanel = page.getByRole("region", { name: "Routine availability" });
  await expect(routinePanel).toContainText("Potential study window: 16:00 – 22:00");
  await expect(routinePanel).toContainText("Available after commitments: 4h");
  await routinePanel.getByLabel("Day type").selectOption("absent");
  await expect(routinePanel.getByLabel("Day type")).toHaveValue("absent");
  await routinePanel.getByRole("button", { name: "Save day type" }).click();
  await expect(routinePanel).toContainText("Day type saved");
  await expect(routinePanel).toContainText("Potential study window: 10:00 – 14:00");
  await routinePanel.getByLabel("Day type").selectOption("rest");
  await expect(routinePanel.getByLabel("Day type")).toHaveValue("rest");
  await routinePanel.getByRole("button", { name: "Save day type" }).click();
  await expect(routinePanel.getByRole("status")).toContainText("Day type saved");
  await expect(routinePanel).toContainText("Suggested daily study budget: 0 min");
  await page.reload();
  await page.getByLabel("Choose date").fill(date);
  await page.getByRole("button", { name: new RegExp("^" + dateLabel + ",") }).click();
  await page.locator("#planner-day-controls summary").click();
  await expect(routinePanel.getByLabel("Day type")).toHaveValue("rest");

  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.version).toBe(3);
  expect(backup.records.filter((record) => record.kind === "preferences")).toHaveLength(1);
  expect(backup.records.find((record) => record.kind === "preferences")).toMatchObject({
    personalRoutine: {
      schoolWeekdays: [1, 2, 3, 4, 5],
      nonSchoolStudyStartMinute: 600,
      nonSchoolStudyEndMinute: 840,
    },
    dayOverrides: { [date]: "rest" },
  });
  expect(backup.records.filter((record) => record.kind === "lesson")).toHaveLength(0);
  expect(backup.records.filter((record) => record.kind === "block")).toHaveLength(2);
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, "hesara");
  await expect(
    page.getByRole("link", { name: "Synced", exact: true }),
  ).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Export backup" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Personal routine" })).toHaveCount(0);
  const { backup: hesaraBackup } = await exportBackup(page);
  expect(
    hesaraBackup.records.some(
      (record) => record.kind === "preferences" && record.personalRoutine,
    ),
  ).toBe(false);
});

test("clearing a routine override uses newer preferences and preserves other dates", async ({ page }) => {
  const date = shiftDay(weekStart(today), 7);
  const otherDate = shiftDay(date, 1);
  const original: Item<"preferences"> = {
    ...defaultPreferences([]),
    created,
    dayOverrides: { [date]: "rest" },
  };
  await fixture([original]);
  await openWorkspace(page, "/planner");
  await page.getByLabel("Choose date").fill(date);
  const dateLabel = new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  await page.getByRole("button", { name: new RegExp("^" + dateLabel + ",") }).click();
  await page.locator("#planner-day-controls summary").click();
  const routine = page.getByRole("region", { name: "Routine availability" });
  await expect(routine.getByLabel("Day type")).toHaveValue("rest");
  await routine.getByLabel("Day type").selectOption("holiday");

  // Update the same owner-scoped document while the Planner has an unsaved selection.
  const weekdays = [2, 3, 4, 5];
  await fixture([{
    ...original,
    personalRoutine: {
      schoolWeekdays: weekdays,
      wakeMinute: 300,
      leaveMinute: 360,
      returnMinute: 900,
      schoolStudyStartMinute: 960,
      schoolStudyEndMinute: 1320,
      bedtimeMinute: 1320,
      nonSchoolStudyStartMinute: 600,
      nonSchoolStudyEndMinute: 840,
    },
    dayOverrides: { [date]: "absent", [otherDate]: "holiday" },
  }]);
  await expect(routine).toContainText("Potential study window: 10:00 – 14:00");
  await expect(routine.getByLabel("Day type")).toHaveValue("holiday");
  await routine.getByRole("button", { name: "Use routine default" }).click();
  await expect(routine.getByRole("status")).toContainText("Day override cleared");
  await expect(routine.getByLabel("Day type")).toHaveValue("free");
  await expect(routine.getByRole("button", { name: "Use routine default" })).toHaveCount(0);

  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.records.find((record) => record.kind === "preferences")).toMatchObject({
    personalRoutine: { schoolWeekdays: weekdays },
    dayOverrides: { [otherDate]: "holiday" },
  });
  const saved = backup.records.find((record) => record.kind === "preferences");
  expect(saved?.dayOverrides).not.toHaveProperty(date);
});

test("settings preserves unrelated preference drafts and rejects stale routine drafts", async ({ page, context }) => {
  const initial: Item<"preferences"> = {
    ...defaultPreferences(defaultSubjects()),
    created,
    personalRoutine: { ...DEFAULT_PERSONAL_ROUTINE },
  };
  await fixture([...defaultSubjects(), initial]);
  await openWorkspace(page, "/settings");
  const other = await context.newPage();
  await other.goto("/settings");
  await expect(other.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  const routinePanel = page.getByRole("heading", { name: "Personal routine" }).locator("..");
  const otherRoutinePanel = other.getByRole("heading", { name: "Personal routine" }).locator("..");

  await page.getByLabel("Wake up").fill("05:30");
  await other.getByLabel("Daily study target (minutes)").fill("90");
  await other.getByRole("button", { name: "Save preferences" }).click();
  await expect(other.getByRole("status")).toContainText("Preferences saved.");
  await expect(page.getByLabel("Wake up")).toHaveValue("05:30");
  await page.getByRole("button", { name: "Save personal routine" }).click();
  await expect(routinePanel.getByRole("status")).toContainText("Personal routine saved.");
  await expect(page.getByRole("button", { name: "Save personal routine" })).toBeEnabled();
  await expect(other.getByLabel("Wake up")).toHaveValue("05:30");

  await page.getByLabel("Wake up").fill("05:45");
  await other.getByLabel("Leave home").fill("07:15");
  await other.getByRole("button", { name: "Save personal routine" }).click();
  await expect(otherRoutinePanel.getByRole("status")).toContainText("Personal routine saved.");
  await expect(other.getByRole("button", { name: "Save personal routine" })).toBeEnabled();
  await page.getByRole("button", { name: "Save personal routine" }).click();
  await expect(routinePanel.getByRole("status")).toContainText(/changed (elsewhere|while saving)/i);

  const storedBeforeReload = (await exportBackup(page)).backup.records.find(
    (record) => record.id === initial.id,
  ) as Item<"preferences"> | undefined;
  expect(storedBeforeReload).toBeDefined();
  expect(storedBeforeReload?.personalRoutine).toEqual({
    ...DEFAULT_PERSONAL_ROUTINE,
    wakeMinute: 330,
    leaveMinute: 435,
  });
  expect(storedBeforeReload?.dailyTargetMinutes).toBe(90);

  await page.getByRole("button", { name: "Reload current routine / discard draft" }).click();
  await expect(page.getByLabel("Wake up")).toHaveValue("05:30");
  await expect(page.getByLabel("Leave home")).toHaveValue("07:15");
  await page.getByLabel("Bedtime").fill("22:45");
  await page.getByRole("button", { name: "Save personal routine" }).click();
  await expect(routinePanel.getByRole("status")).toContainText("Personal routine saved.");
  await expect(page.getByRole("button", { name: "Save personal routine" })).toBeEnabled();
  const final = (await exportBackup(page)).backup.records.find(
    (record) => record.id === initial.id,
  ) as Item<"preferences"> | undefined;
  expect(final).toBeDefined();
  expect(final?.dailyTargetMinutes).toBe(90);
  expect(final?.personalRoutine).toEqual({
    ...DEFAULT_PERSONAL_ROUTINE,
    wakeMinute: 330,
    leaveMinute: 435,
    bedtimeMinute: 1365,
  });
  await other.close();
});

test("creates syllabus, logs attendance and scope, and studies a topic", async ({
  page,
}) => {
  await openWorkspace(page);
  await expect(
    page.getByRole("heading", { name: /Good .*Nadu/ }),
  ).toBeVisible();
  await nav(page).getByRole("link", { name: "Studies" }).click();
  await expect(
    page.getByRole("navigation", { name: "Subjects" }).getByRole("link"),
  ).toHaveCount(4);
  await page.getByRole("link", { name: /Pure Mathematics/ }).click();
  await page.screenshot({ path: test.info().outputPath("empty.png") });
  await page.getByRole("button", { name: "Add topic", exact: true }).click();
  await page.getByLabel("Title").fill("Calculus");
  await page.getByRole("button", { name: "Save syllabus topic" }).click();
  await page.getByRole("button", { name: "Calculus", exact: true }).click();
  await page.getByText("More topic actions", { exact: true }).click();
  await page.getByRole("button", { name: "Add subtopic", exact: true }).click();
  await page.getByLabel("Title").fill("Differentiation");
  await page.getByRole("button", { name: "Save syllabus topic" }).click();
  await expect(
    page.getByRole("button", { name: "Differentiation", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Update coverage" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Calculus/ })
    .click();
  await choose(page.getByRole("combobox", { name: "Attendance" }), "Missed");
  await page
    .getByRole("checkbox", { name: "Differentiation", exact: true })
    .check();
  const date = page.getByRole("dialog").locator("input[name=date]");
  await date.fill(shiftDay(today, 1));
  await page.getByRole("button", { name: "Save lesson" }).click();
  expect(
    await date.evaluate((e: HTMLInputElement) => e.validity.rangeOverflow),
  ).toBe(true);
  await date.fill(today);
  await page.getByRole("button", { name: "Save lesson" }).click();
  await expect(
    page.getByRole("button", { name: /School · Covered · Missed/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Update coverage" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Calculus/ })
    .click();
  await choose(page.getByRole("combobox", { name: "Source" }), "Class");
  await page
    .getByRole("checkbox", { name: "Differentiation", exact: true })
    .check();
  await page.getByRole("button", { name: "Save lesson" }).click();

  await page.getByRole("button", { name: "Exam scope", exact: true }).click();
  await page.getByLabel("Title").fill("Term Test 2");
  await page.getByLabel("Date", { exact: true }).fill(shiftDay(today, 7));
  await choose(
    page.getByRole("combobox", { name: "Scope certainty" }),
    "Confirmed",
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Calculus/ })
    .click();
  await page
    .getByRole("checkbox", { name: "Differentiation", exact: true })
    .check();
  await page.getByRole("button", { name: "Save exam" }).click();
  await expect(
    page.locator(".examLine").getByText(/Confirmed · 1 topic/),
  ).toBeVisible();

  await nav(page).getByRole("link", { name: "Today" }).click();
  await expect(
    page.locator(".nextSheet").getByText(/Exam scope needs study · Confirmed/),
  ).toBeVisible();
  await page.locator(".plannerAddMenu summary").click();
  await page.locator(".plannerAddMenu").getByRole("menuitem", { name: "Study" }).click();
  await page.getByLabel("Study title").fill("Practice derivatives");
  await page.getByRole("button", { name: "Save study" }).click();
  await page.getByRole("checkbox", { name: "Practice derivatives" }).click();
  await expect(
    page.getByRole("checkbox", { name: "Practice derivatives" }),
  ).toBeChecked();

  await page.goto(subjectPath);
  await page
    .getByRole("button", { name: "Differentiation", exact: true })
    .click();
  await page.getByRole("button", { name: "Mark School caught up" }).click();
  await expect(
    page.getByRole("button", { name: "Clear catch-up" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Schedule revision" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Schedule revision" })
    .click();
  await expect(
    page.getByText(shiftDay(today, 1), { exact: true }).last(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  await expect(
    page.locator(".ft-stage-wrap").getByRole("status"),
  ).toContainText("Session saved.");

  await page.goto("/history");
  await expect(page).toHaveURL(/progress\?tab=history/);
  await expect(
    page.locator(".record").getByText("Pure Mathematics", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.locator(".record").getByText("Pure Mathematics", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Assessments", exact: true }).click();
  await page
    .getByRole("button", { name: "Record assessment", exact: true })
    .click();
  await choose(
    page
      .getByRole("dialog")
      .getByRole("combobox", { name: "Subject", exact: true }),
    "Pure Mathematics",
  );
  await page.getByLabel("Date written").fill(today);
  await page.getByLabel("Marks received").fill("78");
  await page.getByLabel("Maximum marks").fill("100");
  await page.getByRole("button", { name: "Save assessment" }).click();
  await expect(page.locator(".results article").getByText("78%")).toBeVisible();
});

test("due reviews support timer, manual entry, and current cross-tab state", async ({
  page,
  context,
}) => {
  await fixture([
    ...defaultSubjects(),
    ...dueTopic("timer-topic", "Graphs"),
    ...dueTopic("manual-topic", "Gradients"),
  ]);
  await openWorkspace(page);
  const graphs = page
    .locator(".queue")
    .getByText("Graphs", { exact: true })
    .locator("..")
    .locator("..");
  await graphs.getByRole("button", { name: "Start review" }).click();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  await page.getByRole("button", { name: /Confident/ }).click();
  await expect(page.getByRole("status")).toContainText("Session saved.");
  await page.goto(subjectPath + "?topic=timer-topic");
  const graphDialog = page.getByRole("region", { name: "Graphs" });
  await expect(
    graphDialog.getByText(shiftDay(today, 3), { exact: true }),
  ).toBeVisible();

  await page.goto(subjectPath + "?topic=manual-topic");
  await page
    .getByRole("button", { name: /^Revision .*Gradients/ })
    .click();
  await page.getByRole("button", { name: "Record completed revision" }).click();
  const second = await context.newPage();
  await second.goto(subjectPath + "?topic=manual-topic");
  await second
    .getByRole("button", { name: /^Revision .*Gradients/ })
    .click();
  await second
    .getByRole("button", { name: "Record completed revision" })
    .click();
  await second.getByRole("button", { name: "Struggled" }).click();
  await expect(second.getByText("Revision saved.")).toBeVisible();
  const dialog = page.getByRole("region", { name: "Gradients" });
  await expect(
    dialog.getByText(shiftDay(today, 1), { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "The revision schedule changed.",
  );
  await second.goto("/settings");
  const { backup } = await exportBackup(second);
  expect(
    backup.records.filter((record) => record.kind === "session"),
  ).toHaveLength(1);
  expect(
    backup.records.filter((record) => record.kind === "topicReview"),
  ).toHaveLength(4);
});

test("Focus keeps the chosen revision date through recovery, retry, and correction", async ({
  page,
}) => {
  const [topic, enrollment] = dueTopic("chosen-date", "Graph shifts");
  await fixture([
    ...defaultSubjects(),
    { ...topic, reviewMinutes: 22 },
    enrollment,
  ]);
  await openWorkspace(page);
  const row = page
    .locator(".queue")
    .getByText(topic.title, { exact: true })
    .locator("..")
    .locator("..");
  await row.getByRole("button", { name: "Start review" }).click();
  const clock = page.getByLabel("Focus time", { exact: true });
  await expect(clock).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  const frozen = await page.locator(".ft-finish-stats strong").first().textContent();
  const suggested = shiftDay(today, 3);
  const chosen = shiftDay(today, 8);
  const confident = page.getByRole("button", {
    name: `Confident ${suggested}`,
  });
  await expect(confident).toBeVisible();
  await expect(page.getByText("Estimated next revision · 22m")).toBeVisible();
  await page.getByText("Choose a different date", { exact: true }).click();
  const dateField = page.getByLabel("Next revision date");
  await dateField.fill(today);
  await expect(confident).toBeDisabled();
  await dateField.fill(chosen);
  await page.reload();
  await expect(
    page.getByRole("link", { name: "Synced", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".ft-finish-stats strong").first()).toHaveText(frozen!);
  await page.getByText(`Chosen date · ${chosen}`, { exact: true }).click();
  await expect(dateField).toHaveValue(chosen);
  await confident.click();
  await expect(page.getByRole("status")).toContainText("Session saved.");

  const replayConflicts = await page.evaluate(
    async ({ uid, today, chosen }) => {
      const moduleUrl = "/src/store.ts";
      const { cloudRepository } = (await import(
        moduleUrl
      )) as typeof import("../../src/store");
      const repo = cloudRepository(uid);
      const { records } = await repo.readForImport();
      const session = records.find((record) => record.kind === "session");
      if (session?.kind !== "session" || !session.reviewId)
        throw Error("No linked session.");
      const request = {
        topicId: "chosen-date",
        eventId: session.reviewId,
        expected: 1,
        date: today,
        outcome: "Confident" as const,
        intervals: [
          1, 3, 7, 14, 30, 60, 90,
        ] as Item<"preferences">["intervals"],
        approvedDue: chosen,
        session,
      };
      await repo.commitReview(request);
      const conflicts = [];
      for (const approvedDue of [undefined, request.date]) {
        try {
          await repo.commitReview({ ...request, approvedDue });
        } catch (error) {
          conflicts.push(String(error));
        }
      }
      const correction = {
        topicId: request.topicId,
        eventId: request.eventId,
        expected: 2,
        correctionId: "chosen-date-correction",
        outcome: "Struggled" as const,
      };
      await repo.correctReview(correction);
      await repo.correctReview(correction);
      return conflicts;
    },
    { uid, today, chosen },
  );
  expect(replayConflicts).toEqual([
    expect.stringContaining("belongs to a different review"),
    expect.stringContaining("belongs to a different review"),
  ]);
  await page.goto("/settings");
  const { backup, path } = await exportBackup(page);
  expect(backup.version).toBe(3);
  const sessions = backup.records.filter((record) => record.kind === "session");
  expect(sessions).toHaveLength(1);
  expect(sessions[0].seconds).toBeGreaterThan(0);
  const reviews = backup.records.filter(
    (record) => record.kind === "topicReview",
  );
  expect(reviews).toHaveLength(2);
  expect(
    reviews.find((event) => event.id === sessions[0].reviewId),
  ).toMatchObject({
    approvedDue: chosen,
    outcome: "Struggled",
    intervalDays: 1,
    after: { due: chosen, stage: 0 },
    sequence: 3,
    sessionId: sessions[0].id,
  });
  expect(backup.records.find((record) => record.id === topic.id)).toMatchObject(
    {
      schedule: { due: chosen, lastEventId: sessions[0].reviewId },
      revisionSeq: 3,
    },
  );
  await page.getByLabel("Choose backup").setInputFiles(path);
  await expect(
    page.getByText(
      `0 new records · ${backup.records.length} duplicates skipped`,
    ),
  ).toBeVisible();
});

test("review transactions accept a stable retry and reject a competing sequence", async ({
  page,
}) => {
  await fixture([
    ...defaultSubjects(),
    ...dueTopic("concurrent", "Shared topic"),
  ]);
  await openWorkspace(page, "/settings");
  const results = await page.evaluate(
    async ({ uid, today }) => {
      const moduleUrl = "/src/store.ts";
      const { cloudRepository } = (await import(
        moduleUrl
      )) as typeof import("../../src/store");
      const repository = cloudRepository(uid);
      const request = {
        topicId: "concurrent",
        expected: 1,
        date: today,
        outcome: "Struggled" as const,
        intervals: [
          1, 4, 8, 15, 31, 61, 91,
        ] as Item<"preferences">["intervals"],
      };
      const attempts = [
        { ...request, eventId: "concurrent-a" },
        { ...request, eventId: "concurrent-b" },
      ];
      const settled = await Promise.allSettled(
        attempts.map((attempt) => repository.commitReview(attempt)),
      );
      const winner = settled.findIndex(
        (result) => result.status === "fulfilled",
      );
      if (winner >= 0) {
        const attempt = attempts[winner];
        await repository.commitReview(attempt);
        const correction = {
          topicId: attempt.topicId,
          eventId: attempt.eventId,
          expected: 2,
          correctionId: "stable-correction",
          outcome: "Confident" as const,
        };
        await repository.correctReview(correction);
        await repository.correctReview(correction);
      }
      return settled.map((result) =>
        result.status === "fulfilled" ? "fulfilled" : String(result.reason),
      );
    },
    { uid, today },
  );
  expect(results.filter((result) => result === "fulfilled")).toHaveLength(1);
  expect(results.find((result) => result !== "fulfilled")).toContain(
    "Topic changed on another device",
  );
  await page.goto(subjectPath + "?topic=concurrent");
  await expect(
    page.getByRole("region").getByText(shiftDay(today, 4), { exact: true }),
  ).toBeVisible();
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(
    backup.records.filter((record) => record.kind === "topicReview"),
  ).toHaveLength(2);
});

test("mobile map fits, themes persist, and routes redirect", async ({
  page,
}) => {
  await fixture([
    ...defaultSubjects(),
    baseTopic("long", "දෛශික ප්‍රමාණය සහ දිශාව ගණනය කිරීම සඳහා දිගු මාතෘකාව"),
  ]);
  await page.setViewportSize({ width: 390, height: 844 });
  await openWorkspace(page, "/track/al-2028/" + pure);
  await expect(page).toHaveURL(new RegExp(subjectPath + "$"));
  await expect(page.getByRole("button", { name: /^දෛශික/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await expect(nav(page).getByRole("link")).toHaveCount(5);
  await nav(page).getByRole("link", { name: "Planner" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/planner$/);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.goto("/tasks");
  await expect(page).toHaveURL(/planner$/);
  await expect(page.getByRole("heading", { name: "Planner" })).toBeVisible();
});

test("legacy records stay off active pages and survive backup preview", async ({
  page,
}) => {
  await fixture([
    ...defaultSubjects(),
    {
      ...defaultSubjects()[0],
      id: "ai-legacy",
      title: "Legacy AI",
      track: "ai-olympiads",
    },
    { kind: "deck", id: "legacy-deck", track, title: "Definitions", created },
  ]);
  await openWorkspace(page, "/syllabus");
  await expect(page.getByText("Legacy AI")).toHaveCount(0);
  await page.goto("/flashcards");
  await expect(page).toHaveURL(/settings#legacy/);
  await expect(page.getByText(/^Definitions ·/)).toBeVisible();
  const { path, backup } = await exportBackup(page);
  expect(backup.version).toBe(2);
  expect(backup.records.map((record) => record.id)).toContain("ai-legacy");
  await page.getByLabel("Choose backup").setInputFiles(path);
  await expect(
    page.getByText("0 new records · 6 duplicates skipped"),
  ).toBeVisible();
});

test("paper layouts and printable actual time", async ({ page }, info) => {
  test.setTimeout(100000);
  const subjects = defaultSubjects();
  const data: Item[] = [
    ...subjects,
    baseTopic("trig", "Trigonometry"),
    ...dueTopic("angles", "Compound angles"),
    ...dueTopic("identity", "Basic identities"),
    { ...baseTopic("triple", "Triple angle formulas"), parent: "trig" },
  ];
  for (const t of data) if (t.kind === "topic" && t.schedule) t.parent = "trig";
  const entries = [
    "Trigonometry practice",
    "Breakfast & break",
    "Mechanics exercises",
    "Bonding and structure",
    "Vectors and components",
  ];
  entries.forEach((title, i) =>
    data.push(
      i === 1
        ? {
            kind: "block",
            track,
            created,
            title,
            date: today,
            id: "meal",
            category: "meal",
            time: "08:00",
            minutes: 30,
          }
        : {
            kind: "task",
            id: "t" + i,
            track,
            created,
            title,
            date: today,
            priority: "Normal",
            subject: subjects[[0, 0, 2, 3, 1][i]].id,
            startMinute: [390, 480, 510, 615, 840][i],
            slotMinutes: 60,
            minutes: 60,
          },
    ),
  );
  data.push({
    kind: "plannerDay",
    date: today,
    track,
    created,
    id: "planner-day-" + today,
    startMinute: 360,
    endMinute: 1350,
    blockMinutes: 60,
    breakMinutes: 5,
    focusBudgetMinutes: 360,
  });
  for (let i = 0; i < 10; i++) {
    const date = shiftDay(today, -i);
    data.push({
      kind: "session",
      track,
      id: "s" + i,
      created,
      started: date + "T00:00:00Z",
      ended: date + "T02:00:00Z",
      paused: 0,
      seconds: 2700 + i * 420,
      subject: subjects[i % 4].id,
      mode: "Manual",
    });
  }
  await fixture(data);
  await openWorkspace(page);
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") {
      await page.goto("/settings");
      await page.getByRole("button", { name: "Dark", exact: true }).click();
    }
    for (const [name, path] of [
      ["today", "/"],
      ["studies", subjectPath + "?topic=triple"],
      ["planner", "/planner"],
      ["notebook", "/progress"],
      ["focus", "/timer"],
    ]) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(path);
      await expect(
        page.getByRole("link", { name: "Synced", exact: true }),
      ).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const [width, height] of [
        [1440, 900],
        [1280, 800],
        [390, 844],
        [320, 700],
      ]) {
        await page.setViewportSize({ width, height });
        if (name === "studies" && width === 390) {
          await expect(page.locator("tr .inkDetail")).toBeVisible();
          await expect(page.getByRole("dialog")).toHaveCount(0);
        }
        await page.evaluate(() => document.fonts.ready);
        if (width !== 1280)
          await page.screenshot({
            path: info.outputPath(theme + "-" + name + "-" + width + ".png"),
            animations: "disabled",
          });
        expect
          .soft(
            await page.evaluate(() => document.documentElement.scrollWidth),
            name + " " + width + " " + theme,
          )
          .toBe(width);
      }
      if (name === "notebook" && theme === "light") {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.locator(`a.graphDay[href="/progress?date=${today}"]`).click();
        await expect(page).toHaveURL(new RegExp(`/progress\\?date=${today}$`));
        await expect(
          page.getByRole("heading", { name: "Recorded sessions credited to this day" }),
        ).toBeVisible();
        await expect(page.getByText("Independent study: 45m", { exact: true })).toBeVisible();
        await expect(page.getByRole("link", { name: "Open this date in Planner" })).toHaveAttribute(
          "href",
          `/planner?date=${today}`,
        );
        await page.pdf({
          path: info.outputPath("monthly.pdf"),
          preferCSSPageSize: true,
          printBackground: true,
        });
      }
    }
  }
});
test("plan preview cancels, applies once, protects fixed time and survives reload", async ({
  page,
}) => {
  const futureSat = shiftDay(weekStart(today), 12);
  await openWorkspace(page, "/planner");
  await page.getByLabel("Choose date").fill(futureSat);
  await page.locator("#planner-day-controls summary").click();
  await page.getByRole("button", { name: "Set availability", exact: true }).click();
  await page.getByLabel("Focus budget").fill("180");
  await page.getByText("Save availability").click();
  await page.locator(".plannerAddMenu summary").click();
  await page.locator(".plannerAddMenu").getByRole("menuitem", { name: "Commitment", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("School");
  await page.getByLabel("Start", { exact: true }).fill("06:00");
  await page.getByLabel("End (HH:mm)").fill("08:00");
  await page.getByText("Save commitment").click();
  await expect(
    page.locator(".agendaLine").getByRole("button", { name: "Study School" }),
  ).toHaveCount(0);
  await page.locator(".plannerAddMenu summary").click();
  await page.locator(".plannerAddMenu").getByRole("menuitem", { name: "Study" }).click();
  await page.getByLabel("Study title").fill("Practice vectors");
  await page.getByLabel("Estimate (min)").fill("90");
  await page.getByText("Save study").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.locator("#planner-outstanding").getByText("Practice vectors"),
  ).toBeVisible();
  await page.getByText("Replan day").click();
  await expect(page.getByText(/08:00 · 60 min · Partial/)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await expect(
    page.locator("#planner-outstanding").getByText("Practice vectors"),
  ).toBeVisible();
  await page.getByText("Replan day").click();
  await page.getByText("Apply plan").click();
  await expect(page.getByText("08:00 – 09:00")).toBeVisible();
  await page.reload();
  await page.getByLabel("Choose date").fill(futureSat);
  await expect(page.getByText("08:00 – 09:00")).toBeVisible();
  const check = page.getByRole("checkbox", { name: "Practice vectors" });
  await expect(
    page.getByRole("link", { name: "Synced", exact: true }),
  ).toBeVisible();
  await check.click();
  await expect(check).toBeChecked();
  await check.click();
  await expect(check).not.toBeChecked();
  await expect(page.getByText("06:00 – 08:00")).toBeVisible();
  await page
    .getByRole("button", { name: "Choose subject · Practice vectors" })
    .click();
  await page.getByText("Start focus").click();
  await nav(page).getByText("Notebook").click();
  await page.locator(".inkButton").click();
  await expect(page.getByText("Pause", { exact: true })).toBeVisible();
});
test("a stale plan cannot partially apply and exact retries are safe", async ({
  page,
}) => {
  const planDate = shiftDay(weekStart(today), 12);
  const day = itemSchema.parse({
    kind: "plannerDay",
    track,
    created,
    id: "planner-day-" + planDate,
    date: planDate,
    startMinute: 420,
    endMinute: 1200,
    focusBudgetMinutes: 120,
    blockMinutes: 60,
    breakMinutes: 5,
  }) as Item<"plannerDay">;
  const task = itemSchema.parse({
    kind: "task",
    track,
    id: "plan-a",
    created,
    title: "Vectors",
    priority: "Normal",
    date: planDate,
    minutes: 40,
  }) as Item<"task">;
  await fixture([...defaultSubjects(), day, task]);
  await openWorkspace(page, "/settings");
  const stale = await page.evaluate(
    async ({ uid, day, task }) => {
      const url = "/src/store.ts";
      const { cloudRepository } = (await import(
        url
      )) as typeof import("../../src/store");
      const repo = cloudRepository(uid);
      const slot = { ...task, startMinute: 420, slotMinutes: 40 };
      const fresh = { ...slot, id: "plan-b", startMinute: 480 };
      await repo.applyPlan([slot, fresh], [day, task]);
      await repo.applyPlan([slot, fresh], [day, task]);
      await repo.put({ ...day, focusBudgetMinutes: 80 }, day);
      try {
        await repo.applyPlan(
          [
            { ...slot, startMinute: 600 },
            { ...fresh, startMinute: 660 },
          ],
          [day, slot, fresh],
        );
        return false;
      } catch {
        return true;
      }
    },
    { uid, day, task },
  );
  expect(stale).toBe(true);
  const { backup } = await exportBackup(page);
  expect(
    backup.records
      .flatMap((i) => (i.kind === "task" ? [i.startMinute] : []))
      .sort(),
  ).toEqual([420, 480]);
});
test("offline timer keeps a frozen finish and saves when reconnected", async ({
  page,
  context,
}) => {
  await openWorkspace(page, "/timer");
  await page.getByText("Start focus").click();
  await context.setOffline(true);
  await expect(page.getByRole("link", { name: "Offline" })).toBeVisible();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  const frozen = await page.locator(".ft-finish-stats strong").first().textContent();
  const save = page.getByRole("button", { name: "Retry save" });
  await expect(save).toBeDisabled();
  await nav(page).getByText("Today").click();
  await expect(page.locator(".inkButton")).toContainText(frozen!);
  await page.locator(".inkButton").click();
  await context.setOffline(false);
  await expect(save).toBeEnabled({ timeout: 15000 });
  await save.click();
  await expect(page.getByText(/Session saved\./)).toBeVisible();
});
test("milestones can be completed, reopened and backed up", async ({
  page,
}) => {
  await openWorkspace(page, "/goals");
  await page.getByText("Add milestone", { exact: true }).first().click();
  await page.getByLabel("Title", { exact: true }).fill("Finish mechanics");
  await page.getByText("Save milestone").click();
  await page.getByRole("button", { name: "Complete", exact: true }).click();
  await page.getByRole("button", { name: "Reopen" }).click();
  await expect(
    page.getByRole("button", { name: "Complete", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const { path, backup } = await exportBackup(page);
  expect(backup.records.find((r) => r.kind === "milestone")).toMatchObject({
    title: "Finish mechanics",
    topicIds: [],
  });
  await page.getByLabel("Choose backup").setInputFiles(path);
  await expect(
    page.getByText("0 new records · 5 duplicates skipped"),
  ).toBeVisible();
});
function fullBook(): Item[] {
  const subjects = defaultSubjects();
  const chapters = [
    [
      "Functions",
      "Trigonometry",
      "Quadratics",
      "Polynomials",
      "Inequalities",
      "Logarithms",
      "Limits",
      "Differentiation",
      "Integration",
      "Circles",
      "Series",
      "Matrices",
    ],
    [
      "Vectors",
      "Coplanar forces",
      "Motion",
      "Projectiles",
      "Equilibrium",
      "Friction",
      "Probability",
      "Gravity",
      "Frameworks",
      "Momentum",
      "Energy",
      "Statistics",
    ],
    [
      "Measurement",
      "Mechanics",
      "Oscillations",
      "Waves",
      "Thermal physics",
      "Gravitation",
      "Electrostatics",
      "Electricity",
      "Electronics",
      "Magnetism",
      "Matter",
      "Radiation",
    ],
    [
      "Atomic structure",
      "Bonding",
      "Calculations",
      "Gases",
      "Energetics",
      "Inorganic chemistry",
      "Hydrocarbons",
      "Kinetics",
      "Equilibrium",
      "Electrochemistry",
      "Polymers",
      "Industry",
    ],
  ];
  const angles = [
    "Angular measurement",
    "Circular functions",
    "Basic identities",
    "Compound angles",
    "Double angles",
    "Triple angles",
    "Half angles",
    "Sine and cosine rules",
    "Product to sum",
    "Sum to product",
    "General solutions",
    "Inverse functions",
  ];
  const book: Item[] = [...subjects];
  subjects.forEach(({ id: subject }, s) => {
    const entry = (
      id: string,
      title: string,
      order: number,
      parent?: string,
    ) => ({
      ...baseTopic(id, title),
      subject,
      order,
      ...(parent ? { parent } : {}),
    });
    chapters[s].forEach((title, c) => {
      const g = "g" + s + Math.floor(c / 6),
        term = g + "t" + Math.floor(c / 2),
        ch = "c" + s + "-" + c;
      if (c % 6 === 0) book.push(entry(g, c < 6 ? "Grade 12" : "Grade 13", c));
      if (c % 2 === 0)
        book.push(entry(term, "Term " + (1 + (Math.floor(c / 2) % 3)), c, g));
      book.push(entry(ch, title, c, term));
      for (let i = 0; i < 12; i++) {
        const id = ch + "-" + i;
        book.push({
          ...entry(
            id,
            s === 0 && c === 1
              ? angles[i]
              : title +
                  " · " +
                  [
                    "Definitions",
                    "Principles",
                    "Applications",
                    "Worked examples",
                  ][i % 4] +
                  " " +
                  (1 + Math.floor(i / 4)),
            i,
            ch,
          ),
          learning:
            i < 4
              ? "Confident"
              : i === 4
                ? "Practicing"
                : i === 5
                  ? "Learning"
                  : "Not started",
          ...(id === "c0-1-5"
            ? {
                studyNote:
                  "Check the signs in my working.\n\nTry the second identity again without the formula sheet.",
              }
            : {}),
        });
      }
    });
  });
  const ids = Array.from({ length: 6 }, (_, i) => "c0-1-" + i);
  book.push(
    {
      id: "school",
      kind: "lesson",
      created,
      track,
      subject: pure,
      source: "school",
      date: today,
      attendance: "attended",
      topicIds: ids,
      caughtUpTopicIds: [],
    },
    {
      id: "class",
      kind: "lesson",
      created,
      track,
      subject: pure,
      source: "tuition",
      date: today,
      attendance: "unknown",
      topicIds: ids.slice(0, 5),
      caughtUpTopicIds: [],
    },
    {
      id: "exam",
      kind: "exam",
      created,
      track,
      subject: pure,
      title: "Midyear paper",
      scopeStatus: "tentative",
      topicIds: ids.slice(0, 4),
    },
    {
      id: "legacy",
      kind: "assessment",
      created,
      track,
      subject: pure,
      title: "Older paper",
      date: today,
      score: 61,
      maximum: 80,
    },
  );
  return book;
}
test("large study book, ink marks, drafts and navigation", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  const diagnostics = {
    console: [] as { type: string; text: string }[],
    pageErrors: [] as string[],
    failedRequests: [] as { url: string; method: string; error: string | null }[],
    badResponses: [] as { url: string; status: number }[],
    commitRequests: 0,
  };
  page.on("console", (message) =>
    diagnostics.console.push({ type: message.type(), text: message.text() }),
  );
  page.on("pageerror", (error) =>
    diagnostics.pageErrors.push(error.stack ?? error.message),
  );
  page.on("requestfailed", (request) =>
    diagnostics.failedRequests.push({
      url: request.url(),
      method: request.method(),
      error: request.failure()?.errorText ?? null,
    }),
  );
  page.on("request", (request) => {
    if (request.url().includes("/documents:commit"))
      diagnostics.commitRequests++;
  });
  page.on("response", (response) => {
    if (response.status() >= 400)
      diagnostics.badResponses.push({
        url: response.url(),
        status: response.status(),
      });
  });
  await fixture(fullBook());
  await openWorkspace(page, subjectPath + "?topic=c0-1-5");
  const shot = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath(name + ".png") });
  };
  const expectSynced = async (stage: string) => {
    try {
      await expect(page.locator(".inkSync")).toHaveText("Synced", {
        timeout: 20000,
      });
    } catch (failure) {
      const runtime = await page.evaluate(async () => {
        const store = await import("/src/store.ts");
        return {
          online: navigator.onLine,
          readyState: document.readyState,
          currentUid: store.auth?.currentUser?.uid ?? null,
          syncText: document.querySelector(".inkSync")?.textContent ?? null,
          detailText: document.querySelector(".inkDetail")?.textContent ?? null,
          alerts: Array.from(
            document.querySelectorAll('[role="alert"]'),
            (node) => node.textContent,
          ),
          pendingRows: Array.from(
            document.querySelectorAll("[data-pending]"),
            (node) => ({
              id: node.id || node.getAttribute("data-pending"),
              pending: node.getAttribute("data-pending"),
            }),
          ),
          markButtons: Array.from(
            document.querySelectorAll(".inkRow button"),
            (node) => ({
              label: node.getAttribute("aria-label"),
              pressed: node.getAttribute("aria-pressed"),
              busy: node.getAttribute("aria-busy"),
            }),
          ),
        };
      });
      await info.attach("studies-sync-diagnostics.json", {
        body: JSON.stringify(
          {
            stage,
            expected: "Synced",
            runtime,
            browser: diagnostics,
            markQueue: stage.includes("before any marks")
              ? "No marks had been enqueued."
              : "Mark submission preceded this checkpoint; see accessible state and errors.",
          },
          null,
          2,
        ),
        contentType: "application/json",
      });
      await info.attach("studies-sync-failure.png", {
        body: await page.screenshot({ fullPage: true }),
        contentType: "image/png",
      });
      throw failure;
    }
  };
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (t) => localStorage.setItem("studyforge-theme", t),
      theme,
    );
    await page.reload();
    await expect(page.locator(".inkDetail")).toBeVisible();
    await expectSynced(`${theme} reload before any marks`);
    for (const width of [1440, 1280, 390, 320]) {
      await page.setViewportSize({
        width,
        height: width === 1440 ? 1024 : 850,
      });
      await page.evaluate(() => scrollTo(0, 0));
      await shot(theme + width);
      expect
        .soft(await page.evaluate(() => document.documentElement.scrollWidth))
        .toBe(width);
    }
  }
  await page.setViewportSize({ width: 1440, height: 950 });
  const press = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const row = page.locator("#row-c0-1-6");
  const mark = (name: string) =>
    row.getByRole("button", { name: new RegExp("^" + name) });
  for (const label of ["School", "Class"]) {
    await mark(label).click();
    await expect(mark(label)).toHaveAccessibleName(/Covered/);
    await mark(label).click();
    await expect(mark(label)).toHaveAccessibleName(/Unknown/);
  }
  await press("School · Covered · Triple angles");
  await expect(page.getByRole("dialog")).toContainText("Lesson history");
  await press("Close");
  await mark("Me ·").click();
  await expect(mark("Me ·")).toHaveAccessibleName(/Confident/);
  await mark("Me ·").click();
  await expect(mark("Me ·")).toHaveAccessibleName(/Practicing/);
  await mark("Exam").click();
  await expect(mark("Exam")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".examLine")).toContainText("Tentative · 5 topics");
  await page.getByLabel("Select Half angles", { exact: true }).check();
  await page
    .getByLabel("Select General solutions", { exact: true })
    .click({ modifiers: ["Shift"] });
  await page.getByLabel("Select Sum to product", { exact: true }).uncheck();
  await shot("selection");
  await press("School actions");
  await page.getByRole("menuitem", { name: "Mark covered" }).click();
  await expect(page.getByRole("dialog").locator("ol")).not.toContainText(
    "Sum to product",
  );
  await expect(
    page.getByRole("dialog").locator("details").first(),
  ).toContainText("Sum to product");
  await press("Apply changes");
  await expect(mark("School")).toHaveAccessibleName(/Covered/);
  await press("Clear selection");
  await expectSynced("after rapid Study marks settle");
  await expect(
    page.getByRole("button", { name: "School · Unknown · Sum to product" }),
  ).toBeVisible();
  await press("Half angles");
  await expect(page.locator(".inkDetail h2")).toHaveText("Half angles");
  await page
    .getByLabel("Study note", { exact: true })
    .fill("Remember this note");
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();
  await press("General solutions");
  await expect(page.locator(".inkDetail h2")).toHaveText("General solutions");
  await press("Half angles");
  await expect(page.locator(".inkDetail h2")).toHaveText("Half angles");
  await expect(page.getByLabel("Study note", { exact: true })).toHaveValue(
    "Remember this note",
  );
  await press("Save now");
  await expect(
    page.getByRole("button", { name: /Save now|Saving…/ }),
  ).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Study note", { exact: true })).toHaveValue(
    "Remember this note",
  );
  await page.getByRole("link", { name: "Physics", exact: true }).click();
  await page
    .locator(".chapters")
    .getByText("Mechanics", { exact: true })
    .click();
  await page.goto("/syllabus");
  await expect(page.locator(".chapterTitle")).toContainText("Mechanics");
  await page.getByLabel("Search topics").fill("Triple angles");
  await page.locator(".findResults button").press("Enter");
  await expect(page.locator(".inkDetail h2")).toHaveText("Triple angles");
  await page.getByRole("link", { name: "Physics", exact: true }).click();
  await expect(page.locator(".chapterTitle")).toContainText("Mechanics");
  await page.setViewportSize({ width: 320, height: 790 });
  await press("Contents & search");
  await page.getByLabel("Search topics").fill("Half angles");
  await page.locator(".findResults button").press("Enter");
  await expect(page.locator("tr .inkDetail h2")).toHaveText("Half angles");
  await shot("mobile-inline");
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.records.filter((r) => r.kind === "exam")).toHaveLength(1);
  expect(backup.records.find((r) => r.id === "school")).toMatchObject({
    attendance: "attended",
    topicIds: expect.arrayContaining(["c0-1-5"]),
  });
  expect(
    backup.records.filter((r) => r.kind === "lesson" && r.quickCoverage),
  ).toHaveLength(4);
  const environment = await initializeTestEnvironment({
    projectId: "demo-studyforge",
  });
  try {
    let persisted: {
      id: string;
      kind: unknown;
      topicIds: unknown;
      learning: unknown;
      attendance: unknown;
    }[] = [];
    await environment.withSecurityRulesDisabled(async (context) => {
      const snapshot = await getDocs(
        collection(context.firestore(), "users", uid, "records"),
      );
      persisted = snapshot.docs.map((document) => ({
        id: document.id,
        kind: document.data().kind,
        topicIds: document.data().topicIds,
        learning: document.data().learning,
        attendance: document.data().attendance,
      }));
    });
    await info.attach("studies-sync-completion.json", {
      body: JSON.stringify(
        {
          expected: "Synced, selected marks persisted, and drafts reloaded",
          observed: {
            syncText: await page.locator(".inkSync").textContent(),
            errorText: await page.locator(".inkFeedback").allTextContents(),
            failedRequests: diagnostics.failedRequests,
            badResponses: diagnostics.badResponses,
            commitRequests: diagnostics.commitRequests,
            consoleWarnings: diagnostics.console.filter(
              (entry) => entry.type === "warning",
            ),
            pageErrors: diagnostics.pageErrors,
            serverRecordCount: persisted.length,
            serverRecords: persisted.filter(
              (record) =>
                record.id === "exam" ||
                record.id === "c0-1-6" ||
                record.id.startsWith("lesson-"),
            ),
          },
        },
        null,
        2,
      ),
      contentType: "application/json",
    });
  } finally {
    await environment.cleanup();
  }
});

test("weekly paper corrections survive reload, mark edits and a category change", async ({
  page,
}) => {
  const written = shiftDay(today, -2);
  const old: Item<"assessment"> = {
    id: "old-weekly",
    kind: "assessment",
    track,
    created,
    subject: pure,
    date: written,
    paper: "Class weekly paper",
    title: "Old weekly result",
    score: 24,
    maximum: 40,
  };
  await fixture([...defaultSubjects(), old]);
  await openWorkspace(page, "/progress?tab=assessments");
  const dialog = page.getByRole("dialog");
  const rows = page.locator(".results article");
  const prior = rows.filter({ hasText: written });
  const paper = rows.filter({ hasText: today });
  await expect(prior.getByText("Correction pending")).toHaveCount(0);
  await prior.getByRole("button", { name: "Edit Old weekly result" }).click();
  await dialog.getByLabel("Marks received").fill("25");
  await dialog.getByRole("button", { name: "Save assessment" }).click();
  await expect(prior).toContainText("25 / 40");
  await expect(prior.getByText("Correction pending")).toHaveCount(0);

  await page.getByRole("button", { name: "Record assessment" }).click();
  await choose(
    dialog.getByRole("combobox", { name: "Subject", exact: true }),
    defaultSubjects()[0].title,
  );
  await dialog.getByLabel("Marks received").fill("31");
  await dialog.getByLabel("Maximum marks").fill("40");
  await dialog.getByRole("button", { name: "Save assessment" }).click();
  await paper
    .getByRole("button", { name: "Correction pending", exact: true })
    .click();
  const duration = dialog.getByLabel("Correction duration (minutes, optional)");
  await expect(duration).toHaveValue("15");
  await duration.fill("35");
  await dialog.getByRole("button", { name: "Save duration" }).click();
  await paper
    .getByRole("button", { name: "Correction pending · 35 min" })
    .click();
  await expect(duration).toHaveValue("35");
  const assessment = await page.evaluate(
    async ({ uid, oldId }) => {
      const url = "/src/store.ts";
      const { cloudRepository } = (await import(
        url
      )) as typeof import("../../src/store");
      const { records } = await cloudRepository(uid).readForImport();
      const paper = records.find(
        (record) => record.kind === "assessment" && record.id !== oldId,
      );
      if (paper?.kind !== "assessment") throw Error("Missing weekly paper.");
      return paper.id;
    },
    { uid, oldId: old.id },
  );
  await dialog
    .getByRole("button", { name: "Record mistake for this paper" })
    .click();
  await expect(dialog.getByRole("heading", { name: "Add Mistake" })).toBeVisible();
  await expect(dialog.getByLabel("Subject or category")).toHaveValue(pure);
  await expect(dialog.getByLabel("Assessment")).toHaveValue(assessment);
  await dialog.getByLabel("Title").fill("Synthetic error");
  await dialog.getByLabel("Mistake type").selectOption({ label: "Other" });
  await dialog.getByRole("button", { name: "Save Mistake" }).click();
  await paper
    .getByRole("button", { name: "Correction pending · 35 min" })
    .click();
  await dialog.getByRole("button", { name: "Edit mistake" }).click();
  await expect(dialog.getByRole("heading", { name: "Edit Mistake" })).toBeVisible();
  await dialog.getByLabel("Question reference").fill("Question 4");
  await dialog.getByRole("button", { name: "Save Mistake" }).click();
  await paper
    .getByRole("button", { name: "Correction pending · 35 min" })
    .click();
  await expect(duration).toHaveValue("35");
  await duration.fill("45");
  await expect(
    dialog.getByRole("button", { name: "Record mistake for this paper" }),
  ).toBeDisabled();
  await dialog.getByRole("button", { name: "Finish without recording time" }).click();
  await expect(
    paper.getByText(`Corrections finished · ${today}`),
  ).toBeVisible();

  await paper.getByRole("button", { name: "Record mistake for this paper" }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.reload();
  await expect(
    paper.getByText(`Corrections finished · ${today}`),
  ).toBeVisible();
  await paper.getByRole("button", {
    name: "Edit Class weekly paper · Pure Mathematics · " + today,
  }).click();
  await choose(
    dialog.getByRole("combobox", { name: "Assessment category" }),
    "Class term test",
  );
  await choose(
    dialog.getByRole("combobox", { name: "Term", exact: true }),
    "Term 1",
  );
  await dialog.getByLabel("Marks received").fill("34");
  await dialog.getByRole("button", { name: "Save assessment" }).click();
  await expect(paper).toContainText("34 / 40");
  await expect(
    paper.getByText(`Corrections finished · ${today}`),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Correction pending/ }),
  ).toHaveCount(0);

  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.version).toBe(3);
  expect(
    backup.records.filter((record) => record.kind === "assessment"),
  ).toHaveLength(2);
  expect(
    backup.records.find((record) => record.id === assessment),
  ).toMatchObject({
    score: 34,
    paper: "Class term test",
    correction: { minutes: 45, completedOn: today },
  });
  expect(
    backup.records.find((record) => record.id === old.id),
  ).not.toHaveProperty("correction");
  expect(
    backup.records.filter((record) => record.kind === "mistake"),
  ).toHaveLength(1);
  expect(
    backup.records.find((record) => record.kind === "mistake"),
  ).toMatchObject({ assessment, question: "Question 4", title: "Synthetic error" });
  expect(
    backup.records.filter(
      (record) => record.kind === "task" || record.kind === "session",
    ),
  ).toHaveLength(0);
});

test("paper corrections enforce the written date when finishing or editing", async ({
  page,
}) => {
  const written = shiftDay(today, -2);
  const completedOn = shiftDay(today, -1);
  const future = shiftDay(today, 1);
  const completed: Item<"assessment"> = {
    id: "past-paper",
    kind: "assessment",
    track,
    subject: pure,
    created,
    title: "Past paper",
    paper: "Class weekly paper",
    date: written,
    score: 20,
    maximum: 40,
    correction: { completedOn },
  };
  await fixture([
    ...defaultSubjects(),
    completed,
    {
      ...completed,
      id: "future-paper",
      title: "Future paper",
      date: future,
      correction: {},
    },
  ]);
  await openWorkspace(page, "/progress?tab=assessments");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Correction pending" }).click();
  await dialog.getByRole("button", { name: "Finish without recording time" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "This paper is dated in the future.",
  );
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(
    page.getByRole("button", { name: "Correction pending" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Edit Past paper" }).click();
  const dateField = dialog.getByLabel("Date written");
  await expect(dateField).toHaveAttribute("max", completedOn);
  await dateField.fill(today);
  await dialog.getByRole("button", { name: "Save assessment" }).click();
  await expect(dialog).toBeVisible();
  expect(
    await dateField.evaluate(
      (field: HTMLInputElement) => field.validity.rangeOverflow,
    ),
  ).toBe(true);
  await dateField.fill(completedOn);
  await dialog.getByRole("button", { name: "Save assessment" }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByText(`Corrections finished · ${completedOn}`),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Correction pending" }),
  ).toBeVisible();
});

test("results notebook records each category and preserves older papers", async ({
  page,
}, info) => {
  await fixture([
    ...defaultSubjects(),
    {
      kind: "assessment",
      track,
      created,
      id: "old",
      subject: pure,
      title: "Old result",
      score: 8,
      maximum: 10,
      date: today,
    },
  ]);
  await openWorkspace(page, "/progress?tab=assessments");
  const dialog = page.getByRole("dialog");
  const papers = ["Class weekly paper", "School term test", "Class term test"];
  const written = shiftDay(today, -12);
  for (const [i, paper] of papers.entries()) {
    await page.getByRole("button", { name: "Record assessment" }).click();
    await expect(dialog.getByLabel("Date written")).toHaveValue(today);
    await expect(dialog.getByLabel("Maximum marks")).toHaveValue("100");
    const category = dialog.getByRole("combobox", {
      name: "Assessment category",
    });
    await choose(category, papers[1]);
    await choose(
      dialog.getByRole("combobox", { name: "Term", exact: true }),
      "Term 2",
    );
    await choose(category, papers[0]);
    await expect(
      dialog.getByRole("combobox", { name: "Term", exact: true }),
    ).toHaveCount(0);
    await choose(category, paper);
    if (i) {
      await expect(
        dialog.getByRole("combobox", { name: "Term", exact: true }),
      ).toHaveAttribute("value", "");
      await choose(
        dialog.getByRole("combobox", { name: "Term", exact: true }),
        "Term " + i,
      );
    }
    await choose(
      dialog.getByRole("combobox", { name: "Subject", exact: true }),
      defaultSubjects()[i].title,
    );
    await dialog.getByLabel("Date written").fill(written);
    if (i === 0) {
      const max = dialog.getByLabel("Maximum marks"),
        score = dialog.getByLabel("Marks received");
      for (const [value, result] of [
        ["0", "0%"],
        ["100", "100%"],
        ["17.25", "17.25%"],
      ]) {
        await score.fill(value);
        await expect(dialog.locator("output")).toHaveText(result);
      }
      await max.fill("0");
      await expect(
        dialog.getByText("Maximum marks must be positive."),
      ).toBeVisible();
      await max.fill("12");
      await expect(
        dialog.getByText("Marks cannot exceed the maximum."),
      ).toBeVisible();
    }
    await dialog.getByLabel("Marks received").fill("31");
    await dialog.getByLabel("Maximum marks").fill("40");
    await expect(dialog.locator("output")).toHaveText("77.5%");
    if (i === 0) {
      await page.setViewportSize({ width: 320, height: 780 });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: info.outputPath("weekly-mobile.png") });
      expect(
        await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
      await page.setViewportSize({ width: 1280, height: 900 });
    }
    if (i === 2) await page.screenshot({ path: info.outputPath("entry.png") });
    await dialog.getByRole("button", { name: "Save assessment" }).click();
    await expect(dialog).toHaveCount(0);
  }
  const rows = page.locator(".results article");
  await expect(rows).toHaveCount(4);
  await expect(rows.filter({ hasText: written })).toHaveCount(3);
  await page.getByRole("button", { name: /Edit Class weekly/ }).click();
  await dialog.getByLabel("Marks received").fill("34");
  await dialog.getByRole("button", { name: "Save assessment" }).click();
  await expect(rows.filter({ hasText: "85%" })).toHaveCount(1);
  await expect(rows).toHaveCount(4);
  await page.getByRole("button", { name: "Edit Old result" }).click();
  await dialog.getByLabel("Marks received").fill("9");
  await dialog.getByRole("button", { name: "Save assessment" }).click();
  await expect(rows.filter({ hasText: "Unclassified" })).toContainText("90%");
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: info.outputPath("results.png") });
  await page.getByText("Score trends", { exact: true }).click();
  await expect(
    page.locator(".results .recharts-surface").first(),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV", exact: true }).click();
  const csv = await readFile(await (await download).path(), "utf8");
  for (const value of [...papers, "Old result", "77.5%", "90%"])
    expect(csv).toContain(value);
  await choose(
    page.locator(".resultFilters").getByRole("combobox", { name: "Subject" }),
    "Combined Mathematics",
  );
  await expect(rows).toHaveCount(3);
  await choose(
    page
      .locator(".resultFilters")
      .getByRole("combobox", { name: "Term", exact: true }),
    "Term 1",
  );
  await expect(rows).toHaveCount(1);
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  const records = backup.records.filter((a) => a.kind === "assessment");
  expect(records).toHaveLength(4);
  expect(records.find((a) => a.id === "old")?.paper).toBeUndefined();
  expect(records.find((a) => a.paper === papers[0])?.term).toBeUndefined();
  expect(records.find((a) => a.paper === papers[1])?.term).toBe("Term 1");
  expect(records.find((a) => a.paper === papers[2])?.term).toBe("Term 2");
});
test("quick observation reversal, unknown scope, and chapter selection", async ({
  page,
}) => {
  test.setTimeout(60000);
  const topics = ["a", "b", "c"].map((id, i) => ({
    ...baseTopic(id, "Topic " + id),
    order: i,
  }));
  await fixture([
    ...defaultSubjects(),
    ...topics,
    {
      id: "unknown",
      title: "Term paper",
      subject: pure,
      kind: "exam",
      track,
      created,
      scopeStatus: "unknown",
      topicIds: [],
      notes: "Keep these details",
    },
  ]);
  await openWorkspace(page, subjectPath);
  const row = page.locator("#row-a");
  const action = (text: string) =>
    page.getByRole("button", { name: text, exact: true });
  const dialog = page.getByRole("dialog");
  await row.getByRole("button", { name: /^School/ }).click();
  await expect(
    row.getByRole("button", { name: /School · Covered/ }),
  ).toBeVisible();
  await fixture([
    {
      kind: "lesson",
      id: "real",
      track,
      created,
      subject: pure,
      source: "school",
      attendance: "missed",
      topicIds: ["a", "b"],
      date: shiftDay(today, -1),
      caughtUpTopicIds: ["b"],
    },
  ]);
  await row.getByRole("button", { name: /School · Covered · Missed/ }).click();
  await expect(dialog).toContainText("Lesson history");
  await expect(dialog).toContainText("2 topics");
  await action("Close").click();
  await row.getByRole("button", { name: /Options for School/ }).click();
  await page.getByRole("menuitem", { name: "Remove quick mark" }).click();
  await row.getByRole("button", { name: /Exam/ }).click();
  await expect(
    dialog.getByRole("combobox", { name: "Scope certainty" }),
  ).toHaveAttribute("value", "");
  await choose(
    dialog.getByRole("combobox", { name: "Scope certainty" }),
    "Tentative",
  );
  await action("Apply changes").click();
  await expect(page.locator(".examLine")).toContainText("Tentative · 1 topic");
  await page.getByLabel("Select chapter").check();
  const bar = page.getByRole("group", { name: "Selected topics" });
  await bar.getByRole("button", { name: "Exam actions" }).click();
  await page.getByRole("menuitem", { name: "Include in exam" }).click();
  await expect(page.locator(".examLine")).toContainText("Tentative · 3 topics");
  await action("Clear selection").click();
  await action("Topic b").click();
  await action("Select chapter up to here").click();
  await expect(bar).toContainText("2 selected");
  await bar.getByRole("button", { name: "Set personal learning" }).click();
  await page.getByRole("menuitem", { name: "Confident" }).click();
  await expect(page.locator(".chapterMeta")).toContainText("Confident 2 / 3");
  await page.getByLabel("Select chapter").check();
  await bar.getByRole("button", { name: "Add to plan" }).click({ timeout: 10000 });
  await dialog.getByRole("button", { name: "Add to plan" }).click({ timeout: 10000 });
  await expect(dialog).toHaveCount(0);
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.records.filter((r) => r.kind === "task")).toHaveLength(3);
  expect(backup.records.filter((r) => r.kind === "lesson")).toMatchObject([
    {
      id: "real",
      topicIds: ["a", "b"],
      caughtUpTopicIds: ["b"],
      attendance: "missed",
    },
  ]);
  expect(backup.records.filter((r) => r.kind === "exam")).toMatchObject([
    {
      id: "unknown",
      topicIds: ["a", "b", "c"],
      scopeStatus: "tentative",
      notes: "Keep these details",
    },
  ]);
  expect(backup.records.some((r) => r.kind === "topic" && r.schedule)).toBe(
    false,
  );
});
test("searchable setup and locked study use selected topic and keep a typed title", async ({
  page,
}) => {
  await fixture([...defaultSubjects(), baseTopic("velocity", "Velocity")]);
  await openWorkspace(page, "/planner");
  await page.locator(".plannerAddMenu summary").click();
  await page.locator(".plannerAddMenu").getByRole("menuitem", { name: "Study" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Study title").fill("Read first");
  await form
    .getByRole("combobox", { name: "Subject", exact: true })
    .selectOption(pure);
  await form.getByRole("button", { name: /Topic ·/ }).click();
  await form.getByLabel("Search topics").fill("vel");
  await form.getByRole("button", { name: "Velocity" }).click();
  await expect(form.getByLabel("Study title")).toHaveValue("Read first");
  await form.getByText(/Advanced ·/).click();
  await form.getByLabel("Start (optional)").fill("16:00");
  await form.getByLabel("Slot minutes").fill("45");
  await form.getByLabel("Lock time").check();
  await form.getByText("Save study").click();
  await expect(page.getByText("16:00 – 16:45")).toBeVisible();
  await page.getByRole("button", { name: "Edit Read first" }).click();
  await expect(form.getByLabel("Lock time")).toBeChecked();
  await form.getByText("Close").click();
  await page.locator(".inkButton").click();
  await page.locator(".ft-context-bar button").first().click();
  await page.getByRole("button", { name: "Pure Mathematics" }).click();
  await page.getByRole("button", { name: /Topic ·/ }).click();
  await page.getByLabel("Search topics").fill("vel");
  await page.getByRole("button", { name: "Velocity" }).click();
  await page.getByText("Start focus").click();
  await expect(page.getByText("Velocity", { exact: true })).toBeVisible();
});

test("stale topic and exam edits keep drafts and never overwrite competing changes", async ({
  page,
}) => {
  const topic = baseTopic("vectors", "Vectors");
  const second = baseTopic("angles", "Angles");
  const exam: Item<"exam"> = {
    id: "paper",
    title: "Mock paper",
    kind: "exam",
    track,
    subject: pure,
    created,
    scopeStatus: "tentative",
    topicIds: [topic.id],
  };
  await fixture([...defaultSubjects(), topic, second, exam]);
  await openWorkspace(page, subjectPath + "?exam=paper");
  await page.getByRole("button", { name: "Vectors", exact: true }).click();
  const note = page.getByRole("textbox", { name: "Study note" });
  await note.fill("My draft");
  await fixture([{ ...topic, studyNote: "Another edit" }]);
  await page.getByRole("button", { name: "Save now" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(note).toHaveValue("My draft");
  await page.getByRole("button", { name: "Edit exam scope" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: "Angles", exact: true }).check();
  await fixture([{ ...exam, title: "Revised paper" }]);
  await dialog.getByRole("button", { name: "Save exam" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(
    dialog.getByRole("checkbox", { name: "Angles", exact: true }),
  ).toBeChecked();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.locator(".examLine")).toContainText("Revised paper");
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.records.filter((r) => r.kind === "exam")).toEqual([
    { ...exam, title: "Revised paper" },
  ]);
  expect(
    backup.records.find(
      (t) =>
        t.kind === "topic" &&
        t.id === topic.id &&
        t.studyNote === "Another edit",
    )?.id,
  ).toBe(topic.id);
});

test("concurrent marks stay put and reconcile with the exported records across navigation", async ({
  page,
}, info) => {
  test.setTimeout(90000);
  await fixture(fullBook());
  await openWorkspace(page, subjectPath + "?chapter=c0-1");
  const sync = page.locator(".inkSync");
  const table = page.locator(".inkTable");
  await expect(page.locator(".inkDetail")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  let fail = false;
  await page.route("**/documents:commit*", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await new Promise((r) => setTimeout(r, 1100));
    if (fail) {
      return route.fulfill({
        status: 403,
        headers: { "access-control-allow-origin": "*" },
        json: {
          error: {
            status: "PERMISSION_DENIED",
            code: 403,
            message: "Change declined",
          },
        },
      });
    }
    await route.continue();
  });
  const mark = (row: number, label: string) =>
    page.locator("#row-c0-1-" + row + " button[aria-label^='" + label + "']");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const expectSameBox = (
    actual: { x: number; y: number; width: number; height: number } | null,
    expected: { x: number; y: number; width: number; height: number } | null,
  ) => {
    expect(actual).not.toBeNull();
    expect(expected).not.toBeNull();
    for (const key of ["x", "y", "width", "height"] as const) {
      expect(actual![key]).toBeCloseTo(expected![key], 1);
    }
  };
  const rect = await table.boundingBox();
  for (const n of [6, 7, 8, 9, 10]) await mark(n, "School").click();
  await expect(table.locator("[data-pending]")).toHaveCount(5);
  await expect(sync).toHaveText("Syncing 5 changes");
  expectSameBox(await table.boundingBox(), rect);
  await page.screenshot({ path: info.outputPath("pending.png") });
  expect(
    await page.evaluate(
      () =>
        !window.dispatchEvent(new Event("beforeunload", { cancelable: true })),
    ),
  ).toBe(true);
  await mark(6, "School").click();
  await mark(6, "School").click();
  await mark(7, "Class").click();
  await mark(8, "Me").click();
  await mark(9, "Exam").click();
  await mark(10, "Exam").click();
  await expect(page.locator(".inkDetail")).toHaveCount(0);
  await nav(page).getByText("Planner").click();
  await expect(sync).not.toHaveText("Synced");
  await nav(page).getByText("Studies").click();
  await expect(sync).toHaveText("Synced", { timeout: 45000 });
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  expectSameBox(await table.boundingBox(), rect);
  await expect(mark(8, "Me")).toHaveAccessibleName(/Confident/);
  await expect(mark(9, "Exam")).toHaveAttribute("aria-pressed", "true");
  await expect(mark(10, "Exam")).toHaveAttribute("aria-pressed", "true");
  fail = true;
  await mark(11, "Me").click();
  await expect(sync).toHaveText("Needs attention", { timeout: 25000 });
  await expect(mark(11, "Me")).toHaveAccessibleName(/Not started/);
  await page.screenshot({ path: info.outputPath("failed.png") });
  fail = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(sync).toHaveText("Synced", { timeout: 12000 });
  await page.reload();
  await expect(sync).toHaveText("Synced");
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  const quick = backup.records.filter(
    (r) => r.kind === "lesson" && r.quickCoverage,
  );
  expect(quick).toHaveLength(6);
  for (const lesson of quick)
    expect(lesson).toMatchObject({
      date: today,
      attendance: "unknown",
      caughtUpTopicIds: [],
    });
  expect(backup.records.find((r) => r.id === "exam")).toMatchObject({
    title: "Midyear paper",
    scopeStatus: "tentative",
    topicIds: ["c0-1-0", "c0-1-1", "c0-1-2", "c0-1-3", "c0-1-9", "c0-1-10"],
  });
  for (const n of [8, 11])
    expect(backup.records.find((r) => r.id === "c0-1-" + n)).toMatchObject({
      learning: "Confident",
    });
});

test("Studies reflow, keyboard, disclosure and draft continuity", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  const book = fullBook();
  const long = book.find((i) => i.id === "c0-1-0")!;
  if (long.kind === "topic")
    long.title =
      "දෛශික ප්‍රමාණය සහ දිශාව ගණනය කිරීම · Angular measurement and applications to multi-stage mathematical problems";
  const paper = book.find((i) => i.id === "exam")!;
  if (paper.kind === "exam")
    paper.title =
      "Second term · Progress assessment for advanced mathematical reasoning, techniques and applications";
  await fixture(book);
  await openWorkspace(page, subjectPath + "?chapter=c0-1");
  const shot = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath(name + ".png") });
    expect
      .soft(
        await page.evaluate(() => document.documentElement.scrollWidth),
        name,
      )
      .toBe(page.viewportSize()!.width);
  };
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (t) => localStorage.setItem("studyforge-theme", t),
      theme,
    );
    await page.reload();
    await expect(page.locator(".inkSync")).toHaveText("Synced");
    for (const [width, height] of [
      [1920, 1080],
      [1440, 900],
      [1280, 900],
      [1280, 720],
      [1024, 768],
      [768, 1024],
      [390, 844],
      [320, 780],
      [640, 450],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => scrollTo(0, 0));
      await shot(theme + "-" + width + "x" + height);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByText("Contents & search").click();
  const search = page.getByLabel("Search topics");
  await search.fill("   trigonoMETRY   triple   ");
  await shot("mobile-contents");
  await search.press("Enter");
  await expect(page.locator(".inkDetail h2")).toHaveText("Triple angles");
  const note = page.getByLabel("Study note", { exact: true });
  await note.fill("Draft · check the signs");
  await note.press("ArrowLeft");
  await shot("mobile-detail");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator(".sideDetail .inkDetail")).toBeVisible();
  await expect(note).toBeFocused();
  await expect(note).toHaveValue("Draft · check the signs");
  expect(
    await note.evaluate((el: HTMLTextAreaElement) => el.selectionStart),
  ).toBe(22);
  await page.evaluate(() => scrollTo(0, 0));
  const status = page.getByRole("combobox", { name: "Status", exact: true });
  await status.press("ArrowDown");
  await expect(status).toHaveAttribute("aria-expanded", "true");
  await shot("status");
  await status.press("End");
  await status.press("Escape");
  await expect(status).toBeFocused();
  await expect(status).toHaveText("Learning");
  await status.press("p");
  await status.press("Enter");
  await expect(status).toHaveText("Practicing");
  await expect(page.locator(".inkSync")).toHaveText("Synced");
  await page.getByRole("combobox", { name: "Selected exam" }).click();
  await shot("exam-picker");
  await page.locator(".studyTitle").click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Close details" }).click();
  await expect(page.locator(".inkDetail")).toHaveCount(0);
  await page.goBack();
  await expect(note).toHaveValue("Draft · check the signs");
  await page.goForward();
  await expect(page.locator(".inkDetail")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".inkTable")).toBeVisible();
  await expect(page.locator(".inkDetail")).toHaveCount(0);
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.getByLabel("Select Half angles", { exact: true }).check();
  await page.getByRole("button", { name: "Select range", exact: true }).click();
  await page.getByLabel("Select Sum to product", { exact: true }).check();
  await expect(
    page.getByRole("group", { name: "Selected topics" }),
  ).toContainText("4 selected");
  expect(
    await page
      .getByLabel("Select chapter")
      .evaluate((el: HTMLInputElement) => el.indeterminate),
  ).toBe(true);
  await shot("forced");
});

test("a repeated transaction recognizes its quick ID, protects repurposed lessons and keeps a concurrent review", async ({
  page,
}) => {
  const [topic, event] = dueTopic("enrolled", "Sequences");
  await fixture([...defaultSubjects(), topic, event]);
  await openWorkspace(page, "/settings");
  const quick = await quickLesson(topic, "school", today);
  const conflicts = await page.evaluate(
    async ({ uid, topic, quick, today }) => {
      const url = "/src/store.ts";
      const { cloudRepository } = (await import(
        url
      )) as typeof import("../../src/store");
      const repo = cloudRepository(uid);
      const add = {
        kind: "coverage" as const,
        topics: [topic],
        before: [],
        after: [quick],
      };
      await repo.commitMark(add);
      await repo.commitMark(add);
      const history = {
        ...quick,
        attendance: "missed" as const,
        notes: "Historical lesson",
      };
      delete history.quickCoverage;
      await repo.put(history, quick);
      const errors = [];
      for (const change of [
        { ...add, before: [quick], after: [] },
        { ...add, after: [{ ...quick, id: quick.id + "-1" }] },
      ]) {
        try {
          await repo.commitMark(change);
        } catch (e) {
          errors.push(String(e));
        }
      }
      await repo.put({ ...topic, studyNote: "Keep my signs" }, topic);
      await repo.commitReview({
        topicId: topic.id,
        expected: 1,
        date: today,
        outcome: "Struggled",
        intervals: [1, 3, 7, 14, 30, 60, 90],
        eventId: "next-review",
      });
      const learn = {
        kind: "learning" as const,
        topics: [topic],
        before: [topic],
        after: [
          {
            ...topic,
            learning: "Confident" as const,
            status: "Completed" as const,
          },
        ],
      };
      await repo.commitMark(learn);
      try {
        await repo.commitMark({
          ...learn,
          after: [{ ...topic, learning: "Learning", status: "Learning" }],
        });
      } catch (e) {
        errors.push(String(e));
      }
      return errors;
    },
    { uid, topic, quick, today },
  );
  expect(conflicts).toEqual([
    expect.stringContaining("changed on another device"),
    expect.stringContaining("Coverage already exists"),
    expect.stringContaining("changed on another device"),
  ]);
  await page.reload();
  await expect(page.locator(".inkSync")).toHaveText("Synced");
  const { backup } = await exportBackup(page);
  expect(backup.records.filter((r) => r.kind === "lesson")).toMatchObject([
    { id: quick.id, attendance: "missed", notes: "Historical lesson" },
  ]);
  expect(backup.records.find((r) => r.id === topic.id)).toMatchObject({
    studyNote: "Keep my signs",
    learning: "Confident",
    revisionSeq: 2,
    schedule: { lastEventId: "next-review" },
  });
});

test("Class requires opt-in and a competing exam edit requires explicit reapply", async ({
  page,
}) => {
  test.setTimeout(60000);
  const exam: Item<"exam"> = {
    kind: "exam",
    id: "exam",
    title: "Paper A",
    created,
    track,
    subject: pure,
    scopeStatus: "tentative",
    topicIds: ["a"],
    series: "School",
  };
  await fixture([
    ...defaultSubjects(),
    { ...defaultPreferences([]), tuitionEnabled: { [pure]: false } },
    baseTopic("a", "Angles"),
    baseTopic("b", "Bearings"),
    baseTopic("c", "Circles"),
    exam,
  ]);
  await openWorkspace(page, subjectPath);
  const row = page.locator("#row-b"),
    sync = page.locator(".inkSync");
  await page.context().setOffline(true);
  await expect(sync).toHaveText("Offline");
  await row.getByRole("button", { name: /School · Unknown/ }).click();
  await expect(page.locator(".inkFeedback")).toContainText("Reconnect");
  await page.getByRole("button", { name: "Dismiss", exact: true }).click();
  await page.context().setOffline(false);
  await expect(sync).toHaveText("Synced", { timeout: 15000 });
  await row.getByRole("button", { name: /Class · Tracking off/ }).click();
  await page
    .getByRole("button", { name: "Enable Class tracking", exact: true })
    .click();
  await expect(
    row.getByRole("button", { name: /Class · Unknown/ }),
  ).toBeVisible();
  await expect(sync).toHaveText("Synced");
  let changed = false;
  await page.route("**/documents:commit*", async (route) => {
    if (!changed && route.request().method() === "POST") {
      changed = true;
      await fixture([
        {
          ...exam,
          title: "Revised paper",
          notes: "New details",
          topicIds: ["a", "c"],
        },
      ]);
    }
    await route.continue();
  });
  await row.getByRole("button", { name: /Exam · Include/ }).click();
  await expect(sync).toHaveText("Needs attention", { timeout: 20000 });
  await expect(page.locator(".syncNotice")).toContainText("Revised paper");
  await page.getByRole("button", { name: "Reapply" }).click({ timeout: 5000 });
  await expect(sync).toHaveText("Synced", { timeout: 10000 });
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.records.filter((r) => r.kind === "exam")).toMatchObject([
    {
      id: "exam",
      title: "Revised paper",
      notes: "New details",
      series: "School",
      scopeStatus: "tentative",
      topicIds: ["a", "b", "c"],
    },
  ]);
  expect(backup.records.filter((r) => r.kind === "lesson")).toHaveLength(0);
});

test("search preserves grade disclosures, selection follows the subject and planning uses the open topic", async ({
  page,
}, info) => {
  await fixture(fullBook());
  await page.setViewportSize({ width: 1280, height: 900 });
  await openWorkspace(page, subjectPath + "?chapter=c0-1");
  const otherGrade = page
    .locator(".chapters details")
    .filter({ hasText: "Grade 13" });
  await otherGrade.locator("summary").click();
  const search = page.getByLabel("Search topics");
  await search.fill("triple angles");
  await expect(page.locator(".findResults")).toContainText("1 result");
  await search.press("Escape");
  await expect(otherGrade).toHaveJSProperty("open", true);
  await page.getByLabel("Select Half angles", { exact: true }).check();
  await page
    .locator(".chapters")
    .getByText("Functions", { exact: true })
    .click();
  const selection = page.getByRole("group", { name: "Selected topics" });
  await expect(selection).toContainText("1 hidden");
  await selection.getByRole("button", { name: /1 selected/ }).click();
  await expect(selection.getByRole("listitem")).toContainText("Half angles");
  await page.keyboard.press("Escape");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("link", { name: "Physics", exact: true }).click();
  await expect(selection).toHaveCount(0);
  await search.fill("Triple angles");
  await search.press("Enter");
  const detail = page.locator(".inkDetail");
  await detail.getByRole("button", { name: "Add to plan" }).click();
  const plan = detail.getByRole("dialog", { name: "Add to plan" });
  await expect(plan.getByLabel("Date")).toHaveValue(today);
  await expect(plan.getByLabel("Minutes")).toHaveValue("30");
  await choose(
    plan.getByRole("combobox", { name: "Plan purpose" }),
    "Practicing",
  );
  await page.screenshot({ path: info.outputPath("topic-plan.png") });
  await plan.getByRole("button", { name: "Add study" }).click();
  await expect(plan).toBeHidden();
  await expect(page.locator(".inkSync")).toHaveText("Synced");
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const { backup } = await exportBackup(page);
  expect(
    backup.records.filter((i) => i.kind === "task" && i.topic === "c0-1-5"),
  ).toMatchObject([{ minutes: 30, date: today, purpose: "Practicing" }]);
});

test("Academic Ink dated corrections, catch-up and direct learning", async ({
  page,
}) => {
  test.setTimeout(60000);
  const date = shiftDay(today, -2);
  await fixture([
    ...defaultSubjects(),
    ...dueTopic("a", "Angles"),
    baseTopic("b", "Lines"),
    {
      kind: "lesson",
      id: "shared",
      subject: pure,
      created,
      track,
      source: "school",
      attendance: "attended",
      date,
      topicIds: ["a", "b"],
      caughtUpTopicIds: [],
      notes: "Keep me",
    },
  ]);
  await openWorkspace(page, subjectPath);
  const row = page.locator("#row-a"),
    dialog = page.getByRole("dialog");
  const menu = row.getByRole("button", { name: /Options for School/ });
  const item = (name: string) =>
    page.getByRole("menuitem", { name, exact: true });
  const sync = () => expect(page.locator(".inkSync")).toHaveText("Synced");
  await menu.press("ArrowDown");
  await expect(item("Mark missed")).toBeFocused();
  await page.keyboard.press("Enter");
  const day = dialog.getByLabel("Lesson date");
  await expect(day).toHaveValue(today);
  await expect(day).toHaveAttribute("max", today);
  await day.fill(date);
  await dialog.getByLabel("Optional note").fill("Absent");
  await expect(dialog).toContainText("Only selected topics");
  await dialog.getByRole("button", { name: "Confirm correction" }).click();
  await expect(
    row.getByRole("button", { name: /School .* Missed/ }),
  ).toBeVisible();
  await sync();
  await menu.click();
  await item("Mark caught up").click();
  await expect(
    row.getByRole("button", { name: /School .* Caught up/ }),
  ).toBeVisible();
  await sync();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    row.getByRole("button", { name: /School .* Missed/ }),
  ).toBeVisible();
  await sync();
  await row.getByRole("button", { name: /School .* Missed/ }).click();
  await expect(dialog).toContainText("Absent");
  await dialog.getByRole("button", { name: "Mark caught up" }).click();
  await sync();
  await menu.click();
  await item("Undo catch-up").click();
  await sync();
  const me = row.getByRole("button", { name: /Learning options/ });
  await me.click();
  await page.keyboard.press("Escape");
  await expect(me).toBeFocused();
  for (const state of ["Learning", "Not started", "Confident", "Practicing"]) {
    await me.click();
    await item(state).click();
    await expect(
      row.getByRole("button", { name: /^Me / }),
    ).toHaveAccessibleName(new RegExp(state));
    await sync();
  }
  await expect(row.getByRole("checkbox")).not.toBeChecked();
  await page.reload();
  await expect(
    row.getByRole("button", { name: /School .* Missed/ }),
  ).toBeVisible();
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  const ls = backup.records.filter((r) => r.kind === "lesson");
  expect(ls).toHaveLength(2);
  expect(ls).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: "shared",
        topicIds: ["b"],
        attendance: "attended",
        notes: "Keep me",
      }),
      expect.objectContaining({
        topicIds: ["a"],
        attendance: "missed",
        caughtUpTopicIds: [],
        notes: "Keep me\nAbsent",
      }),
    ]),
  );
  expect(backup.records.find((r) => r.id === "a")).toMatchObject({
    learning: "Practicing",
    schedule: dueTopic("a", "Angles")[0].schedule,
  });
});

test("Academic Ink bulk Class operations affect only selected topics", async ({
  page,
}) => {
  test.setTimeout(60000);
  await fixture([
    ...defaultSubjects(),
    ...["a", "b", "c"].map((id) => baseTopic(id, "Topic " + id)),
  ]);
  await openWorkspace(page, subjectPath);
  await page.getByLabel("Select Topic a", { exact: true }).check();
  await page.getByLabel("Select Topic c", { exact: true }).check();
  const bar = page.getByRole("group", { name: "Selected topics" });
  const act = async (name: string) => {
    await bar.getByRole("button", { name: "Class actions" }).click();
    await page.getByRole("menuitem", { name, exact: true }).click();
  };
  const dialog = page.getByRole("dialog");
  const sync = () => expect(page.locator(".inkSync")).toHaveText("Synced");
  await act("Mark covered");
  await sync();
  await act("Mark missed");
  await dialog.getByLabel("Lesson date").fill(shiftDay(today, -3));
  await dialog.getByRole("button", { name: "Mark as missed" }).click();
  await expect(
    page.getByRole("button", { name: /^Class .* Missed/ }),
  ).toHaveCount(2);
  await sync();
  await act("Mark caught up");
  await dialog.getByRole("checkbox", { name: /Topic c/ }).uncheck();
  await dialog.getByRole("button", { name: "Mark caught up" }).click();
  await sync();
  await act("Remove quick marks");
  await dialog.getByRole("button", { name: "Apply changes" }).click();
  await sync();
  await page.reload();
  for (const [id, status] of [
    ["a", "Caught up"],
    ["b", "Unknown"],
    ["c", "Missed"],
  ]) {
    await expect(
      page.locator("#row-" + id).getByRole("button", { name: /^Class / }),
    ).toHaveAccessibleName(new RegExp(status));
  }
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.records.filter((r) => r.kind === "lesson")).toHaveLength(2);
});

test("Studies shortcuts keep scope and save real revisions, notes and plans", async ({
  page,
}) => {
  test.setTimeout(60000);
  const chapter = baseTopic("chapter", "Mechanics");
  const [topic, event] = dueTopic("speed", "Speed");
  await fixture([
    ...defaultSubjects(),
    chapter,
    { ...topic, parent: chapter.id },
    event,
    { ...baseTopic("motion", "Motion"), parent: chapter.id },
    {
      kind: "exam",
      id: "paper",
      title: "Mock",
      subject: pure,
      track,
      created,
      scopeStatus: "tentative",
      topicIds: ["speed"],
    },
  ]);
  await openWorkspace(page, subjectPath + "?exam=paper");
  const search = page.getByLabel("Search topics");
  await search.fill("Mechanics");
  await search.press("Enter");
  await expect(page.locator(".chapterTitle h2")).toHaveText("Mechanics");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("1 review due").click();
  await expect(page.locator(".inkTable tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: /^Revision .* Speed/ }).click();
  await button("Record completed revision").click();
  await button("Struggled").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button("All topics").click();
  await button("Examination actions").click();
  await page.getByRole("menuitem", { name: "Edit exam details" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Mock two");
  await button("Save exam").click();
  await expect(dialog).toHaveCount(0);
  await button("Motion").click();
  await page.getByLabel("Study note", { exact: true }).fill("Check the units");
  await expect(page.locator(".noteState")).toContainText("Saved");
  await page
    .locator(".inkDetail")
    .getByRole("button", { name: "Add to plan" })
    .click();
  await button("Tomorrow").click();
  await button("60m").click();
  await button("Add study").click();
  await expect(page.locator(".inkDetail")).toContainText("View Planner");
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.records.find((t) => t.id === "paper")).toMatchObject({
    title: "Mock two",
    scopeStatus: "tentative",
    topicIds: ["speed"],
  });
  expect(backup.records.find((t) => t.id === "motion")).toMatchObject({
    studyNote: "Check the units",
  });
  expect(backup.records.find((t) => t.kind === "task")).toMatchObject({
    topic: "motion",
    minutes: 60,
    date: shiftDay(today, 1),
  });
  expect(
    backup.records.find((t) => t.kind === "topicReview" && t.id !== event.id),
  ).toMatchObject({ topic: "speed", outcome: "Struggled", sequence: 2 });
});

test("MVP Planner shows actual paused study, protects tuition on absence, and reloads", async ({ page }, info) => {
  await openWorkspace(page, "/planner");
  await expect(page.getByRole("heading", { name: "Planner" })).toBeVisible();
  await expect(page.getByText("No outstanding study work.", { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("planner-empty.png"), fullPage: true, animations: "disabled" });

  const tuition: Item<"commitment"> = {
    id: "physics-tuition", kind: "commitment", track, created, title: "Physics tuition",
    subject: defaultSubjects()[2].id, activity: "tuition",
    rules: [{ from: today, weekday: weekdayOf(today), startMinute: 900, durationMinutes: 60, fixed: true,
      travel: { estimateMinutes: 40, afterMinutes: 40 } }],
  };
  const lessonTopic: Item<"topic"> = { ...baseTopic("forces", "Forces and motion"), subject: tuition.subject! };
  const plan: Item<"task"> = {
    id: "assigned-practice", kind: "task", track, created, title: "Forces practice", date: today,
    priority: "Normal", purpose: "Practicing", topic: lessonTopic.id, subject: tuition.subject,
    startMinute: 1050, slotMinutes: 60, minutes: 60,
  };
  const [reviewTopic, history] = dueTopic("calculus-review", "Calculus review");
  await fixture([tuition, lessonTopic, plan, reviewTopic, history, {
    ...defaultPreferences([]), created, dayOverrides: { [today]: "school" },
  }, {
    id: "earlier-study", kind: "session", track, created, subject: tuition.subject!,
    topic: lessonTopic.id, started: colomboTime(today, "16:00"), ended: colomboTime(today, "16:30"),
    seconds: 1500, paused: 300, mode: "Manual", purpose: "Learning",
  }, {
    id: "planner-day-" + today, kind: "plannerDay", track, created, date: today,
    startMinute: 960, endMinute: 1320, focusBudgetMinutes: 180, blockMinutes: 30, breakMinutes: 5,
  }]);
  const timeline = page.getByLabel("Daily timeline");
  await expect(timeline.getByText("Physics tuition", { exact: true })).toBeVisible();
  await expect(timeline.getByText("Travel after Physics tuition")).toBeVisible();
  await expect(timeline.getByText("School and commute")).toBeVisible();
  await expect(timeline.getByText("25m active")).toBeVisible();
  await page.getByText("Availability and replan", { exact: true }).click();
  await page.getByLabel("Day type").selectOption("absent");
  await page.getByRole("button", { name: "Save day type" }).click();
  await expect(timeline.getByText("School and commute")).toHaveCount(0);
  await expect(timeline.getByText("Physics tuition", { exact: true })).toBeVisible();
  await page.getByText("Availability and replan", { exact: true }).click();

  await timeline.getByRole("button", { name: "Study Forces practice" }).click();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const paused = await page.getByLabel("Focus time", { exact: true }).textContent();
  await page.reload();
  await expect(page.getByLabel("Focus time", { exact: true })).toHaveText(paused!);
  // Allow the real paused interval to exceed the ledger's one-second resolution.
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText(paused!);
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  await expect(page.getByText(/Session saved/)).toBeVisible();
  await page.goto("/planner");
  await expect(page.getByText("Planned as Forces practice")).toHaveCount(1);
  await page.reload();
  await expect(page.getByText("Planned as Forces practice")).toHaveCount(1);
  await page.screenshot({ path: info.outputPath("planner-populated.png"), fullPage: true, animations: "disabled" });

  await page.goto("/progress?tab=history");
  await expect(page.getByRole("heading", { name: "Study history" })).toBeVisible();
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  const sessions = backup.records.filter((item) => item.kind === "session");
  expect(sessions).toHaveLength(2);
  const saved = sessions.find((item) => item.planId === plan.id);
  expect(saved?.intervals).toHaveLength(2);
  expect(saved?.paused).toBeGreaterThan(0);
  expect(backup.records.some((item) => item.kind === "lesson")).toBe(false);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/planner");
  await expect(page.getByText("Planned as Forces practice")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
  await page.screenshot({ path: info.outputPath("planner-mobile.png"), fullPage: true, animations: "disabled" });
});

test("MVP missed tuition retains one recovery through scheduled and split Focus sessions", async ({ page }, info) => {
  const series: Item<"commitment"> = {
    id: "algebra-tuition", kind: "commitment", track, created, title: "Algebra class",
    subject: pure, activity: "tuition",
    rules: [{ from: today, weekday: weekdayOf(today), startMinute: 930, durationMinutes: 60, fixed: true }],
  };
  const first = baseTopic("factorisation", "Factorisation");
  const second = baseTopic("quadratics", "Quadratics");
  await fixture([...defaultSubjects(), series, first, second]);
  await openWorkspace(page, "/planner");
  await page.getByLabel("Daily timeline").getByRole("button", { name: "Edit Algebra class" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Coverage", exact: true }).click();
  await dialog.getByLabel("Factorisation", { exact: true }).check();
  await dialog.getByLabel("Quadratics", { exact: true }).check();
  await dialog.getByText("Recovery resource and estimate").click();
  await dialog.getByLabel("Recording or resource URL").fill("https://example.com/class-recording");
  await dialog.getByLabel("Estimated recovery minutes").fill("35");
  await dialog.getByRole("button", { name: "Save lesson" }).click();
  await expect(dialog.getByLabel("Outcome")).toHaveValue("");
  await dialog.getByLabel("Outcome").selectOption("missed");
  await dialog.getByRole("button", { name: "Save outcome" }).click();
  await expect(dialog).toHaveCount(0);
  const recovery = page.locator(".plannerWorkItem").filter({ hasText: "Missed lesson recovery" });
  await expect(recovery).toHaveCount(1);
  await recovery.getByRole("button", { name: "Schedule" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Start (optional)").fill("20:00");
  await dialog.getByLabel("Slot minutes").fill("35");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel("Daily timeline").getByRole("button", { name: /Study Factorisation|Study Quadratics/ }).click();
  await expect(page.getByRole("link", { name: "Open recording or lesson resource" })).toBeVisible();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  await page.getByLabel("Recovered Factorisation").check();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: info.outputPath("focus-recovery.png"), fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "Save study session" }).click();
  await expect(page.getByText(/Session saved/)).toBeVisible();
  await page.goto("/");
  const followup = page.locator("section").filter({ has: page.getByRole("heading", { name: "Academic follow-up" }) });
  await expect(followup.getByText("Quadratics", { exact: true })).toBeVisible();
  await followup.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  await page.getByLabel("Recovered Quadratics").check();
  await page.getByRole("button", { name: "Save study session" }).click();
  await expect(page.getByText(/Session saved/)).toBeVisible();
  await page.goto("/planner");
  await expect(page.getByLabel("Daily timeline").getByText("Missed", { exact: true })).toBeVisible();
  await expect(page.locator(".plannerWorkItem").filter({ hasText: "Missed lesson recovery" })).toHaveCount(0);
});

test("MVP weekly paper keeps its occurrence through writing, corrections and later marks", async ({ page }, info) => {
  const originalDate = shiftDay(today, -1);
  const series: Item<"commitment"> = {
    id: "weekly-algebra", kind: "commitment", track, created, title: "Weekly algebra paper",
    subject: pure, activity: "paper",
    rules: [{ from: originalDate, weekday: weekdayOf(originalDate), durationMinutes: 60, fixed: false }],
  };
  const id = series.id + "-" + originalDate;
  await fixture([...defaultSubjects(), series]);
  await openWorkspace(page, "/planner?date=" + originalDate + "&occurrence=" + id);
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Date", { exact: true }).fill(today);
  await dialog.getByLabel("Start time", { exact: true }).fill("19:00");
  await dialog.getByRole("button", { name: "Save this occurrence" }).click();
  await expect(dialog).toHaveCount(0);

  await page.goto("/planner?date=" + today);
  await page.getByLabel("Daily timeline").getByRole("button", { name: "Edit Weekly algebra paper" }).click();
  await dialog.getByLabel("Outcome").selectOption("written");
  await dialog.getByLabel("Actual minutes in total").fill("50");
  await dialog.getByRole("button", { name: "Save outcome" }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto("/progress?tab=assessments");
  const paper = page.locator("#assessment-result-" + id);
  await expect(paper.getByText("Marks pending")).toBeVisible();
  await expect(paper.getByRole("button", { name: /Correction pending/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath("paper-with-marks-pending.png"), fullPage: true, animations: "disabled" });

  await page.goto("/planner?date=" + today + "&correction=result-" + id);
  await dialog.getByLabel("Start (optional)").fill("20:15");
  await dialog.getByLabel("Slot minutes").fill("25");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByLabel("Daily timeline").getByRole("button", { name: /Study Correct Weekly algebra paper/ }).click();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  await page.getByLabel("Mark corrections complete").check();
  await page.getByRole("button", { name: "Save study session" }).click();
  await expect(page.getByText(/Session saved/)).toBeVisible();

  await page.goto("/progress?tab=assessments");
  await paper.getByRole("button", { name: "Edit Weekly algebra paper" }).click();
  await dialog.getByLabel("Marks received").fill("74");
  await dialog.getByLabel("Maximum marks").fill("100");
  await dialog.getByRole("button", { name: "Save assessment" }).click();
  await expect(paper.getByText("74 / 100")).toBeVisible();
  await expect(paper.getByText(/Corrections finished/)).toBeVisible();
  await expect(paper.getByRole("link", { name: "Plan retest" })).toBeVisible();
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.records.filter((item) => item.kind === "assessment")).toMatchObject([
    { id: "result-" + id, occurrence: id, date: today, score: 74, maximum: 100, correction: { completedOn: today } },
  ]);
  expect(backup.records.find((item) => item.id === id)).toMatchObject({ originalDate, placement: { date: today }, outcome: "written" });
  expect(backup.records.filter((item) => item.kind === "session")).toMatchObject([
    { paperStudy: { assessment: "result-" + id, activity: "correction" } },
  ]);
});

test("MVP review completed from Today resolves its future Planner placement", async ({ page }, info) => {
  const [topic, review] = dueTopic("vectors-review", "Vectors review");
  const date = shiftDay(today, 2);
  const task: Item<"task"> = {
    id: "planned-vectors-review", kind: "task", track, created,
    title: topic.title, date, subject: pure, topic: topic.id,
    revisionCycle: 1, purpose: "Revising", priority: "Normal", startMinute: 1110, slotMinutes: 20, minutes: 20,
  };
  await fixture([...defaultSubjects(), topic, review, task]);
  await openWorkspace(page, "/planner?date=" + date);
  const timeline = page.getByLabel("Daily timeline");
  await expect(timeline.getByRole("button", { name: "Study Vectors review" })).toBeVisible();
  await page.goto("/");
  const queue = page.locator("section").filter({ has: page.getByRole("heading", { name: "Due for revision" }) });
  await queue.getByRole("button", { name: /Review now|Start review|^Review$/ }).click();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  await page.getByText("Choose a different date", { exact: true }).click();
  const next = shiftDay(today, 5);
  await page.getByLabel("Next revision date").fill(next);
  await page.screenshot({ path: info.outputPath("revision-approval.png"), fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: /^Confident/ }).click();
  await expect(page.getByText(/Session saved/)).toBeVisible();
  await page.goto("/planner?date=" + date);
  await expect(timeline.getByText("Review resolved")).toBeVisible();
  await expect(timeline.getByRole("button", { name: "Study Vectors review" })).toHaveCount(0);
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.records.filter((item) => item.kind === "topicReview")).toHaveLength(2);
  expect(backup.records.find((item) => item.id === topic.id)).toMatchObject({ revisionSeq: 2, schedule: { due: next } });
});

test("MVP compulsory recording uses the actual ledger and remains pending after partial viewing", async ({ page }, info) => {
  const series: Item<"commitment"> = {
    id: "compulsory-recording", kind: "commitment", track, created, title: "Required algebra recording",
    subject: pure, activity: "required-recording",
    rules: [{ from: today, weekday: weekdayOf(today), durationMinutes: 35, fixed: false }],
  };
  const id = series.id + "-" + today;
  await fixture([...defaultSubjects(), series]);
  await openWorkspace(page, "/planner");
  const work = page.locator(".plannerWorkItem").filter({ hasText: series.title });
  await expect(work).toHaveCount(1);
  await work.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  await page.getByRole("button", { name: "Save study session" }).click();
  await expect(page.getByText(/Session saved/)).toBeVisible();

  await page.goto("/planner?occurrence=" + id);
  const occurrenceDialog = page.getByRole("dialog");
  await expect(occurrenceDialog).toContainText("Viewing recorded in Focus");
  await occurrenceDialog.getByRole("button", { name: "Close" }).click();
  await page.goto("/planner");
  await expect(work).toHaveCount(1);
  await expect(page.getByLabel("Daily timeline").getByText("Formal instruction", { exact: true })).toBeVisible();
  await work.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  await page.getByLabel("Finish recording").check();
  await page.getByRole("button", { name: "Save study session" }).click();
  await expect(page.getByText(/Session saved/)).toBeVisible();
  await page.goto("/planner?occurrence=" + id);
  await expect(occurrenceDialog).toContainText("Completed in Focus");
  await occurrenceDialog.getByRole("button", { name: "Close" }).click();
  await page.goto("/planner");
  await expect(work).toHaveCount(0);
  await expect(page.getByLabel("Daily timeline").getByText("Formal instruction", { exact: true })).toHaveCount(2);
  await expect(page.getByText("Independent study", { exact: false }).filter({ hasText: "0m" }).first()).toBeVisible();
  await page.screenshot({ path: info.outputPath("planner-recording-actuals.png"), fullPage: true, animations: "disabled" });
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  const sessions = backup.records.filter((item) => item.kind === "session");
  expect(sessions).toHaveLength(2);
  expect(sessions.every((item) => item.work?.id === id && item.classification === "formal-class")).toBe(true);
  expect(sessions.filter((item) => item.resolved)).toHaveLength(1);
});

test("MVP learning saves one actual session and one approved first revision", async ({ page }) => {
  const topic = baseTopic("first-limits", "Limits");
  const task: Item<"task"> = {
    id: "learn-limits", kind: "task", track, created, title: "Learn limits", date: today,
    subject: pure, topic: topic.id, priority: "Normal", purpose: "Learning",
    startMinute: 1130, slotMinutes: 20, minutes: 20,
  };
  await fixture([...defaultSubjects(), topic, task]);
  await openWorkspace(page, "/planner");
  await page.getByLabel("Daily timeline").getByRole("button", { name: "Study Learn limits" }).click();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  await page.getByLabel("Mark as learned").check();
  const approved = shiftDay(today, 4);
  await page.getByLabel("Choose a different date").fill(approved);
  await page.getByRole("button", { name: "Save session and revision date" }).click();
  await expect(page.getByText(/Session saved/)).toBeVisible();
  await page.goto("/planner?date=" + approved);
  await expect(page.locator(".plannerWorkItem").filter({ hasText: "Revision due" })).toHaveCount(1);
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  const sessions = backup.records.filter((item) => item.kind === "session");
  const reviews = backup.records.filter((item) => item.kind === "topicReview");
  expect(sessions).toHaveLength(1);
  expect(reviews).toMatchObject([{ topic: topic.id, outcome: "Learned", sessionId: sessions[0].id, approvedDue: approved }]);
  expect(sessions[0].reviewId).toBe(reviews[0].id);
  expect(backup.records.filter((item) => item.kind === "learningEvidence")).toMatchObject([{
    topicIdentity: topic.id, source: "enrollment", sessionId: sessions[0].id,
    previous: "Not started", resulting: "Practicing",
  }]);
});

test("MVP manual history changes update Planner and independent study", async ({ page }) => {
  const date = shiftDay(today, -2);
  await openWorkspace(page, "/timer");
  await page.getByRole("button", { name: "Manual entry" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Date", { exact: true }).fill(date);
  await dialog.getByLabel("Start time (Colombo)").fill("14:45");
  await dialog.getByLabel("Minutes", { exact: true }).fill("20");
  await dialog.getByRole("button", { name: "Save study session" }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto("/planner?date=" + date);
  const timeline = page.getByLabel("Daily timeline");
  await expect(timeline.getByText("14:45 – 15:05")).toBeVisible();
  await expect(page.locator(".plannerSummary")).toContainText("20m Independent study");

  await page.goto("/progress?tab=history");
  await page.getByRole("button", { name: "Edit study session" }).click();
  await dialog.getByLabel("Minutes", { exact: true }).fill("30");
  await dialog.getByRole("button", { name: "Save study session" }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto("/planner?date=" + date);
  await expect(timeline.getByText("14:45 – 15:15")).toBeVisible();
  await expect(page.locator(".plannerSummary")).toContainText("30m Independent study");

  await page.goto("/progress?tab=history");
  page.once("dialog", (confirmation) => void confirmation.accept());
  await page.getByRole("button", { name: "Delete study session" }).click();
  await expect(page.getByRole("button", { name: "Delete study session" })).toHaveCount(0);
  await page.goto("/planner?date=" + date);
  await expect(page.locator(".plannerSummary")).toContainText("0m Independent study");
});

test("Focus timer ownership protects a frozen draft across tabs", async ({ page, context }) => {
  const topic = baseTopic("timer-owner-topic", "Timer ownership topic");
  await fixture([...defaultSubjects(), topic]);
  const key = `studyforge-timer-${uid}`;
  await openWorkspace(page, "/timer");
  await expect(page.getByRole("button", { name: "Start focus", exact: true })).toBeVisible();
  const secondary = await context.newPage();
  await secondary.goto("/timer");
  await expect(secondary.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  await expect(secondary.getByRole("heading", { name: "Timer is controlled in another tab" })).toBeVisible();
  await expect(secondary.getByRole("button", { name: "Start focus" })).toHaveCount(0);
  await expect(secondary.getByRole("button", { name: "Finish & log", exact: true })).toHaveCount(0);
  await expect(secondary.getByRole("button", { name: "Pause", exact: true })).toHaveCount(0);
  await expect(secondary.getByRole("button", { name: "Discard timer", exact: true })).toHaveCount(0);
  await expect(secondary.getByLabel("Purpose", { exact: true })).toHaveCount(0);
  await expect(secondary.getByRole("button", { name: "Manual entry", exact: true })).toBeVisible();
  await expect(secondary.getByRole("button", { name: "Save study session" })).toHaveCount(0);
  await secondary.getByRole("button", { name: "Manual entry", exact: true }).click();
  await expect(secondary.getByRole("dialog")).toBeVisible();
  await secondary.getByRole("button", { name: "Close", exact: true }).click();
  await expect(secondary.getByRole("dialog")).toHaveCount(0);

  await page.locator(".ft-context-bar button").first().click();
  await page.getByRole("button", { name: /Topic · General subject study/ }).click();
  await page.getByRole("searchbox", { name: "Search topics" }).fill(topic.title);
  await page.getByRole("button", { name: topic.title, exact: true }).click();
  await page.getByRole("button", { name: "Start focus", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save study session", exact: true })).toBeVisible();
  const original = await page.evaluate((storageKey) => localStorage.getItem(storageKey), key);
  const sessionId = JSON.parse(original!).state.finish.sessionId;
  expect(JSON.parse(original!).state.active.id).toBe(sessionId);
  expect(JSON.parse(original!).state.active.runMono).toBeNull();
  expect(await secondary.evaluate((storageKey) => localStorage.getItem(storageKey), key)).toBe(original);

  await page.reload();
  await expect(page.getByRole("button", { name: "Save study session", exact: true })).toBeVisible();
  expect(
    await page.evaluate((storageKey) => JSON.parse(localStorage.getItem(storageKey)!).state.finish.sessionId, key),
  ).toBe(sessionId);

  await page.close();
  await secondary.getByRole("button", { name: "Retry timer control" }).first().click();
  await expect(secondary.getByRole("button", { name: "Save study session", exact: true })).toBeVisible();
  expect(
    await secondary.evaluate((storageKey) => JSON.parse(localStorage.getItem(storageKey)!).state.finish.sessionId, key),
  ).toBe(sessionId);
  await secondary.getByRole("button", { name: "Save study session", exact: true }).click();
  await expect(secondary.getByText(/Session saved\./)).toBeVisible();

  expect(
    await secondary.evaluate((storageKey) => {
      const state = JSON.parse(localStorage.getItem(storageKey)!).state;
      return { active: state.active, finish: state.finish };
    }, key),
  ).toEqual({ active: null, finish: null });
  const environment = await initializeTestEnvironment({ projectId: "demo-studyforge" });
  try {
    await environment.withSecurityRulesDisabled(async (testContext) => {
      const saved = await getDocs(
        collection(testContext.firestore(), "users", uid, "records"),
      );
      expect(saved.docs.filter((record) => record.id === sessionId)).toHaveLength(1);
    });
  } finally {
    await environment.cleanup();
  }
  await expect(secondary.getByRole("button", { name: "Save study session", exact: true })).toHaveCount(0);
});

test("Notebook Intelligence saves a weighted target, records learning atomically and preserves tab filters", async ({ page }, info) => {
  const topic = {
    ...baseTopic("notebook-weighted-concept", "Classifying real numbers"),
    curriculumKey: "nie-al-2017/pure/1.1–1.2/classifying-real-numbers",
  };
  const nextConcept = { ...baseTopic("notebook-next-concept", "Recurring decimals"),
    curriculumKey: "nie-al-2017/pure/1.1\u20131.2/recurring-decimals" };
  const deadline = shiftDay(today, 14);
  await fixture([...defaultSubjects(), topic, nextConcept, {
    kind: "plannerDay", id: "planner-day-" + deadline, track, created, date: deadline,
    startMinute: 900, endMinute: 1140, focusBudgetMinutes: 120, blockMinutes: 30, breakMinutes: 5,
  }]);
  await openWorkspace(page, "/progress?tab=coverage&range=14");
  const tabs = page.getByRole("navigation", { name: "Notebook views" });
  await expect(page.getByRole("heading", { name: "Coverage timeline" })).toBeVisible();
  await page.getByRole("button", { name: "Record baseline", exact: true }).click();
  await expect(page.getByText("Learning baseline observed " + today)).toBeVisible();
  await page.evaluate(async ({ uid, topic }) => {
    const { cloudRepository } = await import("/src/store.ts");
    const repo = cloudRepository(uid);
    const ready = { ...topic, status: "Practicing", learning: "Practicing" };
    await repo.put(ready, topic);
    await repo.put(ready, topic);
  }, { uid, topic });
  await tabs.getByRole("link", { name: "Catch-up" }).click();
  await expect(page.getByRole("combobox", { name: "History", exact: true })).toHaveValue("14");
  await page.getByRole("button", { name: "New target", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Term revision checkpoint");
  await page.getByLabel("Deadline", { exact: true }).fill(deadline);
  await page.getByRole("combobox", { name: "Subjects", exact: true }).selectOption(pure);
  await page.getByRole("button", { name: "Save target", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Term revision checkpoint" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Target trajectory" })).toBeVisible();
  await page.getByRole("spinbutton", { name: "Extra minutes per eligible day" }).fill("60");
  await page.locator("summary").filter({ hasText: "Review proposed study allocation" }).click();
  await page.getByRole("checkbox", { name: /Recurring decimals/ }).check();
  await page.getByRole("button", { name: "Preview selected work" }).click();
  await expect(page.getByText(/1 entries to add or date/)).toBeVisible();
  await page.getByRole("button", { name: "Apply to Planner" }).click();
  await expect(page.getByText(/Study entries added to Planner/)).toBeVisible();
  await page.getByRole("button", { name: "Edit selected target" }).click();
  await page.getByLabel("Archive target").check();
  await page.getByRole("button", { name: "Save target" }).click();
  await expect(page.getByRole("heading", { name: "Target history" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("notebook-catch-up.png"), fullPage: true });
  await tabs.getByRole("link", { name: "Revision" }).click();
  await expect(page.getByRole("heading", { name: "Revision rounds", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Term revision checkpoint" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: info.outputPath("notebook-mobile.png"), fullPage: true });
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.records.filter((item) => item.kind === "learningEvidence")).toMatchObject([{
    topicIdentity: topic.id, previous: "Not started", resulting: "Practicing",
  }]);
  expect(backup.records.filter((item) => item.kind === "academicTarget")).toMatchObject([
    { title: "Term revision checkpoint", baselinePeriods: 0.5, deadline, archived: false },
    { title: "Term revision checkpoint", baselinePeriods: 0.5, deadline, archived: true },
  ]);
  expect(backup.records.filter((item) => item.kind === "task")).toMatchObject([
    { title: "Recurring decimals", topic: nextConcept.id, date: deadline },
  ]);
});

test("Focus Studio Pomodoro break stepper, phase controls, Resume studying, and Hesara outcomes", async ({
  page,
}) => {
  await fixture([...defaultSubjects(), baseTopic("calc", "Calculus")]);
  await openWorkspace(page, "/timer");

  // Switch to Pomodoro and adjust break duration stepper (5m -> 6m -> 5m)
  await page.getByRole("tab", { name: "Pomodoro" }).click();
  const breakGroup = page.getByRole("group", { name: "Break duration" });
  await expect(breakGroup).toContainText("5m break");
  await breakGroup.getByRole("button", { name: "Increase break duration" }).click();
  await expect(breakGroup).toContainText("6m break");
  await breakGroup.getByRole("button", { name: "Decrease break duration" }).click();
  await expect(breakGroup).toContainText("5m break");

  // Context drawer opens on context bar click, closes on Escape, and updates context
  await page.locator(".ft-context-bar button").first().click();
  await expect(page.locator(".ft-context-drawer")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".ft-context-drawer")).toHaveCount(0);

  await page.locator(".ft-context-bar button").first().click();
  await page.getByRole("button", { name: /Topic · General subject study/ }).click();
  await page.getByRole("searchbox", { name: "Search topics" }).fill("Calculus");
  await page.getByRole("button", { name: "Calculus", exact: true }).click();
  await page.locator(".ft-context-drawer").getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".ft-context-drawer")).toHaveCount(0);

  // Start focus -> Take break -> Skip break -> Finish & log -> Resume studying -> Discard
  await page.getByRole("button", { name: "Start focus", exact: true }).click();
  await page.getByRole("button", { name: "Take break" }).click();
  await expect(page.locator(".ft-subreadout")).toContainText("remaining · 5m break");
  await page.getByRole("button", { name: "Skip break" }).click();
  await expect(page.locator(".ft-subreadout")).toContainText("elapsed · 25m goal");
  await expect(page.getByRole("button", { name: "Field notes" })).toBeVisible();
  await expect(page.locator(".ft-metric-box").first()).not.toContainText("00:00");

  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  await expect(page.locator(".ft-finish-panel")).toBeVisible();
  await expect(page.getByRole("button", { name: "Field notes" })).toHaveCount(0);
  await page.getByRole("button", { name: "Resume studying" }).click();
  await expect(page.locator(".ft-finish-panel")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Discard timer" }).click();
  await expect(page.getByRole("button", { name: "Start focus", exact: true })).toBeVisible();

  // Hesara (!pilot) outcome grid sets aria-pressed without auto-submit
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await fixtureFor(hesaraUid, [
    ...defaultSubjects(),
    ...dueTopic("hesara-rev", "Hesara review"),
  ]);
  await signIn(page, "hesara");
  await expect(page.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Start review" }).click();
  await page.getByRole("button", { name: "Start focus", exact: true }).click();
  await expect(page.getByLabel("Focus time", { exact: true })).not.toHaveText("00:00");
  await page.getByRole("button", { name: "Finish & log", exact: true }).click();
  const outcomes = page.locator(".ft-outcome-grid");
  const confident = outcomes.getByRole("button", { name: /Confident/ });
  await confident.click();
  await expect(confident).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Save study session" })).toBeVisible();
  await page.getByRole("button", { name: "Save study session" }).click();
  await expect(page.getByRole("status")).toContainText("Session saved.");
});

test("R1/R2/R3 UI completeness, light/dark themes, and viewport overflow audit", async ({
  page,
}) => {
  test.setTimeout(120000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  const [due, dueHistory] = dueTopic("due-topic", "Due topic");
  const upcomingTopic: Item<"topic"> = {
    ...baseTopic("upcoming-topic", "Upcoming topic"),
    status: "Practicing",
    learning: "Practicing",
    schedule: { stage: 1, due: shiftDay(today, 3), enrolled: shiftDay(today, -1), lastEventId: "up-ev" },
    revisionSeq: 1,
  };
  const commitment: Item<"commitment"> = {
    id: "weekly-maths",
    kind: "commitment",
    track,
    created,
    title: "Weekly Pure Maths",
    subject: pure,
    activity: "tuition",
    rules: [{ from: today, weekday: weekdayOf(today), startMinute: 960, durationMinutes: 90, fixed: true }],
  };
  await fixture([...defaultSubjects(), baseTopic("calc", "Calculus"), due, dueHistory, upcomingTopic, commitment]);

  // Sign-in password toggle
  await page.goto("/");
  const passwordInput = page.getByLabel("Password", { exact: true });
  await expect(passwordInput).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(passwordInput).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(passwordInput).toHaveAttribute("type", "password");

  await signIn(page, "nadula");
  await expect(page.getByRole("link", { name: "Synced", exact: true })).toBeVisible();

  // Today: Pilot #deadlines reachable with 0 exams/deadlines, add & delete event, review filter pills
  const deadlinesSection = page.locator("#deadlines");
  await expect(deadlinesSection).toBeVisible();
  await deadlinesSection.locator("summary").click();
  await deadlinesSection.getByRole("button", { name: "Add deadline" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Olympiad deadline");
  await dialog.getByLabel("Date", { exact: true }).fill(shiftDay(today, 5));
  await dialog.getByRole("button", { name: "Save event" }).click();
  await expect(deadlinesSection.getByText(/Olympiad deadline/)).toBeVisible();
  await deadlinesSection.getByRole("button", { name: "Edit deadline" }).click();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(deadlinesSection.getByText(/Olympiad deadline/)).toHaveCount(0);

  const filterBar = page.getByRole("group", { name: "Filter review dates" });
  await filterBar.getByRole("button", { name: "Upcoming" }).click();
  await expect(page.locator(".queue").getByText("Upcoming topic")).toBeVisible();
  await filterBar.getByRole("button", { name: "All due" }).click();
  await expect(page.locator(".queue").getByText("Due topic")).toBeVisible();

  // Planner: Month & Milestones switcher, Add menu closes on Escape/outside/item click, Cancel & backdrop dismiss
  await page.goto("/planner");
  await expect(page.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  const viewGroup = page.getByRole("group", { name: "Planner view" });
  await viewGroup.getByRole("button", { name: "Month" }).click();
  await expect(viewGroup.getByRole("button", { name: "Month" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".dates.month")).toBeVisible();
  await viewGroup.getByRole("button", { name: "Milestones" }).click();
  await expect(viewGroup.getByRole("button", { name: "Milestones" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Milestones" })).toBeVisible();
  await viewGroup.getByRole("button", { name: "Day" }).click();

  const addMenu = page.locator(".plannerAddMenu");
  const addSummary = addMenu.locator("summary");
  await addSummary.click();
  await expect(addMenu).toHaveAttribute("open", "");
  await page.keyboard.press("Escape");
  await expect(addMenu).not.toHaveAttribute("open", "");

  await addSummary.click();
  await page.locator(".plannerHeading").click();
  await expect(addMenu).not.toHaveAttribute("open", "");

  await addSummary.click();
  await addMenu.getByRole("menuitem", { name: "Study" }).click();
  await expect(addMenu).not.toHaveAttribute("open", "");
  dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);

  await addSummary.click();
  await addMenu.getByRole("menuitem", { name: "Milestone" }).click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dialog).toHaveCount(0);

  // Studies: mistake delete + retest edit/delete
  await page.goto(subjectPath + "?topic=calc");
  await expect(page.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  await page.locator(".inkDetail").getByText(/Things to practise/).click();
  await page.getByRole("button", { name: "Add mistake" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Sign mistake");
  await dialog.getByRole("button", { name: "Save mistake" }).click();
  await page.locator(".inkDetail").getByText(/Mistake · Sign mistake/).click();
  await page.getByRole("button", { name: "Try again" }).click();
  await choose(page.getByRole("dialog").getByRole("combobox", { name: "Outcome" }), "Needs practice");
  await page.getByRole("dialog").getByRole("button", { name: "Save retest" }).click();
  await page.locator(".inkDetail").getByText(/Past attempts/).click();
  await page.locator(".inkDetail").getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("dialog").getByLabel("Notes").fill("Retest updated note");
  await page.getByRole("dialog").getByRole("button", { name: "Save retest" }).click();
  await expect(page.locator(".inkDetail")).toContainText("Retest updated note");
  page.once("dialog", (d) => void d.accept());
  await page.locator(".inkDetail").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator(".inkDetail").getByText("Retest updated note")).toHaveCount(0);
  page.once("dialog", (d) => void d.accept());
  await page.locator(".inkDetail").getByRole("button", { name: "Delete mistake" }).click();
  await expect(page.locator(".inkDetail").getByText(/Mistake · Sign mistake/)).toHaveCount(0);

  // Settings: routine checkbox alignment (.sf-inline) + timetable commitment edit
  await page.goto("/settings");
  await expect(page.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
  const routineCheckboxes = page.locator("#routine input[type='checkbox']");
  const cbCount = await routineCheckboxes.count();
  expect(cbCount).toBe(8);
  for (let i = 0; i < cbCount; i++) {
    await expect(routineCheckboxes.nth(i).locator("..")).toHaveClass(/sf-inline/);
  }
  const timetable = page.locator("#timetable");
  await expect(timetable.getByText("Weekly Pure Maths")).toBeVisible();
  await timetable.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Weekly Pure Maths");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();

  // Light & Dark themes across key routes at 1440x900, 390x844, and 320x700
  const routes = [
    "/",
    "/syllabus",
    "/syllabus/journey",
    "/timer",
    "/planner",
    "/progress",
    "/progress?tab=history",
    "/settings",
  ];
  for (const theme of ["light", "dark"] as const) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/settings");
    await page.getByRole("button", { name: theme === "light" ? "Light" : "Dark", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    for (const route of routes) {
      await page.goto(route);
      await expect(page.getByRole("link", { name: "Synced", exact: true })).toBeVisible();
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
        [320, 700],
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => document.fonts.ready);
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect
          .soft(overflow.scrollWidth, `${theme} ${route} @ ${width}x${height}`)
          .toBeLessThanOrEqual(overflow.clientWidth);
      }
    }
  }
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
