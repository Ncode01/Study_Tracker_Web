import { quickLesson } from "../../src/syllabus-view";
import { defaultPreferences } from "../../src/al";
import { readFile } from "node:fs/promises";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDocs, getDocsFromServer, writeBatch } from "firebase/firestore";
import { test, expect, type Page } from "@playwright/test";
import { colomboTime, dayKey, shiftDay } from "../../src/calculations";
import { defaultSubjects, itemSchema, type Item } from "../../src/domain";

const uid = process.env.VITE_FIREBASE_NADULA_UID!;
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
const baseTask = (id: string, title: string): Item<"task"> => ({
  id, title, created, track, kind: "task", priority: "Normal",
});
async function fixture(records: Item[]) {
  const environment = await initializeTestEnvironment({
    projectId: "demo-studyforge",
  });
  try {
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      for (let i = 0; i < records.length; i += 350) {
        const batch = writeBatch(db);
        for (const record of records.slice(i, i + 350))
          batch.set(doc(db, "users", uid, "records", record.id), record);
        await batch.commit();
      }
    });
  } finally {
    await environment.cleanup();
  }
}
async function clearFixture() {
  const environment = await initializeTestEnvironment({
    projectId: "demo-studyforge",
  });
  try {
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      const existing = await getDocs(collection(db, "users", uid, "records"));
      for (let i = 0; i < existing.docs.length; i += 350) {
        const batch = writeBatch(db);
        for (const record of existing.docs.slice(i, i + 350)) batch.delete(record.ref);
        await batch.commit();
      }
    });
  } finally {
    await environment.cleanup();
  }
}
test.beforeEach(async () => {
  await clearFixture();
});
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
  await page.getByLabel("Password").fill("emulator-fixture");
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
async function readServerRecords(): Promise<Item[]> {
  const environment = await initializeTestEnvironment({
    projectId: "demo-studyforge",
  });
  try {
    return await environment.withSecurityRulesDisabled(async (context) => {
      const snapshot = await getDocsFromServer(
        collection(context.firestore(), "users", uid, "records"),
      );
      return snapshot.docs.map((record) => itemSchema.parse(record.data()));
    });
  } finally {
    await environment.cleanup();
  }
}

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
  await page.context().setOffline(true);
  await expect(
    page.getByRole("button", { name: "Export cached backup" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Export backup" }),
  ).toBeDisabled();
  await page.context().setOffline(false);
  await expect(
    page.getByRole("button", { name: "Export backup" }),
  ).toBeEnabled();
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
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const hesaraBackup = await exportBackup(page);
  expect(
    hesaraBackup.backup.records.some(
      (record) => record.id === "private",
    ),
  ).toBe(false);
  await page.goto("/planner");
  await expect(page).toHaveURL(/#plan$/);
});

test("Planner backlog filters missed lessons and creates a confirmed single-topic study", async ({ page }) => {
  const first = baseTopic("backlog-a", "Backlog Topic A");
  const second = { ...baseTopic("backlog-b", "Backlog Topic B"), order: 1 };
  const missed: Item<"lesson"> = {
    kind: "lesson", id: "backlog-missed", created, track, subject: pure,
    source: "school", date: today, topicIds: [first.id, second.id],
    attendance: "missed", caughtUpTopicIds: [],
  };
  await fixture([...defaultSubjects(), first, second, missed]);
  await openWorkspace(page, "/planner?view=backlog");
  await expect(page.getByRole("heading", { name: "Backlog", exact: true })).toBeVisible();
  await expect(page.getByText("1 outstanding activity")).toBeVisible();
  await expect(page.getByText("Backlog Topic A · Backlog Topic B")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("backlog-desktop-light.png"), fullPage: true });
  await page.getByLabel("Filter backlog by subject").selectOption(pure);
  await page.getByLabel("Filter backlog by reason").selectOption("missed-lesson");
  await expect(page.getByRole("listitem")).toHaveCount(1);
  const catchup = page.getByRole("listitem").filter({ hasText: "Catch up: school lesson · " + today });
  await catchup.getByRole("checkbox", { name: "Backlog Topic B" }).check();
  await catchup.getByRole("checkbox", { name: "Backlog Topic A" }).uncheck();
  await catchup.getByRole("button", { name: "Plan activity" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Study title")).toHaveValue("Catch up: school lesson · " + today);
  await expect(dialog.getByLabel("Subject")).toHaveValue(pure);
  await expect(dialog.getByLabel("Activity type")).toHaveValue("self-study");
  await expect(dialog.getByRole("status")).toContainText("Backlog Topic B");
  await page.screenshot({ path: test.info().outputPath("activity-creation.png"), fullPage: true });
  await dialog.getByRole("button", { name: "Save study" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("1 outstanding activity")).toBeVisible();
  await page.goto("/settings");
  const exported = await exportBackup(page);
  const saved = exported.backup.records.filter((record) => record.kind === "task" && record.topic === "backlog-b");
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ activityType: "self-study", subject: pure, topic: "backlog-b", date: today });
  expect(saved[0]).toMatchObject({ backlogSource: { kind: "lesson-catchup", sourceId: "backlog-missed", topicId: "backlog-b" } });
  await page.goto("/planner?view=backlog");
  await page.getByRole("button", { name: /Open Catch up:/ }).click();
  const editDialog = page.getByRole("dialog");
  await editDialog.getByLabel("Activity type").selectOption("revision");
  await expect(editDialog.getByText("Saving these changes will unlink this activity from its original backlog source.")).toBeVisible();
  await editDialog.getByRole("button", { name: "Close" }).click();
  await page.goto("/planner?view=backlog");
  await expect(page.getByRole("heading", { name: "Backlog", exact: true })).toBeVisible();
  await expect(page.getByText("1 outstanding activity")).toBeVisible();
  await expect(page.getByText("Backlog Topic A · Backlog Topic B")).toBeVisible();
  await expect(page.locator("span[role=status]")).toContainText("Partly planned");
  const remainingCatchup = page.getByRole("listitem").filter({ hasText: "Catch up: school lesson · " + today });
  await expect(remainingCatchup.getByRole("checkbox", { name: "Backlog Topic A" })).toBeChecked();
  await expect(remainingCatchup.getByRole("checkbox", { name: "Backlog Topic B" })).toHaveCount(0);
  await page.goto("/settings");
  const refreshed = await exportBackup(page);
  const refreshedTasks = refreshed.backup.records.filter((record) => record.kind === "task" && record.topic === "backlog-b");
  expect(refreshedTasks).toHaveLength(1);
  expect(refreshedTasks[0]).toMatchObject({ activityType: "self-study", subject: pure, topic: "backlog-b", date: today });
  await page.goto("/planner?view=backlog");
  await page.locator("html").evaluate((html) => html.setAttribute("data-theme", "dark"));
  await page.screenshot({ path: test.info().outputPath("backlog-desktop-dark.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("html").evaluate((html) => html.setAttribute("data-theme", "light"));
  await page.screenshot({ path: test.info().outputPath("backlog-mobile-light.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("Planner creates an editable multi-topic activity with explicit type and purpose", async ({ page }) => {
  const first = baseTopic("planner-multi-a", "Planner Topic A");
  const second = { ...baseTopic("planner-multi-b", "Planner Topic B"), order: 1 };
  await fixture([...defaultSubjects(), first, second]);
  await openWorkspace(page, "/planner");
  await page.getByRole("button", { name: "Add study" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Study title").fill("Compare both topics");
  await dialog.getByLabel("Subject").selectOption(pure);
  await dialog.getByRole("checkbox", { name: /Planner Topic A/ }).check();
  await dialog.getByRole("checkbox", { name: /Planner Topic B/ }).check();
  await expect(dialog.getByRole("status")).toContainText("2 topics selected");
  await dialog.getByLabel("Activity type").selectOption("question-practice");
  await dialog.locator("details summary").click();
  await dialog.getByLabel("Purpose").selectOption("Learning");
  await page.screenshot({ path: test.info().outputPath("multi-topic-activity.png"), fullPage: true });
  await dialog.getByRole("button", { name: "Save study" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Edit Compare both topics" }).click();
  const editDialog = page.getByRole("dialog");
  await editDialog.getByLabel("Study title").fill("Compare topics edited");
  await editDialog.getByRole("button", { name: "Save study" }).click();
  await expect(editDialog).toBeHidden();
  await page.goto("/settings");
  await page.reload();
  const { backup } = await exportBackup(page);
  expect(backup.records.find((record) => record.kind === "task" && record.title === "Compare topics edited")).toMatchObject({
    subject: pure,
    topicIds: [first.id, second.id],
    activityType: "question-practice",
    purpose: "Learning",
  });
});

test("missed lesson recordings retain progress and require explicit topic catch-up", async ({ page }) => {
  const topic = baseTopic("recording-motion", "Recorded Motion");
  const lesson: Item<"lesson"> = { kind: "lesson", id: "recording-missed-lesson", created, track, subject: pure, source: "tuition", date: today, topicIds: [topic.id], attendance: "missed", caughtUpTopicIds: [] };
  await fixture([...defaultSubjects(), topic, lesson]);
  await openWorkspace(page, "/planner?view=backlog");
  await page.getByRole("button", { name: "Add recording details" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Recording title").fill("Motion class recording");
  await dialog.getByLabel("Recording link (optional)").fill("https://video.example/motion");
  await dialog.getByLabel("Video hours").fill("1");
  await dialog.getByLabel("Video minutes").fill("30");
  await dialog.getByLabel("Playback speed").selectOption("1.5");
  await dialog.getByLabel("Additional learning estimate (minutes)").fill("15");
  await page.screenshot({ path: test.info().outputPath("recording-configuration.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("html").evaluate((html) => html.setAttribute("data-theme", "dark"));
  await page.screenshot({ path: test.info().outputPath("recording-mobile-dark.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator("html").evaluate((html) => html.setAttribute("data-theme", "light"));
  await dialog.getByRole("button", { name: "Save recording" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Watch recording: Motion class recording")).toBeVisible();
  await expect(page.getByText(/0% playback · 75 min remaining study estimate/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("backlog-updated-recording.png"), fullPage: true });
  await page.getByRole("button", { name: "Plan activity" }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Activity type")).toHaveValue("watch-recording");
  await dialog.getByRole("button", { name: "Save study" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Edit recording details" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Playback watched (seconds)").fill("5400");
  await page.screenshot({ path: test.info().outputPath("recording-progress.png"), fullPage: true });
  await dialog.getByRole("button", { name: "Save recording" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/100% playback · 15 min remaining study estimate/)).toBeVisible();
  const catchUp = page.getByRole("button", { name: "Mark Recorded Motion caught up" });
  await catchUp.click();
  await expect(catchUp).toBeHidden();
  await page.goto("/settings");
  await page.reload();
  const { backup } = await exportBackup(page);
  expect(backup.records.find((record) => record.kind === "recording")).toMatchObject({ lessonId: lesson.id, durationSeconds: 5400, watchedSeconds: 5400, playbackRate: 1.5 });
  expect(backup.records.find((record) => record.kind === "lesson")).toMatchObject({ caughtUpTopicIds: [topic.id] });
  expect(backup.records.find((record) => record.kind === "task" && record.title === "Watch recording: Motion class recording")).toMatchObject({ recordingId: expect.any(String), activityType: "watch-recording" });
  expect(backup.records.filter((record) => record.kind === "session")).toHaveLength(0);
});

test("backlog refresh follows authoritative attendance and shows due revisions", async ({ page }) => {
  const covered = baseTopic("backlog-covered", "Covered Topic");
  const missed: Item<"lesson"> = {
    kind: "lesson", id: "backlog-resolution", created, track, subject: pure,
    source: "school", date: today, topicIds: [covered.id],
    attendance: "missed", caughtUpTopicIds: [],
  };
  const [due, review] = dueTopic("backlog-due", "Due Topic");
  await fixture([...defaultSubjects(), covered, missed, due, review]);
  await openWorkspace(page, "/planner?view=backlog");
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText("Review Due Topic")).toBeVisible();
  await fixture([...defaultSubjects(), covered, { ...missed, attendance: "attended", date: shiftDay(today, 1) }, due, review]);
  await page.reload();
  await expect(page.getByText("Review Due Topic")).toBeVisible();
  await expect(page.getByText("Catch up: school lesson · " + today)).toHaveCount(0);
});

test("empty backlog has its own state and existing undated tasks open without duplication", async ({ page }) => {
  await fixture(defaultSubjects());
  await openWorkspace(page, "/planner?view=backlog");
  await expect(page.getByText("Your study backlog will appear here as you record lessons, topics, exams, and tasks.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("backlog-empty.png"), fullPage: true });
  await fixture([
    ...defaultSubjects(),
    baseTopic("legacy-plan-topic", "Legacy plan topic"),
    {
      kind: "task", id: "legacy-undated-task", created, track,
      title: "Legacy revising task", priority: "Normal", subject: pure,
      topic: "legacy-plan-topic", purpose: "Revising",
    },
  ]);
  await page.reload();
  await expect(page.getByRole("button", { name: "Schedule activity" })).toBeVisible();
  await page.getByRole("button", { name: "Schedule activity" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Activity type")).toHaveValue("");
  await dialog.getByLabel("Study title").fill("Edited existing task");
  page.once("dialog", (confirmation) => confirmation.accept());
  await dialog.getByRole("button", { name: "Save study" }).click();
  await expect(dialog).toBeHidden();
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  const saved = backup.records.filter((record) => record.kind === "task" && record.id === "legacy-undated-task");
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ id: "legacy-undated-task", title: "Edited existing task", purpose: "Revising", date: today });
  expect(saved[0]).not.toHaveProperty("activityType");
});

test("Planner previews and adds bounded recurring class occurrences", async ({ page }) => {
  const topic = baseTopic("scheduled-class-topic", "Scheduled class topic");
  await fixture([...defaultSubjects(), topic]);
  await openWorkspace(page, "/planner");
  await page.getByRole("button", { name: "Add series" }).click();
  await page.getByLabel("Title").fill("Weekly Mathematics class");
  await page.getByLabel("Type").selectOption("tuition");
  await page.getByLabel("Subject (optional)").selectOption(pure);
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const todayWeekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const todayWeekdayIndex = (todayWeekday + 6) % 7;
  for (const [index, weekday] of weekdays.entries()) {
    const checkbox = page.getByRole("checkbox", { name: weekday, exact: true });
    if (index === todayWeekdayIndex) await checkbox.check();
    else await checkbox.uncheck();
  }
  await page.getByLabel("Start time").fill("09:00");
  await page.getByLabel("Duration (minutes)").fill("90");
  await page.screenshot({ path: test.info().outputPath("recurring-editor.png"), fullPage: true });
  await page.getByRole("button", { name: "Preview dates" }).click();
  await expect(page.getByText(/occurrences ready/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("recurring-preview.png"), fullPage: true });
  await page.getByRole("button", { name: "Save series and generate occurrences" }).click();
  await expect(page.getByText("Recurring commitment").first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("generated-agenda.png"), fullPage: true });
  await page.getByRole("button", { name: "Record attendance" }).click();
  let attendanceDialog = page.getByRole("dialog");
  await attendanceDialog.locator("label").filter({ hasText: /^Attendance/ }).getByRole("combobox").selectOption("attended");
  await attendanceDialog.getByRole("checkbox", { name: /Scheduled class topic/ }).check();
  await attendanceDialog.getByRole("button", { name: "Save lesson attendance" }).click();
  await expect(attendanceDialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Review attendance" })).toBeVisible();
  await page.getByRole("button", { name: "Review attendance" }).click();
  attendanceDialog = page.getByRole("dialog");
  await attendanceDialog.locator("label").filter({ hasText: /^Attendance/ }).getByRole("combobox").selectOption("missed");
  await attendanceDialog.getByRole("button", { name: "Save lesson attendance" }).click();
  await expect(attendanceDialog).toBeHidden();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("button", { name: "Record attendance" })).toHaveCount(0);
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.records.find((record) => record.kind === "commitmentSeries" && record.title === "Weekly Mathematics class")).toMatchObject({ weekdays: [todayWeekdayIndex + 1], subject: pure });
  expect(backup.records.filter((record) => record.kind === "block" && record.seriesId)).toHaveLength(2);
  expect(backup.records.filter((record) => record.kind === "lesson" && record.blockId)).toHaveLength(1);
  expect(backup.records.find((record) => record.kind === "lesson" && record.blockId)).toMatchObject({ date: today, subject: pure, source: "tuition", attendance: "missed", topicIds: [topic.id] });
  expect(backup.records.filter((record) => record.kind === "session")).toHaveLength(0);
  await page.goto("/planner");
  await page.getByRole("button", { name: today, exact: true }).click();
  await expect(page.getByText("Recurring commitment").first()).toBeVisible();
  await page.locator("html").evaluate((html) => html.setAttribute("data-theme", "dark"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: test.info().outputPath("generated-agenda-mobile-dark.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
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
  const examAttention = page.getByRole("region", { name: "Examination attention" });
  await expect(examAttention).toContainText("Confirmed scope");
  await expect(examAttention.getByRole("link", { name: "Open exam scope" })).toBeVisible();
  await examAttention.getByRole("link", { name: "Open exam scope" }).click();
  await expect(page.getByRole("heading", { name: /Term Test 2/ })).toBeVisible();
  await nav(page).getByRole("link", { name: "Today" }).click();
  await page.getByRole("button", { name: "Add study" }).click();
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
  await expect(page.getByLabel("Focus time")).not.toHaveText("00:00:00");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByText("Session saved.", { exact: false })).toBeVisible();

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
  await expect(page.getByLabel("Focus time")).not.toHaveText("00:00:00");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const graphCompletion = page.getByRole("region", { name: "Activity completion" });
  await graphCompletion.getByRole("button", { name: "Confident", exact: true }).click();
  await expect(graphCompletion).toContainText("Outcome saved");
  await expect(page.getByRole("status")).toContainText("session saved.");
  await page.goto(subjectPath + "?topic=timer-topic");
  const graphDialog = page.getByRole("region", { name: "Graphs" });
  await expect(
    graphDialog.getByText(shiftDay(today, 3), { exact: true }),
  ).toBeVisible();

  await page.goto(subjectPath + "?topic=manual-topic");
  await page.getByRole("button", { name: /Next revision/ }).click();
  await page.getByRole("dialog", { name: "Revision" })
    .getByRole("button", { name: "Record completed revision" }).click();
  const second = await context.newPage();
  await second.goto(subjectPath + "?topic=manual-topic");
  await second.getByRole("button", { name: /Next revision/ }).click();
  await second.getByRole("dialog", { name: "Revision" })
    .getByRole("button", { name: "Record completed revision" }).click();
  await second.getByRole("button", { name: "Struggled", exact: true }).click();
  await expect(second.getByText("Revision saved.")).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("revision schedule changed");
  await second.goto("/settings");
  const { backup } = await exportBackup(second);
  expect(
    backup.records.filter((record) => record.kind === "session"),
  ).toHaveLength(1);
  expect(
    backup.records.filter((record) => record.kind === "topicReview"),
  ).toHaveLength(4);
});

test("multi-topic measured revision survives reload and saves ordered independent outcomes", async ({ page }) => {
  test.setTimeout(90000);
  await fixture([
    ...defaultSubjects(),
    ...dueTopic("batch-a", "Batch Topic A"),
    ...dueTopic("batch-b", "Batch Topic B"),
  ]);
  await openWorkspace(page, "/timer");
  await page.getByLabel("Activity").selectOption("revision");
  await page.getByRole("checkbox", { name: /Batch Topic A/ }).check();
  await page.getByRole("checkbox", { name: /Batch Topic B/ }).check();
  await page.getByRole("button", { name: "Move Batch Topic B earlier" }).click();
  await expect(page.getByRole("list", { name: "Revision order" }).locator("li").first()).toContainText("Batch Topic B");
  await page.getByRole("button", { name: "Start focus" }).click();
  await expect(page.getByRole("region", { name: "Revision batch progress" })).toContainText("Batch Topic B");
  await page.getByRole("button", { name: "Defer Struggled" }).click();
  await expect(page.getByRole("region", { name: "Revision batch progress" })).toContainText("Batch Topic A");
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.reload();
  await expect(page.getByRole("region", { name: "Revision batch progress" })).toContainText("Paused");
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await page.getByRole("button", { name: "Defer Confident" }).click();
  await expect(page.getByRole("region", { name: "Revision batch progress" })).toContainText("Topic sequence complete");
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const completion = page.getByRole("region", { name: "Activity completion" });
  await expect(completion).toBeVisible();
  await completion.getByRole("button", { name: "Save deferred Struggled outcome" }).click();
  await completion.getByRole("button", { name: "Save deferred Confident outcome" }).click();
  await expect(completion.getByText("2 of 2 outcomes saved.")).toBeVisible();
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  const sessions = backup.records.filter((record) => record.kind === "session" && record.purpose === "Revising");
  expect(sessions).toHaveLength(1);
  const serverRecords = await readServerRecords();
  const serverSessions = serverRecords.filter(
    (record) => record.kind === "session" && record.purpose === "Revising",
  );
  expect(serverSessions).toHaveLength(1);
  const serverSession = serverSessions[0];
  expect(sessions[0]?.id).toBe(serverSession?.id);
  expect(sessions[0]).toMatchObject({ topicIds: serverSession?.topicIds });
  const serverReviews = serverRecords
    .filter(
      (record) =>
        record.kind === "topicReview" &&
        record.sessionId === serverSession?.id,
    )
    .map(({ id, topic, outcome, date, sessionId }) => ({
      id,
      topic,
      outcome,
      date,
      sessionId,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const backupReviews = backup.records
    .filter(
      (record) =>
        record.kind === "topicReview" &&
        record.sessionId === serverSession?.id,
    )
    .map(({ id, topic, outcome, date, sessionId }) => ({
      id,
      topic,
      outcome,
      date,
      sessionId,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  expect(backupReviews).toEqual(serverReviews);
  expect(sessions[0]?.topicIds).toEqual(["batch-b", "batch-a"]);
  const reviews = backup.records.filter((record) => record.kind === "topicReview" && record.sessionId === sessions[0]?.id);
  expect(Object.fromEntries(reviews.map((record) => [record.topic, record.outcome]))).toEqual({
    "batch-b": "Struggled",
    "batch-a": "Confident",
  });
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
  await expect(nav(page).getByRole("link")).toHaveCount(4);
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
        await page.pdf({
          path: info.outputPath("monthly.pdf"),
          preferCSSPageSize: true,
          printBackground: true,
        });
      }
    }
  }
});
test("paper attempt requires finalization, then marks, corrections, and retest persist", async ({ page }) => {
  test.setTimeout(90000);
  await fixture([...defaultSubjects(), baseTopic("paper-topic", "Paper topic")]);
  await openWorkspace(page, "/progress?tab=assessments");
  await page.getByRole("button", { name: "Plan paper" }).click();
  const plan = page.getByRole("dialog", { name: "Plan paper practice" });
  await plan.getByLabel("Subject").selectOption(pure);
  await plan.getByLabel("Paper title").fill("Synthetic Mechanics Paper");
  await plan.getByLabel("Source").fill("Local fixture");
  await plan.getByLabel("Intended duration (minutes)").fill("30");
  await plan.getByRole("checkbox", { name: /Paper topic/ }).check();
  await plan.getByRole("button", { name: "Save plan" }).click();
  await page.getByRole("button", { name: "Start attempt" }).click();
  await page.getByRole("button", { name: "Start focus" }).click();
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const completion = page.getByRole("region", { name: "Activity completion" });
  await expect(completion.getByRole("region", { name: "Required paper attempt finalization" })).toContainText("linked to the paper attempt");
  await expect(completion.getByRole("button", { name: "Skip remaining optional outcomes" })).toBeEnabled();
  await completion.getByRole("button", { name: "Skip remaining optional outcomes" }).click();

  await page.goto("/progress?tab=assessments");
  const paper = page.locator(".results article").filter({ hasText: "Synthetic Mechanics Paper" });
  await expect(paper).toContainText("Attempted");
  await paper.getByRole("button", { name: "Enter marks" }).click();
  const marks = page.getByRole("dialog", { name: "Mark paper" });
  await marks.getByLabel("Marks received").fill("72");
  await marks.getByLabel("Maximum marks").fill("100");
  await marks.getByRole("button", { name: "Save marks" }).click();
  await paper.getByRole("button", { name: "Review corrections" }).click();
  const corrections = page.getByRole("dialog", { name: "Paper corrections" });
  await corrections.getByLabel("Question reference").fill("Q2a");
  await corrections.getByLabel("Topic").selectOption("paper-topic");
  await corrections.getByLabel("Error description").fill("Sign error in the final step");
  await corrections.getByRole("button", { name: "Save mistake" }).click();
  const mistake = corrections.locator("article").filter({ hasText: "Q2a" });
  await mistake.getByLabel("Retest outcome").selectOption("Solved independently");
  await mistake.getByRole("button", { name: "Record retest" }).click();
  await expect(
    mistake.getByRole("group", { name: "Recorded retest history" }),
  ).toContainText(`${today}: Solved independently`);
  await corrections.getByRole("button", { name: "Complete correction review" }).click();
  await expect(corrections).toHaveCount(0);
  await page.goto("/settings");
  const immediate = await exportBackup(page);
  const immediateMistake = immediate.backup.records.find(
    (record) => record.kind === "mistake" && record.question === "Q2a",
  );
  expect(immediateMistake).toBeDefined();
  const immediateRetests = immediate.backup.records.filter(
    (record) =>
      record.kind === "retest" && record.mistake === immediateMistake?.id,
  );
  expect(immediateRetests).toMatchObject([
    {
      kind: "retest",
      outcome: "Solved independently",
      date: today,
    },
  ]);
  const serverRecords = await readServerRecords();
  const serverMistake = serverRecords.find(
    (record) => record.kind === "mistake" && record.question === "Q2a",
  );
  expect(serverMistake).toBeDefined();
  const serverRetests = serverRecords
    .filter(
      (record) =>
        record.kind === "retest" && record.mistake === serverMistake?.id,
    )
    .map(({ id, mistake, outcome, date }) => ({ id, mistake, outcome, date }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const backupRetests = immediateRetests
    .map(({ id, mistake, outcome, date }) => ({ id, mistake, outcome, date }))
    .sort((a, b) => a.id.localeCompare(b.id));
  expect(backupRetests).toEqual(serverRetests);
  expect(immediateMistake?.id).toBe(serverMistake?.id);
  await expect(page.locator(".inkSync")).toHaveText("Synced", { timeout: 15000 });
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(backup.records.filter((record) => record.kind === "paperPractice")).toHaveLength(1);
  expect(backup.records.filter((record) => record.kind === "assessment")).toMatchObject([
    expect.objectContaining({ score: 72, maximum: 100 }),
  ]);
  expect(backup.records.some((record) => record.kind === "mistake" && record.question === "Q2a")).toBe(true);
  expect(backup.records.some((record) => record.kind === "retest" && record.outcome === "Solved independently")).toBe(true);
});

test("Today workload projections and measured study squares agree on synthetic records", async ({ page }, info) => {
  const [topic, review] = dueTopic("today-topic", "Today recommendation");
  const day: Item<"plannerDay"> = {
    kind: "plannerDay", id: "planner-day-" + today, track, created, date: today,
    startMinute: 360, endMinute: 1200, focusBudgetMinutes: 120, blockMinutes: 60, breakMinutes: 5,
  };
  const scheduled: Item<"task"> = {
    ...baseTask("today-scheduled", "Scheduled practice"), date: today, minutes: 45,
    startMinute: 480, slotMinutes: 30, topic: topic.id, topicIds: [topic.id], subject: pure,
  };
  const flexible: Item<"task"> = {
    ...baseTask("today-flexible", "Flexible practice"), date: today, minutes: 20,
    topic: topic.id, topicIds: [topic.id], subject: pure,
  };
  const session: Item<"session"> = {
    kind: "session", id: "today-measured", track, created,
    subject: pure, topic: topic.id, topicIds: [topic.id], purpose: "Learning", activityType: "self-study",
    started: colomboTime(today, "06:00"), ended: colomboTime(today, "06:30"), seconds: 1800, paused: 0, mode: "Stopwatch",
  };
  const parsedSession = itemSchema.safeParse(session);
  expect(parsedSession.success, parsedSession.success ? "" : JSON.stringify(parsedSession.error.issues)).toBe(true);
  await fixture([...defaultSubjects(), topic, review, day, scheduled, flexible, session]);
  await openWorkspace(page, "/settings");
  const seeded = await exportBackup(page);
  expect(seeded.backup.records.find((record) => record.id === session.id)).toMatchObject({ seconds: 1800, subject: pure });
  await page.goto("/");
  await expect(page.locator(".queue").getByRole("link", { name: "Today recommendation" })).toBeVisible();
  const workload = page.getByRole("region", { name: "Study workload" });
  await expect(workload).toContainText("Scheduled study slots ·");
  await expect(workload).toContainText("Known remaining workload today ·");
  await expect(workload).toContainText("65 min estimated");
  await expect(workload).toContainText("Actual measured study today · 30m");
  await page.screenshot({ path: info.outputPath("today-workload.png"), fullPage: true });
  await nav(page).getByRole("link", { name: "Notebook" }).click();
  const currentSquares = page.locator(".graphRow.current .squares");
  await expect(currentSquares).toHaveAttribute("aria-label", new RegExp(today + ".*30m"));
  await page.screenshot({ path: info.outputPath("notebook-study-squares.png"), fullPage: true });
});

test("Today presents bounded revision rescue and examination scope, then protects the active session", async ({ page }) => {
  const [topic, review] = dueTopic("rescue-topic", "Rescue mechanics");
  const [secondTopic, secondReview] = dueTopic("rescue-topic-two", "Rescue practice");
  const exam: Item<"exam"> = { kind: "exam", id: "rescue-exam", created, track, subject: pure, title: "Physics mock", date: shiftDay(today, 4), time: "09:00", scopeStatus: "confirmed", topicIds: [topic.id] };
  const prefs = { ...defaultPreferences([...defaultSubjects()]), reviewBudgetMinutes: 30 };
  await fixture([...defaultSubjects(), topic, review, secondTopic, secondReview, exam, prefs]);
  await openWorkspace(page, "/");
  await expect(page.getByRole("group", { name: "Revision rescue" })).toContainText("2 overdue");
  await expect(page.getByRole("region", { name: "Examination attention" })).toContainText("Confirmed scope");
  await page.getByRole("group", { name: "Revision rescue" }).getByRole("button", { name: /Start .* review batch/ }).click();
  await expect(page).toHaveURL(/\/timer$/);
  await expect(page.getByText("Rescue mechanics").first()).toBeVisible();
  await expect(page.getByRole("list", { name: "Revision order" }).locator("li")).toHaveCount(2);
  await page.getByRole("button", { name: "Start focus", exact: true }).click();
  const batchProgress = page.getByRole("region", { name: "Revision batch progress" });
  await expect(batchProgress).toContainText("1 of 2");
  await batchProgress.getByRole("button", { name: "Defer Forgot" }).click();
  await expect(batchProgress).toContainText("2 of 2");
  await page.goto("/");
  await expect(page.getByRole("button", { name: "View timer" }).first()).toBeVisible();
});

test("Today recording recovery launches with metadata and uses explicit catch-up", async ({ page }) => {
  const topic = baseTopic("recording-recovery-topic", "Recording recovery topic");
  const missed: Item<"lesson"> = { kind: "lesson", id: "recording-recovery-lesson", created, track, subject: pure, source: "school", date: shiftDay(today, -2), topicIds: [topic.id], attendance: "missed", caughtUpTopicIds: [] };
  const recording: Item<"recording"> = { kind: "recording", id: "recording-recovery-video", created, track, lessonId: missed.id, subject: pure, title: "Recovery lecture", durationSeconds: 3600, playbackRate: 1.5, extraLearningMinutes: 15, watchedSeconds: 900 };
  const task: Item<"task"> = { ...baseTask("recording-recovery-task", "Watch recording: Recovery lecture"), track, subject: pure, topic: topic.id, topicIds: [topic.id], activityType: "watch-recording", recordingId: recording.id, backlogSource: { kind: "lesson-recording", sourceId: missed.id }, priority: "Normal" };
  await fixture([...defaultSubjects(), topic, missed, recording, task]);
  await openWorkspace(page, "/");
  await page.getByRole("region", { name: "Missed lesson recovery" }).getByRole("button", { name: "Continue recording" }).click();
  await expect(page).toHaveURL(/\/timer$/);
  const timerState = await page.evaluate(() => {
    const saved = Object.entries(localStorage).find(([key]) => key.startsWith("studyforge-timer-"))?.[1];
    return saved ? JSON.parse(saved) : {};
  });
  expect(timerState.state.active).toMatchObject({ recordingId: recording.id, task: task.id, activityType: "watch-recording", topicIds: [topic.id] });
});

test("Today opens the recorded exam scope and routes completed playback to explicit topic catch-up", async ({ page }) => {
  const topic = baseTopic("completed-recording-topic", "Catch-up topic");
  const missed: Item<"lesson"> = { kind: "lesson", id: "completed-recording-lesson", created, track, subject: pure, source: "tuition", date: shiftDay(today, -2), topicIds: [topic.id], attendance: "missed", caughtUpTopicIds: [] };
  const recording: Item<"recording"> = { kind: "recording", id: "completed-recording-video", created, track, lessonId: missed.id, subject: pure, title: "Completed lecture", durationSeconds: 600, playbackRate: 1, extraLearningMinutes: 10, watchedSeconds: 600 };
  const exam: Item<"exam"> = { kind: "exam", id: "recovery-scope-exam", created, track, subject: pure, title: "Upcoming mock", date: shiftDay(today, 3), scopeStatus: "confirmed", topicIds: [topic.id] };
  await fixture([...defaultSubjects(), topic, missed, recording, exam]);
  await openWorkspace(page, "/");
  await page.getByRole("region", { name: "Examination attention" }).getByRole("link", { name: "Open exam scope" }).click();
  await expect(page).toHaveURL(new RegExp(`/syllabus/${pure}\\?exam=${exam.id}`));
  await page.goto("/");
  await page.getByRole("region", { name: "Missed lesson recovery" }).getByRole("link", { name: "Confirm topic catch-up" }).click();
  await expect(page).toHaveURL(/\/planner\?view=backlog/);
  const obligation = page.getByRole("listitem").filter({ hasText: "Catch-up topic" });
  await obligation.getByRole("button", { name: "Mark Catch-up topic caught up" }).click();
  await expect(obligation.getByRole("button", { name: "Mark Catch-up topic caught up" })).toHaveCount(0);
});

test("full synthetic backup export clears and restores all fixture records", async ({ page, browser }) => {
  const topic = baseTopic("roundtrip-topic", "Round-trip topic");
  const session: Item<"session"> = {
    kind: "session", id: "roundtrip-session", track, created, subject: pure,
    topic: topic.id, topicIds: [topic.id], purpose: "Learning", activityType: "self-study",
    started: colomboTime(today, "07:00"), ended: colomboTime(today, "07:15"), seconds: 900, paused: 0, mode: "Stopwatch",
  };
  await fixture([...defaultSubjects(), topic, session]);
  await openWorkspace(page, "/settings");
  const original = await exportBackup(page);
  expect(original.backup.records.map((record) => record.id)).toContain("roundtrip-session");
  await clearFixture();
  const freshContext = await browser.newContext();
  const freshPage = await freshContext.newPage();
  await openWorkspace(freshPage, "/settings");
  await freshPage.getByLabel("Choose backup").setInputFiles(original.path);
  await expect(freshPage.getByText(/new records · \d+ duplicates skipped/)).toBeVisible();
  await freshPage.getByRole("button", { name: "Confirm import" }).click();
  await expect(freshPage.getByRole("status")).toContainText("Imported ");
  const restored = await exportBackup(freshPage);
  expect(restored.backup.records.map((record) => record.id).sort()).toEqual(original.backup.records.map((record) => record.id).sort());
  expect(restored.backup.records.find((record) => record.id === "roundtrip-session")).toMatchObject({ topicIds: [topic.id], seconds: 900 });
  await freshContext.close();
});

test("plan preview cancels, applies once, protects fixed time and survives reload", async ({
  page,
}) => {
  const duplicateFlexKeyWarnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("same key, `flex-"))
      duplicateFlexKeyWarnings.push(message.text());
  });
  await openWorkspace(page, "/planner");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByText("Set availability").click();
  await page.getByLabel("Focus budget").fill("180");
  await page.getByText("Save availability").click();
  await page.getByText("Add commitment").click();
  await page.getByLabel("Title", { exact: true }).fill("School");
  await page.getByLabel("Start", { exact: true }).fill("06:00");
  await page.getByLabel("End (HH:mm)").fill("08:00");
  await page.getByText("Save commitment").click();
  await expect(
    page.locator(".agendaLine").getByRole("button", { name: "Study School" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Add study" }).click();
  await page.getByLabel("Study title").fill("Practice vectors");
  await page.getByLabel("Estimate (min)").fill("90");
  await page.getByText("Save study").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("checkbox", { name: "Practice vectors" }),
  ).toBeVisible();
  await page.getByText("Replan day").click();
  await expect(page.getByText(/08:00 · 60 min · Partial/)).toBeVisible();
  expect(duplicateFlexKeyWarnings).toEqual([]);
  await page.getByText("Cancel").click();
  await expect(page.getByText("Unscheduled")).toBeVisible();
  await page.getByText("Replan day").click();
  await page.getByText("Apply plan").click();
  await expect(page.getByText("08:00 – 09:00")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Next", exact: true }).click();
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
  const day: Item<"plannerDay"> = {
    kind: "plannerDay",
    track,
    created,
    id: "planner-day-" + today,
    date: today,
    startMinute: 420,
    endMinute: 1200,
    focusBudgetMinutes: 120,
    blockMinutes: 60,
    breakMinutes: 5,
  };
  const task: Item<"task"> = {
    kind: "task",
    track,
    id: "plan-a",
    created,
    title: "Vectors",
    priority: "Normal",
    date: today,
    minutes: 40,
  };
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
  await expect(page.getByLabel("Focus time")).not.toHaveText("00:00:00");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const frozen = await page.getByLabel("Focus time").textContent();
  const save = page.getByRole("button", { name: "Save measured session" });
  await expect(save).toBeDisabled();
  await nav(page).getByText("Today").click();
  await expect(page.locator(".inkButton")).toContainText(frozen!);
  await page.locator(".inkButton").click();
  await context.setOffline(false);
  await expect(save).toBeEnabled({ timeout: 15000 });
  await save.click();
  await expect(page.getByRole("status")).toContainText("Measured session saved.");
});

test("Stopwatch, Target, Exam, and focus-break settings survive measured saves and reloads", async ({ page }) => {
  test.setTimeout(90000);
  await fixture(defaultSubjects());
  await openWorkspace(page, "/timer");
  const timerMode = page.getByLabel("Timer mode");
  for (const mode of ["Stopwatch", "Target", "Exam", "Pomodoro"]) {
    await timerMode.selectOption(mode);
    if (mode === "Target") await page.getByLabel("Target minutes").fill("1");
    if (mode === "Exam") {
      const deadline = new Date(Date.now() + 60 * 60_000);
      const local = new Date(deadline.getTime() - deadline.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
      await page.getByRole("textbox", { name: "Exam deadline", exact: true }).fill(local);
    }
    if (mode === "Pomodoro") {
      await page.getByLabel("Focus minutes").fill("1");
      await page.getByLabel("Break minutes").fill("1");
    }
    await page.getByRole("button", { name: "Start focus" }).click();
    await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.reload();
    await expect(page.getByRole("button", { name: "Resume", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Resume", exact: true }).click();
    await page.waitForTimeout(1100);
    await page.getByRole("button", { name: "Finish", exact: true }).click();
    await expect(page.getByRole("region", { name: "Activity completion" })).toBeVisible();
    await page.getByRole("button", { name: "Skip remaining optional outcomes" }).click();
  }
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  const modes = backup.records.filter((record) => record.kind === "session").map((record) => record.mode);
  expect(modes).toHaveLength(4);
  expect(new Set(modes)).toEqual(new Set(["Stopwatch", "Target", "Exam", "Countdown"]));
  const exam = backup.records.find((record) => record.kind === "session" && record.mode === "Exam");
  expect(exam?.examDeadline).toBeTruthy();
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
function fullBook(subjectCount = 3, compact = false): Item[] {
  const subjects = defaultSubjects().slice(0, subjectCount);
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
      const topicCount = compact && !(s === 0 && c === 1) ? 2 : 12;
      for (let i = 0; i < topicCount; i++) {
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
  await expect(page.locator(".inkSync")).toHaveText("Synced", { timeout: 15000 });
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
  await action("Select through here").click();
  await expect(bar).toContainText("2 selected");
  await bar.getByRole("button", { name: "Set personal learning" }).click();
  await page.getByRole("menuitem", { name: "Confident" }).click();
  await expect(page.locator(".chapterMeta")).toContainText("Confident 2 / 3");
  await page.getByLabel("Select chapter").check();
  await bar.getByRole("button", { name: "Add to plan" }).click();
  await dialog.getByRole("button", { name: "Add to plan", exact: true }).click();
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
  await page.getByText("Add study", { exact: true }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Study title").fill("Read first");
  await form
    .getByRole("combobox", { name: "Subject", exact: true })
    .selectOption(pure);
  await form.getByLabel("Search topics").fill("vel");
  await form.getByRole("checkbox", { name: "Velocity" }).check();
  await expect(form.getByLabel("Study title")).toHaveValue("Read first");
  await form.getByText(/Advanced ·/).click();
  await form.getByLabel("Start (optional)").fill("09:00");
  await form.getByLabel("Slot minutes").fill("45");
  await form.getByLabel("Lock time").check();
  await form.getByText("Save study").click();
  await expect(page.getByText("09:00 – 09:45")).toBeVisible();
  await page.getByRole("button", { name: "Edit Read first" }).click();
  await expect(form.getByLabel("Lock time")).toBeChecked();
  await form.getByText("Close").click();
  await page.locator(".inkButton").click();
  await page.getByRole("button", { name: "Pure Mathematics" }).click();
  await page.getByRole("button", { name: /Topic/ }).click();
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
  const rect = await table.boundingBox();
  for (const n of [6, 7, 8, 9, 10]) await mark(n, "School").click();
  await expect(table.locator("[data-pending]")).toHaveCount(5);
  await expect(sync).toHaveText("Syncing 5 changes");
  expect(await table.boundingBox()).toEqual(rect);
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
  await expect(sync).toHaveText("Synced", { timeout: 30000 });
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  expect(await table.boundingBox()).toEqual(rect);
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
  const plan = page.getByRole("dialog", { name: "Add to plan" });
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

test("large study book, ink marks, drafts and navigation", async ({
  page,
}, info) => {
  test.setTimeout(120000);
  const browserErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push(message.text());
  });
  page.on("pageerror", (failure) => browserErrors.push(failure.message));
  await fixture(fullBook(3, true));
  await openWorkspace(page, subjectPath + "?topic=c0-1-5");
  const shot = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: info.outputPath(name + ".png") });
  };
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (t) => localStorage.setItem("studyforge-theme", t),
      theme,
    );
    await page.reload();
    await expect(page.locator(".inkDetail")).toBeVisible();
    await expect(page.locator(".inkSync")).toHaveText("Synced");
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
  const examMark = mark("Exam");
  await expect(examMark).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".examLine")).toContainText("Tentative · 4 topics");
  await examMark.click();
  try {
    await expect(examMark).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".examLine")).toContainText("Tentative · 5 topics");
  } catch (failure) {
    const dom = await page.evaluate(() => {
      const button = document.querySelector<HTMLButtonElement>(
        '#row-c0-1-6 button[aria-label^="Exam"]',
      );
      return {
        examButtonLabel:
          button?.getAttribute("aria-label") ?? button?.innerText ?? null,
        ariaPressed: button?.getAttribute("aria-pressed") ?? null,
        ariaBusy: button?.getAttribute("aria-busy") ?? null,
        examLine: document.querySelector(".examLine")?.textContent ?? null,
        inkSync: document.querySelector(".inkSync")?.textContent ?? null,
        alerts: [...document.querySelectorAll('[role="alert"]')].map(
          (alert) => alert.textContent,
        ),
      };
    });
    const serverExam = (await readServerRecords()).find(
      (record) => record.kind === "exam" && record.id === "exam",
    );
    await info.attach("exam-mark-diagnostics.json", {
      body: Buffer.from(
        JSON.stringify(
          {
            ...dom,
            browserErrors,
            serverExam: serverExam && {
              id: serverExam.id,
              topicIds: serverExam.topicIds,
              scopeStatus: serverExam.scopeStatus,
            },
            failure: failure instanceof Error ? failure.message : String(failure),
          },
          null,
          2,
        ),
      ),
      contentType: "application/json",
    });
    await info.attach("exam-mark-failure.png", {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
    throw failure;
  }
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
  await expect(page.locator(".inkSync")).toHaveText("Synced", {
    timeout: 20000,
  });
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
});
