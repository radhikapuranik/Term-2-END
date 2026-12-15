# Anchorline Pilot

Autonomous, news-driven **paper-trading** system for a $100,000 Alpaca **paper** account (US trading days 14–18 Dec 2026).
Learning exercise, not investment advice. No real money is ever involved: the code refuses to start unless the broker URL is
`https://paper-api.alpaca.markets` (rule R1) and no live endpoint exists anywhere in the repository.

## Architecture
```
cron-job.org (every minute) --POST /api/tick (Bearer CRON_SECRET)--> Vercel (Next.js, Node)
  tick: lease-lock -> reconcile Alpaca -> ingest (2 min) -> classify (1 batched LLM call) -> exits -> entries
        -> inbox poll -> report check -> outbox flush -> equity snapshot (5 min) -> job_runs
Alpaca (source of truth) <-> Neon Postgres (cache + audit log) -> public read-only dashboard (/dashboard)
```
* `lib/risk.ts` — **every trading rule as a pure function** (gates, sizing, exits, pace, trust, config clamping). Unit-tested. The LLM never decides quantity, price or whether a rule applies.
* `lib/ingest.ts` Alpaca News, SEC EDGAR 8-K Atom (CIK→ticker, ≤5 req/s), Fed RSS; HTML stripped; dedupe by sha1(url) + normalised headline.
* `lib/signals.ts` pre-filter → one batched Gemini JSON call (temperature 0, zod-validated, one retry) → score = direction × materiality × confidence × novelty × trust(source).
* `lib/trader.ts` reconcile, exits, entries, order submission. Orders are written `PENDING_SUBMIT` *before* submit with a deterministic `client_order_id` (`ac-` + sha1(event_key|symbol|side)[:20]); reconcile settles by client_order_id, so a retry or a DB failure after submit can never double-order.
* `lib/inbox.ts`, `lib/gmail.ts`, `lib/reports.ts` — Gmail API (OAuth). Daily report 19:30 IST; Karthik's emails parsed into versioned config changes.
* `scripts/audit.ts` (`npm run audit`) asserts R2–R5, R8, order/event integrity against live Alpaca + DB.

## Hard rules (code-enforced after the AI)
R1 paper-only guard · R2 every buy tied to one news event (headline, source, URL, published_at) · R3 max hold 3 trading days (calendar-based, early closes respected; exit at close−30m on the last day; everything flattened by 15:45 ET on 2026-12-18; auto-halt afterwards) · R4 ≤10% per stock, entry ≤8%, trim to 8% if >9.5% · R5 long-only, no margin, cash reserve 10% net of pending buy orders, ≤12 positions, ≤85% gross · R6 pace controller lowers only `min_score` (floor 0.75×default), never another gate · R7 −3% day circuit breaker + `TRADING_ENABLED=false` kill switch (exits still allowed) · R8 every trade stores a reason and a URL verified (GET <400, 3 s) before ordering.

## Learning
Each news source has Beta(α, β) (prior 2,2; SEC 3,2). When a trade closes, win = realised % > 0; α += win, β += 1 − win for every contributing source; trust = clamp(0.5 + (α/(α+β) − 0.5)·min(1,(α+β−4)/10+0.3), 0.2, 1) so small samples stay near 0.5. Trust multiplies the score, so a source that keeps losing visibly counts for less. History is stored in `source_stats` and shown on the dashboard and in reports.

## Email control
Only the exact address `squad_1@pg27.mesaschool.co` is obeyed. The inbox query is `from:squad_1@pg27.mesaschool.co newer_than:14d`; dedupe is by Gmail message id in `emails_in`; the only label we add is our own `AC-Done`. Mail from anyone else is stored as *ignored* and shown on the dashboard; never replied to, labelled or marked read. Changes are clamped to the committee envelope and the reply (same thread) says what changed, when, what was clamped, and asks at most one clarification.

## Decisions & limits (conservative choices)
* **Locking** uses a lease row (`locks` table) instead of a Postgres session advisory lock because Neon's pooled endpoint is transaction-mode pgbouncer, where session locks are unreliable. Behaviour is identical: an overlapping tick returns 202.
* **Gemini** is called through the REST API (no SDK needed) with `GEMINI_MODEL` (default `gemini-3.5-flash-lite`; `gemini-2.5-flash` is no longer available to new keys). Cost figures are list-price *estimates* (`lib/llm.ts`).
* Score = dir×mat×conf×nov×trust with trust starting at 0.5 means a default `min_score` of 0.35 is demanding (needs mat·conf·nov ≳ 0.7). It is intentionally strict: quality over quantity; the pace controller relaxes it to at most 0.26.
* "Content-hash cache" is realised as dedupe by url hash and normalised headline before the LLM is ever called.
* No new buys on the final day after 14:30 ET so every trade can complete before the 15:45 flatten.
* Prices use Alpaca's free IEX feed; market orders use `time_in_force=day`; buys are fractional notional orders.
* 8-K feed items are enriched with the filing's Item numbers (≤5 index-page lookups per ingest run).

## Run
`cp .env.example .env.local` → fill → `npm i` → `npm run migrate` → `npm test` → `npm run dev`. `npm run validate` checks keys read-only; `npm run audit` checks invariants; `npx tsx scripts/setup-cron.ts https://<host>/api/tick` creates the cron-job.org job.
Secrets live only in `.env.local` (gitignored) and Vercel env vars.
