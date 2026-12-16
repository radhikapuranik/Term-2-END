"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { gsap, MOTION_OK, useGSAP } from "@/components/motion/gsap";
import { etShort, usd } from "@/components/ui/format";

type Pt = { at: string; equity: number; spy: number | null };
const M = { l: 56, r: 14, t: 14, b: 28 };

/** Hand-built SVG chart: lines draw on, area fades in, crosshair + tooltip follow the cursor via gsap.quickTo. */
export default function EquityChart({ data }: { data: Pt[] }) {
  const gid = useId().replace(/:/g, ""); const box = useRef<HTMLDivElement>(null); const svg = useRef<SVGSVGElement>(null);
  const pLine = useRef<SVGPathElement>(null); const sLine = useRef<SVGPathElement>(null); const area = useRef<SVGPathElement>(null);
  const cross = useRef<SVGGElement>(null); const tip = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900); const [hover, setHover] = useState<number | null>(null); const h = w < 520 ? 240 : 320;
  useEffect(() => { const el = box.current!; const ro = new ResizeObserver(() => setW(Math.max(280, el.clientWidth))); ro.observe(el); setW(Math.max(280, el.clientWidth)); return () => ro.disconnect(); }, []);

  const g = useMemo(() => {
    const t0 = +new Date(data[0].at), t1 = +new Date(data[data.length - 1].at) || t0 + 1;
    const vals = data.flatMap((p) => [p.equity, p.spy ?? p.equity]); let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo || 1) * 0.12; lo -= pad; hi += pad;
    const iw = w - M.l - M.r, ih = h - M.t - M.b;
    const X = (t: number) => M.l + ((t - t0) / (t1 - t0 || 1)) * iw; const Y = (v: number) => M.t + (1 - (v - lo) / (hi - lo)) * ih;
    const path = (f: (p: Pt) => number | null) => data.reduce((s, p, i) => { const v = f(p); return v === null ? s : s + `${s ? "L" : "M"}${X(+new Date(p.at)).toFixed(1)} ${Y(v).toFixed(1)}`; }, "");
    const yT = [0, 1, 2, 3, 4].map((i) => lo + ((hi - lo) * i) / 4); const xT = [0, 1, 2, 3].map((i) => data[Math.round(((data.length - 1) * i) / 3)]);
    return { X, Y, lo, hi, ih, iw, t0, t1, eq: path((p) => p.equity), spy: path((p) => p.spy), yT, xT };
  }, [data, w, h]);

  const drawn = useRef(false);
  useGSAP(() => {
    const a = pLine.current, b = sLine.current; if (!a || !b || drawn.current) return; drawn.current = true;
    gsap.matchMedia().add(MOTION_OK, () => {
      const La = a.getTotalLength(), Lb = b.getTotalLength();
      gsap.fromTo(a, { strokeDasharray: La, strokeDashoffset: La }, { strokeDashoffset: 0, duration: 1.4, ease: "power2.out", clearProps: "strokeDasharray,strokeDashoffset" });
      gsap.fromTo(b, { strokeDasharray: `${Lb}`, strokeDashoffset: Lb }, { strokeDashoffset: 0, duration: 1.2, ease: "power2.out", delay: 0.4, clearProps: "strokeDasharray,strokeDashoffset" });
      gsap.fromTo(area.current, { opacity: 0 }, { opacity: 1, duration: 0.9, delay: 0.9 });
    });
  }, { scope: box });

  const qx = useRef<{ x: (v: number) => void; tx: (v: number) => void; ty: (v: number) => void } | null>(null);
  useGSAP(() => {
    const dur = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 0.18;
    qx.current = { x: gsap.quickTo(cross.current, "x", { duration: dur, ease: "power2.out" }), tx: gsap.quickTo(tip.current, "x", { duration: dur, ease: "power2.out" }), ty: gsap.quickTo(tip.current, "y", { duration: dur, ease: "power2.out" }) };
  }, { scope: box });

  const move = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect(); const px = e.clientX - r.left; const t = g.t0 + ((px - M.l) / g.iw) * (g.t1 - g.t0);
    let bi = 0, bd = Infinity; data.forEach((p, i) => { const dd = Math.abs(+new Date(p.at) - t); if (dd < bd) { bd = dd; bi = i; } });
    setHover(bi); const x = g.X(+new Date(data[bi].at)); qx.current?.x(x); const tw = tip.current?.offsetWidth ?? 160; qx.current?.tx(Math.min(Math.max(x + 14, 4), w - tw - 4) ); qx.current?.ty(Math.max(e.clientY - r.top - 70, 4));
  };
  const hp = hover === null ? null : data[hover];
  const last = data[data.length - 1];
  return (
    <div ref={box} className="relative p-3 md:p-5 select-none" onPointerLeave={() => setHover(null)}>
      <div className="flex gap-5 px-2 pb-2 text-sm text-muted">
        <span className="inline-flex items-center gap-2"><i className="inline-block w-5 h-0.5 rounded bg-accent" />Portfolio</span>
        <span className="inline-flex items-center gap-2"><i className="inline-block w-5 border-t-2 border-dashed border-muted" />SPY</span>
      </div>
      <svg ref={svg} width="100%" height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Equity curve versus SPY, ${data.length} snapshots. Portfolio ends at ${usd(last.equity)}${last.spy ? `, SPY at ${usd(last.spy)}` : ""}.`} onPointerMove={move} style={{ touchAction: "pan-y", display: "block" }}>
        <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--accent)" stopOpacity=".13" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></linearGradient></defs>
        {g.yT.map((v, i) => <g key={i}><line x1={M.l} x2={w - M.r} y1={g.Y(v)} y2={g.Y(v)} stroke="var(--border)" /><text x={M.l - 10} y={g.Y(v) + 4} textAnchor="end" fontSize="12" fill="var(--muted)">{`$${(v / 1000).toFixed(1)}k`}</text></g>)}
        {g.xT.map((p, i) => <text key={i} x={Math.min(Math.max(g.X(+new Date(p.at)), M.l + 30), w - M.r - 30)} y={h - 8} textAnchor="middle" fontSize="12" fill="var(--muted)">{etShort(p.at)}</text>)}
        <path ref={area} d={`${g.eq} L${g.X(g.t1)} ${M.t + g.ih} L${g.X(g.t0)} ${M.t + g.ih} Z`} fill={`url(#${gid})`} />
        <path ref={sLine} d={g.spy} fill="none" stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="4 4" strokeLinejoin="round" />
        <path ref={pLine} d={g.eq} fill="none" stroke="var(--accent)" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
        <g ref={cross} style={{ opacity: hp ? 1 : 0, pointerEvents: "none" }}>
          <line x1="0" x2="0" y1={M.t} y2={M.t + g.ih} stroke="var(--border-strong)" />
          {hp && <><circle cy={g.Y(hp.equity)} r="4.5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />{hp.spy !== null && <circle cy={g.Y(hp.spy)} r="3.5" fill="var(--surface)" stroke="var(--muted)" strokeWidth="1.5" />}</>}
        </g>
      </svg>
      <div ref={tip} aria-hidden className="pointer-events-none absolute left-0 top-0 z-10 rounded-xl border border-border bg-surface px-3 py-2 text-sm shadow-[var(--shadow-2)]" style={{ opacity: hp ? 1 : 0, transition: "opacity .15s" }}>
        {hp && <><div className="text-xs text-muted">{etShort(hp.at)} ET</div><div className="num font-medium">Portfolio {usd(hp.equity)}</div>{hp.spy !== null && <div className="num text-muted">SPY {usd(hp.spy)}</div>}</>}
      </div>
    </div>
  );
}
