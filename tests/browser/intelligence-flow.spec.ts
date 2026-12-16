import { readFile } from "node:fs/promises";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, doc, getDocs, writeBatch } from "firebase/firestore";
import { test, expect, type Page } from "@playwright/test";
import { dayKey, shiftDay } from "../../src/calculations";
import { defaultSubjects, type Item } from "../../src/domain";

const uid = process.env.VITE_FIREBASE_NADULA_UID!;
const today = dayKey();
const created = today + "T00:00:00.000Z";
const track = "al-2028" as const;
const subject = defaultSubjects()[0]!.id;

async function clearFixture() {
  const env = await initializeTestEnvironment({ projectId: "demo-studyforge" });
  try {
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      const records = await getDocs(collection(db, "users", uid, "records"));
      for (let offset = 0; offset < records.docs.length; offset += 350) {
        const batch = writeBatch(db);
        for (const row of records.docs.slice(offset, offset + 350))
          batch.delete(row.ref);
        await batch.commit();
      }
    });
  } finally {
    await env.cleanup();
  }
}

async function fixture(records: Item[]) {
  const env = await initializeTestEnvironment({ projectId: "demo-studyforge" });
  try {
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      const batch = writeBatch(db);
      for (const record of records)
        batch.set(doc(db, "users", uid, "records", record.id), record);
      await batch.commit();
    });
  } finally {
    await env.cleanup();
  }
}

async function signIn(page: Page) {
  await page.getByLabel("Username").fill("nadula");
  await page.getByLabel("Password").fill("emulator-fixture");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Synced", exact: true }),
  ).toBeVisible();
}

async function exportRecords(page: Page): Promise<Item[]> {
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Synced", exact: true }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup" }).click();
  const file = await download;
  const backup = JSON.parse(await readFile(await file.path(), "utf8")) as {
    records: Item[];
  };
  return backup.records;
}

test.beforeEach(async ({ request }) => {
  const response = await request.delete(
    "http://127.0.0.1:8180/emulator/v1/projects/demo-studyforge/databases/(default)/documents",
  );
  expect(response.ok()).toBe(true);
  await clearFixture();
});

