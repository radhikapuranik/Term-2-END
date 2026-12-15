// ALL trading rules live here as pure functions (no I/O). The LLM never sizes, prices or decides rule applicability.
import { createHash } from "node:crypto";
import { DateTime } from "luxon";
import { CalDay, dayOf, holdDay, isOpenNow, minutesSinceOpen, minutesToClose, sessionBounds, windowMinutes } from "./clock";
import { sectorOf } from "./universe";

export { assertPaper } from "./env";
export const sha1 = (s: string) => createHash("sha1").update(s).digest("hex");
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// ---------- Config & envelope ----------
export type Cfg = {
  halted: boolean;
  position_cap_pct: number;      // hard cap per stock (<=10)
  entry_size_pct: number;        // base entry size
  max_hold_days: number;         // <=3
  cash_reserve_pct: number;      // >=5
  exclude_tickers: string[];
  exclude_sectors: string[];
  include_only_sectors: string[];
  focus_sectors: string[];
  stop_loss_pct: number;
  take_profit_pct: number;
  min_score: number;
  report_time_ist: string;
  report_cc: string[];
};
export const DEFAULT_CFG: Cfg = {
  halted: false, position_cap_pct: 10, entry_size_pct: 4, max_hold_days: 3, cash_reserve_pct: 10,
  exclude_tickers: [], exclude_sectors: [], include_only_sectors: [], focus_sectors: [],
  stop_loss_pct: 4, take_profit_pct: 6, min_score: 0.35, report_time_ist: "19:30", report_cc: [],
};
export const ENVELOPE = { cap_max: 10, reserve_min: 5, hold_max: 3, stop_max: 4, min_score_floor: 0.25, max_positions: 12, gross_max_pct: 85, entry_max_ratio: 0.8, trim_trigger_ratio: 0.95, min_notional: 500 };
export const entryMaxPct = (c: Cfg) => c.position_cap_pct * ENVELOPE.entry_max_ratio;   // 8% at 10% cap
export const trimTriggerPct = (c: Cfg) => c.position_cap_pct * ENVELOPE.trim_trigger_ratio; // 9.5% at 10% cap

