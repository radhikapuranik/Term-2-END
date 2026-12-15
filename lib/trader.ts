import { DateTime } from "luxon";
import { q, q1, kvGet, kvSet } from "./db";
import type { AOrder, Broker, Account, Position } from "./alpaca";
import { CalDay, et, etDate, fmtBoth, holdDay, isOpenNow } from "./clock";
import { appEnv } from "./env";
import { LiveCfg, sellAllPending, clearSellAll } from "./configstore";
import { ENVELOPE, GateCtx, TRANSIENT_REASONS, breakerTripped, buyReason, cashAvailable, clientOrderId, entryGate, exitDecision, expectedByNow, pacedMinScore, sellReason, sizeNotional, trimQty } from "./risk";
import { learnFromClose } from "./learning";
import { sectorOf } from "./universe";

const TERMINAL = new Set(["filled", "canceled", "expired", "rejected", "replaced", "done_for_day", "suspended"]);
export type Snap = { account: Account; positions: Position[]; spy: number | undefined; cal: CalDay[]; now: DateTime; cfg: LiveCfg };
const num = (x: any) => (x === null || x === undefined ? null : +x);

export async function getCalendar(b: Broker): Promise<CalDay[]> {
  const today = etDate();
  const c = await kvGet<{ day: string; cal: CalDay[] }>("calendar");
  if (c?.day === today) return c.cal;
  const start = et().minus({ days: 14 }).toISODate()!, end = et().plus({ days: 14 }).toISODate()!;
  const cal = await b.calendar(start, end);
  await kvSet("calendar", { day: today, cal });
  return cal;
}

/** Alpaca is the source of truth: refresh account/positions, then settle every non-terminal order of ours. */
export async function reconcile(b: Broker, cfg: LiveCfg): Promise<Snap> {
  const [account, positions, cal, prices] = await Promise.all([b.account(), b.positions(), getCalendar(b), b.prices(["SPY"]).catch(() => ({} as Record<string, number>))]);
  const spy = prices.SPY;
  const all = await b.orders("all", new Date(Date.now() - 7 * 864e5).toISOString());
  const byCoid = new Map(all.map((o) => [o.client_order_id, o]));
  const open = await q<any>("select * from orders where status not in ('filled','canceled','expired','rejected','replaced','done_for_day','suspended','lost')");
  for (const row of open) {
    let ao: AOrder | null | undefined = byCoid.get(row.client_order_id);
    if (!ao) ao = await b.orderByClientId(row.client_order_id);
    if (!ao) {
      const ageS = (Date.now() - +new Date(row.submitted_at)) / 1000;
      if (row.status === "PENDING_SUBMIT" && ageS < 30) continue; // may be mid-submit in a concurrent path
      await q("update orders set status='rejected', error=coalesce(error,'never reached Alpaca') where id=$1", [row.id]);
      await settleOrder({ ...row, status: "rejected" }, null, spy);
      continue;
    }
    await syncOrder(row, ao, spy);
  }
  return { account, positions, spy, cal, now: et(), cfg };
}

async function syncOrder(row: any, ao: AOrder, spy?: number) {
  const status = ao.status.toLowerCase();
  await q("update orders set alpaca_order_id=$2, status=$3, filled_qty=$4, avg_fill_price=$5, filled_at=$6 where id=$1",
    [row.id, ao.id, status, +ao.filled_qty || 0, num(ao.filled_avg_price), ao.filled_at]);
  if (TERMINAL.has(status)) await settleOrder(row, { ...ao, status }, spy);
  else if (row.side === "buy" && (+ao.filled_qty || 0) > 0) await q("update trades set state='BUY_ORDERED' where id=$1 and state='CANDIDATE'", [row.trade_id]);
}

