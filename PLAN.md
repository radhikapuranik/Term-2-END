# Anchorline Pilot — plan (paper trading only)
Modules (lib/): env (paper guard) · db (Neon) · retry · risk (ALL rules, pure) · universe · clock (calendar math) ·
alpaca (client+interface) · ingest (news/SEC/Fed) · signals (prefilter, LLM classify, score) · llm (Gemini REST) ·
trader (reconcile, exits, entries, orders) · learning (Beta trust) · configstore (versioned config) ·
gmail · inbox (poll+parse) · reports · state (dashboard JSON) · tick (orchestrator) · audit.
Tables: config_versions, sources, source_stats, articles, events, signals, orders, trades, positions_snap, equity_snap,
emails_in, emails_out, llm_calls, job_runs, families, reports, kv, locks.
Tick (POST /api/tick, Bearer, every minute, <50s): lease-lock -> reconcile Alpaca -> [ingest every 2m] -> classify ->
exits -> entries (market hours) -> inbox poll -> report check -> equity snapshot (5m) -> job_runs.
Source of truth: Alpaca. DB = cache + audit. Orders are written PENDING_SUBMIT before submit; reconcile by client_order_id.
Trade lifecycle: CANDIDATE -> BUY_ORDERED -> OPEN -> SELL_ORDERED -> CLOSED (FAILED on dead buy).
Rules R1-R8 live in lib/risk.ts, unit-tested; LLM only classifies text, never sizes or gates.
Locking: lease row (not session advisory lock) because Neon's pooler is transaction-mode.
