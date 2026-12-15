create table if not exists kv(key text primary key, value jsonb not null, updated_at timestamptz default now());
create table if not exists locks(name text primary key, locked_until timestamptz not null, holder text);
create table if not exists config_versions(
  version serial primary key, effective_at timestamptz not null default now(), source_email_id text,
  config jsonb not null, diff jsonb not null default '{}', note text, expires_at timestamptz, reverts jsonb);
create table if not exists sources(name text primary key, alpha double precision not null default 2, beta double precision not null default 2, trust double precision not null default 0.5, updated_at timestamptz default now());
create table if not exists source_stats(id serial primary key, source text not null, at timestamptz default now(), trade_id int, win boolean, alpha double precision, beta double precision, trust double precision);
create table if not exists articles(
  id serial primary key, url_hash text unique not null, headline_norm text not null, headline text not null, summary text, url text not null,
  source text not null, symbols text[] default '{}', kind text not null default 'news', published_at timestamptz not null,
  fetched_at timestamptz default now(), candidates text[] default '{}', classified_at timestamptz, prefilter_reason text);
create index if not exists articles_norm on articles(headline_norm);
create index if not exists articles_unclassified on articles(classified_at) where classified_at is null;
create table if not exists events(event_key text primary key, ticker text not null, event_type text not null, headline text not null, source text not null, url text not null, published_at timestamptz not null, sources text[] default '{}', created_at timestamptz default now());
create table if not exists signals(
  id serial primary key, article_id int references articles(id), event_key text, ticker text, event_type text, direction int, materiality double precision,
  confidence double precision, novelty double precision, trust double precision, score double precision, reason text, source text, url text, headline text,
  published_at timestamptz, decision text, reject_reason text, considered_at timestamptz default now(), decided_at timestamptz, config_version int,
  unique(article_id));
create index if not exists signals_pending on signals(decision) where decision is null;
create index if not exists signals_ticker on signals(ticker, considered_at);
create table if not exists trades(
  id serial primary key, event_key text unique not null, symbol text not null, state text not null default 'CANDIDATE',
  headline text, source text, url text, published_at timestamptz, sources text[] default '{}', llm_reason text, score double precision,
  entry_date date, entry_time timestamptz, entry_notional double precision, qty double precision, entry_price double precision,
  exit_time timestamptz, exit_price double precision, exit_reason text, realised_pct double precision, spy_entry double precision, spy_exit double precision, excess_vs_spy double precision,
  reason_buy text, reason_sell text, config_version int, created_at timestamptz default now(), buy_attempts int default 0, sell_attempts int default 0);
create index if not exists trades_state on trades(state);
create index if not exists trades_symbol on trades(symbol);
create table if not exists orders(
  id serial primary key, client_order_id text unique not null, alpaca_order_id text, trade_id int references trades(id), symbol text not null, side text not null,
  notional double precision, qty double precision, status text not null default 'PENDING_SUBMIT', filled_qty double precision, avg_fill_price double precision,
  submitted_at timestamptz default now(), filled_at timestamptz, purpose text, error text);
create index if not exists orders_status on orders(status);
create index if not exists orders_trade on orders(trade_id);
create table if not exists positions_snap(id serial primary key, at timestamptz default now(), symbol text, qty double precision, market_value double precision, avg_entry double precision, unrealised_pct double precision);
create table if not exists equity_snap(id serial primary key, at timestamptz default now(), equity double precision, cash double precision, last_equity double precision, spy_price double precision);
create index if not exists equity_at on equity_snap(at);
create table if not exists emails_in(
  id serial primary key, gmail_message_id text unique not null, thread_id text, from_addr text, subject text, body text, received_at timestamptz,
  status text not null default 'processing', attempts int default 0, config_version int, result jsonb, handled_at timestamptz, created_at timestamptz default now());
create table if not exists emails_out(
  id serial primary key, dedupe_key text unique, kind text, to_addr text, cc text, subject text, html text, text text, thread_id text, in_reply_to text,
  status text not null default 'queued', attempts int default 0, gmail_id text, error text, created_at timestamptz default now(), sent_at timestamptz);
create index if not exists emails_out_status on emails_out(status);
create table if not exists llm_calls(id serial primary key, at timestamptz default now(), purpose text, model text, in_tokens int, out_tokens int, cost_usd double precision, ok boolean, error text);
create index if not exists llm_at on llm_calls(at);
create table if not exists job_runs(id serial primary key, started_at timestamptz default now(), duration_ms int, kind text, ok boolean, error text, detail jsonb);
create index if not exists job_started on job_runs(started_at);
create table if not exists families(id serial primary key, name text not null, share_pct double precision not null, contact text);
create table if not exists reports(id serial primary key, report_date date unique not null, sent_at timestamptz default now(), email_out_id int, summary jsonb);
