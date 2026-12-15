import { NextResponse } from "next/server";
import { q1, kvGet } from "@/lib/db";
import { AlpacaBroker } from "@/lib/alpaca";
export const dynamic = "force-dynamic";
export async function GET() {
  const out: any = { ok: true, mode: "paper", commit: process.env.VERCEL_GIT_COMMIT_SHA ?? "local" };
  try { await q1("select 1"); out.db = "ok"; } catch { out.db = "down"; out.ok = false; }
  try { const c = await new AlpacaBroker().clock(); out.alpaca_paper = "ok"; out.market_open = c.is_open; } catch { out.alpaca_paper = "down"; out.ok = false; }
  try {
    const j = await q1<any>("select started_at, ok, duration_ms from job_runs order by id desc limit 1");
    out.last_tick = j ? { at: j.started_at, ok: j.ok, ms: j.duration_ms } : null;
    out.trading_enabled = (process.env.TRADING_ENABLED ?? "true") !== "false";
    out.gmail_configured = !!process.env.GOOGLE_REFRESH_TOKEN;
  } catch { /* ignore */ }
  return NextResponse.json(out, { status: out.ok ? 200 : 503 });
}
