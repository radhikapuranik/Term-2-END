"use client";
import { useEffect, useState } from "react";
import { CountUp } from "@/components/ui/CountUp";
import { Spark } from "@/components/ui/Spark";
import { Delta, Kpi } from "@/components/ui/Primitives";
import { pct, tone, usd } from "@/components/ui/format";
import { Hero } from "./Hero";

export default function OwnerView({ d }: { d: any }) {
  const o = d.owner; const [curve, setCurve] = useState<number[]>([]);
  useEffect(() => { let live = true; fetch("/api/state?view=karthik", { cache: "no-store" }).then((r) => r.json()).then((j) => live && Array.isArray(j.curve) && setCurve(j.curve.map((r: any) => +r.equity))).catch(() => {}); return () => { live = false; }; }, []);
  return (
    <>
      <Hero label="Total value" info="Everything the practice portfolio is worth right now: cash plus the shares it holds. It started at $100,000."
        number={<CountUp value={d.equity} fmt={(n) => usd(n)} />}
        chips={<><Delta value={d.totalPct}>{pct(d.totalPct)}</Delta><span className="text-sm text-muted">vs $100,000 start</span>{d.spyPct !== null && <span className="text-sm text-muted">market (SPY) {pct(d.spyPct)}</span>}</>}
        spark={curve.length > 1 ? <Spark values={curve} /> : null}
        stamp={<>{d.stamp.et} ET · {d.stamp.ist} IST</>}
        kpis={<>
          <Kpi label="Trades completed" info="A trade is complete once the shares bought have been sold again. The pilot's goal is 20." value={<><CountUp value={d.completed} fmt={(n) => String(Math.round(n))} />/20</>} sub={`win rate ${d.completed ? Math.round((d.wins / d.completed) * 100) + "%" : "–"}`} />
          <Kpi label="Best trade" info="The completed trade with the biggest gain so far." value={o.best ? `${o.best.symbol} ${pct(o.best.realised_pct)}` : "–"} tone={tone(o.best?.realised_pct)} />
          <Kpi label="Worst trade" info="The completed trade with the biggest loss so far." value={o.worst ? `${o.worst.symbol} ${pct(o.worst.realised_pct)}` : "–"} tone={tone(o.worst?.realised_pct)} />
          <Kpi label="Risk" info="Largest = the biggest single holding as a share of the portfolio (the limit is 10%). Cash is money not invested." value={`${o.largestPct.toFixed(1)}% largest`} sub={`${o.cashPct.toFixed(0)}% in cash · ${o.status}`} />
        </>} />
      <section data-reveal className="mt-10"><div className="card p-6 md:p-10 display text-base md:text-lg leading-relaxed" style={{ letterSpacing: "-0.005em", fontWeight: 350 }}>{o.paragraph}</div></section>
    </>
  );
}
