"use client";
import { useEffect, useRef } from "react";
import { gsap, MOTION_OK, useGSAP } from "@/components/motion/gsap";
import { CAN, CANT, RULES, STEPS, VIEWS, WORDS } from "./content";

const H = ({ n, children }: { n: number; children: React.ReactNode }) => <h3 className="display text-lg flex items-baseline gap-3"><span className="text-xs text-accent num font-sans tracking-widest">{String(n).padStart(2, "0")}</span>{children}</h3>;
const Dot = ({ ok }: { ok: boolean }) => <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden className="mt-1 shrink-0" style={{ color: ok ? "var(--gain)" : "var(--loss)" }}>{ok ? <path d="M3 8.5l3 3 7-7" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" /> : <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}</svg>;

/** First-visit guide. Slide-over (desktop) / bottom sheet (mobile). Page behind stays in the DOM and readable. */
export default function Welcome({ onClose }: { onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null); const panel = useRef<HTMLDivElement>(null); const tl = useRef<gsap.core.Timeline | null>(null); const closing = useRef(false);
  const finish = () => { try { localStorage.setItem("al-intro-v1", "1"); } catch { /* storage blocked */ } onClose(); };
  const close = () => { if (closing.current) return; closing.current = true; const t = tl.current; if (t) { t.eventCallback("onReverseComplete", finish); t.timeScale(1.8).reverse(); } else finish(); };

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      const desktop = window.matchMedia("(min-width: 768px)").matches; const t = gsap.timeline({ defaults: { ease: "power3.out" } });
      t.fromTo("[data-scrim]", { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0)
        .fromTo(panel.current, desktop ? { xPercent: 100 } : { yPercent: 100 }, desktop ? { xPercent: 0, duration: 0.55 } : { yPercent: 0, duration: 0.55 }, 0.05)
        .fromTo("[data-wsec]", { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.06, clearProps: "transform" }, 0.3)
        .fromTo("[data-step]", { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.4, stagger: 0.12, ease: "back.out(1.8)" }, 0.6)
        .fromTo("[data-stepline]", { scaleY: 0, transformOrigin: "50% 0%" }, { scaleY: 1, duration: 0.6, stagger: 0.12, ease: "power2.inOut" }, 0.7);
      tl.current = t; return () => { tl.current = null; };
    });
  }, { scope: root });

  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null; const el = panel.current!;
    const focusables = () => Array.from(el.querySelectorAll<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])')).filter((n) => !n.hasAttribute("disabled"));
    focusables().find((n) => n.dataset.primary)?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab") return; const f = focusables(); if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); prevFocus?.focus?.({ preventScroll: true }); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={root} className="fixed inset-0 z-[70]">
      <div data-scrim className="absolute inset-0" style={{ background: "var(--scrim)" }} onClick={close} aria-hidden />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="welcome-title" data-welcome
        className="absolute bottom-0 inset-x-0 max-h-[90dvh] rounded-t-[24px] md:inset-y-0 md:left-auto md:right-0 md:w-[520px] md:max-h-none md:rounded-t-none md:rounded-l-[24px] flex flex-col border border-border bg-surface shadow-[var(--shadow-2)]">
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 md:px-8">
          <div><p className="eyebrow">Welcome</p><h2 id="welcome-title" className="display text-xl mt-1">A quick tour of Anchorline</h2></div>
          <button type="button" className="icon-btn shrink-0" onClick={close} aria-label="Close the welcome guide"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg></button>
        </div>
        <div className="overflow-y-auto px-6 md:px-8 pb-6 space-y-8 text-sm leading-relaxed" tabIndex={0} aria-label="Guide contents">
          <section data-wsec className="space-y-2"><H n={1}>What is this?</H><p>Anchorline Pilot is an AI system that reads US business news and trades a <b>$100,000 practice (paper) portfolio</b> on its own. No real money is ever used. It's a learning exercise, not investment advice.</p></section>
          <section data-wsec className="space-y-4"><H n={2}>How it works</H>
            <ol className="flex flex-col gap-3">{STEPS.map((s, i) => (
              <li key={s.t} className="flex gap-4 items-start relative">
                <span data-step className="grid place-items-center w-10 h-10 rounded-full shrink-0 text-accent" style={{ background: "var(--accent-soft)" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={s.icon} /></svg></span>
                <div className="pt-1"><div className="font-medium">{i + 1}. {s.t}</div><div className="text-muted">{s.d}</div></div>
                {i < STEPS.length - 1 && <span data-stepline aria-hidden className="absolute left-5 top-11 h-[calc(100%-18px)] w-px origin-top" style={{ background: "var(--border-strong)" }} />}
              </li>))}</ol></section>
          <section data-wsec className="space-y-3"><H n={3}>The 3 views</H><dl className="space-y-3">{VIEWS.map(([t, d]) => <div key={t} className="card p-4"><dt className="font-medium">{t}</dt><dd className="text-muted mt-1">{d}</dd></div>)}</dl></section>
          <section data-wsec className="space-y-3"><H n={4}>What you can do</H><ul className="space-y-2">{CAN.map((x) => <li key={x} className="flex gap-3"><Dot ok />{x}</li>)}</ul></section>
          <section data-wsec className="space-y-3"><H n={5}>What you can't do</H><ul className="space-y-2">{CANT.map((x) => <li key={x} className="flex gap-3"><Dot ok={false} />{x}</li>)}</ul></section>
          <section data-wsec className="space-y-3"><H n={6}>The safety rules, in one glance</H><ul className="space-y-2">{RULES.map((x) => <li key={x} className="flex gap-3"><Dot ok />{x}</li>)}</ul></section>
          <section data-wsec className="space-y-3"><H n={7}>Words you'll see</H><dl className="divide-y divide-border">{WORDS.map(([t, d]) => <div key={t} className="py-2.5 grid grid-cols-[110px_1fr] gap-3"><dt className="font-medium">{t}</dt><dd className="text-muted">{d}</dd></div>)}</dl></section>
          <section data-wsec className="space-y-2"><H n={8}>When does it run?</H><p>During US market hours: 9:30 am to 4:00 pm Eastern (ET). In India that is 8:00 pm to 2:30 am IST in winter, and 7:00 pm to 1:30 am in summer. The chip at the top shows whether the market is open right now and counts down to the next open. The daily report is emailed at 7:30 pm IST.</p></section>
          <p data-wsec className="text-xs text-muted">Learning exercise, not investment advice. Practice money only.</p>
        </div>
        <div className="flex items-center justify-between gap-3 px-6 py-4 md:px-8 border-t border-border" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
          <button type="button" className="btn" onClick={close}>Skip</button>
          <button type="button" className="btn btn-primary" data-magnet data-primary onClick={close}>Got it, show me the dashboard</button>
        </div>
      </div>
    </div>
  );
}
