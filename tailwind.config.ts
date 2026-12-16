import type { Config } from "tailwindcss";
const v = (n: string) => `var(--${n})`;
export default {
  darkMode: ["class", '[data-theme="dark"]'],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    // Type scale: 12 / 14 / 16 / 20 / 28 / 40 / 64
    fontSize: {
      xs: ["12px", { lineHeight: "16px" }], sm: ["14px", { lineHeight: "20px" }], base: ["16px", { lineHeight: "24px" }],
      lg: ["20px", { lineHeight: "28px", letterSpacing: "-0.01em" }], xl: ["28px", { lineHeight: "34px", letterSpacing: "-0.02em" }],
      "2xl": ["40px", { lineHeight: "44px", letterSpacing: "-0.03em" }], "3xl": ["64px", { lineHeight: "66px", letterSpacing: "-0.04em" }],
    },
    extend: {
      colors: { bg: v("bg"), surface: v("surface"), "surface-2": v("surface-2"), text: v("text"), muted: v("muted"), border: v("border"), accent: v("accent"), gain: v("gain"), loss: v("loss") },
      fontFamily: { display: ["var(--font-display)", "Georgia", "serif"], ui: ["var(--font-ui)", "ui-sans-serif", "system-ui", "sans-serif"], mono: ["var(--font-mono)", "ui-monospace", "monospace"] },
      borderRadius: { card: "18px", xl2: "20px" },
      maxWidth: { page: "1240px" },
      spacing: { 18: "72px", 22: "88px" },
    },
  },
  plugins: [],
} satisfies Config;
