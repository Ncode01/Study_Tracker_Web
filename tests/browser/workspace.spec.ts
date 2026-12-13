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
      const db = context.firestore(),
        batch = writeBatch(db);
      for (const record of records)
        batch.set(doc(db, "users", uid, "records", record.id), record);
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
  await expect(
    page.getByRole("button", { name: "Differentiation", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Update coverage" }).click();
  await page.getByLabel("Attendance").selectOption("missed");
  await page
    .getByRole("checkbox", { name: "Calculus / Differentiation" })
    .check();
  await page.getByRole("button", { name: "Save lesson" }).click();
  await expect(
    page.getByText("Covered · Missed", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Update coverage" }).click();
  await page.getByLabel("Source").selectOption("tuition");
  await page
    .getByRole("checkbox", { name: "Calculus / Differentiation" })
    .check();
  await page.getByRole("button", { name: "Save lesson" }).click();

  await page.getByRole("button", { name: "Exam scope", exact: true }).click();
  await page.getByLabel("Title").fill("Term Test 2");
  await page.getByLabel("Date", { exact: true }).fill(shiftDay(today, 7));
  await page.getByLabel("Scope certainty").selectOption("confirmed");
  await page
    .getByRole("checkbox", { name: "Calculus / Differentiation" })
    .check();
  await page.getByRole("button", { name: "Save exam" }).click();
  await expect(
    page.getByText("Confirmed scope · 1 topic", { exact: true }).first(),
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
  await page.getByRole("button", { name: "Study", exact: true }).click();
  await page.getByRole("button", { name: "Start focus" }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(page.getByLabel("Focus time")).not.toHaveText("00:00:00");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const frozen = await page.getByLabel("Focus time").textContent();
  await page.reload();
  await expect(page.getByLabel("Focus time")).toHaveText(frozen!);
  await page.getByRole("button", { name: "Save session" }).click();
  await expect(page.getByRole("status")).toHaveText("Session saved.");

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
  await page.getByRole("button", { name: "Start focus" }).click();
  await expect(page.getByLabel("Focus time")).not.toHaveText("00:00:00");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByLabel("Review outcome").selectOption("Confident");
  await page.getByRole("button", { name: "Save session" }).click();
  await expect(page.getByRole("status")).toHaveText("Session saved.");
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
  await second.getByLabel("Review outcome").selectOption("Struggled");
  await second
    .getByRole("button", { name: "Save review", exact: false })
    .click();
  await expect(second.getByText("Review saved.")).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "Gradients" });
  await expect(
    dialog.getByText(shiftDay(today, 1), { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Review outcome").selectOption("Confident");
  await page.getByRole("button", { name: "Save review", exact: false }).click();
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
  await expect(page.getByRole("button", { name: /දෛශික/ })).toBeVisible();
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
  await page.getByRole("button", { name: "Study Practice vectors" }).click();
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
  const save = page.getByRole("button", { name: "Save session" });
  await expect(save).toBeDisabled();
  await nav(page).getByText("Today").click();
  await expect(page.locator(".inkButton")).toContainText(frozen!);
  await page.locator(".inkButton").click();
  await context.setOffline(false);
  await expect(save).toBeEnabled({ timeout: 15000 });
  await save.click();
  await expect(page.getByText("Session saved.")).toBeVisible();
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