export type Patch = Partial<{
  halt: boolean; resume: boolean; position_cap_pct: number; entry_size_pct: number; max_hold_days: number; cash_reserve_pct: number;
  exclude_tickers: string[]; exclude_sectors: string[]; include_only_sectors: string[]; focus_sectors: string[];
  stop_loss_pct: number; take_profit_pct: number; min_score: number; sell_all_now: boolean; report_time_ist: string; report_cc: string[];
  until_date: string | null; notes: string; unclear: string[];
}>;
export type Clamp = { field: string; requested: any; applied: any; why: string };
export type PatchResult = { next: Cfg; changes: Partial<Cfg>; clamped: Clamp[]; sellAll: boolean; loosened: string[] };

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
/** Apply a parsed patch to the current config, clamping to the committee envelope (cap<=10%, reserve>=5%, hold<=3, paper only). */
export function applyPatch(cur: Cfg, p: Patch): PatchResult {
  const next: Cfg = { ...cur };
  const clamped: Clamp[] = [], loosened: string[] = [];
  const num = (f: keyof Cfg, v: number | undefined, lo: number, hi: number, whyHi: string, whyLo: string, looser: (n: number, c: number) => boolean, int = false) => {
    if (v === undefined || v === null || !Number.isFinite(v)) return;
    let a = clamp(int ? Math.round(v) : v, lo, hi);
    if (v > hi) clamped.push({ field: f, requested: v, applied: a, why: whyHi });
    else if (v < lo) clamped.push({ field: f, requested: v, applied: a, why: whyLo });
    (next as any)[f] = a;
    if (looser(a, (cur as any)[f])) loosened.push(f);
  };
  num("position_cap_pct", p.position_cap_pct, 1, ENVELOPE.cap_max, `committee limit is ${ENVELOPE.cap_max}% per stock`, "minimum cap is 1%", (a, c) => a > c);
  num("max_hold_days", p.max_hold_days, 1, ENVELOPE.hold_max, `committee limit is ${ENVELOPE.hold_max} trading days`, "minimum hold is 1 day", (a, c) => a > c, true);
  num("cash_reserve_pct", p.cash_reserve_pct, ENVELOPE.reserve_min, 50, "reserve above 50% would stop trading", `committee minimum cash reserve is ${ENVELOPE.reserve_min}%`, (a, c) => a < c);
  num("stop_loss_pct", p.stop_loss_pct, 0.5, ENVELOPE.stop_max, `committee limit: stop-loss may not be wider than ${ENVELOPE.stop_max}%`, "stop tighter than 0.5% would trigger on noise", (a, c) => a > c);
  num("take_profit_pct", p.take_profit_pct, 1, 15, "take-profit above 15% is out of range", "take-profit below 1% is out of range", () => false);
  num("min_score", p.min_score, ENVELOPE.min_score_floor, 1, "min_score above 1 would block all trades", `committee floor for min_score is ${ENVELOPE.min_score_floor}`, (a, c) => a < c);
  // entry size is bounded by the (possibly new) cap: entry max = 80% of cap
  const maxEntry = entryMaxPct(next);
  if (p.entry_size_pct !== undefined && Number.isFinite(p.entry_size_pct)) {
    const a = clamp(p.entry_size_pct, 0.5, maxEntry);
    if (p.entry_size_pct > maxEntry) clamped.push({ field: "entry_size_pct", requested: p.entry_size_pct, applied: a, why: `entry may not exceed ${maxEntry}% (80% of the ${next.position_cap_pct}% per-stock cap)` });
    next.entry_size_pct = a; if (a > cur.entry_size_pct) loosened.push("entry_size_pct");
  } else if (next.entry_size_pct > maxEntry) { next.entry_size_pct = maxEntry; }
  const list = (f: "exclude_tickers" | "exclude_sectors" | "include_only_sectors" | "focus_sectors", norm: (s: string) => string) => {
    const v = p[f]; if (!Array.isArray(v)) return;
    next[f] = [...new Set(v.map((s) => norm(String(s))).filter(Boolean))];
  };
  list("exclude_tickers", (s) => s.trim().toUpperCase());
  const ns = (s: string) => s.trim().toLowerCase();
  list("exclude_sectors", ns); list("include_only_sectors", ns); list("focus_sectors", ns);
  if (Array.isArray(p.report_cc)) next.report_cc = [...new Set(p.report_cc.map((s) => s.trim().toLowerCase()).filter((s) => EMAIL_RE.test(s)))];
  if (p.report_time_ist && /^([01]?\d|2[0-3]):[0-5]\d$/.test(p.report_time_ist)) next.report_time_ist = p.report_time_ist.padStart(5, "0");
  else if (p.report_time_ist) clamped.push({ field: "report_time_ist", requested: p.report_time_ist, applied: cur.report_time_ist, why: "not a valid HH:MM time" });
  // Conservative tie-break: halt wins over resume if both present.
  if (p.halt) next.halted = true; else if (p.resume) { next.halted = false; loosened.push("halted"); }
  const changes: Partial<Cfg> = {};
  for (const k of Object.keys(next) as (keyof Cfg)[]) if (JSON.stringify(next[k]) !== JSON.stringify(cur[k])) (changes as any)[k] = next[k];
  return { next, changes, clamped, sellAll: !!p.sell_all_now, loosened };
}

// ---------- Trust / learning ----------
export function trustOf(alpha: number, beta: number) {
  const n = alpha + beta;
  return clamp(0.5 + (alpha / n - 0.5) * Math.min(1, (n - 4) / 10 + 0.3), 0.2, 1.0);
}
export const scoreOf = (dir: number, mat: number, conf: number, nov: number, trust: number) => dir * mat * conf * nov * trust;