async function settleOrder(row: any, ao: AOrder | null, spy?: number) {
  const t = await q1<any>("select *, entry_date::text as entry_date_s from trades where id=$1", [row.trade_id]);
  if (!t) return;
  const fq = ao ? +ao.filled_qty || 0 : 0, fp = ao ? num(ao.filled_avg_price) : null;
  if (row.side === "buy") {
    if (fq > 0 && fp) {
      await q("update trades set state='OPEN', qty=$2, entry_price=$3, entry_time=$4, entry_date=$5, spy_entry=$6, entry_notional=$7 where id=$1 and state in ('CANDIDATE','BUY_ORDERED')",
        [t.id, fq, fp, ao!.filled_at, etDate(ao!.filled_at!), spy ?? null, fq * fp]);
    } else if (t.state === "BUY_ORDERED" || t.state === "CANDIDATE") {
      await q("update trades set state=$2 where id=$1", [t.id, t.buy_attempts < 3 ? "CANDIDATE" : "FAILED"]);
    }
    return;
  }
  // sell
  if (t.state === "CLOSED") return;
  const full = row.purpose !== "TRIM";
  if (full && ao && ao.status === "filled" && fp) {
    const entry = t.entry_price as number;
    const pct = (fp / entry - 1) * 100;
    const spyPct = t.spy_entry && spy ? (spy / t.spy_entry - 1) * 100 : null;
    const reason = row.purpose?.replace("EXIT:", "") ?? "EXIT";
    const upd = await q1<any>("update trades set state='CLOSED', exit_price=$2, exit_time=$3, exit_reason=$4, realised_pct=$5, spy_exit=$6, excess_vs_spy=$7, reason_sell=$8, qty=0 where id=$1 and state<>'CLOSED' returning id",
      [t.id, fp, ao.filled_at, reason, pct, spy ?? null, spyPct === null ? null : pct - spyPct, sellReason(t.symbol, reason, pct)]);
    if (upd) await learnFromClose({ id: t.id, sources: t.sources, source: t.source, realised_pct: pct });
  } else {
    const left = Math.max(0, (t.qty ?? 0) - fq);
    await q("update trades set state='OPEN', qty=$2 where id=$1", [t.id, left]);
  }
}

async function submitOrder(b: Broker, o: { tradeId: number; symbol: string; side: "buy" | "sell"; notional?: number; qty?: number; coid: string; purpose: string }, spy?: number) {
  const ins = await q1<any>("insert into orders(client_order_id,trade_id,symbol,side,notional,qty,purpose) values($1,$2,$3,$4,$5,$6,$7) on conflict(client_order_id) do nothing returning id",
    [o.coid, o.tradeId, o.symbol, o.side, o.notional ?? null, o.qty ?? null, o.purpose]);
  if (!ins) return null; // already ordered (idempotent)
  try {
    let ao = await b.orderByClientId(o.coid);
    if (!ao) ao = await b.submit({ symbol: o.symbol, side: o.side, notional: o.notional, qty: o.qty, client_order_id: o.coid });
    await syncOrder({ id: ins.id, side: o.side, trade_id: o.tradeId, purpose: o.purpose, client_order_id: o.coid }, ao, spy);
    return ao;
  } catch (e: any) {
    await q("update orders set status='rejected', error=$2 where id=$1", [ins.id, String(e.message).slice(0, 300)]);
    await settleOrder({ side: o.side, trade_id: o.tradeId, purpose: o.purpose }, null, spy);
    return null;
  }
}

// ---------------- EXITS ----------------
export async function runExits(b: Broker, s: Snap) {
  const trades = await q<any>("select *, entry_date::text as entry_date_s from trades where state='OPEN'");
  const sellAll = await sellAllPending();
  const open = isOpenNow(s.cal, s.now);
  const done: string[] = [];
  for (const t of trades) {
    const pos = s.positions.find((p) => p.symbol === t.symbol);
    if (!pos || pos.qty <= 0) continue;
    if (await q1("select 1 from orders where trade_id=$1 and side='sell' and status not in ('filled','canceled','expired','rejected','replaced','done_for_day','suspended','lost')", [t.id])) continue;
    const rev = await q1("select 1 from signals where ticker=$1 and direction=-1 and abs(score)>=0.3 and published_at > $2", [t.symbol, t.entry_time ?? t.created_at]);
    const d = exitDecision({ symbol: t.symbol, entryDate: t.entry_date_s ?? etDate(t.entry_time ?? t.created_at), plPct: pos.unrealized_plpc * 100,
      positionPctOfEquity: (pos.market_value / s.account.equity) * 100, cfg: s.cfg.cfg, cal: s.cal, now: s.now, pilotEnd: appEnv().pilotEnd, sellAll, reversalNews: !!rev, marketOpen: open });
    if (!d) continue;
    if (!open) continue; // never submit when market closed; exits fire at next open
    if (d.reason === "TRIM_CAP") {
      const qty = trimQty(pos.qty, pos.current_price, s.account.equity, d.trimToPct!);
      if (qty * pos.current_price < 1) continue;
      const n = (await q1<any>("select count(*)::int n from orders where trade_id=$1 and purpose='TRIM' and submitted_at::date = now()::date", [t.id]))!.n;
      await submitOrder(b, { tradeId: t.id, symbol: t.symbol, side: "sell", qty, coid: clientOrderId(t.event_key, t.symbol, "sell", `trim|${etDate()}|${n}`), purpose: "TRIM" }, s.spy);
      done.push(`${t.symbol}:TRIM_CAP`);
      continue;
    }
    await q("update trades set state='SELL_ORDERED', sell_attempts=sell_attempts+1 where id=$1", [t.id]);
    const ao = await submitOrder(b, { tradeId: t.id, symbol: t.symbol, side: "sell", qty: pos.qty, coid: clientOrderId(t.event_key, t.symbol, "sell", `x${t.sell_attempts}`), purpose: `EXIT:${d.reason}` }, s.spy);
    if (!ao) await q("update trades set state='OPEN' where id=$1 and state='SELL_ORDERED'", [t.id]);
    done.push(`${t.symbol}:${d.reason}`);
  }
  if (sellAll && !trades.length) await clearSellAll();
  return done;
}

