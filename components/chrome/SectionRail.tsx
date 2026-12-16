"use client";
import { useEffect, useState } from "react";
import { gsap, ScrollTrigger } from "@/components/motion/gsap";

type Item = { id: string; label: string };

/** Right-edge section rail (wide screens): scroll-spy via ScrollTrigger, smooth ScrollTo on click, back-to-top. */
export function SectionRail({ viewKey }: { viewKey: string }) {
  const [items, setItems] = useState<Item[]>([]); const [active, setActive] = useState(0); const [past, setPast] = useState(false);
  useEffect(() => {
    const secs = Array.from(document.querySelectorAll<HTMLElement>("#view-panel section[data-reveal]")).filter((s) => s.querySelector("h2"));
    const list = secs.map((s, i) => { const id = `sec-${i}`; s.id = id; s.style.scrollMarginTop = "96px"; return { id, label: (s.querySelector("h2")!.childNodes[0]?.textContent ?? "").trim() || `Section ${i + 1}` }; });
    setItems(list); setActive(0);
    const trig = secs.map((s, i) => ScrollTrigger.create({ trigger: s, start: "top 55%", end: "bottom 55%", onToggle: (self) => self.isActive && setActive(i) }));
    const top = ScrollTrigger.create({ start: 600, end: "max", onToggle: (self) => setPast(self.isActive) });
    return () => { trig.forEach((t) => t.kill()); top.kill(); };
  }, [viewKey]);

  const go = (target: string | number) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { typeof target === "number" ? window.scrollTo(0, 0) : document.getElementById(target)?.scrollIntoView(); return; }
    gsap.to(window, { scrollTo: typeof target === "number" ? { y: 0 } : { y: `#${target}`, offsetY: 96 }, duration: 0.9, ease: "power3.inOut" });
  };
  if (items.length < 2) return null;
  return (
    <nav aria-label="Sections on this page" className="hidden xl:flex fixed right-5 top-1/2 -translate-y-1/2 z-40 flex-col items-end gap-1">
      {items.map((it, i) => (
        <button key={it.id} type="button" onClick={() => go(it.id)} aria-label={`Go to ${it.label}`} aria-current={active === i ? "location" : undefined} className="group flex items-center gap-3 py-1.5 pl-3 text-xs">
          <span className={`rounded-full border border-border bg-surface px-2.5 py-1 text-muted shadow-[var(--shadow-1)] transition-opacity ${active === i ? "opacity-100 text-text" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>{it.label}</span>
          <i className="block h-1.5 rounded-full transition-all" style={{ width: active === i ? 22 : 6, background: active === i ? "var(--accent)" : "var(--border-strong)" }} />
        </button>
      ))}
      <button type="button" onClick={() => go(0)} aria-label="Back to top" className={`icon-btn mt-2 transition-opacity ${past ? "opacity-100" : "opacity-0 pointer-events-none"}`} tabIndex={past ? 0 : -1}>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden><path d="M7 12V2M2.5 6.5L7 2l4.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    </nav>
  );
}
