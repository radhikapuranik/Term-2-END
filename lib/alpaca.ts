import { appEnv, DATA_BASE } from "./env";
import { fetchJson } from "./retry";
import type { CalDay } from "./clock";

export type Account = { equity: number; cash: number; last_equity: number; status: string; trading_blocked: boolean; buying_power: number };
export type Position = { symbol: string; qty: number; market_value: number; avg_entry_price: number; current_price: number; unrealized_plpc: number };
export type AOrder = { id: string; client_order_id: string; symbol: string; side: string; status: string; qty: string | null; notional: string | null; filled_qty: string; filled_avg_price: string | null; filled_at: string | null; submitted_at: string; created_at: string };
export type NewsItem = { id: number; headline: string; summary: string; url: string; symbols: string[]; source: string; created_at: string };
export type Clock = { is_open: boolean; timestamp: string; next_open: string; next_close: string };

/** Broker interface so tests can mock Alpaca. */
export interface Broker {
  account(): Promise<Account>;
  clock(): Promise<Clock>;
  calendar(start: string, end: string): Promise<CalDay[]>;
  positions(): Promise<Position[]>;
  orders(status: "open" | "closed" | "all", afterIso?: string): Promise<AOrder[]>;
  orderByClientId(id: string): Promise<AOrder | null>;
  submit(o: { symbol: string; side: "buy" | "sell"; notional?: number; qty?: number; client_order_id: string }): Promise<AOrder>;
  prices(symbols: string[]): Promise<Record<string, number>>;
  news(symbols: string[], startIso: string): Promise<NewsItem[]>;
  assets(): Promise<{ symbol: string; tradable: boolean; status: string }[]>;
}

export class AlpacaBroker implements Broker {
  private base = appEnv().alpacaBase;           // R1 guard runs here — throws on non-paper
  private h = { "APCA-API-KEY-ID": appEnv().keyId, "APCA-API-SECRET-KEY": appEnv().secret, "Content-Type": "application/json" };
  private get = <T>(path: string, base = this.base) => fetchJson<T>(base + path, { headers: this.h });
  async account(): Promise<Account> {
    const a: any = await this.get("/v2/account");
    return { equity: +a.equity, cash: +a.cash, last_equity: +a.last_equity, status: a.status, trading_blocked: !!a.trading_blocked, buying_power: +a.buying_power };
  }
  clock() { return this.get<Clock>("/v2/clock"); }
  async calendar(start: string, end: string) { return this.get<CalDay[]>(`/v2/calendar?start=${start}&end=${end}`); }
  async positions(): Promise<Position[]> {
    const p: any[] = await this.get("/v2/positions");
    return p.map((x) => ({ symbol: x.symbol, qty: +x.qty, market_value: +x.market_value, avg_entry_price: +x.avg_entry_price, current_price: +x.current_price, unrealized_plpc: +x.unrealized_plpc }));
  }
  orders(status: "open" | "closed" | "all", afterIso?: string) {
    return this.get<AOrder[]>(`/v2/orders?status=${status}&limit=500&direction=desc${afterIso ? `&after=${encodeURIComponent(afterIso)}` : ""}`);
  }
  async orderByClientId(id: string) {
    try { return await this.get<AOrder>(`/v2/orders:by_client_order_id?client_order_id=${encodeURIComponent(id)}`); }
    catch (e: any) { if (e.status === 404) return null; throw e; }
  }
  submit(o: { symbol: string; side: "buy" | "sell"; notional?: number; qty?: number; client_order_id: string }) {
    const body: any = { symbol: o.symbol, side: o.side, type: "market", time_in_force: "day", client_order_id: o.client_order_id };
    if (o.notional) body.notional = o.notional.toFixed(2); else body.qty = String(o.qty);
    return fetchJson<AOrder>(this.base + "/v2/orders", { method: "POST", headers: this.h, body: JSON.stringify(body) });
  }
  async prices(symbols: string[]) {
    if (!symbols.length) return {};
    const j: any = await this.get(`/v2/stocks/snapshots?symbols=${symbols.join(",")}&feed=iex`, DATA_BASE);
    const out: Record<string, number> = {};
    for (const s of symbols) { const x = j[s] ?? j.snapshots?.[s]; const p = x?.latestTrade?.p ?? x?.minuteBar?.c ?? x?.dailyBar?.c; if (p) out[s] = +p; }
    return out;
  }
  async news(symbols: string[], startIso: string) {
    const qs = new URLSearchParams({ start: startIso, limit: "50", sort: "desc", ...(symbols.length ? { symbols: symbols.join(",") } : {}) });
    const j: any = await this.get(`/v1beta1/news?${qs}`, DATA_BASE);
    return (j.news ?? []) as NewsItem[];
  }
  assets() { return this.get<any[]>("/v2/assets?status=active&asset_class=us_equity"); }
}