// ---------------- ENTRIES ----------------
export async function urlAlive(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(3000), headers: { "User-Agent": url.includes("sec.gov") ? appEnv().secUA : "Mozilla/5.0 (compatible; AnchorlinePilot/1.0)" } });
    r.body?.cancel().catch(() => {});
    return r.status < 400;
  } catch { return false; }
}

export async function runEntries(b: Broker, s: Snap, deps: { urlAlive?: (u: string) => Promise<boolean> } = {}) {
  const check = deps.urlAlive ?? urlAlive;
  const log: string[] = [];
  const cfg = s.cfg.cfg, env = appEnv();
  const pending = await q<any>("select * from signals where decision is null order by score desc, id asc limit 40");
  const retry = await q<any>("select * from trades where state='CANDIDATE' and buy_attempts between 1 and 2");
  if (!pending.length && !retry.length) return log;

  const llmStatus = await kvGet<{ ok: boolean; at: number }>("llm_status");
  const llmDown = !!llmStatus && !llmStatus.ok && Date.now() - llmStatus.at < 15 * 60e3;
  const pendingBuys = await q<any>("select notional from orders where side='buy' and status not in ('filled','canceled','expired','rejected','replaced','done_for_day','suspended','lost')");
  let openBuy = pendingBuys.reduce((a, r) => a + (r.notional ?? 0), 0);
  const { equity, cash } = s.account;
  let cashAvail = cashAvailable(cash, openBuy, equity, cfg.cash_reserve_pct);
  let gross = s.positions.reduce((a, p) => a + p.market_value, 0) + openBuy;
  const held = new Set<string>([...s.positions.map((p) => p.symbol), ...(await q<any>("select symbol from trades where state in ('CANDIDATE','BUY_ORDERED','OPEN','SELL_ORDERED')")).map((r) => r.symbol)]);
  let openCount = held.size;
  const tripped = breakerTripped(equity, s.account.last_equity);
  const win = await expectedPace(s);
  const minEff = pacedMinScore({ defaultMin: cfg.min_score, expectedByNow: win.expected, completed: win.completed, open: win.open });
  const pilotEnded = etDate(s.now.toJSDate()) > env.pilotEnd;
  const baseGate = { cal: s.cal, now: s.now, tradingEnabled: env.tradingEnabled && !llmDown, cfg, pilotEnded, breakerTripped: tripped, pilotEndDate: env.pilotEnd };

  // retry buys whose order was rejected/cancelled (<=2 retries)
  for (const t of retry) {
    const g = entryGate({ ...baseGate, direction: 1, score: 1, minScoreEffective: 0, ticker: t.symbol, heldTickers: [], eventKeyUsed: false, cooldownBlocked: false, hasEvent: true, urlOk: true, openPositions: openCount - 1, notionalOk: true });
    if (g) continue;
    const notional = Math.min(t.entry_notional ?? 0, cashAvail);
    if (notional < ENVELOPE.min_notional) continue;
    await q("update trades set state='BUY_ORDERED', buy_attempts=buy_attempts+1 where id=$1", [t.id]);
    const ao = await submitOrder(b, { tradeId: t.id, symbol: t.symbol, side: "buy", notional, coid: clientOrderId(t.event_key, t.symbol, "buy", `r${t.buy_attempts}`), purpose: "BUY_RETRY" }, s.spy);
    if (!ao) await q("update trades set state='CANDIDATE' where id=$1 and state='BUY_ORDERED'", [t.id]);
    openBuy += notional; cashAvail -= notional; log.push(`retry ${t.symbol}`);
  }

  for (const sg of pending) {
    const decide = (decision: string, reason: string | null) => q("update signals set decision=$2, reject_reason=$3, decided_at=now(), config_version=$4 where id=$1", [sg.id, decision, reason, s.cfg.version]);
    const ageH = (Date.now() - +new Date(sg.published_at)) / 3.6e6;
    if (ageH > 24 || (ageH > 6 && !/sec edgar|federal/i.test(sg.source))) { await decide("REJECT", "stale"); continue; }
    if (!sg.ticker || !sg.event_key) { await decide("REJECT", "no_valid_ticker"); continue; }
    const sector = sectorOf(sg.ticker);
    const score = sg.score * (cfg.focus_sectors.includes(sector) ? 1.1 : 1);
    const existingValue = s.positions.find((p) => p.symbol === sg.ticker)?.market_value ?? 0;
    const sz = sizeNotional({ equity, score: Math.abs(score), cfg, existingValue, cashAvail, grossValue: gross });
    const used = await q1("select 1 from trades where event_key=$1", [sg.event_key]);
    const cd = await cooldown(sg.ticker, s.cal, s.now, sg.novelty);
    const ctx: GateCtx = { ...baseGate, direction: sg.direction, score, minScoreEffective: minEff, ticker: sg.ticker, heldTickers: [...held], eventKeyUsed: !!used, cooldownBlocked: cd, hasEvent: true, urlOk: undefined, openPositions: openCount, notionalOk: sz.notional > 0 };
    let reason = entryGate(ctx);
    if (reason === "url_unchecked") reason = entryGate({ ...ctx, urlOk: await check(sg.url) });
    if (reason && TRANSIENT_REASONS.has(reason)) { await q("update signals set reject_reason=$2 where id=$1", [sg.id, `waiting: ${reason}`]); continue; }
    if (reason) { await decide("REJECT", reason === "limits_no_room" ? sz.reason ?? reason : reason); continue; }

    // all gates passed -> create trade (unique event_key) then order
    const when = s.now.toJSDate();
    const [whenEt, whenIst] = fmtBoth(when).split(" ET / ").map((x, i) => (i === 0 ? x + "" : x.replace(" IST", "")));
    const reasonText = buyReason({ sym: sg.ticker, notional: sz.notional, whenEt: whenEt.replace(/ ET$/, ""), whenIst, headline: sg.headline, source: sg.source, published: fmtBoth(sg.published_at), llmReason: sg.reason, score, stop: cfg.stop_loss_pct, tp: cfg.take_profit_pct, maxHold: cfg.max_hold_days });
    const ev = await q1<any>("select sources from events where event_key=$1", [sg.event_key]);
    const t = await q1<any>("insert into trades(event_key,symbol,state,headline,source,url,published_at,sources,llm_reason,score,entry_notional,reason_buy,config_version,buy_attempts) values($1,$2,'BUY_ORDERED',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,1) on conflict(event_key) do nothing returning id",
      [sg.event_key, sg.ticker, sg.headline, sg.source, sg.url, sg.published_at, ev?.sources ?? [sg.source], sg.reason, score, sz.notional, reasonText, s.cfg.version]);
    if (!t) { await decide("REJECT", "event_already_traded"); continue; }
    const ao = await submitOrder(b, { tradeId: t.id, symbol: sg.ticker, side: "buy", notional: sz.notional, coid: clientOrderId(sg.event_key, sg.ticker, "buy"), purpose: "BUY" }, s.spy);
    await decide("BUY", null);
    held.add(sg.ticker); openCount++; openBuy += sz.notional; cashAvail -= sz.notional; gross += sz.notional;
    log.push(`${ao ? "BUY" : "BUY-FAILED"} ${sg.ticker} $${sz.notional}`);
  }
  return log;
}

async function cooldown(ticker: string, cal: CalDay[], now: DateTime, novelty: number) {
  const last = await q1<any>("select exit_time from trades where symbol=$1 and state='CLOSED' order by exit_time desc limit 1", [ticker]);
  if (!last) return false;
  const within = holdDay(cal, etDate(last.exit_time), now.toISODate()!) <= 2; // exit day + next trading day
  return within && !(novelty >= 0.6);
}

async function expectedPace(s: Snap) {
  const env = appEnv();
  const expected = expectedByNow(s.cal, env.pilotStart, env.pilotEnd, s.now, 20);
  const c = await q1<any>("select count(*) filter (where state='CLOSED')::int closed, count(*) filter (where state in ('CANDIDATE','BUY_ORDERED','OPEN','SELL_ORDERED'))::int open from trades");
  return { expected, completed: c.closed, open: c.open };
}
export { expectedPace };
