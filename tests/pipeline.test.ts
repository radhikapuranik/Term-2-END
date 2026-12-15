import { describe, it, expect } from "vitest";
import { DateTime } from "luxon";
import { prefilter, stripHtml, normHeadline, isListicle } from "../lib/ingest";
import { ClassifySchema } from "../lib/signals";
import { reportDue } from "../lib/reports";
import type { CalDay } from "../lib/clock";

const cal: CalDay[] = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"].map((date) => ({ date, open: "09:30", close: "16:00" }));
const raw = (o: any = {}) => ({ headline: "Apple beats earnings estimates", summary: "", url: "https://x.test/a", source: "benzinga", symbols: ["AAPL"], kind: "news" as const, published_at: new Date(), ...o });

describe("pre-filter", () => {
  it("keeps universe news, drops stale/listicle/unknown/roundup", () => {
    expect(prefilter(raw()).candidates).toEqual(["AAPL"]);
    expect(prefilter(raw({ published_at: new Date(Date.now() - 7 * 3.6e6) })).reason).toBe("stale_over_6h");
    expect(prefilter(raw({ headline: "Top 10 stocks to buy now" })).reason).toBe("listicle_or_opinion");
    expect(prefilter(raw({ symbols: ["ZZZZ"] })).reason).toBe("not_in_universe");
    expect(prefilter(raw({ symbols: ["AAPL", "MSFT", "NVDA", "AMD"] })).reason).toBe("multi_ticker_roundup");
  });
  it("filings may be older than 6h; macro maps to ETFs", () => {
    expect(prefilter(raw({ kind: "filing", published_at: new Date(Date.now() - 10 * 3.6e6) })).reason).toBeUndefined();
    expect(prefilter(raw({ kind: "macro", symbols: [] })).candidates).toContain("SPY");
  });
  it("strips html and normalises", () => {
    expect(stripHtml("<p>Hi &amp; <b>bye</b></p>")).toBe("Hi & bye");
    expect(normHeadline("Apple Beats!  Estimates")).toBe("apple beats estimates");
    expect(isListicle("Should you buy Tesla stock?")).toBe(true);
  });
});
describe("LLM schema", () => {
  it("accepts valid, rejects invalid", () => {
    const good = { results: [{ id: 1, ticker: "AAPL", event_type: "earnings", direction: 1, materiality: .8, confidence: .9, novelty: .7, reason: "x" }] };
    expect(ClassifySchema.safeParse(good).success).toBe(true);
    expect(ClassifySchema.safeParse({ results: [{ ...good.results[0], direction: 2 }] }).success).toBe(false);
    expect(ClassifySchema.safeParse({ results: [{ ...good.results[0], materiality: 3 }] }).success).toBe(false);
    expect(ClassifySchema.safeParse("junk").success).toBe(false);
  });
});
describe("daily report scheduling", () => {
  const at = (s: string) => DateTime.fromISO(s, { zone: "Asia/Kolkata" });
  it("first deploy sends immediately for the latest trading day", () => expect(reportDue(cal, at("2026-12-15T13:42"), "19:30", new Set(), "2026-12-14")).toBe("2026-12-15"));
  it("not before 19:30 IST, once after, never twice", () => {
    const ex = new Set(["2026-12-15"]);
    expect(reportDue(cal, at("2026-12-16T19:29"), "19:30", ex, "2026-12-14")).toBeNull();
    expect(reportDue(cal, at("2026-12-16T19:30"), "19:30", ex, "2026-12-14")).toBe("2026-12-16");
    expect(reportDue(cal, at("2026-12-16T21:00"), "19:30", new Set([...ex, "2026-12-16"]), "2026-12-14")).toBeNull();
  });
  it("catches up a missed day (sends the most recent missed)", () =>
    expect(reportDue(cal, at("2026-12-17T20:00"), "19:30", new Set(["2026-12-15"]), "2026-12-14")).toBe("2026-12-17"));
  it("no report on non-trading days (weekend)", () => expect(reportDue(cal, at("2026-12-19T20:00"), "19:30", new Set(["2026-12-18"]), "2026-12-14")).toBeNull());
  it("respects configured time", () => {
    expect(reportDue(cal, at("2026-12-16T18:59"), "19:00", new Set(["2026-12-15"]), "2026-12-14")).toBeNull();
    expect(reportDue(cal, at("2026-12-16T19:00"), "19:00", new Set(["2026-12-15"]), "2026-12-14")).toBe("2026-12-16");
  });
});
