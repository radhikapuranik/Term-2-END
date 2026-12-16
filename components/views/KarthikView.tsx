"use client";
import dynamic from "next/dynamic";
import { CountUp } from "@/components/ui/CountUp";
import { DataTable } from "@/components/ui/DataTable";
import { Spark } from "@/components/ui/Spark";
import { Badge, CountBadge, Delta, Empty, ExtLink, Kpi, Section, Skel, SourceBadge, useNewIds } from "@/components/ui/Primitives";
import { both, pct, tone, usd } from "@/components/ui/format";
import { Hero } from "./Hero";

const EquityChart = dynamic(() => import("./EquityChart"), { ssr: false, loading: () => <div className="p-5"><Skel h={300} /></div> });
const Dt = ({ l, children }: { l: string; children: React.ReactNode }) => <div><dt>{l}</dt><dd>{children}</dd></div>;

export default function KarthikView({ d }: { d: any }) {
  const k = d.kpi; const waiting = !d.trades.length; const trust = (n: string) => d.sources.find((s: any) => s.name === n)?.trust;
  const newTrades = useNewIds(d.trades, (t: any) => t.id);
  const status = k.killSwitch ? "Kill switch" : k.halted ? "Halted" : k.breaker ? "Breaker" : k.marketOpen ? "Trading" : "Market closed";
  return (
    <>
      <Hero label="Equity" info="The total value of the practice portfolio right now: cash plus the shares it holds. It started at $100,000."
        number={<CountUp value={d.equity} fmt={(n) => usd(n)} />}
        chips={<><Delta value={d.totalPl}>{usd(d.totalPl)} · {pct(d.totalPct)}</Delta><span className="text-sm text-muted">start $100,000.00</span></>}
        spark={d.curve.length > 1 ? <Spark values={d.curve.map((r: any) => +r.equity)} /> : null}
        stamp={<>{d.stamp.et} ET · {d.stamp.ist} IST</>}
        kpis={<>
          <Kpi label="Day P&L" info="Profit or loss since the market opened today. Green is a gain, red a loss." value={<CountUp value={k.dayPl} fmt={(n) => usd(n)} />} tone={tone(k.dayPl)} sub={pct(k.dayPct)} />
          <Kpi label="Total P&L" info="Profit or loss since the pilot started, in dollars and percent." value={<CountUp value={d.totalPl} fmt={(n) => usd(n)} />} tone={tone(d.totalPl)} sub={pct(d.totalPct)} />
          <Kpi label="Cash" info="Money not invested. The rules always keep a reserve of cash as a safety cushion." value={<CountUp value={k.cashPct} fmt={(n) => `${n.toFixed(1)}%`} />} sub={usd(d.cash)} />
          <Kpi label="Open positions" info="Companies the portfolio holds right now. Largest shows the biggest one as a share of the total (limit 10%)." value={<CountUp value={d.openCount} fmt={(n) => String(Math.round(n))} />} sub={`largest ${k.largestPct.toFixed(1)}% of equity`} />
        </>} />

      <section data-reveal className="mt-4 md:mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
        <Kpi label="Completed" info="Trades fully finished (bought, then sold). The pilot aims for 20. Win rate is the share of those that made money." value={<><CountUp value={d.completed} fmt={(n) => String(Math.round(n))} />/20</>} sub={`win rate ${k.winRate === null ? "–" : k.winRate.toFixed(0) + "%"}`} />
        <Kpi label="Status" info="Whether the system is allowed to buy right now. Halted means new buying is paused, for example after Karthik's email." value={status} sub={k.halted ? "by committee" : "kill-switch off"} />
        <Kpi label="Last tick" info="The system wakes up every minute to read news and check positions. This shows the latest run and when the next daily report goes out." value={k.lastTick ? (k.lastTick.ok ? "OK" : "Error") : "–"} tone={k.lastTick ? (k.lastTick.ok ? "tone-gain" : "tone-loss") : ""} sub={<>{both(k.lastTick?.started_at)}<br />next report {k.nextReport}</>} />
      </section>

      {waiting && <section data-reveal className="mt-6"><div className="card p-6 md:p-8" style={{ background: "var(--accent-soft)" }}><b className="display text-lg">Waiting for the first trade.</b> <span className="text-muted">The system reads news every two minutes and only buys when a material, fresh item passes every safety check. Rejected candidates and the reasons appear below.</span></div></section>}

      <Section title="Equity curve vs SPY" note="Both normalised to $100,000 at the first snapshot (5-minute resolution)." info="Two lines starting at $100,000: our portfolio, and SPY (an index of the whole US market) for comparison. Hover to read exact values at any moment.">
        {d.curve.length < 2 ? <Empty title="Curve starts after the first two snapshots.">A snapshot is saved every few minutes, so the line appears shortly.</Empty> : <EquityChart data={d.curve} />}
      </Section>

      <Section title="Open positions" note="Exit plan: stop-loss, take-profit and a maximum hold in trading days (entry day = day 1)." info="Shares the portfolio owns right now. Each has an exit plan: sell if it falls too far (stop-loss), sell if it gains enough (take-profit), and always sell within the maximum number of trading days. Click a row for the full reason.">
        {!d.openPositions.length ? <Empty title="No open positions.">The portfolio is fully in cash until strong news passes every check.</Empty> :
          <DataTable label="Open positions" rows={d.openPositions} rowKey={(t: any) => t.id}
            cols={[
              { key: "s", label: "Symbol", tip: "The company's stock ticker.", render: (t: any) => <span className="font-medium">{t.symbol}</span> },
              { key: "st", label: "State", tip: "OPEN means the shares are held. Other states are orders in flight.", render: (t: any) => <Badge>{t.state}</Badge> },
              { key: "e", label: "Entry", tip: "Price paid per share and the day it was bought.", className: "whitespace-nowrap", render: (t: any) => <span className="num">{usd(t.entry_price)} · {t.entry_date ?? "pending"}</span> },
              { key: "v", label: "Value", right: true, tip: "What the holding is worth now.", render: (t: any) => <span className="num">{usd(t.marketValue)}</span> },
              { key: "pe", label: "% equity", right: true, tip: "Share of the whole portfolio. The limit is 10% for any one stock.", render: (t: any) => <span className="num">{t.pctEquity?.toFixed(1) ?? "–"}%</span> },
              { key: "u", label: "Unrealised", right: true, tip: "Gain or loss so far, not yet locked in because the shares are still held.", render: (t: any) => <span className={`num ${tone(t.plPct)}`}>{pct(t.plPct)}</span> },
              { key: "x", label: "Exit plan", tip: "When this position will be sold automatically.", className: "text-muted whitespace-nowrap", render: () => `stop -${d.config.cfg.stop_loss_pct}% · target +${d.config.cfg.take_profit_pct}% · max ${d.config.cfg.max_hold_days}d` }]}
            expand={(t: any) => <><Dt l="Why we bought">{t.reason_buy}</Dt><Dt l="News">{t.headline}<div className="mt-2 flex items-center gap-2"><SourceBadge name={t.source} /><ExtLink href={t.url}>Read the source</ExtLink></div></Dt><Dt l="Score">{t.score !== null && t.score !== undefined ? (+t.score).toFixed(3) : "–"}{trust(t.source) !== undefined && <span className="text-muted"> · source trust {(+trust(t.source)).toFixed(2)}</span>}</Dt><Dt l="Size">{t.qty ? `${(+t.qty).toFixed(3)} shares · ${usd(t.entry_notional)}` : "–"}</Dt></>} />}
      </Section>

      <Section title="All trades" count={<CountBadge n={d.trades.length} />} note="Every order is tied to one news event, with a reason written by code and a link to the source." info="Every practice trade the system has made, newest first. Each one is tied to a single news story, with a plain reason and a link so anyone can verify the source. Click a row to expand it.">
        {!d.trades.length ? <Empty title="No trades yet.">The system waits for strong news. Here's why that's normal: it only buys when a fresh, clearly material story passes every safety check, so quiet days mean no trade, and the daily email says why.</Empty> :
          <DataTable label="All trades" rows={d.trades} rowKey={(t: any) => t.id} newIds={newTrades}
            cols={[
              { key: "t", label: "Time (IST / ET)", tip: "When the buy happened, in New York and India time. If sold, the sell time is shown underneath.", className: "min-w-[128px]", render: (t: any) => <>{both(t.entry_time ?? t.created_at)}{t.exit_time && <div className="text-muted">sold {both(t.exit_time)}</div>}</> },
              { key: "s", label: "Symbol", tip: "Stock ticker. BUY → SELL means the round trip is complete.", render: (t: any) => <><span className="font-medium">{t.symbol}</span><div className="text-xs text-muted">BUY{t.exit_time ? " → SELL" : ""}</div></> },
              { key: "st", label: "Status", tip: "OPEN: still held. CLOSED: sold. The sell reason appears underneath.", render: (t: any) => <><Badge>{t.state}</Badge>{t.exit_reason && <div className="text-xs text-muted mt-1">{t.exit_reason}</div>}</> },
              { key: "q", label: "Qty", right: true, tip: "Number of shares (fractions allowed).", render: (t: any) => <span className="num">{t.qty ? (+t.qty).toFixed(3) : "–"}</span> },
              { key: "a", label: "Avg in / out", right: true, tip: "Average price paid, and the price sold at.", render: (t: any) => <span className="num">{usd(t.entry_price)}<br />{t.exit_price ? usd(t.exit_price) : "–"}</span> },
              { key: "p", label: "P&L", right: true, tip: "Profit or loss on this trade once sold.", render: (t: any) => <span className={`num ${tone(t.realised_pct)}`}>{t.realised_pct === null ? "–" : pct(t.realised_pct)}</span> },
              { key: "src", label: "Source (trust)", tip: "Which news source triggered the trade, and how far the system currently trusts it (0 to 1).", render: (t: any) => <>{t.source}{trust(t.source) !== undefined && <div className="text-xs text-muted">trust {(+trust(t.source)).toFixed(2)}</div>}</> },
              { key: "r", label: "Reason", tip: "Why the system made the trade, written by code from the actual rule checks.", className: "min-w-[240px] max-w-[360px]", render: (t: any) => <div className="line-clamp-2 text-sm">{t.reason_buy}{t.reason_sell && <div className="mt-1 text-muted">{t.reason_sell}</div>}</div> },
              { key: "l", label: "Link", tip: "The original news story, so you can check it yourself.", render: (t: any) => <ExtLink href={t.url} /> },
              { key: "c", label: "Cfg", tip: "Which version of the rule settings was active for this trade.", render: (t: any) => `v${t.config_version}` }]}
            expand={(t: any) => <><Dt l="Why we bought">{t.reason_buy}</Dt>{t.reason_sell && <Dt l="Why we sold">{t.reason_sell}</Dt>}<Dt l="News story">{t.headline}<div className="mt-2 flex items-center gap-2"><SourceBadge name={t.source} /><ExtLink href={t.url}>Read the source</ExtLink></div></Dt><Dt l="Score breakdown">score {t.score !== null && t.score !== undefined ? (+t.score).toFixed(3) : "–"}{trust(t.source) !== undefined && <> · source trust {(+trust(t.source)).toFixed(2)}</>}{t.excess_vs_spy !== null && t.excess_vs_spy !== undefined && <> · vs SPY {pct(+t.excess_vs_spy)}</>}</Dt><Dt l="Size">{usd(t.entry_notional)}</Dt></>} />}
      </Section>

      <Section title="Rejected & waiting signals" note="Every considered signal is logged with the first gate that failed." info="News stories the system looked at but did not trade, and the first safety check each one failed. Seeing these shows the rules are working. Click a row for the full headline.">
        {!d.rejected.length ? <Empty title="No signals considered yet.">As soon as news arrives, every story it weighs up will be listed here with the reason.</Empty> :
          <DataTable label="Rejected signals" rows={d.rejected} rowKey={(r: any) => r.id}
            cols={[
              { key: "w", label: "When", tip: "When the system considered this story.", className: "min-w-[128px]", render: (r: any) => both(r.considered_at) },
              { key: "t", label: "Ticker", tip: "The company the story is about.", render: (r: any) => r.ticker ?? "–" },
              { key: "h", label: "Headline", tip: "The news headline.", className: "min-w-[260px] max-w-[420px]", render: (r: any) => <div className="line-clamp-2">{r.headline}</div> },
              { key: "s", label: "Score", right: true, tip: "How strongly the AI rated the story as material (0 to 1).", render: (r: any) => <span className="num">{(+r.score).toFixed(3)}</span> },
              { key: "r", label: "Reason", tip: "The first rule the story failed.", render: (r: any) => r.reject_reason },
              { key: "l", label: "Link", tip: "The original story.", render: (r: any) => <ExtLink href={r.url} /> }]}
            expand={(r: any) => <><Dt l="Headline">{r.headline}</Dt><Dt l="Why it was rejected">{r.reject_reason}</Dt><Dt l="Decision">{r.decision}{r.direction ? ` · ${r.direction}` : ""} · score {(+r.score).toFixed(3)}</Dt><Dt l="Source"><SourceBadge name={r.source ?? "–"} /> <ExtLink href={r.url}>Read the source</ExtLink></Dt></>} />}
      </Section>

      <Section title="Source trust" note="Beta(alpha, beta) learned from closed trades; trust shrinks toward 0.5 for small samples. A losing source counts for less." info="The system learns which news sources lead to winning trades. Each source starts at 0.5 (neutral). Wins raise its trust, losses lower it, so unreliable sources count for less over time.">
        <DataTable label="Source trust" rows={d.sources} rowKey={(s: any) => s.name} cols={[
          { key: "n", label: "Source", render: (s: any) => s.name },
          { key: "a", label: "Alpha", right: true, tip: "Wins, plus a starting prior.", render: (s: any) => <span className="num">{(+s.alpha).toFixed(0)}</span> },
          { key: "b", label: "Beta", right: true, tip: "Losses, plus a starting prior.", render: (s: any) => <span className="num">{(+s.beta).toFixed(0)}</span> },
          { key: "t", label: "Trust", right: true, tip: "0 means never trust, 1 means fully trust.", render: (s: any) => <span className="inline-flex items-center gap-3 justify-end"><span className="hidden sm:inline-block w-24 h-1.5 rounded-full bg-surface-2 overflow-hidden"><i className="block h-full bg-accent" style={{ width: `${Math.round(+s.trust * 100)}%` }} /></span><span className="num">{(+s.trust).toFixed(3)}</span></span> }]} />
        {d.trustHist.length > 0 && <div className="p-4 text-sm text-muted border-t border-border">Recent changes: {d.trustHist.slice(0, 8).map((h: any, i: number) => <span key={i}>{h.source} → {(+h.trust).toFixed(2)} ({h.win ? "win" : "loss"}){i < 7 ? " · " : ""}</span>)}</div>}
      </Section>

      <Section title="Condition changes" note="Versioned config. Each change from Karthik's emails governs existing positions too." info="The rule settings are versioned. When Karthik emails a change, a new version is recorded here, and limits are clamped to safe bounds.">
        <DataTable label="Condition changes" rows={d.cfgLog} rowKey={(c: any) => c.version} cols={[
          { key: "v", label: "Version", render: (c: any) => `v${c.version}` },
          { key: "e", label: "Effective", className: "whitespace-nowrap", render: (c: any) => both(c.effective_at) },
          { key: "c", label: "Changes", tip: "Settings that changed in this version.", className: "text-sm", render: (c: any) => JSON.stringify(c.diff?.changes ?? {}) },
          { key: "cl", label: "Clamped", tip: "Requested values that were pulled back inside the safe limits.", className: "text-sm", render: (c: any) => (c.diff?.clamped ?? []).map((x: any) => `${x.field}: ${x.requested}→${x.applied}`).join("; ") || "–" },
          { key: "n", label: "Note", className: "text-muted", render: (c: any) => <>{c.note ?? ""}{c.expires_at ? ` (expires ${both(c.expires_at)})` : ""}</> }]} />
      </Section>

      <Section title="Email log — received" info="Emails the system has read. Only mail from Karthik's address can change settings; everything else is ignored and never answered.">
        {!d.emailsIn.length ? <Empty title="No emails received yet.">Instructions from Karthik will show up here once he sends one.</Empty> :
          <DataTable label="Emails received" rows={d.emailsIn} rowKey={(e: any) => e.id} cols={[
            { key: "w", label: "When", className: "whitespace-nowrap", render: (e: any) => both(e.received_at) }, { key: "f", label: "From", render: (e: any) => e.from_addr }, { key: "s", label: "Subject", render: (e: any) => e.subject },
            { key: "st", label: "Status", render: (e: any) => e.status === "ignored" ? <b>ignored (untrusted)</b> : <Badge kind={e.status}>{e.status}</Badge> },
            { key: "r", label: "Result", className: "text-sm text-muted", render: (e: any) => e.config_version ? `config v${e.config_version}` : e.status === "ignored" ? "never obeyed, never replied" : "" }]} />}
      </Section>
      <Section title="Email log — sent" info="Emails the system has sent, such as the daily report and replies to Karthik.">
        {!d.emailsOut.length ? <Empty title="No emails sent yet.">The first daily report goes out at the scheduled time.</Empty> :
          <DataTable label="Emails sent" rows={d.emailsOut} rowKey={(e: any) => e.id} cols={[
            { key: "w", label: "Created", className: "whitespace-nowrap", render: (e: any) => both(e.created_at) }, { key: "k", label: "Kind", render: (e: any) => e.kind }, { key: "t", label: "To", render: (e: any) => e.to_addr }, { key: "s", label: "Subject", render: (e: any) => e.subject },
            { key: "st", label: "Status", render: (e: any) => <><Badge kind={e.status}>{e.status}</Badge>{e.status === "queued" && e.attempts ? ` (${e.attempts} tries)` : ""}</> }]} />}
      </Section>

      <Section title="Daily cost" note={`LLM cost is a list-price estimate: $${d.cost.pricing.input_per_m}/1M input, $${d.cost.pricing.output_per_m}/1M output tokens. Infrastructure runs on free tiers ($0).`} info="What it costs to run the system each day. The AI model is billed per word it reads and writes; hosting and the database run on free plans.">
        {!d.cost.rows.length ? <Empty title="No LLM calls yet.">Costs appear after the AI model first reads some news.</Empty> :
          <DataTable label="Daily cost" rows={d.cost.rows} rowKey={(r: any) => r.day} cols={[
            { key: "d", label: "Day (ET)", render: (r: any) => r.day }, { key: "c", label: "LLM calls", right: true, render: (r: any) => <span className="num">{r.calls}</span> },
            { key: "i", label: "Tokens in", right: true, render: (r: any) => <span className="num">{r.in_tokens}</span> }, { key: "o", label: "Tokens out", right: true, render: (r: any) => <span className="num">{r.out_tokens}</span> },
            { key: "u", label: "LLM $", right: true, render: (r: any) => <span className="num">{(+r.usd).toFixed(4)}</span> }, { key: "n", label: "Infra $", right: true, render: () => <span className="num">0.00</span> }, { key: "t", label: "Total $", right: true, render: (r: any) => <span className="num">{(+r.usd).toFixed(4)}</span> }]} />}
      </Section>

      <Section title="System health" info="Is everything running? Shows the mode (always paper), recent failures, whether the AI model is reachable, and the latest runs.">
        <div className="p-5 md:p-6 text-sm grid grid-cols-2 sm:grid-cols-4 gap-5 border-b border-border">
          <div><div className="eyebrow mb-1">Mode</div>{d.health.mode} (paper only)</div>
          <div><div className="eyebrow mb-1">Ticks failed (1h)</div><span className="num">{d.health.failuresLastHour?.f ?? 0} / {d.health.failuresLastHour?.n ?? 0}</span></div>
          <div><div className="eyebrow mb-1">LLM</div>{d.health.llm ? (d.health.llm.ok ? "ok" : "down — no new buys") : "–"}</div>
          <div><div className="eyebrow mb-1">Gmail</div>{d.health.gmail ? "configured" : "not configured"}</div>
        </div>
        <DataTable label="Recent ticks" rows={d.health.jobs.map((j: any, i: number) => ({ ...j, _i: i }))} rowKey={(j: any) => j._i} cols={[
          { key: "t", label: "Tick", render: (j: any) => both(j.started_at) }, { key: "d", label: "Duration", right: true, render: (j: any) => <span className="num">{j.duration_ms} ms</span> },
          { key: "r", label: "Result", render: (j: any) => j.ok ? <Badge kind="ok">ok</Badge> : <Badge kind="error">{`error ${j.error ?? ""}`}</Badge> }]} />
      </Section>
    </>
  );
}