test("missed lesson recovery becomes measured evidence, resolves, then advances revision and replay", async ({
  page,
}) => {
  const lessonTopic = {
    id: "flow-lesson-topic",
    title: "Recorded Mechanics",
    created,
    track,
    kind: "topic" as const,
    subject,
    order: 1,
    status: "Not started" as const,
    learning: "Confident" as const,
    mastery: "Untested" as const,
    difficulty: "Medium" as const,
  };
  const reviewTopic = {
    id: "flow-review-topic",
    title: "Next Mechanics",
    created,
    track,
    kind: "topic" as const,
    subject,
    order: 2,
    status: "Practicing" as const,
    learning: "Practicing" as const,
    mastery: "Untested" as const,
    difficulty: "Medium" as const,
    reviewMinutes: 10,
    schedule: {
      stage: 0,
      due: shiftDay(today, -1),
      enrolled: shiftDay(today, -2),
      lastEventId: "flow-review-enroll",
    },
    revisionSeq: 1,
  };
  const nextReviewTopic = {
    ...reviewTopic,
    id: "flow-following-topic",
    title: "Following Mechanics",
    order: 3,
    schedule: { ...reviewTopic.schedule, lastEventId: "flow-following-enroll" },
  };
  const lesson: Item<"lesson"> = {
    id: "flow-missed-lesson",
    created,
    track,
    kind: "lesson",
    subject,
    source: "school",
    date: shiftDay(today, -2),
    topicIds: [lessonTopic.id],
    attendance: "missed",
    caughtUpTopicIds: [],
  };
  const recording: Item<"recording"> = {
    id: "flow-recording",
    created,
    track,
    kind: "recording",
    lessonId: lesson.id,
    subject,
    title: "Mechanics class recording",
    durationSeconds: 600,
    watchedSeconds: 120,
    playbackRate: 1,
    extraLearningMinutes: 10,
  };
  const task: Item<"task"> = {
    id: "flow-existing-recording-task",
    created,
    track,
    kind: "task",
    title: "Watch recording: Mechanics class recording",
    subject,
    topic: lessonTopic.id,
    topicIds: [lessonTopic.id],
    activityType: "watch-recording",
    purpose: "Learning",
    recordingId: recording.id,
    backlogSource: { kind: "lesson-recording", sourceId: lesson.id },
    minutes: 10,
    priority: "Normal",
  };
  const enrollment = (topic: typeof reviewTopic) => ({
    id: topic.schedule.lastEventId,
    created: shiftDay(today, -2) + "T00:00:00.000Z",
    date: shiftDay(today, -2),
    track,
    kind: "topicReview" as const,
    subject,
    topic: topic.id,
    outcome: "Learned" as const,
    sequence: 1,
    after: topic.schedule,
    intervalDays: 1,
    intervalsUsed: [1, 3, 7, 14, 30, 60, 90],
  });
  await fixture([
    ...defaultSubjects(),
    lessonTopic,
    reviewTopic,
    nextReviewTopic,
    lesson,
    recording,
    task,
    enrollment(reviewTopic),
    enrollment(nextReviewTopic),
  ]);

  await page.goto("/");
  await signIn(page);
  const recovery = page.getByRole("region", { name: "Missed lesson recovery" });
  await expect(recovery).toContainText(recording.title);
  const recommendedStep = page.locator(".nextSheet");
  await expect(recommendedStep.getByRole("button", { name: "Continue recording" })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("recovery-today-desktop.png"), fullPage: true });
  await recommendedStep.getByRole("button", { name: "Continue recording" }).click();
  await expect(page).toHaveURL(/\/timer$/);
  const timerState = async () =>
    page.evaluate(() => {
      const entry = Object.entries(localStorage).find(([key]) =>
        key.startsWith("studyforge-timer-"),
      )?.[1];
      return entry ? JSON.parse(entry) : null;
    });
  expect((await timerState())?.state.active).toMatchObject({
    task: task.id,
    recordingId: recording.id,
    activityType: "watch-recording",
    topicIds: [lessonTopic.id],
  });
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const completion = page.getByRole("region", { name: "Activity completion" });
  await expect(completion).toBeVisible();
  await completion.getByLabel("Playback position in seconds").fill("600");
  await completion
    .getByRole("button", { name: "Save playback progress" })
    .click();
  await expect(
    completion.getByRole("button", { name: "Save playback progress" }),
  ).toBeEnabled();
  await completion.getByRole("checkbox", { name: lessonTopic.title }).check();
  await expect(completion).toContainText("caught up");
  await completion
    .getByRole("button", { name: "Mark linked task complete" })
    .click();
  await expect(
    completion.getByRole("button", { name: "Mark linked task complete" }),
  ).toHaveCount(0);
  await completion
    .getByRole("button", { name: "Skip remaining optional outcomes" })
    .click();

  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Missed lesson recovery" }),
  ).toHaveCount(0);
  const revisionGroup = page.getByRole("group", { name: "Revision rescue" });
  await expect(revisionGroup).toContainText("2 overdue");
  await expect(revisionGroup).toContainText(reviewTopic.title);
  await revisionGroup
    .getByRole("checkbox", { name: new RegExp(nextReviewTopic.title) })
    .uncheck();
  await revisionGroup
    .getByRole("button", { name: /Start .* review batch/ })
    .click();
  await expect(page).toHaveURL(/\/timer$/);
  await expect(page.getByRole("button", { name: `Topic · ${reviewTopic.title}` })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: reviewTopic.title })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: nextReviewTopic.title })).not.toBeChecked();
  await page.getByRole("button", { name: "Start focus", exact: true }).click();
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const revisionCompletion = page.getByRole("region", {
    name: "Activity completion",
  });
  await expect(revisionCompletion).toBeVisible();
  await revisionCompletion
    .getByRole("button", { name: "Confident", exact: true })
    .click();
  await expect(revisionCompletion).toContainText("Outcome saved");
  await revisionCompletion
    .getByRole("button", { name: "Skip remaining optional outcomes" })
    .click();

  await page.goto("/");
  await expect(page.locator(".nextSheet")).toContainText(nextReviewTopic.title);
  await page.getByRole("link", { name: "Notebook", exact: true }).click();
  await page
    .getByRole("link", { name: `Open Day Replay for ${today}` })
    .click();
  const replay = page.locator(".dayReplay");
  await expect(
    page.getByRole("heading", { name: `Day Replay · ${today}` }),
  ).toBeVisible();
  await expect(replay).toContainText(/Measured study: [1-9]\d*(?:s|m)/);
  await expect(replay).toContainText(
    `Review · ${reviewTopic.title}: Confident`,
  );
  await expect(replay).toContainText(`Recording: ${recording.title}`);
  await page.screenshot({ path: test.info().outputPath("day-replay-flow-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: test.info().outputPath("day-replay-flow-mobile.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  const records = await exportRecords(page);
  expect(
    records.filter((record) => record.kind === "task" && record.id === task.id),
  ).toHaveLength(1);
  expect(
    records.filter(
      (record) =>
        record.kind === "session" && record.recordingId === recording.id,
    ),
  ).toHaveLength(1);
  expect(
    records.filter(
      (record) =>
        record.kind === "topicReview" &&
        record.sessionId &&
        record.topic === reviewTopic.id,
    ),
  ).toHaveLength(1);
  expect(
    records.find(
      (record) => record.kind === "recording" && record.id === recording.id,
    ),
  ).toMatchObject({ watchedSeconds: 600 });
  expect(
    records.find(
      (record) => record.kind === "lesson" && record.id === lesson.id,
    ),
  ).toMatchObject({ caughtUpTopicIds: [lessonTopic.id] });
  await page.reload();
  await expect(
    page.getByRole("link", { name: "Synced", exact: true }),
  ).toBeVisible();
  await page.goto(`/progress?date=${today}`);
  await expect(
    page.getByRole("heading", { name: `Day Replay · ${today}` }),
  ).toBeVisible();
  await expect(page.locator(".dayReplay")).toContainText(
    `Review · ${reviewTopic.title}: Confident`,
  );
});
