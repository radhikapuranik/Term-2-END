import { describe, it, expect } from "vitest";
import { DateTime } from "luxon";
import { applyPatch, breakerTripped, cashAvailable, clientOrderId, DEFAULT_CFG, entryGate, exitDecision, expectedByNow, GateCtx, pacedMinScore, scoreOf, sizeNotional, trimQty, trustOf, eventKey } from "../lib/risk";
import { assertPaper } from "../lib/env";
import { holdDay, CalDay } from "../lib/clock";

const cal: CalDay[] = [
  { date: "2026-12-14", open: "09:30", close: "16:00" }, { date: "2026-12-15", open: "09:30", close: "16:00" },
  { date: "2026-12-16", open: "09:30", close: "16:00" }, { date: "2026-12-17", open: "09:30", close: "16:00" },
  { date: "2026-12-18", open: "09:30", close: "16:00" }, { date: "2026-12-21", open: "09:30", close: "16:00" },
  { date: "2026-12-24", open: "09:30", close: "13:00" },
];
const T = (s: string) => DateTime.fromISO(s, { zone: "America/New_York" });
const cfg = DEFAULT_CFG;
const gate = (o: Partial<GateCtx> = {}): GateCtx => ({
  direction: 1, score: 0.5, minScoreEffective: 0.35, cal, now: T("2026-12-15T11:00"), tradingEnabled: true, cfg, pilotEnded: false,
  breakerTripped: false, ticker: "AAPL", heldTickers: [], eventKeyUsed: false, cooldownBlocked: false, hasEvent: true, urlOk: true,
  openPositions: 0, notionalOk: true, pilotEndDate: "2026-12-18", ...o });

