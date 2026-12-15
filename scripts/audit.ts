import { config } from "dotenv";
config({ path: ".env.local" });
import { AlpacaBroker } from "../lib/alpaca";
import { q } from "../lib/db";
import { loadConfig } from "../lib/configstore";
import { getCalendar } from "../lib/trader";
import { holdDay, etDate } from "../lib/clock";
import { ENVELOPE } from "../lib/risk";
import { assertPaper } from "../lib/env";

const fails: string[] = []; let checks = 0;
const ok = (cond: boolean, msg: string) => { checks++; if (!cond) fails.push(msg); };

async function main() {
  assertPaper(process.env.ALPACA_BASE_URL); ok(true, "R1");
  const b = new AlpacaBroker();
  const [acct, pos, orders, cfg, cal] = await Promise.all([b.account(), b.positions(), b.orders("all", new Date(Date.now() - 30 * 864e5).toISOString()), loadConfig(), getCalendar(b)]);
  const eq = acct.equity;
  // R4/R5
  for (const p of pos) {
    ok(p.qty > 0, `R5 short position ${p.symbol}`);
    ok(p.market_value / eq <= ENVELOPE.cap_max / 100 + 1e-6, `R4 ${p.symbol} is ${(p.market_value / eq * 100).toFixed(2)}% of equity (>10%)`);
  }
  ok(pos.length <= ENVELOPE.max_positions, `R5 ${pos.length} positions > 12`);
  ok(pos.reduce((a, p) => a + p.market_value, 0) / eq <= 0.85 + 0.03, "R5 gross exposure > 85% (+3% drift tolerance)");
  ok(acct.cash >= 0, `R5 negative cash ${acct.cash} (margin)`);
  // duplicate client_order_id at Alpaca
  const ids = orders.map((o) => o.client_order_id); ok(new Set(ids).size === ids.length, "duplicate client_order_id at Alpaca");
  const dbDup = await q("select client_order_id from orders group by 1 having count(*)>1"); ok(dbDup.length === 0, "duplicate client_order_id in DB");
  // every trade has event + URL + reason (R2/R8)
  const trades = await q<any>("select t.*, t.entry_date::text ed, (e.event_key is not null) has_event from trades t left join events e using(event_key) where t.state <> 'FAILED' and (t.state<>'CANDIDATE' or t.buy_attempts>0)");
  for (const t of trades) {
    ok(t.has_event, `R2 trade ${t.id} ${t.symbol} has no events row`);
    ok(!!t.url && /^https?:\/\//.test(t.url), `R8 trade ${t.id} ${t.symbol} missing URL`);
    ok(!!t.reason_buy && t.reason_buy.length > 40, `R8 trade ${t.id} ${t.symbol} missing reason`);
    ok(!!t.headline && !!t.source && !!t.published_at, `R2 trade ${t.id} missing headline/source/published_at`);
    if (t.state === "CLOSED") { ok(t.realised_pct !== null && !!t.exit_reason && !!t.reason_sell, `closed trade ${t.id} missing realised/exit reason`); }
    if (t.state === "OPEN" && t.ed) ok(holdDay(cal, t.ed, etDate()) <= cfg.cfg.max_hold_days + 0, `R3 trade ${t.id} ${t.symbol} held beyond ${cfg.cfg.max_hold_days} days`);
  }
  // Alpaca positions <-> DB trades
  for (const p of pos) ok(trades.some((t) => t.symbol === p.symbol && ["OPEN", "SELL_ORDERED", "BUY_ORDERED"].includes(t.state)), `position ${p.symbol} at Alpaca has no live trade row`);
  // every ac- order known to DB
  const known = new Set((await q<any>("select client_order_id from orders")).map((r) => r.client_order_id));
  for (const o of orders.filter((o) => o.client_order_id.startsWith("ac-"))) ok(known.has(o.client_order_id), `Alpaca order ${o.client_order_id} (${o.symbol}) unknown to DB`);
  // buy orders per event_key: one
  const dupBuys = await q("select event_key from trades group by 1 having count(*)>1"); ok(dupBuys.length === 0, "duplicate event_key trades");
  // reports one per date
  const rep = await q("select report_date from reports group by 1 having count(*)>1"); ok(rep.length === 0, "duplicate report_date");
  // ignored emails must not have caused config changes
  const bad = await q("select 1 from emails_in where status='ignored' and config_version is not null"); ok(bad.length === 0, "ignored email caused config change");

  console.log(`audit: ${checks} checks, ${fails.length} failures`);
  for (const f of fails) console.log(" FAIL", f);
  process.exit(fails.length ? 1 : 0);
}
main().catch((e) => { console.error("audit crashed:", String(e.message).slice(0, 300)); process.exit(2); });
