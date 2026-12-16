"use client";
import { useEffect, useRef, useState } from "react";
import { gsap, MOTION_OK, useGSAP } from "@/components/motion/gsap";
import { Tabs } from "./Tabs";
import { countdown, marketState } from "./market";

function useNow(ms = 1000) { const [n, setN] = useState<number | null>(null); useEffect(() => { setN(Date.now()); const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t); }, [ms]); return n; }

export function MarketChip() {
  const now = useNow(); if (now === null) return <span className="chip chip-muted" style={{ minWidth: 150 }}>&nbsp;</span>;
  const m = marketState(new Date(now));
  return (
    <span className={`chip ${m.open ? "chip-gain" : "chip-muted"}`} title={m.detail} aria-live="off">
      <span className={`pulse-dot ${m.open ? "" : "off"}`} aria-hidden style={{ width: 6, height: 6 }} />
      <span><span className="sm:hidden">{m.open ? "Open" : "Closed"}</span><span className="hidden sm:inline">{m.label}</span></span><span className="num">· {m.open ? "closes" : "opens"} in {countdown(m.msTo)}</span>
      <span className="hidden 2xl:inline num">· {m.detail}</span>
    </span>
  );
}

export function LiveChip({ updatedAt, err }: { updatedAt: number | null; err: boolean }) {
  const now = useNow(); const line = useRef<SVGPolylineElement>(null);
  useGSAP(() => { // heartbeat line
    const p = line.current; if (!p) return; gsap.matchMedia().add(MOTION_OK, () => { const L = p.getTotalLength(); gsap.set(p, { strokeDasharray: `${L * 0.35} ${L}`, strokeDashoffset: L * 0.35 }); gsap.to(p, { strokeDashoffset: -L, duration: 2.2, ease: "none", repeat: -1 }); });
  }, []);
  const age = updatedAt && now ? Math.max(0, Math.round((now - updatedAt) / 1000)) : null;
  return (
    <span className="chip" aria-live="polite">
      <span className={`pulse-dot ${err ? "off" : ""}`} aria-hidden />
      <svg width="28" height="12" viewBox="0 0 28 12" fill="none" aria-hidden className="text-gain hidden sm:block"><polyline ref={line} points="0,6 7,6 9,1 12,11 15,4 17,6 28,6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span>{err ? "Reconnecting" : "Live"}</span><span className="text-muted num">{age === null ? "updating…" : `last update ${age}s ago`}</span>
    </span>
  );
}

export function ThemeToggle() {
  const [t, setT] = useState<"light" | "dark">("light");
  useEffect(() => { setT((document.documentElement.dataset.theme as "light" | "dark") || "light"); }, []);
  const flip = () => { const n = t === "dark" ? "light" : "dark"; setT(n); document.documentElement.dataset.theme = n; try { localStorage.setItem("al-theme", n); } catch { /* storage blocked */ } };
  return (
    <button type="button" className="icon-btn" onClick={flip} aria-label={`Switch to ${t === "dark" ? "light" : "dark"} mode`} aria-pressed={t === "dark"}>
      {t === "dark" ? <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.5" /><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        : <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><path d="M13.5 9.6A5.6 5.6 0 016.4 2.5a5.6 5.6 0 107.1 7.1z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>}
    </button>
  );
}

export function TopBar({ tab, onSelect, updatedAt, err, onHelp }: { tab: string; onSelect: (t: string) => void; updatedAt: number | null; err: boolean; onHelp: () => void }) {
  return (
    <header data-topbar className="glass sticky top-0 z-50">
      <div className="mx-auto max-w-page px-4 md:px-8 py-3 flex flex-wrap lg:flex-nowrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-3 min-w-0 mr-auto lg:mr-0 shrink-0">
          <span className="display text-lg leading-none">Anchorline</span>
          <span className="chip chip-accent hidden sm:inline-flex">Paper-trading pilot</span>
        </div>
        <div className="hidden md:flex lg:flex-1 lg:justify-center"><Tabs tab={tab} onSelect={onSelect} idp="top" /></div>
        <div className="hidden lg:flex items-center gap-2 shrink-0"><MarketChip /><LiveChip updatedAt={updatedAt} err={err} /></div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button type="button" className="icon-btn" data-magnet onClick={onHelp} aria-label="Open the welcome guide" title="Welcome guide"><span className="display text-base leading-none" aria-hidden>?</span></button>
        </div>
        <div className="flex lg:hidden w-full items-center gap-2 overflow-x-auto pb-0.5"><MarketChip /><LiveChip updatedAt={updatedAt} err={err} /></div>
      </div>
    </header>
  );
}

export function MobileTabs({ tab, onSelect }: { tab: string; onSelect: (t: string) => void }) {
  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-50 glass border-b-0 border-t border-border px-4 pt-3" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
      <Tabs tab={tab} onSelect={onSelect} idp="bottom" className="w-full [&>button]:flex-1" />
    </div>
  );
}
