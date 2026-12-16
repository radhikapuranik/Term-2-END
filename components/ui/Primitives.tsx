"use client";
import type { ReactNode } from "react";
import { Info } from "./Info";

export const Skel = ({ h = 96, className = "" }: { h?: number; className?: string }) => <div className={`skel ${className}`} style={{ height: h }} aria-hidden />;

export function Kpi({ label, value, sub, tone, info }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; info?: string }) {
  return (
    <div data-kpi data-lift className="card p-5 flex flex-col gap-1 min-w-0">
      <div className="flex items-center justify-between gap-2"><span className="eyebrow">{label}</span>{info && <Info text={info} />}</div>
      <div className={`display text-xl mt-1 break-words ${tone ?? ""}`}>{value}</div>
      {sub && <div className="text-sm text-muted num">{sub}</div>}
    </div>
  );
}

export function Section({ title, note, info, count, children }: { title: string; note?: string; info: string; count?: ReactNode; children: ReactNode }) {
  return (
    <section data-reveal className="mt-12 md:mt-16">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="display text-xl flex items-center gap-2 flex-wrap"><span data-title>{title}</span>{count}<Info text={info} /></h2>
          {note && <p className="text-sm text-muted mt-1 max-w-3xl">{note}</p>}
        </div>
      </div>
      <i data-prog aria-hidden className="block h-px mb-4 -mt-1 origin-left" style={{ background: "var(--accent)", opacity: 0.45 }} />
      <div className="card overflow-hidden">{children}</div>
    </section>
  );
}

const TONES: Record<string, string> = { OPEN: "chip-accent", BUY_ORDERED: "chip-muted", SELL_ORDERED: "chip-muted", CLOSED: "chip-muted", FAILED: "chip-loss", CANDIDATE: "chip-muted", sent: "chip-gain", ok: "chip-gain", received: "chip-accent", handled: "chip-gain", ignored: "chip-muted", queued: "chip-muted", error: "chip-loss" };
export const Badge = ({ children, kind }: { children: ReactNode; kind?: string }) => <span className={`chip ${TONES[kind ?? String(children)] ?? "chip-muted"}`}>{children}</span>;
export const SourceBadge = ({ name }: { name: string }) => <span className="chip chip-muted">{name}</span>;
export const Delta = ({ value, children }: { value: number | null | undefined; children: ReactNode }) => (
  <span className={`chip ${value === null || value === undefined || value === 0 ? "chip-muted" : value > 0 ? "chip-gain" : "chip-loss"}`}>
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden style={{ transform: value !== null && value !== undefined && value < 0 ? "rotate(180deg)" : undefined }}><path d="M5 1.5l4 6H1z" fill="currentColor" /></svg>{children}
  </span>
);

/** Friendly empty state with a small inline-SVG illustration. */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center gap-3 px-6 py-12">
      <svg width="96" height="64" viewBox="0 0 96 64" fill="none" aria-hidden>
        <path d="M4 44c10 0 12-14 22-14s12 10 22 10 12-24 22-24 12 14 22 14" stroke="var(--border-strong)" strokeWidth="2" strokeLinecap="round" strokeDasharray="2 6" />
        <circle cx="48" cy="40" r="5" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.6" /><path d="M10 56h76" stroke="var(--border)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <div className="display text-lg">{title}</div>
      {children && <p className="text-sm text-muted max-w-md">{children}</p>}
    </div>
  );
}

export const ExtLink = ({ href, children = "open" }: { href?: string | null; children?: ReactNode }) =>
  href ? <a className="lnk inline-flex items-center gap-1" href={href} target="_blank" rel="noreferrer">{children}<svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden><path d="M4 2h6v6M10 2L3 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg></a> : <>–</>;

import { useEffect, useRef } from "react";
import { gsap, MOTION_OK } from "@/components/motion/gsap";
/** Small count badge that pops when the number changes (e.g. a new trade appears). */
export function CountBadge({ n }: { n: number }) {
  const ref = useRef<HTMLSpanElement>(null); const prev = useRef(n);
  useEffect(() => {
    if (prev.current === n || !ref.current) { prev.current = n; return; } prev.current = n; const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => { gsap.fromTo(ref.current, { scale: 1.6 }, { scale: 1, duration: 0.55, ease: "back.out(2.4)" }); });
    return () => mm.revert();
  }, [n]);
  return <span ref={ref} className="chip chip-accent num" aria-label={`${n} rows`}>{n}</span>;
}

/** IDs that appeared since the first load of this view (drives the slide-in + 2s highlight). */
import { useState } from "react";
export function useNewIds<T>(rows: T[], idOf: (r: T) => string | number) {
  const [fresh, setFresh] = useState<Set<string | number>>(new Set()); const seen = useRef<Set<string | number> | null>(null);
  useEffect(() => {
    const ids = rows.map(idOf);
    if (seen.current === null) { seen.current = new Set(ids); return; }
    const f = ids.filter((i) => !seen.current!.has(i)); ids.forEach((i) => seen.current!.add(i));
    if (f.length) { setFresh(new Set(f)); const t = setTimeout(() => setFresh(new Set()), 2500); return () => clearTimeout(t); }
  }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps
  return fresh;
}
