"use client";
import { useRef } from "react";
import { gsap, MOTION_OK, useGSAP } from "@/components/motion/gsap";

/**
 * Animated number. The final text is in the DOM from the first render (visually hidden copy for readers/scrapers);
 * the visible copy ticks from the previous value to the new one and flashes gain/loss on live changes.
 */
export function CountUp({ value, fmt, className = "" }: { value: number | null | undefined; fmt: (n: number) => string; className?: string }) {
  const wrap = useRef<HTMLSpanElement>(null); const vis = useRef<HTMLSpanElement>(null); const prev = useRef<number | null>(null);
  const final = value === null || value === undefined || Number.isNaN(value) ? "–" : fmt(value);
  useGSAP(() => {
    const el = vis.current; if (!el) return;
    if (value === null || value === undefined || Number.isNaN(value)) { prev.current = null; return; }
    const first = prev.current === null; const from = prev.current ?? 0; prev.current = value;
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      if (!first && from === value) return;
      const o = { v: from };
      const tw = gsap.to(o, { v: value, duration: first ? 1.2 : 0.9, ease: "power2.out", onUpdate: () => { el.textContent = fmt(o.v); }, onComplete: () => { el.textContent = final; } });
      if (!first && wrap.current) gsap.fromTo(wrap.current, { backgroundColor: value > from ? "var(--gain-soft)" : "var(--loss-soft)" }, { backgroundColor: "rgba(0,0,0,0)", duration: 0.6, ease: "power1.out", clearProps: "backgroundColor" });
      return () => { tw.kill(); el.textContent = final; };
    });
  }, { dependencies: [value], revertOnUpdate: true });
  return (
    <span ref={wrap} className={`num rounded-md ${className}`}>
      <span ref={vis} aria-hidden dangerouslySetInnerHTML={{ __html: final }} />
      <span className="sr-only-final">{final}</span>
    </span>
  );
}
