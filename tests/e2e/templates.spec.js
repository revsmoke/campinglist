import { test, expect } from "@playwright/test";
import { blockGoogleMaps } from "./helpers.js";

test.describe("templates", () => {
  test.beforeEach(async ({ page }) => {
    await blockGoogleMaps(page);
    await page.goto("/");
    await page.waitForSelector("body.app-ready");
  });

  test("browses, filters and inspects a template with sources", async ({ page }) => {
    await page.click("#btnTemplates");
    await expect(page.locator("#templateList .template-card")).toHaveCount(23);
    await page.click('#templateTabs button[data-category="event"]');
    await expect(page.locator("#templateList .template-card")).toHaveCount(4);
    await page.fill("#templateSearch", "burning");
    await expect(page.locator("#templateList .template-card")).toHaveCount(1);
    await page.click("#templateList .template-card");
    await expect(page.locator("#templateDetail .template-title")).toContainText(
      "Burning Man"
    );
    await expect(page.locator("#templateDetail .template-title")).toBeFocused();
    await expect(page.locator("#templateDetail details summary")).toContainText(
      "Sources and review date"
    );
    await page.locator("#templateDetail details summary").click();
    await expect(page.locator("#templateDetail details a").first()).toHaveAttribute(
      "href",
      /^https:\/\//
    );
    await expect(page.locator("#templateDetail")).toContainText(/Reviewed .*2026/);
    await page.click("#templateBack");
    await expect(page.locator("#templateBrowser")).toBeVisible();
    await expect(page.locator("#templateList .template-card")).toBeFocused();
  });

  test("navigates categories with one tab stop and arrow keys", async ({ page }) => {
    await page.click("#btnTemplates");
    const search = page.locator("#templateSearch");
    const all = page.getByRole("tab", { name: "All", exact: true });
    const general = page.getByRole("tab", { name: "General", exact: true });
    const events = page.getByRole("tab", { name: "Events", exact: true });
    await expect(search).toBeFocused();
    await search.press("Shift+Tab");
    await expect(all).toBeFocused();
    await all.press("ArrowRight");
    await expect(general).toBeFocused();
    await expect(general).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("tabpanel", { name: "General", exact: true })
    ).toBeVisible();
    await expect(page.locator("#templateList .template-card")).toHaveCount(1);
    await general.press("End");
    await expect(events).toBeFocused();
    await expect(page.locator("#templateList .template-card")).toHaveCount(4);
    await events.press("Tab");
    await expect(search).toBeFocused();
    await search.press("Shift+Tab");
    await expect(events).toBeFocused();
    await events.press("Home");
    await expect(all).toBeFocused();
    await expect(page.locator("#templateList .template-card")).toHaveCount(23);
  });

  test("clears an empty search and category together and resumes searching @mobile", async ({
    page,
  }) => {
    await page.click("#btnTemplates");
    await page.getByRole("tab", { name: "Events", exact: true }).click();
    const search = page.locator("#templateSearch");
    await search.fill("winter");
    await expect(page.locator("#templateList .template-card")).toHaveCount(0);
    await expect(page.locator("#templateList > :not(li)")).toHaveCount(0);
    await page.getByRole("button", { name: "Clear filters", exact: true }).click();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue("");
    await expect(page.getByRole("tab", { name: "All", exact: true })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await expect(page.locator("#templateList .template-card")).toHaveCount(23);
    await search.fill("winter");
    await search.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.locator("#templateDetail .template-title")).toContainText("Winter");
    await expect(page.locator("#templateDetail .template-title")).toBeFocused();
    await page.click("#templateBack");
    await expect(page.locator("#templateList .template-card")).toBeFocused();
  });

  test("recovers from loading failures and restores focus to the chosen template", async ({
    page,
  }) => {
    await page.route(
      "**/templates/index.json",
      (route) => route.fulfill({ status: 503, body: "Unavailable" }),
      { times: 1 }
    );
    await page.click("#btnTemplates");
    await expect(page.locator("#templateIndexError")).toBeFocused();
    await expect(page.locator("#templateList > :not(li)")).toHaveCount(0);
    await page.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(page.locator("#templateList .template-card")).toHaveCount(23);
    await page.fill("#templateSearch", "hammock");
    await page.route(
      "**/templates/hammock*.json",
      (route) => route.fulfill({ status: 503, body: "Unavailable" }),
      { times: 3 }
    );
    await page.locator("#templateList .template-card").click();
    await expect(page.locator("#templateError")).toBeFocused();
    await page.getByRole("button", { name: "Back to templates", exact: true }).click();
    await expect(page.locator("#templateList .template-card")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#templateDetail .template-title")).toContainText(
      "Hammock"
    );
    await expect(page.locator("#templateDetail .template-title")).toBeFocused();
  });

  test("creates a new list from a template with optional tags", async ({ page }) => {
    await page.click("#btnTemplates");
    await page.click('#templateTabs button[data-category="style"]');
    await page.fill("#templateSearch", "winter");
    await page.click("#templateList .template-card");
    await page.click("#templateCreate");
    await expect(page.locator("#appDialogInput")).toHaveValue(/Winter/);
    await page.click("#appDialogConfirm");
    await expect(page.locator("#listSelect option")).toHaveCount(2);
    await expect(page).toHaveTitle(/Winter/);
    const items = await page.locator("#checklistContainer li.item").count();
    expect(items).toBeGreaterThan(40);
    expect(
      await page.locator("#checklistContainer .tag-optional").count()
    ).toBeGreaterThan(5);
    // Persisted and switchable
    await page.selectOption("#listSelect", { label: "My CampList" });
    await expect(page.locator("#checklistContainer section.card")).toHaveCount(11);
  });

  test("appends template sections to the current list", async ({ page }) => {
    await page.click("#btnTemplates");
    await page.fill("#templateSearch", "hammock");
    await page.click("#templateList .template-card");
    await page.click("#templateAppend");
    const sections = await page.locator("#checklistContainer section.card").count();
    expect(sections).toBeGreaterThan(11);
    await expect(page.locator("#toastContainer")).toContainText("Added");
    await page.click("#btnUndo");
    await expect(page.locator("#checklistContainer section.card")).toHaveCount(11);
  });
});