// ---------- IDs ----------
export const eventKey = (ticker: string, type: string, etDate: string) => sha1(`${ticker}|${type}|${etDate}`);
/** Deterministic: a retry of the same logical order can never double-submit. `variant` distinguishes attempts / trims. */
export const clientOrderId = (eventKeyStr: string, symbol: string, side: "buy" | "sell", variant = "") =>
  "ac-" + sha1(`${eventKeyStr}|${symbol}|${side}${variant ? "|" + variant : ""}`).slice(0, 20);

// ---------- Cash / exposure (R5) ----------
export function cashAvailable(cash: number, openBuyNotional: number, equity: number, reservePct: number) {
  return cash - openBuyNotional - (reservePct / 100) * equity;
}
export function pacedMinScore(o: { defaultMin: number; expectedByNow: number; completed: number; open: number; target?: number }) {
  const target = o.target ?? 20;
  const deficit = Math.max(0, (o.expectedByNow - o.completed - o.open) / target);
  const floor = 0.75 * o.defaultMin;
  return Math.max(floor, o.defaultMin * (1 - 0.25 * Math.min(1, deficit * 4)));
}
export function expectedByNow(cal: CalDay[], start: string, end: string, now: DateTime, target = 20) {
  const { total, elapsed } = windowMinutes(cal, start, end, now);
  return total > 0 ? (target * elapsed) / total : 0;
}

// ---------- Sizing (5.6) ----------
export function sizeNotional(o: { equity: number; score: number; cfg: Cfg; existingValue: number; cashAvail: number; grossValue: number }):
  { notional: number; reason?: string } {
  const scale = clamp(0.6 + o.score, 0.75, 1.25);
  let n = o.equity * (o.cfg.entry_size_pct / 100) * scale;
  n = Math.min(n, o.equity * (entryMaxPct(o.cfg) / 100) - o.existingValue, o.cashAvail, o.equity * (ENVELOPE.gross_max_pct / 100) - o.grossValue);
  n = Math.floor(n * 100) / 100;
  if (!(n >= ENVELOPE.min_notional)) return { notional: 0, reason: n <= 0 ? "limits_no_room" : "notional_below_min" };
  return { notional: n };
}

// ---------- Entry gate (5.5): returns FIRST failing reason or null ----------
export type GateCtx = {
  direction: number; score: number; minScoreEffective: number;
  cal: CalDay[]; now: DateTime;
  tradingEnabled: boolean; cfg: Cfg; pilotEnded: boolean; breakerTripped: boolean;
  ticker: string; heldTickers: string[]; eventKeyUsed: boolean; cooldownBlocked: boolean;
  hasEvent: boolean; urlOk: boolean | undefined; openPositions: number; notionalOk: boolean;
  pilotEndDate?: string;
};
export const TRANSIENT_REASONS = new Set(["market_closed", "open_buffer", "close_buffer", "url_unchecked"]);
export function entryGate(c: GateCtx): string | null {
  if (!c.hasEvent) return "no_event";                                          // R2
  if (c.direction !== 1) return "direction_not_positive";                      // long-only (R5)
  if (c.score < c.minScoreEffective) return "score_below_min";
  if (!isOpenNow(c.cal, c.now)) return "market_closed";
  if (minutesSinceOpen(c.cal, c.now) < 3) return "open_buffer";
  if (minutesToClose(c.cal, c.now) <= 20) return "close_buffer";
  if (!c.tradingEnabled) return "kill_switch";
  if (c.cfg.halted) return "halted";
  if (c.pilotEnded) return "pilot_ended";
  if (c.pilotEndDate && c.now.toISODate() === c.pilotEndDate && minutesToClose(c.cal, c.now) <= 90) return "pilot_final_day_cutoff";
  if (c.breakerTripped) return "circuit_breaker";
  if (isExcluded(c.ticker, c.cfg)) return "excluded";
  if (c.heldTickers.includes(c.ticker)) return "already_held";
  if (c.eventKeyUsed) return "event_already_traded";
  if (c.cooldownBlocked) return "cooldown";
  if (c.urlOk === undefined) return "url_unchecked";
  if (c.urlOk === false) return "url_dead";                                    // R8
  if (c.openPositions >= ENVELOPE.max_positions) return "max_positions";
  if (!c.notionalOk) return "limits_no_room";
  return null;
}
export function isExcluded(ticker: string, cfg: Cfg) {
  const sec = sectorOf(ticker);
  if (cfg.exclude_tickers.includes(ticker)) return true;
  if (cfg.exclude_sectors.includes(sec)) return true;
  if (cfg.include_only_sectors.length && !cfg.include_only_sectors.includes(sec)) return true;
  return false;
}
/** R7: day equity <= -3% vs account.last_equity. */
export const breakerTripped = (equity: number, lastEquity: number) => lastEquity > 0 && equity / lastEquity - 1 <= -0.03;

