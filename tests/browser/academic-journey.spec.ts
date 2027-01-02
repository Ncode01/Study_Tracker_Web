import { expect, test } from "@playwright/test";

test("Academic Journey opens from Studies and plans a concept once", async ({
  page,
}) => {
  await page.goto("/syllabus");
  await page.getByLabel("Username").fill("nadula");
  await page.getByLabel("Password", { exact: true }).fill("emulator-fixture");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Synced", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Studies views" })
    .getByRole("link", { name: "Journey" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Academic Journey" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "All subjects", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".journeyTools")).toContainText("100%");
  const search = page.getByRole("textbox", {
    name: "Search the Academic Journey",
  });
  await search.fill("Ideal gas");
  await expect(
    page.getByRole("list", { name: "Curriculum search results" }),
  ).toBeVisible();
  await page.locator(".journeyHeader").first().click({ position: { x: 4, y: 4 } });
  await expect(
    page.getByRole("list", { name: "Curriculum search results" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toHaveValue("");
  await search.fill("Ideal gas equation");
  await page
    .getByRole("list", { name: "Curriculum search results" })
    .getByRole("button", { name: /Ideal gas equation Chemistry/ })
    .click();
  const details = page.getByRole("complementary", {
    name: "Selected topic details",
  });
  await expect(
    details.getByRole("heading", { name: "Ideal gas equation", exact: true }),
  ).toBeVisible();
  await expect(
    details.getByText("3 unverified", { exact: false }),
  ).toBeVisible();
  await details
    .getByRole("button", { name: "Add to plan", exact: true })
    .click();
  await details
    .getByRole("checkbox", { name: "Ideal gas equation" })
    .check();
  await details
    .getByRole("button", { name: "Preview 1 selected item" })
    .click();
  await expect(
    details.getByRole("heading", { name: "Review batch", exact: true }),
  ).toBeVisible();
  await details
    .getByRole("button", { name: "Confirm and add batch", exact: true })
    .click();
  await expect(
    details.getByRole("heading", { name: "Added to Planner" }),
  ).toBeVisible();
  await expect(
    details.getByRole("link", { name: "Open in Studies" }),
  ).toBeVisible();
  await expect(
    details.getByRole("link", { name: "Ideal gas equation", exact: true }),
  ).toBeVisible();
  await details
    .getByRole("button", { name: "Close", exact: true })
    .last()
    .click();
  await details
    .getByRole("button", { name: "Add to plan", exact: true })
    .click();
  await expect(
    details.getByRole("link", {
      name: "Ideal gas equation · existing learning task unchanged",
    }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(390);
});
