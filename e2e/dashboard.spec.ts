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
