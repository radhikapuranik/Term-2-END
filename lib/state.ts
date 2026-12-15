import { q, q1, kvGet } from "./db";
import { loadConfig } from "./configstore";
import { PRICING } from "./llm";
import { ET, IST } from "./clock";
import { DateTime } from "luxon";
import { appEnv } from "./env";

const START = 100000;
async function core() {
  const live = await kvGet<any>("live");
  const snap = await q1<any>("select equity, cash, last_equity from equity_snap order by id desc limit 1");
  const a = live?.account ?? snap ?? { equity: START, cash: START, last_equity: START };
  const positions: any[] = live?.positions ?? [];
  const t = await q1<any>("select count(*) filter (where state='CLOSED')::int completed, count(*) filter (where state='CLOSED' and realised_pct>0)::int wins, count(*) filter (where state in ('OPEN','SELL_ORDERED','BUY_ORDERED'))::int open from trades");
  const spy = await q<any>("select spy_price from equity_snap where spy_price is not null order by id asc limit 1");
  const spyLast = await q<any>("select spy_price from equity_snap where spy_price is not null order by id desc limit 1");
  const spyRet = spy[0] && spyLast[0] ? (spyLast[0].spy_price / spy[0].spy_price - 1) * 100 : null;
  return { live, a, positions, t, spyRet, equity: +a.equity, cash: +a.cash, last: +a.last_equity };
}
const nowStamp = () => ({ et: DateTime.now().setZone(ET).toFormat("ccc LLL d HH:mm"), ist: DateTime.now().setZone(IST).toFormat("ccc LLL d HH:mm") });

export async function getState(view: string, familyId?: number) {
  const c = await core();
  const base = { view, generatedAt: new Date().toISOString(), stamp: nowStamp(), equity: c.equity, cash: c.cash,
    totalPl: c.equity - START, totalPct: (c.equity / START - 1) * 100, spyPct: c.spyRet, completed: c.t.completed, target: 20, wins: c.t.wins, openCount: c.t.open };
  if (view === "family") return { ...base, ...(await familyView(c, familyId)) };
  if (view === "owner") return { ...base, ...(await ownerView(c)) };
  return { ...base, ...(await karthikView(c)) };
}

async function karthikView(c: any) {
  const cfg = await loadConfig();
  const lastTick = await q1<any>("select started_at, ok, duration_ms, error from job_runs order by id desc limit 1");
  const curve = await q<any>("select at, equity, spy_price from (select *, row_number() over (order by id) rn, count(*) over () cnt from equity_snap) x where rn % greatest(1, cnt/400) = 0 or rn = cnt order by at");
  const spy0 = curve.find((r: any) => r.spy_price)?.spy_price;
  const trades = await q<any>("select id, symbol, state, qty, entry_price, exit_price, exit_reason, realised_pct, excess_vs_spy, entry_time, exit_time, created_at, entry_notional, reason_buy, reason_sell, url, headline, source, sources, config_version, score, entry_date::text entry_date from trades where state <> 'FAILED' order by created_at desc limit 300");
  const openPos = trades.filter((t: any) => ["OPEN", "SELL_ORDERED", "BUY_ORDERED"].includes(t.state)).map((t: any) => {
    const p = c.positions.find((x: any) => x.symbol === t.symbol);
    return { ...t, plPct: p ? p.unrealized_plpc * 100 : null, marketValue: p?.market_value ?? null, pctEquity: p ? (p.market_value / c.equity) * 100 : null };
  });
  const rejected = await q<any>("select id, ticker, headline, direction, score, reject_reason, decision, considered_at, url, source from signals where (decision='REJECT' or (decision is null and reject_reason is not null)) order by id desc limit 120");
  const sources = await q<any>("select name, alpha, beta, trust from sources order by trust desc");
  const trustHist = await q<any>("select source, trust, win, at from source_stats order by id desc limit 60");
  const cfgLog = await q<any>("select version, effective_at, source_email_id, diff, note, expires_at from config_versions order by version desc limit 30");
  const emailsIn = await q<any>("select id, from_addr, subject, status, received_at, config_version, result, left(body, 300) body from emails_in order by id desc limit 40");
  const emailsOut = await q<any>("select id, kind, to_addr, subject, status, attempts, created_at, sent_at, error from emails_out order by id desc limit 40");
  const cost = await q<any>("select (at at time zone 'America/New_York')::date::text as day, count(*)::int calls, sum(in_tokens)::int in_tokens, sum(out_tokens)::int out_tokens, sum(cost_usd) usd from llm_calls group by 1 order by 1 desc limit 10");
  const jobs = await q<any>("select started_at, duration_ms, ok, error from job_runs order by id desc limit 12");
  const fails = await q1<any>("select count(*) filter (where not ok)::int f, count(*)::int n from job_runs where started_at > now() - interval '1 hour'");
  const reports = await q<any>("select report_date::text d, sent_at from reports order by report_date desc limit 5");
  const llm = await kvGet<any>("llm_status");
  const largest = c.positions.reduce((m: number, p: any) => Math.max(m, p.market_value), 0);
  return {
    kpi: { dayPl: c.equity - c.last, dayPct: (c.equity / c.last - 1) * 100, cashPct: (c.cash / c.equity) * 100, winRate: c.t.completed ? (c.t.wins / c.t.completed) * 100 : null,
      halted: cfg.cfg.halted, killSwitch: !appEnv().tradingEnabled, breaker: !!c.live?.breaker, marketOpen: !!c.live?.marketOpen, lastTick: lastTick ?? null, largestPct: (largest / c.equity) * 100, nextReport: `${cfg.cfg.report_time_ist} IST`, lastReport: reports[0]?.d ?? null },
    curve: curve.map((r: any) => ({ at: r.at, equity: +r.equity, spy: spy0 && r.spy_price ? START * (r.spy_price / spy0) : null })),
    trades, openPositions: openPos, rejected, sources, trustHist, config: cfg, cfgLog, emailsIn, emailsOut,
    cost: { rows: cost, pricing: PRICING, infra: 0 },
    health: { jobs, failuresLastHour: fails, llm, gmail: !!process.env.GOOGLE_REFRESH_TOKEN, mode: "paper" },
  };
}

