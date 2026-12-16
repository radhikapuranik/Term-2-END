"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const usd = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "–" : `$${(+x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`);
const pct = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "–" : `${x >= 0 ? "+" : ""}${(+x).toFixed(d)}%`);
const cls = (x: number | null | undefined) => (x === null || x === undefined ? "" : x > 0 ? "pos" : x < 0 ? "neg" : "");
const both = (iso?: string | null) => {
  if (!iso) return "–";
  const d = new Date(iso);
  const f = (tz: string) => d.toLocaleString("en-GB", { timeZone: tz, month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  return `${f("America/New_York")} ET · ${d.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })} IST`;
};

function Skel({ h = 80 }: { h?: number }) { return <div className="skel" style={{ height: h }} />; }
function Kpi({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: number | null }) {
  return (<div className="card p-4"><div className="mute text-[11px] uppercase tracking-wider">{label}</div><div className={`serif text-2xl mt-1 ${cls(tone)}`}>{value}</div>{sub && <div className="mute text-xs mt-1">{sub}</div>}</div>);
}
function Section({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (<section className="mt-8"><h2 className="serif text-xl mb-1">{title}</h2>{note && <p className="mute text-xs mb-3">{note}</p>}<div className="card overflow-x-auto">{children}</div></section>);
}
const Empty = ({ children }: { children: React.ReactNode }) => <div className="p-6 mute text-sm">{children}</div>;
const Link = ({ href }: { href?: string | null }) => (href ? <a className="lnk" href={href} target="_blank" rel="noreferrer">open</a> : <>–</>);

export default function Dashboard() {
  const sp = useSearchParams(); const router = useRouter();
  const tab = sp.get("tab") ?? "karthik"; const family = sp.get("family") ?? "";
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(false);
  useEffect(() => {
    let live = true; setD(null);
    const load = () => fetch(`/api/state?view=${tab}${family ? `&family=${family}` : ""}`, { cache: "no-store" }).then((r) => r.json()).then((j) => { if (live) { setD(j); setErr(false); } }).catch(() => live && setErr(true));
    load(); const t = setInterval(load, 30000); return () => { live = false; clearInterval(t); };
  }, [tab, family]);
  const go = (t: string) => router.push(`/dashboard?tab=${t}`);
  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><div className="mute text-xs uppercase tracking-[.2em]">Anchorline Pilot · paper trading</div><h1 className="serif text-3xl sm:text-4xl mt-1">The Family Portfolio</h1></div>
        <div className="mute text-xs text-right">{d?.stamp ? <>{d.stamp.et} ET · {d.stamp.ist} IST</> : <span className="skel inline-block w-40 h-4" />}</div>
      </header>
      <nav className="mt-6 flex gap-1 border-b" style={{ borderColor: "var(--line)" }}>
        {[["karthik", "Karthik"], ["family", "Family"], ["owner", "Owner"]].map(([k, l]) => (
          <button key={k} onClick={() => go(k)} className="px-4 py-2 text-sm -mb-px border-b-2" style={{ borderColor: tab === k ? "var(--accent)" : "transparent", color: tab === k ? "var(--ink)" : "var(--mute)" }}>{l}</button>))}
      </nav>
      {err && <div className="mt-4 text-sm neg">Data temporarily unavailable — retrying.</div>}
      {!d || d.view !== tab ? <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">{[...Array(8)].map((_, i) => <Skel key={i} />)}</div>
        : tab === "family" ? <FamilyView d={d} setFamily={(id: string) => router.push(`/dashboard?tab=family&family=${id}`)} />
        : tab === "owner" ? <OwnerView d={d} /> : <KarthikView d={d} />}
      <footer className="mt-12 mute text-xs">Learning exercise, not investment advice. Paper-trading account only; no real money.</footer>
    </main>
  );
}

function KarthikView({ d }: { d: any }) {
  const k = d.kpi;
  const waiting = !d.trades.length;
  return (<>
    <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3">
      <Kpi label="Equity" value={usd(d.equity)} sub={`start $100,000.00`} />
      <Kpi label="Day P&L" value={usd(k.dayPl)} sub={pct(k.dayPct)} tone={k.dayPl} />
      <Kpi label="Total P&L" value={usd(d.totalPl)} sub={pct(d.totalPct)} tone={d.totalPl} />
      <Kpi label="Cash" value={`${k.cashPct.toFixed(1)}%`} sub={usd(d.cash)} />
      <Kpi label="Open positions" value={d.openCount} sub={`largest ${k.largestPct.toFixed(1)}% of equity`} />
      <Kpi label="Completed" value={`${d.completed}/20`} sub={`win rate ${k.winRate === null ? "–" : k.winRate.toFixed(0) + "%"}`} />
      <Kpi label="Status" value={k.killSwitch ? "Kill switch" : k.halted ? "Halted" : k.breaker ? "Breaker" : k.marketOpen ? "Trading" : "Market closed"} sub={k.halted ? "by committee" : "kill-switch off"} />
      <Kpi label="Last tick" value={k.lastTick ? (k.lastTick.ok ? "OK" : "Error") : "–"} sub={<>{both(k.lastTick?.started_at)}<br />next report {k.nextReport}</>} />
    </div>
    {waiting && <div className="card mt-6 p-5 text-sm"><b className="serif">Waiting for the first trade.</b> <span className="mute">The system reads news every two minutes and only buys when a material, fresh item passes every safety check. Rejected candidates and the reasons appear below.</span></div>}

    <Section title="Equity curve vs SPY" note="Both normalised to $100,000 at the first snapshot (5-minute resolution).">
      {d.curve.length < 2 ? <Empty>Curve starts after the first two snapshots.</Empty> :
        <div className="p-3" style={{ height: 300 }}><ResponsiveContainer><LineChart data={d.curve.map((r: any) => ({ ...r, t: new Date(r.at).toLocaleString("en-GB", { timeZone: "America/New_York", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" }) }))}>
          <CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="t" tick={{ fontSize: 10, fill: "var(--mute)" }} minTickGap={50} /><YAxis domain={["auto", "auto"]} tick={{ fontSize: 10, fill: "var(--mute)" }} width={60} tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`} />
          <Tooltip formatter={(v: any) => usd(v)} contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12 }} /><Legend />
          <Line type="monotone" dataKey="equity" name="Portfolio" stroke="var(--ink)" dot={false} strokeWidth={2} /><Line type="monotone" dataKey="spy" name="SPY" stroke="var(--mute)" dot={false} strokeDasharray="4 3" />
        </LineChart></ResponsiveContainer></div>}
    </Section>

    <Section title="Open positions" note="Exit plan: stop-loss, take-profit and a maximum hold in trading days (entry day = day 1).">
      {!d.openPositions.length ? <Empty>No open positions.</Empty> :
        <table className="tbl w-full"><thead><tr><th>Symbol</th><th>State</th><th>Entry</th><th>Value</th><th>% equity</th><th>Unrealised</th><th>Exit plan</th></tr></thead><tbody>
          {d.openPositions.map((t: any) => (<tr key={t.id}><td className="font-medium">{t.symbol}</td><td>{t.state}</td><td>{usd(t.entry_price)} · {t.entry_date ?? "pending"}</td><td>{usd(t.marketValue)}</td><td>{t.pctEquity?.toFixed(1) ?? "–"}%</td><td className={cls(t.plPct)}>{pct(t.plPct)}</td>
            <td className="mute">stop -{d.config.cfg.stop_loss_pct}% · target +{d.config.cfg.take_profit_pct}% · max {d.config.cfg.max_hold_days}d</td></tr>))}</tbody></table>}
    </Section>

    <Section title="All trades" note="Every order is tied to one news event, with a reason written by code and a link to the source.">
      {!d.trades.length ? <Empty>No trades yet.</Empty> :
        <table className="tbl w-full"><thead><tr><th>Time (IST / ET)</th><th>Symbol</th><th>Status</th><th>Qty</th><th>Avg in / out</th><th>P&L</th><th>Source (trust)</th><th>Reason</th><th>Link</th><th>Cfg</th></tr></thead><tbody>
          {d.trades.map((t: any) => { const tr = d.sources.find((s: any) => s.name === t.source)?.trust; return (<tr key={t.id}>
            <td className="whitespace-nowrap">{both(t.entry_time ?? t.created_at)}{t.exit_time && <div className="mute">sold {both(t.exit_time)}</div>}</td>
            <td className="font-medium">{t.symbol}<div className="mute text-[11px]">BUY{t.exit_time ? " → SELL" : ""}</div></td><td>{t.state}{t.exit_reason && <div className="mute text-[11px]">{t.exit_reason}</div>}</td>
            <td>{t.qty ? (+t.qty).toFixed(3) : "–"}</td><td>{usd(t.entry_price)}<br />{t.exit_price ? usd(t.exit_price) : "–"}</td><td className={cls(t.realised_pct)}>{t.realised_pct === null ? "–" : pct(t.realised_pct)}</td>
            <td>{t.source}{tr !== undefined && <div className="mute text-[11px]">trust {(+tr).toFixed(2)}</div>}</td><td className="max-w-[420px] text-[12px]">{t.reason_buy}{t.reason_sell && <div className="mt-1 mute">{t.reason_sell}</div>}</td><td><Link href={t.url} /></td><td>v{t.config_version}</td></tr>); })}</tbody></table>}
    </Section>

    <Section title="Rejected & waiting signals" note="Every considered signal is logged with the first gate that failed.">
      {!d.rejected.length ? <Empty>No signals considered yet.</Empty> :
        <table className="tbl w-full"><thead><tr><th>When</th><th>Ticker</th><th>Headline</th><th>Score</th><th>Reason</th><th>Link</th></tr></thead><tbody>
          {d.rejected.map((r: any) => (<tr key={r.id}><td className="whitespace-nowrap">{both(r.considered_at)}</td><td>{r.ticker ?? "–"}</td><td className="max-w-[420px]">{r.headline}</td><td>{(+r.score).toFixed(3)}</td><td>{r.reject_reason}</td><td><Link href={r.url} /></td></tr>))}</tbody></table>}
    </Section>

    <Section title="Source trust" note="Beta(alpha, beta) learned from closed trades; trust shrinks toward 0.5 for small samples. A losing source counts for less.">
      <table className="tbl w-full"><thead><tr><th>Source</th><th>Alpha</th><th>Beta</th><th>Trust</th></tr></thead><tbody>
        {d.sources.map((s: any) => (<tr key={s.name}><td>{s.name}</td><td>{(+s.alpha).toFixed(0)}</td><td>{(+s.beta).toFixed(0)}</td><td>{(+s.trust).toFixed(3)}</td></tr>))}</tbody></table>
      {d.trustHist.length > 0 && <div className="p-3 text-xs mute">Recent changes: {d.trustHist.slice(0, 8).map((h: any, i: number) => <span key={i}>{h.source} → {(+h.trust).toFixed(2)} ({h.win ? "win" : "loss"}){i < 7 ? " · " : ""}</span>)}</div>}
    </Section>

    <Section title="Condition changes" note="Versioned config. Each change from Karthik's emails governs existing positions too.">
      <table className="tbl w-full"><thead><tr><th>Version</th><th>Effective</th><th>Changes</th><th>Clamped</th><th>Note</th></tr></thead><tbody>
        {d.cfgLog.map((c: any) => (<tr key={c.version}><td>v{c.version}</td><td className="whitespace-nowrap">{both(c.effective_at)}</td><td className="text-[12px]">{JSON.stringify(c.diff?.changes ?? {})}</td><td className="text-[12px]">{(c.diff?.clamped ?? []).map((x: any) => `${x.field}: ${x.requested}→${x.applied}`).join("; ") || "–"}</td><td className="mute">{c.note ?? ""}{c.expires_at ? ` (expires ${both(c.expires_at)})` : ""}</td></tr>))}</tbody></table>
    </Section>

    <Section title="Email log — received">
      {!d.emailsIn.length ? <Empty>No emails received yet.</Empty> :
        <table className="tbl w-full"><thead><tr><th>When</th><th>From</th><th>Subject</th><th>Status</th><th>Result</th></tr></thead><tbody>
          {d.emailsIn.map((e: any) => (<tr key={e.id}><td className="whitespace-nowrap">{both(e.received_at)}</td><td>{e.from_addr}</td><td>{e.subject}</td><td>{e.status === "ignored" ? <b>ignored (untrusted)</b> : e.status}</td><td className="text-[12px] mute">{e.config_version ? `config v${e.config_version}` : e.status === "ignored" ? "never obeyed, never replied" : ""}</td></tr>))}</tbody></table>}
    </Section>
    <Section title="Email log — sent">
      {!d.emailsOut.length ? <Empty>No emails sent yet.</Empty> :
        <table className="tbl w-full"><thead><tr><th>Created</th><th>Kind</th><th>To</th><th>Subject</th><th>Status</th></tr></thead><tbody>
          {d.emailsOut.map((e: any) => (<tr key={e.id}><td className="whitespace-nowrap">{both(e.created_at)}</td><td>{e.kind}</td><td>{e.to_addr}</td><td>{e.subject}</td><td>{e.status}{e.status === "queued" && e.attempts ? ` (${e.attempts} tries)` : ""}</td></tr>))}</tbody></table>}
    </Section>

    <Section title="Daily cost" note={`LLM cost is a list-price estimate: $${d.cost.pricing.input_per_m}/1M input, $${d.cost.pricing.output_per_m}/1M output tokens. Infrastructure runs on free tiers ($0).`}>
      {!d.cost.rows.length ? <Empty>No LLM calls yet.</Empty> :
        <table className="tbl w-full"><thead><tr><th>Day (ET)</th><th>LLM calls</th><th>Tokens in</th><th>Tokens out</th><th>LLM $</th><th>Infra $</th><th>Total $</th></tr></thead><tbody>
          {d.cost.rows.map((r: any) => (<tr key={r.day}><td>{r.day}</td><td>{r.calls}</td><td>{r.in_tokens}</td><td>{r.out_tokens}</td><td>{(+r.usd).toFixed(4)}</td><td>0.00</td><td>{(+r.usd).toFixed(4)}</td></tr>))}</tbody></table>}
    </Section>

    <Section title="System health">
      <div className="p-4 text-sm grid sm:grid-cols-4 gap-3">
        <div><div className="mute text-xs">Mode</div>{d.health.mode} (paper only)</div>
        <div><div className="mute text-xs">Ticks failed (1h)</div>{d.health.failuresLastHour?.f ?? 0} / {d.health.failuresLastHour?.n ?? 0}</div>
        <div><div className="mute text-xs">LLM</div>{d.health.llm ? (d.health.llm.ok ? "ok" : "down — no new buys") : "–"}</div>
        <div><div className="mute text-xs">Gmail</div>{d.health.gmail ? "configured" : "not configured"}</div>
      </div>
      <table className="tbl w-full"><thead><tr><th>Tick</th><th>Duration</th><th>Result</th></tr></thead><tbody>{d.health.jobs.map((j: any, i: number) => (<tr key={i}><td>{both(j.started_at)}</td><td>{j.duration_ms} ms</td><td>{j.ok ? "ok" : `error ${j.error ?? ""}`}</td></tr>))}</tbody></table>
    </Section>
  </>);
}

function FamilyView({ d, setFamily }: { d: any; setFamily: (id: string) => void }) {
  const f = d.family;
  if (!f) return <Empty>No families configured.</Empty>;
  return (<div className="mt-6">
    <label className="text-sm mute">Choose a family&nbsp;
      <select className="card px-3 py-2 text-sm" style={{ color: "var(--ink)" }} value={f.id} onChange={(e) => setFamily(e.target.value)}>{d.families.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
      <Kpi label="Your share of the fund" value={`${f.sharePct}%`} sub={f.name} />
      <Kpi label="Value today" value={usd(f.value)} sub={`put in ${usd(f.invested)}`} />
      <Kpi label="Gain / loss" value={usd(f.gain)} tone={f.gain} />
      <Kpi label="Return" value={pct(f.returnPct)} tone={f.returnPct} sub={d.spyPct !== null ? `market (SPY) ${pct(d.spyPct)}` : undefined} />
    </div>
    <div className="card mt-6 p-5 text-sm leading-relaxed">
      <p>The fund buys shares in large US companies when important news suggests the price may rise over the next few days, and sells within three trading days. Your family owns <b>{f.sharePct}%</b> of everything in it, so {f.sharePct}% of each holding below is yours. About {usd(f.cashShare, 0)} of your share is currently in cash, which keeps a safety cushion.</p>
      <p className="mute mt-2">Contact: {f.contact}</p>
    </div>
    <Section title="What the fund holds right now (your share)">
      {!f.positions.length ? <Empty>The fund is not holding any shares at the moment — it is waiting for its first qualifying news.</Empty> :
        <table className="tbl w-full"><thead><tr><th>Company</th><th>Your share of the value</th><th>Change since bought</th></tr></thead><tbody>{f.positions.map((p: any) => (<tr key={p.symbol}><td>{p.symbol}</td><td>{usd(p.yourValue)}</td><td className={cls(p.plPct)}>{pct(p.plPct)}</td></tr>))}</tbody></table>}
    </Section>
    <Section title="Recently completed trades (your share)">
      {!f.recent.length ? <Empty>No trade has completed yet.</Empty> :
        <table className="tbl w-full"><thead><tr><th>Company</th><th>Result</th><th>Your gain / loss</th><th>Why we bought</th></tr></thead><tbody>{f.recent.map((t: any, i: number) => (<tr key={i}><td>{t.symbol}</td><td className={cls(t.pct)}>{pct(t.pct)}</td><td className={cls(t.yourGain)}>{usd(t.yourGain)}</td><td>{t.why} <Link href={t.url} /></td></tr>))}</tbody></table>}
    </Section>
  </div>);
}

function OwnerView({ d }: { d: any }) {
  const o = d.owner;
  return (<div className="mt-6">
    <div className="card p-6"><div className="mute text-xs uppercase tracking-wider">Total value</div><div className="serif text-5xl mt-1">{usd(d.equity)}</div>
      <div className={`mt-2 text-lg ${cls(d.totalPct)}`}>{pct(d.totalPct)} <span className="mute text-sm">vs $100,000 start</span>{d.spyPct !== null && <span className="mute text-sm"> · market (SPY) {pct(d.spyPct)}</span>}</div></div>
    <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3">
      <Kpi label="Trades completed" value={`${d.completed}/20`} sub={`win rate ${d.completed ? Math.round((d.wins / d.completed) * 100) + "%" : "–"}`} />
      <Kpi label="Best trade" value={o.best ? `${o.best.symbol} ${pct(o.best.realised_pct)}` : "–"} tone={o.best?.realised_pct} />
      <Kpi label="Worst trade" value={o.worst ? `${o.worst.symbol} ${pct(o.worst.realised_pct)}` : "–"} tone={o.worst?.realised_pct} />
      <Kpi label="Risk" value={`${o.largestPct.toFixed(1)}% largest`} sub={`${o.cashPct.toFixed(0)}% in cash · ${o.status}`} />
    </div>
    <div className="card mt-3 p-6 serif text-lg leading-relaxed">{o.paragraph}</div>
  </div>);
}
