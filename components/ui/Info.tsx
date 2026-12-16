"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gsap, MOTION_OK } from "@/components/motion/gsap";

/** Small "i" button; hover / focus / tap opens a plain-words tooltip. The text always stays in the DOM for screen readers. */
export function Info({ text, label = "What am I looking at?", size = 18 }: { text: string; label?: string; size?: number }) {
  const id = useId(); const btn = useRef<HTMLButtonElement>(null); const tip = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false); const [pos, setPos] = useState({ left: 0, top: 0 });
  const place = useCallback(() => {
    const r = btn.current!.getBoundingClientRect(); const w = Math.min(288, window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
    setPos({ left, top: r.bottom + 8 });
  }, []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const away = () => setOpen(false);
    window.addEventListener("keydown", esc); window.addEventListener("scroll", away, { passive: true, once: true });
    const tap = (e: PointerEvent) => { if (!btn.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", tap);
    return () => { window.removeEventListener("keydown", esc); window.removeEventListener("scroll", away); document.removeEventListener("pointerdown", tap); };
  }, [open]);
  useEffect(() => {
    if (!open || !tip.current) return;
    const el = tip.current; const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => { gsap.fromTo(el, { opacity: 0, scale: 0.94, y: 4 }, { opacity: 1, scale: 1, y: 0, duration: 0.2, ease: "power2.out", transformOrigin: "50% 0" }); });
    return () => mm.revert();
  }, [open]);
  return (
    <>
      <span id={id} className="sr-only-final">{text}</span>
      <button ref={btn} type="button" aria-label={label} aria-describedby={id} aria-expanded={open}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") { place(); setOpen(true); } }} onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
        onFocus={() => { place(); setOpen(true); }} onBlur={() => setOpen(false)}
        onClick={() => { place(); setOpen((o) => !o); }}
        className="inline-grid place-items-center rounded-full text-muted hover:text-text align-middle" style={{ width: size, height: size, minWidth: size }}>
        <svg width={size - 4} height={size - 4} viewBox="0 0 16 16" fill="none" aria-hidden><circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.3" /><path d="M8 7.2v4M8 4.9v.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <div ref={tip} role="tooltip" aria-hidden className="fixed z-[80] rounded-2xl border border-border bg-surface p-3 text-sm text-text shadow-[var(--shadow-2)] normal-case tracking-normal font-normal" style={{ left: pos.left, top: pos.top, width: Math.min(288, typeof window === "undefined" ? 288 : window.innerWidth - 16), letterSpacing: 0, textTransform: "none" }}>{text}</div>, document.body)}
    </>
  );
}
