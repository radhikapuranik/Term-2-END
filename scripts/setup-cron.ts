// Creates (or updates) a NEW cron-job.org job that POSTs /api/tick every minute. Never touches other jobs.
import { config } from "dotenv";
config({ path: ".env.local" });
const TITLE = "Anchorline Pilot tick";
const base = "https://api.cron-job.org";
const H = { Authorization: `Bearer ${process.env.CRONJOB_API_KEY}`, "Content-Type": "application/json" };
async function main() {
  const url = process.argv[2];
  if (!url?.startsWith("https://")) throw new Error("usage: tsx scripts/setup-cron.ts https://<deployment>/api/tick");
  const job = { title: TITLE, url, enabled: true, saveResponses: false, requestMethod: 1,
    schedule: { timezone: "UTC", expiresAt: 0, hours: [-1], mdays: [-1], minutes: [-1], months: [-1], wdays: [-1] },
    extendedData: { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } } };
  const list: any = await (await fetch(`${base}/jobs`, { headers: H })).json();
  const mine = (list.jobs ?? []).find((j: any) => j.title === TITLE);
  if (mine) { const r = await fetch(`${base}/jobs/${mine.jobId}`, { method: "PATCH", headers: H, body: JSON.stringify({ job }) }); console.log("updated job", mine.jobId, r.status); }
  else { const r = await fetch(`${base}/jobs`, { method: "PUT", headers: H, body: JSON.stringify({ job }) }); console.log("created job", JSON.stringify(await r.json()), r.status); }
}
main().catch((e) => { console.error(String(e.message)); process.exit(1); });
