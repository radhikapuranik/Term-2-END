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
  await page.goto("/dashboard?tab=owner");
  await expect(page.getByText("Total value").first()).toBeVisible({ timeout: 30000 });
  for (const name of ["Karthik", "Family", "Owner", "Karthik"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForTimeout(1500);
  }
  await expect(page.getByText("Application error")).toHaveCount(0);
  expect(errors).toEqual([]);
});
