"use client";
// Single client-only entry point: plugins are registered exactly once, here.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Flip } from "gsap/Flip";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger, ScrollToPlugin, Flip, SplitText, useGSAP);

export { gsap, ScrollTrigger, Flip, SplitText, useGSAP };
/** Media query under which motion is allowed. Everything else shows final states instantly. */
export const MOTION_OK = "(prefers-reduced-motion: no-preference)";
export const MOTION_HOVER = "(prefers-reduced-motion: no-preference) and (hover: hover)";