// ---------- Exits (5.8): first match wins ----------
export type ExitReason = "PILOT_END" | "SELL_ALL" | "CONFIG_EXCLUDED" | "TIME_STOP" | "STOP_LOSS" | "TAKE_PROFIT" | "NEWS_REVERSAL" | "TRIM_CAP";
export type ExitCtx = {
  symbol: string; entryDate: string; plPct: number; positionPctOfEquity: number; cfg: Cfg;
  cal: CalDay[]; now: DateTime; pilotEnd: string; sellAll: boolean; reversalNews: boolean; marketOpen: boolean;
};
export function exitDecision(c: ExitCtx): { reason: ExitReason; trimToPct?: number } | null {
  const today = c.now.toISODate()!;
  const toClose = minutesToClose(c.cal, c.now);
  // R3: pilot end — flatten by 15:45 ET (close-15min) on PILOT_END, immediately afterwards.
  if (today > c.pilotEnd || (today === c.pilotEnd && toClose >= 0 && toClose <= 15)) return { reason: "PILOT_END" };
  if (c.sellAll) return { reason: "SELL_ALL" };
  if (isExcluded(c.symbol, c.cfg)) return { reason: "CONFIG_EXCLUDED" };
  const hd = holdDay(c.cal, c.entryDate, today);
  if (hd > c.cfg.max_hold_days) return { reason: "TIME_STOP" };
  if (hd >= c.cfg.max_hold_days && toClose >= 0 && toClose <= 30) return { reason: "TIME_STOP" };
  if (c.plPct <= -c.cfg.stop_loss_pct) return { reason: "STOP_LOSS" };
  if (c.plPct >= c.cfg.take_profit_pct) return { reason: "TAKE_PROFIT" };
  if (c.reversalNews) return { reason: "NEWS_REVERSAL" };
  if (c.positionPctOfEquity > trimTriggerPct(c.cfg)) return { reason: "TRIM_CAP", trimToPct: entryMaxPct(c.cfg) };
  return null;
}
/** Qty to sell to bring a position back to `toPct` of equity. */
export const trimQty = (qty: number, price: number, equity: number, toPct: number) =>
  Math.max(0, Math.floor((qty - (equity * toPct) / 100 / price) * 1e6) / 1e6);

// ---------- Text (5.10) ----------
export function buyReason(o: { sym: string; notional: number; whenEt: string; whenIst: string; headline: string; source: string; published: string; llmReason: string; score: number; stop: number; tp: number; maxHold: number }) {
  return `Bought ${o.sym} $${o.notional.toFixed(2)} at ${o.whenEt} ET / ${o.whenIst} IST because ${o.headline} (${o.source}, ${o.published}). ${o.llmReason} Score ${o.score.toFixed(2)} = dir x materiality x confidence x novelty x trust. Exit plan: stop -${o.stop}%, target +${o.tp}%, max ${o.maxHold} trading days.`;
}
export const sellReason = (sym: string, reason: string, pct: number) =>
  `Sold ${sym}: exit reason ${reason}; realised ${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%.`;
