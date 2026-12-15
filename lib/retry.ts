import { redact } from "./env";
export class HttpError extends Error {
  constructor(public status: number, msg: string) { super(msg); }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Exponential backoff with jitter, max 3 attempts. Retries network errors, 429 and 5xx. */
export async function withRetry<T>(fn: () => Promise<T>, o: { max?: number; baseMs?: number; label?: string } = {}): Promise<T> {
  const max = o.max ?? 3, base = o.baseMs ?? 250;
  let last: unknown;
  for (let i = 0; i < max; i++) {
    try { return await fn(); } catch (e: any) {
      last = e;
      const st = e instanceof HttpError ? e.status : 0;
      const retryable = st === 0 || st === 429 || st >= 500;
      if (!retryable || i === max - 1) break;
      await sleep(base * 2 ** i + Math.random() * base);
    }
  }
  const m = last instanceof Error ? last.message : String(last);
  throw last instanceof HttpError ? new HttpError(last.status, redact(m)) : new Error(redact(`${o.label ?? "call"}: ${m}`));
}
export async function fetchJson<T = any>(url: string, init: RequestInit = {}, timeoutMs = 10000): Promise<T> {
  return withRetry(async () => {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    const text = await r.text();
    if (!r.ok) throw new HttpError(r.status, `${init.method ?? "GET"} ${url.split("?")[0]} -> ${r.status} ${text.slice(0, 200)}`);
    return (text ? JSON.parse(text) : {}) as T;
  }, { label: url.split("?")[0] });
}
export async function fetchText(url: string, init: RequestInit = {}, timeoutMs = 10000): Promise<string> {
  return withRetry(async () => {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    const t = await r.text();
    if (!r.ok) throw new HttpError(r.status, `GET ${url.split("?")[0]} -> ${r.status}`);
    return t;
  }, { label: url.split("?")[0] });
}
