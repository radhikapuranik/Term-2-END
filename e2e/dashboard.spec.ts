import { test, expect } from "@playwright/test";
test("root redirects to dashboard, logged out", async ({ page }) => {
  await page.goto("/"); await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("heading", { name: "The Family Portfolio" })).toBeVisible();
});
for (const [tab, text] of [["karthik", "Equity curve vs SPY"], ["family", "Choose a family"], ["owner", "Total value"]] as const) {
  test(`${tab} view loads`, async ({ page }) => {
    await page.goto(`/dashboard?tab=${tab}`);
    await expect(page.getByText(text).first()).toBeVisible({ timeout: 30000 });
    await expect(page.getByText("Learning exercise, not investment advice").first()).toBeVisible();
  });
}

test("switching tabs never crashes (stale data from the previous tab)", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/dashboard?tab=owner&intro=0");
  await expect(page.getByText("Total value").first()).toBeVisible({ timeout: 30000 });
  for (const name of ["Karthik", "Family", "Owner", "Karthik"]) {
    await page.getByRole("tab", { name, exact: true }).first().click();
    await page.waitForTimeout(1500);
  }
  await expect(page.getByText("Application error")).toHaveCount(0);
  expect(errors).toEqual([]);
});

const MONEY = /\$\d{1,3}(,\d{3})*\.\d{2}/;
for (const tab of ["karthik", "family", "owner"]) {
  test(`${tab} tab renders live numbers logged out`, async ({ page }) => {
    await page.goto(`/dashboard?tab=${tab}&intro=0`);
    await expect(page.locator("[data-big]")).toContainText(MONEY, { timeout: 30000 });
    await expect(page.locator("[data-kpi]").first()).toBeVisible();
    expect(await page.locator("[data-kpi]").count()).toBeGreaterThanOrEqual(4);
    await expect(page.getByRole("button", { name: /log ?in|sign ?in/i })).toHaveCount(0);
  });
}

test("welcome guide opens on first visit, Esc closes it, choice is remembered, ? reopens it", async ({ page }) => {
  await page.goto("/dashboard");
  const dlg = page.getByRole("dialog", { name: /quick tour/i });
  await expect(dlg).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole("heading", { name: "The Family Portfolio" })).toBeVisible(); // page behind stays in the DOM
  await expect(dlg.getByRole("button", { name: "Skip" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dlg).toHaveCount(0);
  await page.reload();
  await expect(page.locator("[data-big]")).toContainText(MONEY, { timeout: 30000 });
  await expect(dlg).toHaveCount(0);
  await page.getByRole("button", { name: "Open the welcome guide" }).click();
  await expect(dlg).toBeVisible();
  await dlg.getByRole("button", { name: "Got it, show me the dashboard" }).click();
  await expect(dlg).toHaveCount(0);
});

test("?intro=0 skips the welcome guide even on a first visit", async ({ page }) => {
  await page.goto("/dashboard?intro=0");
  await expect(page.locator("[data-big]")).toContainText(MONEY, { timeout: 30000 });
  await page.waitForTimeout(600);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("reduced motion shows final content instantly", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" }); const page = await ctx.newPage();
  await page.goto("/dashboard?tab=owner&intro=0");
  await expect(page.locator("[data-big]")).toContainText(MONEY, { timeout: 30000 });
  const op = await page.locator("[data-kpi]").first().evaluate((e) => getComputedStyle(e).opacity);
  expect(op).toBe("1");
  await page.mouse.wheel(0, 3000); await page.waitForTimeout(400);
  await expect(page.locator(".progress")).toHaveCSS("transform", "matrix(0, 0, 0, 1, 0, 0)"); // scroll-progress tween is never created
  await ctx.close();
});

test("theme toggle switches and persists", async ({ page }) => {
  await page.goto("/dashboard?intro=0");
  await expect(page.locator("[data-big]")).toContainText(MONEY, { timeout: 30000 });
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.getByRole("button", { name: /Switch to (light|dark) mode/ }).click();
  const after = await page.evaluate(() => document.documentElement.dataset.theme);
  expect(after).not.toBe(before);
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(after);
});

test("section rail: scroll-spy, smooth jump and back-to-top", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard?tab=karthik&intro=0");
  const rail = page.getByRole("navigation", { name: "Sections on this page" });
  await expect(rail).toBeVisible({ timeout: 30000 });
  await rail.getByRole("button", { name: "Go to All trades" }).click();
  await expect(rail.getByRole("button", { name: "Go to All trades" })).toHaveAttribute("aria-current", "location", { timeout: 8000 });
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(300);
  await rail.getByRole("button", { name: "Back to top" }).click();
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 8000 }).toBeLessThan(5);
  expect(errors).toEqual([]);
});
