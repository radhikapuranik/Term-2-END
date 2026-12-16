"use client";
import type { ReactNode } from "react";
import { Info } from "@/components/ui/Info";

/** Hero band: eyebrow, h1, giant headline number, delta chip, sparkline and 4 supporting KPI cards. */
export function Hero({ label, info, number, chips, spark, stamp, kpis }: { label: string; info: string; number: ReactNode; chips: ReactNode; spark?: ReactNode; stamp?: ReactNode; kpis: ReactNode }) {
  return (
    <div data-hero className="relative pt-8 md:pt-14">
      <div className="hero-glow" data-glow aria-hidden />
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1"><p className="eyebrow">Anchorline Pilot · paper trading</p>{stamp && <div className="text-sm text-muted num">{stamp}</div>}</div>
      <h1 data-h1 className="display text-xl md:text-2xl mt-2">The Family Portfolio</h1>
      <div className="mt-8 flex flex-wrap items-end gap-x-10 gap-y-6">
        <div className="min-w-0">
          <div className="eyebrow flex items-center gap-2">{label}<Info text={info} /></div>
          <div data-big className="display text-2xl md:text-3xl mt-2">{number}</div>
          <div className="mt-4 flex flex-wrap items-center gap-2">{chips}</div>
        </div>
        {spark && <div className="flex-1 min-w-[220px] max-w-md pb-1" data-spark>{spark}</div>}
      </div>
      <div className="mt-8 md:mt-10 grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4" data-hero-kpis>{kpis}</div>
    </div>
  );
}
