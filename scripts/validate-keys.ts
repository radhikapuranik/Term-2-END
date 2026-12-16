import { config } from "dotenv";
config({ path: ".env.local" });
import { neon } from "@neondatabase/serverless";
import { AlpacaBroker } from "../lib/alpaca";
import { GmailMailer } from "../lib/gmail";

const res: [string, string][] = [];
const t = async (name: string, fn: () => Promise<string>) => { try { res.push([name, "PASS " + (await fn())]); } catch (e: any) { res.push([name, "FAIL " + String(e.message).replace(/\s+/g, " ").slice(0, 120)]); } };
async function main() {
  await t("ALPACA (paper)", async () => { const a = await new AlpacaBroker().account(); if (!process.env.ALPACA_KEY_ID!.startsWith("PK")) throw new Error("key id must start with PK"); return a.status; });
  await t("GEMINI", async () => {
    const m = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: "POST", headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts: [{ text: "Reply OK" }] }] }) });
    if (!r.ok) throw new Error("HTTP " + r.status); return m;
  });
  await t("DATABASE", async () => { const s: any = neon(process.env.DATABASE_URL!); await s.query("select 1"); return "select 1"; });
  if (process.env.GOOGLE_REFRESH_TOKEN && process.env.GMAIL_ADDRESS)
    await t("GMAIL (send test to self)", async () => { await new GmailMailer().send({ to: process.env.GMAIL_ADDRESS!, subject: "[Anchorline] key validation", text: "Gmail send works. Ignore this message." }); return "sent"; });
  else res.push(["GMAIL", "SKIPPED (GOOGLE_* / GMAIL_ADDRESS not set)"]);
  if (process.env.CRONJOB_API_KEY) await t("CRONJOB", async () => { const r = await fetch("https://api.cron-job.org/jobs", { headers: { Authorization: `Bearer ${process.env.CRONJOB_API_KEY}` } }); if (!r.ok) throw new Error("HTTP " + r.status); return "listed jobs (read-only)"; });
  else res.push(["CRONJOB", "SKIPPED (CRONJOB_API_KEY not set)"]);
  res.push(["CRON_SECRET", process.env.CRON_SECRET && process.env.CRON_SECRET.length >= 32 ? "PASS set" : "FAIL missing/short"]);
  res.push(["SEC_USER_AGENT", process.env.SEC_USER_AGENT ? "PASS set" : "PASS generic UA (optional)"]);
  for (const [k, v] of res) console.log(k.padEnd(28), v);
  process.exit(res.some(([, v]) => v.startsWith("FAIL")) ? 1 : 0);
}
main();
