"use client";
import { useRef } from "react";
import { Flip, gsap, MOTION_OK, useGSAP } from "@/components/motion/gsap";

export const TABS: [string, string][] = [["karthik", "Karthik"], ["family", "Family"], ["owner", "Owner"]];

/** Pill tab switcher. The active indicator slides between tabs with GSAP Flip. WAI-ARIA tabs with arrow-key navigation. */
export function Tabs({ tab, onSelect, idp, className = "" }: { tab: string; onSelect: (t: string) => void; idp: string; className?: string }) {
  const root = useRef<HTMLDivElement>(null); const state = useRef<ReturnType<typeof Flip.getState> | null>(null);
  const pick = (k: string) => { if (k === tab) return; state.current = Flip.getState(`[data-flip-id="ind-${idp}"]`); onSelect(k); };
  useGSAP(() => {
    if (!state.current) return; const s = state.current; state.current = null;
    gsap.matchMedia().add(MOTION_OK, () => { Flip.from(s, { duration: 0.4, ease: "power3.inOut" }); });
  }, { dependencies: [tab], scope: root });
  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex(([k]) => k === tab); let j = i;
    if (e.key === "ArrowRight") j = (i + 1) % 3; else if (e.key === "ArrowLeft") j = (i + 2) % 3; else if (e.key === "Home") j = 0; else if (e.key === "End") j = 2; else return;
    e.preventDefault(); pick(TABS[j][0]); requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`#tab-${idp}-${TABS[j][0]}`)?.focus());
  };
  return (
    <div ref={root} role="tablist" aria-label="Dashboard views" className={`tabs ${className}`} onKeyDown={onKey}>
      {TABS.map(([k, l]) => (
        <button key={k} id={`tab-${idp}-${k}`} role="tab" aria-selected={tab === k} aria-controls="view-panel" tabIndex={tab === k ? 0 : -1} className="tab" onClick={() => pick(k)}>
          {tab === k && <span data-flip-id={`ind-${idp}`} className="tab-ind" />}{l}
        </button>
      ))}
    </div>
  );
}