describe("R1 paper guard", () => {
  it("accepts paper, refuses anything else", () => {
    expect(assertPaper(undefined)).toBe("https://paper-api.alpaca.markets");
    expect(assertPaper("https://paper-api.alpaca.markets/")).toBe("https://paper-api.alpaca.markets");
    expect(() => assertPaper("https://api.alpaca.markets")).toThrow(/R1/);
  });
});
describe("R2/R8 no event / dead url = no trade", () => {
  it("no event", () => expect(entryGate(gate({ hasEvent: false }))).toBe("no_event"));
  it("dead url", () => expect(entryGate(gate({ urlOk: false }))).toBe("url_dead"));
  it("clean passes", () => expect(entryGate(gate())).toBeNull());
  it("first failing reason is reported", () => expect(entryGate(gate({ direction: -1, score: -1, urlOk: false }))).toBe("direction_not_positive"));
});
describe("R3 hold days", () => {
  it("counts across a weekend (Thu entry: Fri=2, Mon=3)", () => {
    expect(holdDay(cal, "2026-12-17", "2026-12-17")).toBe(1);
    expect(holdDay(cal, "2026-12-17", "2026-12-18")).toBe(2);
    expect(holdDay(cal, "2026-12-17", "2026-12-21")).toBe(3);
  });
  const ex = (now: string, entry: string, over: any = {}) => exitDecision({ symbol: "AAPL", entryDate: entry, plPct: 0, positionPctOfEquity: 4, cfg, cal, now: T(now), pilotEnd: "2026-12-18", sellAll: false, reversalNews: false, marketOpen: true, ...over });
  it("day 3 before close-30 holds, after exits", () => {
    expect(ex("2026-12-16T15:00", "2026-12-14")).toBeNull();
    expect(ex("2026-12-16T15:30", "2026-12-14")?.reason).toBe("TIME_STOP");
  });
  it("early-close day uses calendar close", () => {
    const cfg1 = { ...cfg, max_hold_days: 1 };
    expect(exitDecision({ symbol: "AAPL", entryDate: "2026-12-24", plPct: 0, positionPctOfEquity: 4, cfg: cfg1, cal, now: T("2026-12-24T12:30"), pilotEnd: "2027-01-31", sellAll: false, reversalNews: false, marketOpen: true })?.reason).toBe("TIME_STOP");
    expect(exitDecision({ symbol: "AAPL", entryDate: "2026-12-24", plPct: 0, positionPctOfEquity: 4, cfg: cfg1, cal, now: T("2026-12-24T12:15"), pilotEnd: "2027-01-31", sellAll: false, reversalNews: false, marketOpen: true })).toBeNull();
  });
  it("hold_day > max exits immediately", () => expect(ex("2026-12-21T09:40", "2026-12-15", { cal, pilotEnd: "2027-01-31" })?.reason).toBe("TIME_STOP"));
  it("flatten on 18 Dec by 15:45 ET", () => {
    expect(ex("2026-12-18T15:30", "2026-12-18")).toBeNull();
    expect(ex("2026-12-18T15:45", "2026-12-18")?.reason).toBe("PILOT_END");
    expect(ex("2026-12-21T09:31", "2026-12-18")?.reason).toBe("PILOT_END");
  });
  it("priority: stop before take profit; sell_all first", () => {
    expect(ex("2026-12-15T11:00", "2026-12-15", { plPct: -4 })?.reason).toBe("STOP_LOSS");
    expect(ex("2026-12-15T11:00", "2026-12-15", { plPct: 6 })?.reason).toBe("TAKE_PROFIT");
    expect(ex("2026-12-15T11:00", "2026-12-15", { plPct: -9, sellAll: true })?.reason).toBe("SELL_ALL");
    expect(ex("2026-12-15T11:00", "2026-12-15", { reversalNews: true })?.reason).toBe("NEWS_REVERSAL");
  });
});
describe("R4 caps", () => {
  it("entry limited to 8% including existing", () => {
    const r = sizeNotional({ equity: 100000, score: 1, cfg, existingValue: 6000, cashAvail: 50000, grossValue: 0 });
    expect(r.notional).toBe(2000);
  });
  it("position exactly 10% is not trimmed, >9.5% is trimmed to 8%", () => {
    const base = { symbol: "AAPL", entryDate: "2026-12-15", plPct: 1, cfg, cal, now: T("2026-12-15T11:00"), pilotEnd: "2026-12-18", sellAll: false, reversalNews: false, marketOpen: true };
    expect(exitDecision({ ...base, positionPctOfEquity: 9.5 })).toBeNull();
    expect(exitDecision({ ...base, positionPctOfEquity: 10 })).toEqual({ reason: "TRIM_CAP", trimToPct: 8 });
    expect(trimQty(100, 100, 100000, 8)).toBe(20);
  });
  it("lower cap from email trims earlier", () => {
    const c = { ...cfg, position_cap_pct: 5 };
    expect(exitDecision({ symbol: "A", entryDate: "2026-12-15", plPct: 0, positionPctOfEquity: 5, cfg: c, cal, now: T("2026-12-15T11:00"), pilotEnd: "2026-12-18", sellAll: false, reversalNews: false, marketOpen: true })?.reason).toBe("TRIM_CAP");
  });
});
describe("R5 cash", () => {
  it("cash floor counts pending buys and reserve", () => {
    expect(cashAvailable(50000, 12000, 100000, 10)).toBe(28000);
    const r = sizeNotional({ equity: 100000, score: 1, cfg, existingValue: 0, cashAvail: 28000, grossValue: 0 });
    expect(r.notional).toBe(5000);
  });
  it("skips below $500", () => expect(sizeNotional({ equity: 100000, score: .5, cfg, existingValue: 0, cashAvail: 300, grossValue: 0 }).reason).toBe("notional_below_min"));
  it("gross exposure <=85%", () => expect(sizeNotional({ equity: 100000, score: 1, cfg, existingValue: 0, cashAvail: 90000, grossValue: 84700 }).reason).toBe("notional_below_min"));
  it("max 12 positions", () => expect(entryGate(gate({ openPositions: 12 }))).toBe("max_positions"));
});
describe("R7 breaker / kill switch", () => {
  it("-3% trips", () => { expect(breakerTripped(97000, 100000)).toBe(true); expect(breakerTripped(97001, 100000)).toBe(false); });
  it("blocks entries", () => { expect(entryGate(gate({ breakerTripped: true }))).toBe("circuit_breaker"); expect(entryGate(gate({ tradingEnabled: false }))).toBe("kill_switch"); });
  it("halted config blocks entries but not exits", () => {
    expect(entryGate(gate({ cfg: { ...cfg, halted: true } }))).toBe("halted");
    expect(exitDecision({ symbol: "A", entryDate: "2026-12-15", plPct: -5, positionPctOfEquity: 4, cfg: { ...cfg, halted: true }, cal, now: T("2026-12-15T11:00"), pilotEnd: "2026-12-18", sellAll: false, reversalNews: false, marketOpen: true })?.reason).toBe("STOP_LOSS");
  });
});
describe("market-hours gates", () => {
  it("first 3 and last 20 minutes", () => {
    expect(entryGate(gate({ now: T("2026-12-15T09:32") }))).toBe("open_buffer");
    expect(entryGate(gate({ now: T("2026-12-15T09:33") }))).toBeNull();
    expect(entryGate(gate({ now: T("2026-12-15T15:40") }))).toBe("close_buffer");
    expect(entryGate(gate({ now: T("2026-12-15T17:00") }))).toBe("market_closed");
    expect(entryGate(gate({ now: T("2026-12-19T11:00") }))).toBe("market_closed");
  });
  it("final day cutoff and after pilot", () => {
    expect(entryGate(gate({ now: T("2026-12-18T14:45") }))).toBe("pilot_final_day_cutoff");
    expect(entryGate(gate({ pilotEnded: true }))).toBe("pilot_ended");
  });
});
describe("exclusions/cooldown/dup", () => {
  it("sector exclusion", () => expect(entryGate(gate({ cfg: { ...cfg, exclude_sectors: ["tech"] } }))).toBe("excluded"));
  it("held / event used / cooldown", () => {
    expect(entryGate(gate({ heldTickers: ["AAPL"] }))).toBe("already_held");
    expect(entryGate(gate({ eventKeyUsed: true }))).toBe("event_already_traded");
    expect(entryGate(gate({ cooldownBlocked: true }))).toBe("cooldown");
  });
  it("held tech position exits when tech excluded", () =>
    expect(exitDecision({ symbol: "AAPL", entryDate: "2026-12-15", plPct: 0, positionPctOfEquity: 4, cfg: { ...cfg, exclude_sectors: ["tech"] }, cal, now: T("2026-12-15T11:00"), pilotEnd: "2026-12-18", sellAll: false, reversalNews: false, marketOpen: true })?.reason).toBe("CONFIG_EXCLUDED"));
});
describe("sizing", () => {
  it("scale clamps 0.75..1.25", () => {
    expect(sizeNotional({ equity: 100000, score: 0.01, cfg, existingValue: 0, cashAvail: 1e6, grossValue: 0 }).notional).toBe(3000);
    expect(sizeNotional({ equity: 100000, score: 0.9, cfg, existingValue: 0, cashAvail: 1e6, grossValue: 0 }).notional).toBe(5000);
  });
  it("score formula", () => expect(scoreOf(1, .8, .9, .7, .5)).toBeCloseTo(0.252));
});
describe("pace controller", () => {
  it("no deficit -> default; big deficit -> floor 0.75x; never below", () => {
    expect(pacedMinScore({ defaultMin: .35, expectedByNow: 5, completed: 5, open: 0 })).toBeCloseTo(.35);
    expect(pacedMinScore({ defaultMin: .35, expectedByNow: 20, completed: 0, open: 0 })).toBeCloseTo(.2625);
    expect(pacedMinScore({ defaultMin: .35, expectedByNow: 3, completed: 0, open: 0 })).toBeGreaterThan(.2625);
  });
  it("expected_by_now from calendar minutes", () => {
    const e = expectedByNow(cal, "2026-12-14", "2026-12-18", T("2026-12-16T12:45"), 20);
    // 2 full days (780) + 195 min of 1950 total
    expect(e).toBeCloseTo((20 * 975) / 1950);
  });
});
describe("trust math", () => {
  it("prior 2,2 -> 0.5; shrinks to 0.5 for small n; losing source falls; clamp", () => {
    expect(trustOf(2, 2)).toBeCloseTo(.5);
    expect(trustOf(3, 2)).toBeCloseTo(0.5 + 0.1 * 0.4);
    expect(trustOf(2, 12)).toBeLessThan(trustOf(2, 4));
    expect(trustOf(2, 200)).toBe(0.2);
    expect(trustOf(200, 2)).toBeLessThanOrEqual(1);
  });
});
describe("ids", () => {
  it("client_order_id deterministic, unique per variant", () => {
    const e = eventKey("AAPL", "earnings", "2026-12-15");
    expect(clientOrderId(e, "AAPL", "buy")).toBe(clientOrderId(e, "AAPL", "buy"));
    expect(clientOrderId(e, "AAPL", "buy")).not.toBe(clientOrderId(e, "AAPL", "buy", "1"));
    expect(clientOrderId(e, "AAPL", "buy")).toMatch(/^ac-[0-9a-f]{20}$/);
  });
});
describe("config clamping", () => {
  it("allow 15% per stock -> clamp 10 and report", () => {
    const r = applyPatch(cfg, { position_cap_pct: 15 });
    expect(r.next.position_cap_pct).toBe(10);
    expect(r.clamped[0].field).toBe("position_cap_pct");
  });
  it("max 5% per stock tightens, entry size follows", () => {
    const r = applyPatch(cfg, { position_cap_pct: 5 });
    expect(r.next.position_cap_pct).toBe(5); expect(r.next.entry_size_pct).toBe(4);
    const r2 = applyPatch(cfg, { position_cap_pct: 4 }); expect(r2.next.entry_size_pct).toBeCloseTo(3.2);
  });
  it("hold<=3, reserve>=5, stop<=4, halt, sectors normalised", () => {
    const r = applyPatch(cfg, { max_hold_days: 9, cash_reserve_pct: 1, stop_loss_pct: 10, halt: true, exclude_sectors: ["Tech"] });
    expect(r.next).toMatchObject({ max_hold_days: 3, cash_reserve_pct: 5, stop_loss_pct: 4, halted: true, exclude_sectors: ["tech"] });
    expect(r.clamped.map((c) => c.field).sort()).toEqual(["cash_reserve_pct", "max_hold_days", "stop_loss_pct"]);
  });
  it("tightening is not flagged loosened; loosening is", () => {
    expect(applyPatch(cfg, { max_hold_days: 2 }).loosened).toEqual([]);
    expect(applyPatch({ ...cfg, max_hold_days: 1 }, { max_hold_days: 2 }).loosened).toContain("max_hold_days");
  });
  it("report time", () => expect(applyPatch(cfg, { report_time_ist: "19:00" }).next.report_time_ist).toBe("19:00"));
});
