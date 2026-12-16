"use client";
import type { RefObject } from "react";
import { gsap, MOTION_OK, SplitText, useGSAP } from "./gsap";

/**
 * Scroll-driven polish (opacity/transform only, motion-safe):
 *  - section titles reveal line-by-line when they enter (SplitText mask, once)
 *  - a hairline under each title is scrubbed by scroll, drawing as you read through the section
 */
export function useScrollFX(scope: RefObject<HTMLElement | null>, key: string) {
  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      const splits: SplitText[] = [];
      gsap.utils.toArray<HTMLElement>("[data-title]").forEach((el) => {
        const s = SplitText.create(el, { type: "lines", mask: "lines", autoSplit: true, onSplit: (self) => gsap.from(self.lines, { yPercent: 110, duration: 0.7, ease: "power3.out", stagger: 0.05, scrollTrigger: { trigger: el, start: "top 92%", once: true } }) });
        splits.push(s);
      });
      gsap.utils.toArray<HTMLElement>("[data-prog]").forEach((line) => {
        const sec = line.closest("section"); if (!sec) return;
        gsap.fromTo(line, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: sec, start: "top 80%", end: "bottom 45%", scrub: 0.6 } });
      });
      return () => splits.forEach((s) => s.revert());
    });
  }, { scope, dependencies: [key], revertOnUpdate: true });
}
