import { randomUUID } from "node:crypto";
import { DateTime } from "luxon";
import { q, q1, kvGet, kvSet } from "./db";
import { AlpacaBroker, Broker } from "./alpaca";
import { GeminiLLM, LLM } from "./llm";
import { GmailMailer, Mailer, flushOutbox } from "./gmail";
import { expireConfigs, loadConfig } from "./configstore";
import { reconcile, runEntries, runExits, type Snap } from "./trader";
import { ingestAll } from "./ingest";
import { classifyPending } from "./signals";
import { pollInbox } from "./inbox";
import { maybeSendReport } from "./reports";
import { isOpenNow, et } from "./clock";
import { breakerTripped } from "./risk";
import { appEnv, redact } from "./env";

export type Deps = { broker?: Broker; llm?: LLM; mailer?: Mailer | null };
const BUDGET_MS = 42_000;

async function acquire(holder: string) {
  const r = await q1("insert into locks(name,locked_until,holder) values('tick', now() + interval '55 seconds', $1) on conflict(name) do update set locked_until = now() + interval '55 seconds', holder=$1 where locks.locked_until < now() returning holder", [holder]);
  return !!r;
}
const release = (holder: string) => q("update locks set locked_until = now() where name='tick' and holder=$1", [holder]);

/** One 1-minute tick. Overlap-safe (lease lock), every step isolated so one failure never blocks exits. */
export async function tick(deps: Deps = {}): Promise<{ status: number; detail: any }> {
  const holder = randomUUID(), t0 = Date.now();
  if (!(await acquire(holder))) return { status: 202, detail: { skipped: "lock busy" } };
  const detail: Record<string, any> = {}; let fatal: string | undefined;
  const left = () => BUDGET_MS - (Date.now() - t0);
  const step = async (name: string, fn: () => Promise<any>) => {
    const s = Date.now();
    try { detail[name] = await fn(); } catch (e: any) { detail[name] = { error: redact(String(e.message)).slice(0, 200) }; }
    detail[`${name}_ms`] = Date.now() - s;
  };
  try {
    const env = appEnv();
    const broker = deps.broker ?? new AlpacaBroker();
    const llm = deps.llm ?? new GeminiLLM();
    const mailer = deps.mailer !== undefined ? deps.mailer : process.env.GOOGLE_REFRESH_TOKEN && process.env.GMAIL_ADDRESS ? new GmailMailer() : null;
    await step("expire_config", expireConfigs);
    let cfg = await loadConfig();
    let snap: Snap;
    try { snap = await reconcile(broker, cfg); } catch (e: any) { throw new Error("reconcile failed: " + redact(e.message)); }
    const open = isOpenNow(snap.cal, snap.now);
    detail.market_open = open;
    await kvSet("live", { at: Date.now(), account: snap.account, positions: snap.positions, marketOpen: open, cfgVersion: cfg.version, breaker: breakerTripped(snap.account.equity, snap.account.last_equity) });

    const lastIngest = (await kvGet<number>("last_ingest")) ?? 0;
    if (Date.now() - lastIngest >= 110_000 && left() > 15_000) {
      await step("ingest", () => ingestAll(broker)); await kvSet("last_ingest", Date.now());
    }
    if (left() > 12_000) await step("classify", () => classifyPending(llm, cfg.version));
    if (open) {
      await step("exits", () => runExits(broker, snap));
      if (left() > 8_000) await step("entries", () => runEntries(broker, snap));
    }
    if (mailer) {
      if (left() > 6_000) await step("inbox", () => pollInbox(mailer, llm, snap.now));
      cfg = await loadConfig(); snap = { ...snap, cfg };
      await step("report", () => maybeSendReport(snap, DateTime.now()));
      await step("outbox", () => flushOutbox(mailer));
    } else detail.mail = "gmail not configured";
    const lastSnap = (await kvGet<number>("last_snap")) ?? 0;
    if (Date.now() - lastSnap >= 290_000) {
      await q("insert into equity_snap(equity,cash,last_equity,spy_price) values($1,$2,$3,$4)", [snap.account.equity, snap.account.cash, snap.account.last_equity, snap.spy ?? null]);
      for (const p of snap.positions) await q("insert into positions_snap(symbol,qty,market_value,avg_entry,unrealised_pct) values($1,$2,$3,$4,$5)", [p.symbol, p.qty, p.market_value, p.avg_entry_price, p.unrealized_plpc * 100]);
      await kvSet("last_snap", Date.now());
    }
  } catch (e: any) { fatal = redact(String(e.message)).slice(0, 300); }
  finally { await release(holder); }
  const ok = !fatal && !Object.values(detail).some((v: any) => v && typeof v === "object" && v.error);
  await q("insert into job_runs(duration_ms,kind,ok,error,detail) values($1,'tick',$2,$3,$4)", [Date.now() - t0, ok, fatal ?? null, JSON.stringify(detail)]);
  return { status: fatal ? 500 : 200, detail: { ok, fatal, ...detail } };
}
