import { test, expect, type Page } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  const cleared = await request.delete(
    "http://127.0.0.1:8080/emulator/v1/projects/demo-studyforge/databases/(default)/documents",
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
}

test("only the two provisioned usernames can open their own workspace", async ({
  page,
}) => {
  await page.goto("/settings");
  await signIn(page, "unknown");
  await expect(page.getByRole("alert")).toHaveText(
    "Incorrect username or password.",
  );
  await signIn(page, "nadula");
  await expect(page.locator(".profile-text strong")).toHaveText("nadula");
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, "hesara");
  await expect(page.locator(".profile-text strong")).toHaveText("hesara");
});

test("records real academic work in the workspace and exports it", async ({
  page,
}) => {
  await openWorkspace(page);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  const nav = page.getByRole("navigation");
  await nav.getByRole("link", { name: "A/L 2028" }).click();
  await page.getByRole("link", { name: /Pure Mathematics/ }).click();
  await page.getByRole("button", { name: "Add topic", exact: true }).click();
  await page.getByLabel("Title").fill("Calculus");
  await page.getByRole("button", { name: "Save syllabus topic" }).click();
  await page.getByRole("button", { name: "Add child to Calculus" }).click();
  await page.getByLabel("Title").fill("Differentiation");
  await page.getByRole("button", { name: "Save syllabus topic" }).click();
  await page.getByRole("button", { name: "Focus on Differentiation" }).click();
  await page.getByRole("button", { name: "Start timer" }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(page.locator(".timer-display")).not.toHaveText("00:00:00");
  await page.getByRole("button", { name: "Finish & save" }).click();
  await expect(page.getByRole("status")).toHaveText("Session saved.");
  await nav.getByRole("link", { name: "Study history" }).click();
  await expect(
    page.locator(".record").getByText("Pure Mathematics", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.locator(".record").getByText("Pure Mathematics", { exact: true }),
  ).toBeVisible();
  async function add(
    link: string,
    button: string,
    title: string,
    save: string,
  ) {
    await nav.getByRole("link", { name: link, exact: true }).click();
    await page.getByRole("button", { name: button, exact: true }).click();
    await page.getByLabel("Title").fill(title);
    if (link === "Assessments")
      await page.getByLabel("Score", { exact: true }).fill("78");
    await page.getByRole("button", { name: save, exact: true }).click();
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  }
  await add("Tasks", "Add task", "Review vectors", "Save task");
  await add(
    "Planner",
    "Add study block",
    "Practice session",
    "Save study block",
  );
  await add("Assessments", "Add assessment", "Past paper 1", "Save assessment");
  await add("Mistake bank", "Add mistake", "Sign error", "Save mistake");
  await nav.getByRole("link", { name: "AI Olympiads" }).click();
  await page
    .getByRole("link", { name: "Problem tracker", exact: true })
    .last()
    .click();
  await page.getByRole("button", { name: "Add problem", exact: true }).click();
  await page.getByLabel("Title").fill("Binary search");
  await page.getByRole("button", { name: "Save problem" }).click();
  await page.getByRole("button", { name: "Log attempt" }).click();
  await page.getByLabel("Outcome").selectOption("Solved");
  await page.getByRole("button", { name: "Save attempt" }).click();
  await expect(page.getByText("100%", { exact: true })).toBeVisible();
  await nav.getByRole("link", { name: "Analytics" }).click();
  await expect(
    page.getByRole("heading", { name: "Daily focus minutes" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const exported = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup" }).click();
  expect((await exported).suggestedFilename()).toMatch(/^studyforge-.*\.json$/);
});
test("dashboard fits a narrow browser and theme persists", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openWorkspace(page);
  await expect(
    page.getByRole("heading", { name: "Forge your focus." }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});
test("review a flashcard and restore a backup without duplicating existing records", async ({
  page,
}) => {
  await openWorkspace(page, "/flashcards");
  await page.getByRole("button", { name: "Add flashcard deck" }).click();
  await page.getByLabel("Title").fill("Definitions");
  await page.getByRole("button", { name: "Save flashcard deck" }).click();
  await page.getByRole("button", { name: "Add card", exact: true }).click();
  await page.getByLabel("Front").fill("What is a derivative?");
  await page.getByLabel("Back").fill("An instantaneous rate of change.");
  await page
    .getByRole("button", { name: "Save flashcard", exact: true })
    .click();
  await page.getByRole("button", { name: "Open deck" }).click();
  await page.getByRole("button", { name: "Review due cards" }).click();
  await page.getByRole("button", { name: "Flip card" }).click();
  await expect(
    page.getByText("An instantaneous rate of change."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Good", exact: true }).click();
  await expect(
    page.getByText("You're caught up. No cards are due."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup" }).click();
  const path = await (await file).path();
  await page.getByLabel("Choose backup").setInputFiles(path);
  await expect(
    page.getByText(/0 new records · 15 duplicates skipped/),
  ).toBeVisible();
});
