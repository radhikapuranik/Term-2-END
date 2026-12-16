"use client";
import { useId, useRef } from "react";
import { gsap, MOTION_OK, useGSAP } from "@/components/motion/gsap";

/** Inline-SVG sparkline with a draw-on reveal. */
export function Spark({ values, width = 220, height = 56, label = "Equity trend" }: { values: number[]; width?: number; height?: number; label?: string }) {
  const gid = useId().replace(/:/g, ""); const line = useRef<SVGPathElement>(null); const area = useRef<SVGPathElement>(null);
  const step = Math.max(1, Math.ceil(values.length / 70)); const v = values.filter((_, i) => i % step === 0 || i === values.length - 1);
  const min = Math.min(...v), max = Math.max(...v), span = max - min || 1; const pad = 4;
  const pts = v.map((y, i) => [(i / Math.max(1, v.length - 1)) * (width - 2 * pad) + pad, height - pad - ((y - min) / span) * (height - 2 * pad)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const up = v[v.length - 1] >= v[0];
  useGSAP(() => {
    const p = line.current; if (!p) return; const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      const L = p.getTotalLength();
      gsap.fromTo(p, { strokeDasharray: L, strokeDashoffset: L }, { strokeDashoffset: 0, duration: 1.1, ease: "power2.out", delay: 0.3, clearProps: "strokeDasharray,strokeDashoffset" });
      gsap.fromTo(area.current, { opacity: 0 }, { opacity: 1, duration: 0.8, delay: 0.7 });
    });
  }, { dependencies: [values.length > 1] });
  if (v.length < 2) return null;
  const col = up ? "var(--gain)" : "var(--loss)";
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${width} ${height}`} width="100%" height={height} preserveAspectRatio="none" style={{ maxWidth: width }}>
      <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={col} stopOpacity=".22" /><stop offset="1" stopColor={col} stopOpacity="0" /></linearGradient></defs>
      <path ref={area} d={`${d} L${pts[pts.length - 1][0]} ${height} L${pts[0][0]} ${height} Z`} fill={`url(#${gid})`} />
      <path ref={line} d={d} fill="none" stroke={col} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
