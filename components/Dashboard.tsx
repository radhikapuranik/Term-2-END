"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { gsap, MOTION_OK, ScrollTrigger, SplitText, useGSAP } from "@/components/motion/gsap";
import { useInteractions } from "@/components/motion/useInteractions";
import { useReveal } from "@/components/motion/useReveal";
import { useScrollFX } from "@/components/motion/useScrollFX";
import { SectionRail } from "@/components/chrome/SectionRail";
import { MobileTabs, TopBar } from "@/components/chrome/TopBar";
import { Skel } from "@/components/ui/Primitives";
import KarthikView from "@/components/views/KarthikView";
import FamilyView from "@/components/views/FamilyView";
import OwnerView from "@/components/views/OwnerView";

const Welcome = dynamic(() => import("@/components/welcome/Welcome"), { ssr: false });

function HeroSkeleton() {
  return (
    <div className="pt-8 md:pt-14" aria-busy="true">
      <p className="eyebrow">Anchorline Pilot · paper trading</p>
      <h1 className="display text-xl md:text-2xl mt-2">The Family Portfolio</h1>
      <Skel h={72} className="mt-8 max-w-sm" /><Skel h={28} className="mt-4 max-w-[220px]" />
      <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">{[...Array(4)].map((_, i) => <Skel key={i} h={116} />)}</div>
      <Skel h={360} className="mt-12" />
    </div>
  );
}

export default function Dashboard() {
  const sp = useSearchParams(); const router = useRouter();
  const tab = ["karthik", "family", "owner"].includes(sp.get("tab") ?? "") ? sp.get("tab")! : "karthik"; const family = sp.get("family") ?? "";
  const root = useRef<HTMLDivElement>(null); const content = useRef<HTMLDivElement>(null); const bar = useRef<HTMLDivElement>(null); const played = useRef(false);
  const cache = useRef<Record<string, any>>({});
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(false); const [updatedAt, setUpdatedAt] = useState<number | null>(null); const [intro, setIntro] = useState(false);
  const key = `${tab}|${family}`; const ready = !!d && d.view === tab;

  // data feed: same /api/state JSON, refreshed every 30s; cached per view so tab switches are instant
  useEffect(() => {
    let live = true; setD(cache.current[key] ?? null);
    const load = () => fetch(`/api/state?view=${tab}${family ? `&family=${family}` : ""}`, { cache: "no-store" }).then((r) => r.json()).then((j) => { if (live) { cache.current[key] = j; setD(j); setErr(false); setUpdatedAt(Date.now()); } }).catch(() => live && setErr(true));
    load(); const t = setInterval(load, 30000); return () => { live = false; clearInterval(t); };
  }, [tab, family, key]);

  // welcome guide: first visit only (localStorage in try/catch), never with ?intro=0
  useEffect(() => { if (sp.get("intro") === "0") return; try { if (localStorage.getItem("al-intro-v1") !== "1") setIntro(true); } catch { setIntro(true); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useInteractions(root); useReveal(root, ready ? key : "loading"); useScrollFX(root, ready ? key : "loading");

  // page-load master timeline (≤1.1s) + per-view hero entrance
  useGSAP(() => {
    if (!ready) return; const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      const first = !played.current; played.current = true; const r = root.current!; const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      if (first) tl.fromTo("[data-topbar]", { y: -24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, clearProps: "transform,opacity" }, 0);
      const h1 = r.querySelector<HTMLElement>("[data-h1]"); let split: SplitText | null = null;
      if (h1) split = SplitText.create(h1, { type: "lines", mask: "lines", autoSplit: true, onSplit: (s) => gsap.from(s.lines, { yPercent: 110, duration: 0.7, ease: "power3.out", stagger: 0.04 }) });
      tl.fromTo("[data-big]", { y: 14 }, { y: 0, duration: 0.6, clearProps: "transform" }, 0.12)
        .fromTo("[data-hero-kpis] [data-kpi]", { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.08, clearProps: "transform,opacity" }, 0.25);
      if (first) { // ambient: drifting gradient mesh + hero parallax
        gsap.to(document.documentElement, { "--mx": "36px", "--my": "-24px", duration: 16, ease: "sine.inOut", yoyo: true, repeat: -1 });
      }
      const glow = r.querySelector("[data-glow]"); if (glow) gsap.to(glow, { y: -70, ease: "none", scrollTrigger: { trigger: r.querySelector("[data-hero]"), start: "top top", end: "bottom top", scrub: true } });
      return () => { split?.revert(); };
    });
  }, { scope: root, dependencies: [ready, key], revertOnUpdate: true });

  // thin scroll-progress bar
  useGSAP(() => { gsap.matchMedia().add(MOTION_OK, () => { gsap.to(bar.current, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.2 } }); }); }, { scope: root });

  // tab content crossfade (out 0.2s / in 0.35s, 12px slide)
  useEffect(() => {
    const el = content.current; if (!el || !played.current) return;
    gsap.matchMedia().add(MOTION_OK, () => { gsap.fromTo(el, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out", clearProps: "transform,opacity" }); });
  }, [tab]);
  const select = useCallback((t: string) => {
    if (t === tab) return; const go = () => router.push(`/dashboard?tab=${t}`); const el = content.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return go();
    gsap.to(el, { opacity: 0, y: -12, duration: 0.2, ease: "power2.in", onComplete: go });
  }, [tab, router]);
  useEffect(() => { ScrollTrigger.refresh(); }, [ready, key]);

  return (
    <div ref={root}>
      <div ref={bar} className="progress" aria-hidden />
      <TopBar tab={tab} onSelect={select} updatedAt={updatedAt} err={err} onHelp={() => setIntro(true)} />
      <main className="mx-auto max-w-page px-4 md:px-8 pb-28 md:pb-20">
        {err && !d && <div role="alert" className="mt-6 chip chip-loss">Data temporarily unavailable — retrying.</div>}
        <div id="view-panel" role="tabpanel" aria-labelledby={`tab-top-${tab}`} ref={content}>
          {!ready ? <HeroSkeleton /> : tab === "family" ? <FamilyView d={d} setFamily={(id: string) => router.push(`/dashboard?tab=family&family=${id}`)} /> : tab === "owner" ? <OwnerView d={d} /> : <KarthikView d={d} />}
        </div>
        {err && d && <div role="status" className="mt-6 text-sm text-muted">Data temporarily unavailable — retrying.</div>}
        <footer className="mt-16 pt-8 border-t border-border text-sm text-muted">Learning exercise, not investment advice. Practice money only. Paper-trading account only; no real money.</footer>
      </main>
      {ready && <SectionRail viewKey={key} />}
      <MobileTabs tab={tab} onSelect={select} />
      {intro && <Welcome onClose={() => setIntro(false)} />}
    </div>
  );
}
