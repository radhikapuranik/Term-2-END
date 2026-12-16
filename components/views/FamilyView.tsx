"use client";
import { CountUp } from "@/components/ui/CountUp";
import { DataTable } from "@/components/ui/DataTable";
import { Delta, Empty, ExtLink, Kpi, Section } from "@/components/ui/Primitives";
import { pct, tone, usd } from "@/components/ui/format";
import { Hero } from "./Hero";

export default function FamilyView({ d, setFamily }: { d: any; setFamily: (id: string) => void }) {
  const f = d.family;
  if (!f) return <div className="pt-14"><Empty title="No families configured." /></div>;
  return (
    <>
      <Hero label="Value today" info="What your family's share of the fund is worth right now, in dollars."
        number={<CountUp value={f.value} fmt={(n) => usd(n)} />}
        chips={<><Delta value={f.gain}>{usd(f.gain)} · {pct(f.returnPct)}</Delta><span className="text-sm text-muted">put in {usd(f.invested)}</span></>}
        stamp={<>{d.stamp.et} ET · {d.stamp.ist} IST</>}
        kpis={<>
          <Kpi label="Your share of the fund" info="The slice of the whole fund that belongs to your family. Every holding is split in this same proportion." value={<><CountUp value={f.sharePct} fmt={(n) => String(Math.round(n * 100) / 100)} />%</>} sub={f.name} />
          <Kpi label="Value today" info="What your share is worth right now." value={usd(f.value)} sub={`put in ${usd(f.invested)}`} />
          <Kpi label="Gain / loss" info="Value today minus the money put in. Green is a gain, red is a loss." value={usd(f.gain)} tone={tone(f.gain)} />
          <Kpi label="Return" info="Your gain or loss as a percentage of the money put in. SPY is the broad US market, shown for comparison." value={pct(f.returnPct)} tone={tone(f.returnPct)} sub={d.spyPct !== null ? `market (SPY) ${pct(d.spyPct)}` : undefined} />
        </>} />
      <section data-reveal className="mt-10 flex flex-wrap items-center gap-3">
        <label className="text-sm text-muted" htmlFor="family-pick">Choose a family</label>
        <select id="family-pick" className="sel" value={f.id} onChange={(e) => setFamily(e.target.value)}>{d.families.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
      </section>
      <section data-reveal className="mt-6"><div className="card p-6 md:p-8 text-base leading-relaxed max-w-4xl">
        <p>The fund buys shares in large US companies when important news suggests the price may rise over the next few days, and sells within three trading days. Your family owns <b>{f.sharePct}%</b> of everything in it, so {f.sharePct}% of each holding below is yours. About {usd(f.cashShare, 0)} of your share is currently in cash, which keeps a safety cushion.</p>
        <p className="text-sm text-muted mt-3">Contact: {f.contact}</p>
      </div></section>
      <Section title="What the fund holds right now (your share)" info="The companies the fund owns today, and how much of each is yours. Change since bought shows whether each is up or down from the buy price.">
        {!f.positions.length ? <Empty title="The fund is not holding any shares at the moment — it is waiting for its first qualifying news.">That is normal on quiet days. The system only buys after strong, fresh news passes every safety check.</Empty> :
          <DataTable label="Holdings" rows={f.positions} rowKey={(p: any) => p.symbol} cols={[
            { key: "c", label: "Company", render: (p: any) => <span className="font-medium">{p.symbol}</span> },
            { key: "v", label: "Your share of the value", right: true, render: (p: any) => <span className="num">{usd(p.yourValue)}</span> },
            { key: "p", label: "Change since bought", right: true, render: (p: any) => <span className={`num ${tone(p.plPct)}`}>{pct(p.plPct)}</span> }]} />}
      </Section>
      <Section title="Recently completed trades (your share)" info="Trades that have been bought and sold again, with your family's gain or loss and the reason the fund bought.">
        {!f.recent.length ? <Empty title="No trade has completed yet.">A trade completes when shares bought on news are sold again, within three trading days.</Empty> :
          <DataTable label="Completed trades" rows={f.recent.map((t: any, i: number) => ({ ...t, _i: i }))} rowKey={(t: any) => t._i} cols={[
            { key: "c", label: "Company", render: (t: any) => <span className="font-medium">{t.symbol}</span> },
            { key: "r", label: "Result", right: true, render: (t: any) => <span className={`num ${tone(t.pct)}`}>{pct(t.pct)}</span> },
            { key: "g", label: "Your gain / loss", right: true, render: (t: any) => <span className={`num ${tone(t.yourGain)}`}>{usd(t.yourGain)}</span> },
            { key: "w", label: "Why we bought", className: "min-w-[280px]", render: (t: any) => <>{t.why} <ExtLink href={t.url} /></> }]} />}
      </Section>
    </>
  );
}
