import { XMLParser } from "fast-xml-parser";
import { q, q1, kvGet, kvSet } from "./db";
import { sha1 } from "./risk";
import { UNIVERSE, MACRO_ETFS } from "./universe";
import { fetchText, fetchJson } from "./retry";
import { appEnv } from "./env";
import type { Broker } from "./alpaca";

export const stripHtml = (s: string) => (s ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
export const normHeadline = (s: string) => stripHtml(s).toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
const LISTICLE = /\b(top \d+|\d+ (best|top|stocks|reasons)|should you buy|should you sell|best stocks|stocks to (buy|watch|avoid)|is it too late|here's why|what to know|opinion:|motley fool|zacks rank|price target roundup|options? (alert|activity)|unusual options|buy or sell)\b/i;
export const isListicle = (h: string) => LISTICLE.test(h);

export const MACRO_FEEDS = ["https://www.federalreserve.gov/feeds/press_all.xml"];
const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });
const arr = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Raw = { headline: string; summary: string; url: string; source: string; symbols: string[]; kind: "news" | "filing" | "macro"; published_at: Date };

/** Pre-filter (free). Returns reject reason or candidate tickers. */
export function prefilter(r: Raw, now = Date.now()): { reason?: string; candidates: string[] } {
  const ageH = (now - +r.published_at) / 3.6e6;
  if (r.kind === "news" && ageH > 6) return { reason: "stale_over_6h", candidates: [] };
  if (r.kind !== "news" && ageH > 24) return { reason: "stale_over_24h", candidates: [] };
  if (isListicle(r.headline)) return { reason: "listicle_or_opinion", candidates: [] };
  let cands: string[] = [];
  if (r.kind === "macro") cands = MACRO_ETFS;
  else {
    cands = r.symbols.filter((s) => UNIVERSE.includes(s));
    if (r.symbols.length > 3) return { reason: "multi_ticker_roundup", candidates: [] };
    if (!cands.length) return { reason: "not_in_universe", candidates: [] };
  }
  return { candidates: [...new Set(cands)] };
}

async function store(rs: Raw[]) {
  let added = 0;
  for (const r of rs) {
    const headline = stripHtml(r.headline).slice(0, 400), url = r.url;
    if (!headline || !url) continue;
    const uh = sha1(url), hn = normHeadline(headline);
    const dup = await q1("select 1 from articles where url_hash=$1 or (headline_norm=$2 and fetched_at > now() - interval '48 hours')", [uh, hn]);
    if (dup) continue;
    const pf = prefilter({ ...r, headline });
    const ins = await q("insert into articles(url_hash,headline_norm,headline,summary,url,source,symbols,kind,published_at,candidates,classified_at,prefilter_reason) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, case when $11::text is null then null else now() end, $11) on conflict(url_hash) do nothing returning id",
      [uh, hn, headline, stripHtml(r.summary).slice(0, 1200), url, r.source, r.symbols, r.kind, r.published_at, pf.candidates, pf.reason ?? null]);
    if (ins.length) added++;
  }
  return added;
}

export async function ingestAlpacaNews(b: Broker) {
  const since = (await kvGet<string>("news_since")) ?? new Date(Date.now() - 6 * 3.6e6).toISOString();
  const start = new Date(Math.max(+new Date(since) - 10 * 60e3, Date.now() - 6 * 3.6e6)).toISOString();
  const items = await b.news(UNIVERSE, start);
  await kvSet("news_since", new Date().toISOString());
  return store(items.map((n) => ({ headline: n.headline, summary: n.summary, url: n.url, source: (n.source || "alpaca-news").toLowerCase(), symbols: n.symbols ?? [], kind: "news" as const, published_at: new Date(n.created_at) })));
}

async function cikMap(): Promise<Record<string, string>> {
  const cached = await kvGet<{ at: number; map: Record<string, string> }>("cik_map");
  if (cached && Date.now() - cached.at < 24 * 3.6e6) return cached.map;
  const j: any = await fetchJson("https://www.sec.gov/files/company_tickers.json", { headers: { "User-Agent": appEnv().secUA } }, 20000);
  const map: Record<string, string> = {};
  for (const v of Object.values<any>(j)) if (UNIVERSE.includes(v.ticker)) map[String(v.cik_str).padStart(10, "0")] = v.ticker;
  await kvSet("cik_map", { at: Date.now(), map });
  return map;
}
export async function ingestSec() {
  const ua = { "User-Agent": appEnv().secUA, Accept: "application/atom+xml" };
  const map = await cikMap();
  const feed = xml.parse(await fetchText("https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&output=atom&count=100", { headers: ua }, 15000));
  const out: Raw[] = [];
  let reqs = 0;
  for (const e of arr<any>(feed?.feed?.entry)) {
    const title: string = e.title ?? "";
    const m = title.match(/\((\d{10})\)/);
    const ticker = m ? map[m[1]] : undefined;
    if (!ticker) continue;
    const link = typeof e.link === "object" ? (arr<any>(e.link)[0]["@_href"] as string) : String(e.link);
    if (await q1("select 1 from articles where url_hash=$1", [sha1(link)])) continue;
    let items = "";
    if (reqs < 5) { // respect <=5 req/s: few lookups per tick, spaced
      try { reqs++; await sleep(250);
        const html = await fetchText(link, { headers: ua }, 8000);
        items = [...html.matchAll(/(\d\.\d\d):\s*([^<\n]+)/g)].map((x) => `Item ${x[1]} ${x[2].trim()}`).slice(0, 6).join("; ");
      } catch { /* index page unavailable: keep generic */ }
    }
    const company = title.replace(/^8-K\S*\s*-\s*/, "").replace(/\s*\(\d{10}\).*$/, "");
    out.push({ headline: `${company} (${ticker}) files Form 8-K${items ? ": " + items : ""}`, summary: stripHtml(String(e.summary?.["#text"] ?? e.summary ?? "")), url: link, source: "SEC EDGAR", symbols: [ticker], kind: "filing", published_at: new Date(e.updated ?? Date.now()) });
  }
  return store(out);
}
export async function ingestMacro() {
  let added = 0;
  for (const f of MACRO_FEEDS) {
    const doc = xml.parse(await fetchText(f, { headers: { "User-Agent": appEnv().secUA } }, 10000));
    const items = arr<any>(doc?.rss?.channel?.item).slice(0, 15);
    added += await store(items.map((i) => ({ headline: String(i.title), summary: String(i.description ?? ""), url: String(i.link), source: "Federal Reserve", symbols: [], kind: "macro" as const, published_at: new Date(i.pubDate ?? Date.now()) })));
  }
  return added;
}
/** Run all sources; one failing source never blocks the others. */
export async function ingestAll(b: Broker) {
  const res: Record<string, number | string> = {};
  for (const [n, fn] of [["news", () => ingestAlpacaNews(b)], ["sec", ingestSec], ["macro", ingestMacro]] as const) {
    try { res[n] = await (fn as () => Promise<number>)(); } catch (e: any) { res[n] = "error: " + String(e.message).slice(0, 120); }
  }
  return res;
}
