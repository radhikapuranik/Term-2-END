"use client";
import type { RefObject } from "react";
import { gsap, MOTION_OK, ScrollTrigger, useGSAP } from "./gsap";

/** Scroll reveals: [data-reveal] sections fade up once; [data-rows] tables stagger their first rows once. Opacity/transform only. */
export function useReveal(scope: RefObject<HTMLElement | null>, key: string) {
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
        gsap.fromTo(el, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out", clearProps: "transform", scrollTrigger: { trigger: el, start: "top 92%", once: true } });
      });
      gsap.utils.toArray<HTMLElement>("[data-rows]").forEach((el) => {
        const rows = Array.from(el.querySelectorAll<HTMLElement>("tbody tr.row")).slice(0, 14); if (!rows.length) return;
        gsap.fromTo(rows, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.4, ease: "power2.out", stagger: 0.04, clearProps: "transform,opacity", scrollTrigger: { trigger: el, start: "top 90%", once: true } });
      });
      requestAnimationFrame(() => ScrollTrigger.refresh());
    });
  }, { scope, dependencies: [key], revertOnUpdate: true });
}
