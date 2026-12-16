// Visual QA: screenshots of every tab, the welcome guide, an expanded row and the empty state; light/dark; 1440 + 390.
import { chromium } from "@playwright/test";
const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000"; const OUT = "docs/screens";
(async () => {
  const b = await chromium.launch(); const only = process.argv[2];
  for (const [w, h] of [[1440, 900], [390, 844]] as const) for (const scheme of ["light", "dark"] as const) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, reducedMotion: "reduce", deviceScaleFactor: 1 });
    const page = await ctx.newPage(); const errs: string[] = []; page.on("pageerror", (e) => errs.push(e.message));
    for (const tab of ["karthik", "family", "owner"]) {
      if (only && !`${tab}-${w}-${scheme}`.includes(only)) continue;
      await page.goto(`${BASE}/dashboard?tab=${tab}&intro=0`); await page.waitForSelector("[data-hero] [data-big]", { timeout: 60000 }); await page.waitForTimeout(1500);
      await page.screenshot({ path: `${OUT}/${tab}-${w}-${scheme}.png`, fullPage: tab !== "karthik" });
      if (tab === "karthik") await page.screenshot({ path: `${OUT}/${tab}-${w}-${scheme}-top.png` });
    }
    if (!only || only.includes("extra")) {
      await page.goto(`${BASE}/dashboard?tab=karthik&intro=0`); await page.getByText("All trades").first().waitFor({ timeout: 60000 }); await page.waitForTimeout(800);
      const row = page.locator("tr.row").nth(3); await row.scrollIntoViewIfNeeded(); await page.locator("button[aria-label='Show details']").nth(3).click(); await page.waitForTimeout(600);
      await page.screenshot({ path: `${OUT}/expanded-row-${w}-${scheme}.png` });
      if (scheme === "light") { for (const [n, t] of [["curve", "Equity curve vs SPY"], ["positions", "Open positions"], ["rejected", "Rejected & waiting signals"], ["health", "System health"]]) { const sec = page.locator("section", { has: page.getByRole("heading", { name: t }) }); await sec.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await sec.screenshot({ path: `${OUT}/section-${n}-${w}.png` }); } }
      await page.goto(`${BASE}/dashboard?tab=karthik`); await page.waitForSelector("[data-welcome]"); await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}/welcome-${w}-${scheme}.png` });
    }
    await ctx.close(); if (errs.length) console.log("PAGE ERRORS", w, scheme, errs);
  }
  // empty state: stub the API with no trades/signals
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }); const page = await ctx.newPage();
  await page.route("**/api/state?view=karthik", async (r) => { const res = await r.fetch(); const j = await res.json(); Object.assign(j, { trades: [], openPositions: [], rejected: [], emailsIn: [], emailsOut: [], openCount: 0 }); await r.fulfill({ json: j }); });
  await page.goto(`${BASE}/dashboard?tab=karthik&intro=0`); await page.getByText("No trades yet.").first().waitFor(); await page.getByText("No trades yet.").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/empty-state-1440-light.png` });
  await b.close();
})();