async function familyView(c: any, familyId?: number) {
  const families = await q<any>("select id, name, share_pct, contact from families order by id");
  const f = families.find((x: any) => x.id === familyId) ?? families[0];
  if (!f) return { families: [], family: null };
  const sh = f.share_pct / 100;
  const closed = await q<any>("select symbol, realised_pct, entry_notional, exit_time, exit_reason, headline, url from trades where state='CLOSED' order by exit_time desc limit 30");
  const positions = c.positions.map((p: any) => ({ symbol: p.symbol, yourValue: p.market_value * sh, plPct: p.unrealized_plpc * 100 }));
  return {
    families: families.map((x: any) => ({ id: x.id, name: x.name })),
    family: { id: f.id, name: f.name, contact: f.contact, sharePct: f.share_pct, value: c.equity * sh, invested: START * sh, gain: (c.equity - START) * sh, returnPct: (c.equity / START - 1) * 100,
      positions, recent: closed.map((t: any) => ({ symbol: t.symbol, pct: t.realised_pct, yourGain: (t.entry_notional ?? 0) * (t.realised_pct / 100) * sh, why: t.headline, url: t.url, when: t.exit_time })),
      cashShare: c.cash * sh },
  };
}

async function ownerView(c: any) {
  const best = await q1<any>("select symbol, realised_pct from trades where state='CLOSED' order by realised_pct desc limit 1");
  const worst = await q1<any>("select symbol, realised_pct from trades where state='CLOSED' order by realised_pct asc limit 1");
  const cfg = await loadConfig();
  const largest = c.positions.reduce((m: any, p: any) => (p.market_value > (m?.market_value ?? 0) ? p : m), null);
  const largestPct = largest ? (largest.market_value / c.equity) * 100 : 0;
  const cashPct = (c.cash / c.equity) * 100;
  const ret = (c.equity / START - 1) * 100;
  const status = cfg.cfg.halted ? "paused by instruction" : !appEnv().tradingEnabled ? "stopped by the kill switch" : c.live?.breaker ? "paused for the day after a 3% loss" : "trading normally";
  const para = [
    `The portfolio is worth $${c.equity.toLocaleString("en-US", { maximumFractionDigits: 0 })}, ${ret >= 0 ? "up" : "down"} ${Math.abs(ret).toFixed(2)}% since the $100,000 start${c.spyRet !== null ? `, while the broad market (SPY) is ${c.spyRet >= 0 ? "up" : "down"} ${Math.abs(c.spyRet).toFixed(2)}% over the same period` : ""}.`,
    c.t.completed ? `${c.t.completed} of the 20 targeted trades are complete and ${c.t.wins} of them made money.` : `No trade has completed yet: the system only buys when a clearly material news item passes every safety check, so it is waiting for its first one.`,
    `${c.t.open} position${c.t.open === 1 ? " is" : "s are"} currently open; the biggest is ${largestPct.toFixed(1)}% of the portfolio (the limit is 10%) and ${cashPct.toFixed(0)}% is held in cash. The system is ${status}.`,
  ].join(" ");
  return { owner: { best: best ?? null, worst: worst ?? null, largestPct, cashPct, status, paragraph: para, spyPct: c.spyRet } };
}
