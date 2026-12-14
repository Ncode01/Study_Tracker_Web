import { defaultPreferences, TopicIndex } from "../../src/al";
import { itemsOf } from "../../src/domain";
import { readFile } from "node:fs/promises";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, writeBatch } from "firebase/firestore";
import { test, expect, type Page } from "@playwright/test";
import { dayKey, shiftDay } from "../../src/calculations";
import { defaultSubjects, type Item } from "../../src/domain";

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
async function fixture(records: Item[]) {
  const environment = await initializeTestEnvironment({
    projectId: "demo-studyforge",
  });
  try {
    await environment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      let batch = writeBatch(db);
      for (const [i, record] of records.entries()) {
        if (i && i % 400 === 0) {
          await batch.commit();
          batch = writeBatch(db);
        }
        batch.set(doc(db, "users", uid, "records", record.id), record);
      }
      await batch.commit();
    });
  } finally {
    await environment.cleanup();
  }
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
});

test("creates syllabus, logs attendance and scope, and studies a topic", async ({
  page,
}) => {
  await openWorkspace(page);
  await expect(
    page.getByRole("heading", { name: /Good .*Nadu/ }),
  ).toBeVisible();
  await nav(page).getByRole("link", { name: "Studies" }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(5);
  await page.getByRole("link", { name: /Pure Mathematics/ }).click();
  await page.getByRole("button", { name: "Add topic", exact: true }).click();
  await page.getByLabel("Title").fill("Calculus");
  await page.getByRole("button", { name: "Save syllabus topic" }).click();
  await page.getByRole("button", { name: "Calculus", exact: true }).click();
  await page.getByText("More topic actions", { exact: true }).click();
  await page.getByRole("button", { name: "Add subtopic", exact: true }).click();
  await page.getByLabel("Title").fill("Differentiation");
  await page.getByRole("button", { name: "Save syllabus topic" }).click();
  await page.getByRole("button", { name: /▸ Calculus/ }).click();
  await expect(
    page.getByRole("button", { name: "Differentiation", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Record lesson" }).click();
  await page.getByLabel("Attendance").selectOption("missed");
  await page.getByRole("checkbox", { name: "Differentiation" }).check();
  await page.getByRole("button", { name: "Save lesson" }).click();
  await expect(page.locator(".studyLine").getByText(/Missed/)).toBeVisible();
  await page.getByRole("button", { name: "Record lesson" }).click();
  await page.getByRole("button", { name: "Class", exact: true }).click();
  await page.getByRole("checkbox", { name: "Differentiation" }).check();
  await page.getByRole("button", { name: "Save lesson" }).click();

  await page.getByRole("button", { name: "New exam", exact: true }).click();
  await page.getByLabel("Title").fill("Term Test 2");
  await page.getByLabel("Date", { exact: true }).fill(shiftDay(today, 7));
  await page.getByLabel("Scope certainty").selectOption("confirmed");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Calculus/ })
    .click();
  await page.getByRole("checkbox", { name: "Differentiation" }).check();
  await page.getByRole("button", { name: "Save exam" }).click();
  await expect(
    page.locator(".examStrip").getByText(/confirmed · 1 topic/),
  ).toBeVisible();

  await nav(page).getByRole("link", { name: "Today" }).click();
  await expect(
    page.locator(".nextSheet").getByText(/Exam scope needs study · Confirmed/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add study" }).click();
  await page.getByLabel("Study title").fill("Practice derivatives");
  await page.getByRole("button", { name: "Save study" }).click();
  await page.getByRole("checkbox", { name: "Practice derivatives" }).click();
  await expect(
    page.getByRole("checkbox", { name: "Practice derivatives" }),
  ).toBeChecked();

  await page.goto(subjectPath);
  await page.getByRole("button", { name: /▸ Calculus/ }).click();
  await page
    .getByRole("button", { name: "Differentiation", exact: true })
    .click();
  await page.getByRole("button", { name: "Mark School caught up" }).click();
  await expect(
    page.getByRole("button", { name: "Clear catch-up" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Mark as learned" }).click();
  await expect(
    page.getByText(shiftDay(today, 1), { exact: true }).last(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(page.getByLabel("Focus time")).not.toHaveText("00:00:00");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Session saved.");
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
    .getByRole("button", { name: "Add assessment", exact: true })
    .click();
  await page.getByLabel("Title").fill("Past paper");
  await page.getByLabel("Date", { exact: true }).fill(today);
  await page.getByLabel("Score", { exact: true }).fill("78");
  await page.getByLabel("Maximum score", { exact: true }).fill("100");
  await page.getByRole("button", { name: "Save assessment" }).click();
  await expect(
    page.getByText("Past paper", { exact: true }).last(),
  ).toBeVisible();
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
  await page.getByRole("button", { name: /Confident/ }).click();
  await expect(page.getByRole("status")).toContainText("Session saved.");
  await page.goto(subjectPath + "?topic=timer-topic");
  const graphDialog = page.getByRole("dialog", { name: "Graphs" });
  await expect(
    graphDialog.getByText(shiftDay(today, 3), { exact: true }),
  ).toBeVisible();

  await page.goto(subjectPath + "?topic=manual-topic");
  await page.getByRole("button", { name: "Log review", exact: true }).click();
  const second = await context.newPage();
  await second.goto(subjectPath + "?topic=manual-topic");
  await second.getByRole("button", { name: "Log review", exact: true }).click();
  await second.getByRole("button", { name: "Struggled" }).click();
  await expect(second.getByText("Review saved.")).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "Gradients" });
  await expect(
    dialog.getByText(shiftDay(today, 1), { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Confident" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Topic changed on another device",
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
    page.getByRole("dialog").getByText(shiftDay(today, 4), { exact: true }),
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
  await expect(
    page.locator(".topicLink").filter({ hasText: /දෛශික/ }),
  ).toBeVisible();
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
          await expect(page.locator("dialog[open]")).toBeVisible();
          await page.keyboard.press("Escape");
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
test("plan preview cancels, applies once, protects fixed time and survives reload", async ({
  page,
}) => {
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

function populated() {
  const subjects = defaultSubjects();
  const records: Item[] = [...subjects];
  for (const [i, { id: subject }] of subjects.entries()) {
    const add = (id: string, title: string, order: number, parent?: string) => {
      records.push({
        ...baseTopic(id, title),
        order,
        subject,
        ...(parent ? { parent } : {}),
      });
    };
    for (const grade of [12, 13]) {
      const g = "s" + i + "g" + grade;
      add(g, "Grade " + grade, grade);
      for (const term of [1, 2, 3]) {
        const t = g + "t" + term;
        add(t, "Term " + term, term, g);
        for (let c = 0; c < 2; c++) {
          const id = t + "c" + c;
          add(id, c ? "Applications" : "Principles", c, t);
          add(id + "group", "Competency " + (c + 1), 0, id);
          for (let k = 1; k <= 12; k++) {
            const leaf = id + "p" + k;
            const title = "Exercise " + grade + "." + term + "." + c + "." + k;
            if (i === 0 && grade === 12 && term === 1 && !c && k <= 2) {
              const [topic, event] = dueTopic(leaf, title);
              records.push({ ...topic, parent: id + "group", order: k }, event);
            } else add(leaf, title, k, id + "group");
          }
        }
      }
    }
    records.push({
      kind: "exam",
      id: "e" + i,
      title: "Term paper " + i,
      subject,
      track,
      created,
      series: "Mock series",
      notes: "Awaiting dates",
      scopeStatus: "tentative",
      topicIds: [1, 2, 3].map((n) => "s" + i + "g12t1c0p" + n),
    });
  }
  const physics = subjects[2].id;
  records.push(
    { ...baseTopic("custom", "Custom exercises"), subject: physics },
    { ...baseTopic("retired", "Retired"), archived: true },
    {
      ...defaultPreferences([]),
      dailyTargetMinutes: 180,
      tuitionEnabled: { [physics]: false },
    },
    {
      kind: "lesson",
      id: "absence",
      created,
      track,
      date: shiftDay(today, -2),
      subject: physics,
      topicIds: ["s2g12t1c1p1", "s2g12t1c1p2"],
      caughtUpTopicIds: ["s2g12t1c1p1"],
      source: "school",
      attendance: "missed",
    },
    {
      kind: "block",
      id: "lunch",
      title: "Lunch",
      category: "meal",
      date: today,
      time: "12:00",
      minutes: 30,
      track,
      created,
    },
    {
      kind: "task",
      id: "reading",
      title: "Reading",
      date: today,
      subject: physics,
      minutes: 30,
      priority: "Normal",
      track,
      created,
    },
    {
      kind: "task",
      id: "extra",
      title: "Extra work",
      date: shiftDay(today, 7),
      subject: pure,
      minutes: 30,
      priority: "Normal",
      track,
      created,
    },
  );
  for (const i of [0, 1]) {
    const date = shiftDay(today, i * 7);
    records.push(
      {
        kind: "plannerDay",
        id: "planner-day-" + date,
        created,
        track,
        date,
        startMinute: 360,
        endMinute: 1350,
        focusBudgetMinutes: i ? 120 : 0,
        blockMinutes: 60,
        breakMinutes: 5,
      },
      {
        kind: "session",
        id: "past" + i,
        created,
        track,
        subject: subjects[i].id,
        started: today + "T0" + i + ":00:00Z",
        ended: today + "T0" + i + ":30:00Z",
        seconds: 1800,
        paused: 0,
        mode: "Manual",
      },
    );
  }
  return records;
}
for (const [width, theme] of [
  [1440, "light"],
  [390, "dark"],
] as const)
  test("populated daily workflow " + width, async ({ page, context }, info) => {
    test.setTimeout(150000);
    page.setDefaultTimeout(10000);
    const data = populated();
    expect(new TopicIndex(itemsOf(data, "topic")).leaves).toHaveLength(577);
    await fixture(data);
    await page.setViewportSize({ width, height: 900 });
    const url = "/syllabus/al-2028-subject-2?exam=e2";
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const shot = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      await page.screenshot({ path: info.outputPath(name + ".png") });
    };
    await openWorkspace(page, "/settings");
    await button(theme === "light" ? "Light" : "Dark").click();
    await page.goto(url);
    await expect(
      page.getByRole("link", { name: "Synced", exact: true }),
    ).toBeVisible({ timeout: 20000 });
    const search = page.getByLabel("Search topics");
    await page.getByLabel("grade", { exact: true }).selectOption("Grade 12");
    await page.getByLabel("term", { exact: true }).selectOption("Term 1");
    const chapter = page.getByRole("button", {
      name: /▸ Grade 12 · Term 1 · Principles/,
    });
    await chapter.click();
    await search.fill("13.3.1.9");
    await expect(page.locator(".topicLink")).toHaveCount(1);
    await page.locator(".topicLink").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/exam=e2&topic=s2g13t3c1p9/);
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await search.clear();
    await expect(page.locator(".topicLink")).toHaveCount(12);
    const name = "Exercise 12.1.0.1";
    const status = page.getByLabel("Learning status · " + name, {
      exact: true,
    });
    await status.selectOption("Practicing");
    await expect(status.locator("..")).toContainText("Saved");
    await expect(status).toHaveValue("Practicing");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.locator(".studyLine").getByText(/N\/A/).first(),
    ).toBeVisible();
    await button(name).click();
    await page.locator("[name=studyNote]").fill("Remember the sign");
    await shot("inspector");
    await page.getByRole("button", { name: /Save note/ }).click();
    await expect(page.getByText("Topic details saved.")).toBeVisible();
    await button("Close").click();
    await button(name).click();
    await expect(page.locator("[name=studyNote]")).toHaveValue(
      "Remember the sign",
    );
    await button("Close").click();
    const checkbox = (n: number) =>
      page.getByRole("checkbox", {
        name: new RegExp("0[.]" + n + "(?![0-9])"),
      });
    await button("Record lesson").click();
    const group = page.getByRole("checkbox", {
      name: /Select visible topics in .*Principles/,
    });
    await group.check();
    await group.uncheck();
    await page.getByText("Range from", { exact: true }).first().click();
    await button("Through here · 4").click();
    await checkbox(3).uncheck();
    await shot("selection");
    await button("Cancel").click();
    await button("Record lesson").click();
    for (const n of [1, 2, 3]) await checkbox(n).check();
    await button("Save lesson (3 topics)").click();
    await expect(
      page.getByText("School lesson saved · 3 topics"),
    ).toBeVisible();
    await button("Record lesson").click();
    await page.getByLabel("Attendance").selectOption("missed");
    for (const n of [4, 6]) await checkbox(n).check();
    await button("Save lesson (2 topics)").click();
    await expect(
      page.getByText("School lesson saved · 2 topics"),
    ).toBeVisible();
    await button("Edit included topics").click();
    await checkbox(2).uncheck();
    await search.fill("13.3.1.9");
    await page.getByRole("checkbox", { name: /Exercise/ }).check();
    await button("Selected only · 3").click();
    await expect(page.locator(".pickLine")).toHaveCount(3);
    await button("Save scope (3 topics)").click();
    await expect(page.getByText("Exam scope saved · 3 topics")).toBeVisible();
    await search.clear();
    await button(name).click();
    await button("Add to plan").click();
    await expect(page.getByLabel("Study title")).toHaveValue(name);
    await button("60 min").click();
    await button("Save study").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await nav(page).getByText("Today").click();
    await expect(page.getByText(/Rest day · 0 min/)).toBeVisible();
    await shot("today");
    if (width === 1440) await button("Study " + name).click();
    else await button("Start now").click();
    await button("Pause").click();
    await nav(page).getByText("Studies").click();
    await page.locator(".inkButton").click();
    await button("Resume").click();
    await expect(page.getByLabel("Focus time")).not.toHaveText("00:00:00");
    await shot("focus");
    await button("Finish").click();
    await expect(page.getByRole("status")).toContainText("Session saved.");
    await nav(page).getByText("Planner").click();
    await button("Next").click();
    await shot("planner");
    await button("Replan day").click();
    await button("Cancel").click();
    await button("Replan day").click();
    await page.getByLabel("Include suggested study").uncheck();
    await button("Apply plan").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await nav(page).getByText("Today").click();
    await page.locator(".queue").getByText("Start review").first().click();
    await expect(page.getByLabel("Focus time")).not.toHaveText("00:00:00");
    await button("Finish").click();
    await page.getByRole("button", { name: /Confident/ }).click();
    await expect(page.getByRole("status")).toContainText("Session saved.");
    await page.goto(url);
    await expect(
      page.getByRole("link", { name: "Synced", exact: true }),
    ).toBeVisible({ timeout: 20000 });
    await search.fill("13.3.1.9");
    await button("Start · Exercise 13.3.1.9").click();
    await expect(button("Pause")).toBeVisible();
    await context.setOffline(true);
    await expect(page.getByRole("link", { name: "Offline" })).toBeVisible();
    await expect(page.getByLabel("Focus time")).not.toHaveText("00:00:00");
    await button("Finish").click();
    const frozen = await page.getByLabel("Focus time").innerText();
    await expect(button("Retry save")).toBeDisabled();
    await context.setOffline(false);
    await page.reload();
    await expect(button("Retry save")).toBeEnabled({ timeout: 30000 });
    await expect(page.getByLabel("Focus time")).toHaveText(frozen);
    await button("Retry save").click();
    await expect(page.getByRole("status")).toContainText("Session saved.");
    await nav(page).getByText("Notebook").click();
    await expect(page.locator(".graphRow.current")).toHaveCount(1);
    await expect(
      page.locator(".ledger aside p").filter({ hasText: "Combined Maths" }),
    ).toContainText("1h");
    await shot("notebook");
    await page.goto("/settings");
    await expect(
      page.getByRole("link", { name: "Synced", exact: true }),
    ).toBeVisible({ timeout: 20000 });
    const {
      backup: { records },
      path,
    } = await exportBackup(page);
    const topic = itemsOf(records, "topic").find(
      (t) => t.id === "s2g12t1c0p1",
    )!;
    expect(topic.studyNote).toBe("Remember the sign");
    expect(topic.learning).toBe("Practicing");
    expect(topic.schedule).toBeUndefined();
    expect(itemsOf(records, "exam")).toHaveLength(4);
    const exam = itemsOf(records, "exam").find((t) => t.id === "e2")!;
    expect(exam).toMatchObject({
      scopeStatus: "tentative",
      series: "Mock series",
      notes: "Awaiting dates",
      topicIds: ["s2g12t1c0p1", "s2g12t1c0p3", "s2g13t3c1p9"],
    });
    expect(exam.date).toBeUndefined();
    const lessons = itemsOf(records, "lesson");
    expect(lessons).toHaveLength(3);
    expect(lessons.find((l) => l.id === "absence")?.caughtUpTopicIds).toEqual([
      "s2g12t1c1p1",
    ]);
    for (const [attendance, ids] of [
      ["attended", [1, 2, 3]],
      ["missed", [4, 6]],
    ] as const)
      expect(
        lessons.find((l) => l.id !== "absence" && l.attendance === attendance),
      ).toMatchObject({
        date: today,
        source: "school",
        topicIds: ids.map((n) => "s2g12t1c0p" + n),
      });
    const tasks = itemsOf(records, "task");
    expect(tasks).toHaveLength(3);
    expect(itemsOf(records, "block")).toHaveLength(1);
    expect(tasks.find((t) => t.id === "extra")?.startMinute).toBe(360);
    const task = tasks.find((t) => t.title === name)!;
    expect(task.completed).toBeUndefined();
    const sessions = itemsOf(records, "session");
    expect(sessions).toHaveLength(5);
    expect(sessions.find((s) => s.task === task.id)).toMatchObject({
      topic: topic.id,
      subject: topic.subject,
      planId: task.id,
    });
    expect(sessions.find((s) => s.topic === "s2g13t3c1p9")?.seconds).toBe(
      Number(frozen.split(":").at(-1)),
    );
    const reviews = itemsOf(records, "topicReview").filter(
      (r) => r.sequence === 2,
    );
    expect(reviews).toHaveLength(1);
    expect(sessions.find((s) => s.id === reviews[0].sessionId)?.reviewId).toBe(
      reviews[0].id,
    );
    await page.getByLabel("Choose backup").setInputFiles(path);
    await expect(
      page.getByText(
        "0 new records · " + records.length + " duplicates skipped",
      ),
    ).toBeVisible();
  });
test("populated keyboard search and timer guard at narrow and laptop widths", async ({
  page,
}) => {
  test.setTimeout(80000);
  await fixture(populated());
  await openWorkspace(page, subjectPath);
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 760 });
    const search = page.getByLabel("Search topics");
    await search.fill("13.2.1.7");
    const link = page.locator(".topicLink");
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
  await page.getByRole("button", { name: /Start · Exercise/ }).click();
  await page.getByText("Pause", { exact: true }).click();
  await nav(page).getByText("Today").click();
  await page.locator(".queue button").first().click();
  await expect(page.getByText(/13.2.1.7/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Resume", exact: true }),
  ).toBeVisible();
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
  const note = page.locator("[name=studyNote]");
  await note.fill("My draft");
  await fixture([{ ...topic, studyNote: "Another edit" }]);
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(note).toHaveValue("My draft");
  page.once("dialog", (d) => d.dismiss());
  await page.keyboard.press("Escape");
  await expect(note).toHaveValue("My draft");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByText("Edit included topics").click();
  await page.getByRole("checkbox", { name: "Angles" }).check();
  await fixture([{ ...exam, title: "Revised paper" }]);
  await page.getByText("Save scope (2 topics)").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Angles" })).toBeChecked();
  await page.getByText("Cancel", { exact: true }).click();
  await expect(page.getByLabel("Selected exam")).toContainText("Revised paper");
  await page.goto("/settings");
  const { backup } = await exportBackup(page);
  expect(itemsOf(backup.records, "exam")).toEqual([
    { ...exam, title: "Revised paper" },
  ]);
  expect(
    itemsOf(backup.records, "topic").find((t) => t.id === topic.id)?.studyNote,
  ).toBe("Another edit");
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
  await form.getByRole("button", { name: /Topic ·/ }).click();
  await form.getByLabel("Search topics").fill("vel");
  await form.getByRole("button", { name: "Velocity" }).click();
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
  await page.getByRole("button", { name: /Topic ·/ }).click();
  await page.getByLabel("Search topics").fill("vel");
  await page.getByRole("button", { name: "Velocity" }).click();
  await page.getByText("Start focus").click();
  await expect(page.getByText("Velocity", { exact: true })).toBeVisible();
});
