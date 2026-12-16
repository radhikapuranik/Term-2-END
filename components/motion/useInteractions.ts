"use client";
import type { RefObject } from "react";
import { gsap, MOTION_HOVER, useGSAP } from "./gsap";

/** Hover lift for [data-lift] and magnetic pull (max 8px) for [data-magnet]; delegated, quickTo-based, hover devices only. */
export function useInteractions(scope: RefObject<HTMLElement | null>) {
  useGSAP(() => {
    const root = scope.current; if (!root) return; const mm = gsap.matchMedia();
    mm.add(MOTION_HOVER, () => {
      const cache = new WeakMap<Element, { y: (v: number) => void; x: (v: number) => void; l: (v: number) => void }>();
      const q = (el: HTMLElement) => {
        let c = cache.get(el);
        if (!c) { gsap.set(el, { "--lift": 0 }); c = { y: gsap.quickTo(el, "y", { duration: 0.3, ease: "power2.out" }), x: gsap.quickTo(el, "x", { duration: 0.4, ease: "power3.out" }), l: gsap.quickTo(el, "--lift", { duration: 0.3, ease: "power2.out" }) }; cache.set(el, c); }
        return c;
      };
      const over = (e: PointerEvent) => { const el = (e.target as HTMLElement).closest<HTMLElement>("[data-lift]"); if (el) { const c = q(el); c.y(-2); c.l(1); } };
      const out = (e: PointerEvent) => { const el = (e.target as HTMLElement).closest<HTMLElement>("[data-lift]"); if (el && !el.contains(e.relatedTarget as Node)) { const c = q(el); c.y(0); c.l(0); } };
      const move = (e: PointerEvent) => { const el = (e.target as HTMLElement).closest<HTMLElement>("[data-magnet]"); if (!el) return; const r = el.getBoundingClientRect(); const cl = (n: number) => Math.max(-8, Math.min(8, n)); const c = q(el); c.x(cl((e.clientX - r.left - r.width / 2) * 0.25)); c.y(cl((e.clientY - r.top - r.height / 2) * 0.25)); };
      const leave = (e: PointerEvent) => { const el = (e.target as HTMLElement).closest<HTMLElement>("[data-magnet]"); if (el && !el.contains(e.relatedTarget as Node)) { const c = q(el); c.x(0); c.y(0); } };
      root.addEventListener("pointerover", over); root.addEventListener("pointerout", out); root.addEventListener("pointermove", move); root.addEventListener("pointerout", leave);
      return () => { root.removeEventListener("pointerover", over); root.removeEventListener("pointerout", out); root.removeEventListener("pointermove", move); root.removeEventListener("pointerout", leave); };
    });
  }, { scope });
}
