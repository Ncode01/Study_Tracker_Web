import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, writeBatch } from "firebase/firestore";
import { test, expect, type Page } from "@playwright/test";
import { colomboTime, dayKey, shiftDay } from "../../src/calculations";
import { defaultSubjects, itemSchema, type Item } from "../../src/domain";

const uid = process.env.VITE_FIREBASE_NADULA_UID!;
const today = dayKey();
const created = today + "T00:00:00.000Z";
const track = "al-2028" as const;
const pure = defaultSubjects()[0].id;

const topic: Item<"topic"> = {
  id: "replay-topic",
  title: "Replay topic",
  created,
  track,
  kind: "topic",
  subject: pure,
  order: 0,
  status: "Not started",
  mastery: "Untested",
  difficulty: "Medium",
};

async function fixture(records: Item[]) {
  const environment = await initializeTestEnvironment({
    projectId: "demo-studyforge",
  });
  try {
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      const batch = writeBatch(db);
      for (const record of records)
        batch.set(doc(db, "users", uid, "records", record.id), record);
      await batch.commit();
    });
  } finally {
    await environment.cleanup();
  }
}

async function signIn(page: Page, username: string) {
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password").fill("emulator-fixture");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test.beforeEach(async ({ request }) => {
  const cleared = await request.delete(
    "http://127.0.0.1:8180/emulator/v1/projects/demo-studyforge/databases/(default)/documents",
  );
  expect(cleared.ok()).toBe(true);
});

test("Notebook opens Day Replay, compares dates and copies its debrief on mobile", async ({
  page,
  context,
}) => {
  const replaySession = itemSchema.parse({
    id: "replay-session",
    created,
    track,
    kind: "session",
    subject: pure,
    topic: topic.id,
    topicIds: [topic.id],
    started: colomboTime(today, "09:00"),
    ended: colomboTime(today, "09:30"),
    seconds: 1800,
    paused: 0,
    mode: "Manual",
    activityType: "self-study",
  }) as Item<"session">;
  await fixture([...defaultSubjects(), topic, replaySession]);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/progress");
  await signIn(page, "nadula");
  await expect(
    page.getByRole("link", { name: "Synced", exact: true }),
  ).toBeVisible();

  await page
    .getByRole("link", { name: `Open Day Replay for ${today}` })
    .click();
  await expect(
    page.getByRole("heading", { name: `Day Replay · ${today}` }),
  ).toBeVisible();
  await expect(page.locator(".dayReplay > p").first()).toContainText(
    "Measured study: 30m",
  );
  await expect(page.getByText(/Chronological sessions \(1\)/)).toBeVisible();
  await expect(page.locator(".dayReplay article").first()).toContainText(
    "Replay topic",
  );
  await expect(page.locator(".dayReplay article").first()).toContainText(
    "Self-study",
  );
  await page.getByLabel("Second comparison date").fill(shiftDay(today, -1));
  await expect(
    page.getByText("No recorded evidence for this date."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Copy debrief" }).click();
  await expect(page.getByRole("status")).toHaveText("Copied.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "Measured study: 30m",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );

  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, "hesara");
  await expect(
    page.getByRole("link", { name: "Synced", exact: true }),
  ).toBeVisible();
  await page.goto(`/progress?date=${today}`);
  await expect(page.getByRole("heading", { name: /Day Replay/ })).toHaveCount(
    0,
  );
});
