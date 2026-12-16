// US equity market clock (UI-only; does not touch trading code). Regular hours 9:30–16:00 ET, 2026 NYSE full-day holidays.
const HOLIDAYS = new Set(["2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25"]);
const FMT = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" });
function et(d: Date) {
  const p = Object.fromEntries(FMT.formatToParts(d).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, wd: p.weekday, date: `${p.year}-${p.month}-${p.day}` };
}
const trading = (date: string, wd: string) => wd !== "Sat" && wd !== "Sun" && !HOLIDAYS.has(date);
function etToUtc(y: number, m: number, d: number, h: number, mi: number) {
  let t = Date.UTC(y, m - 1, d, h + 5, mi); const diff = et(new Date(t)).h - h; if (diff) t -= diff * 3600000; return t;
}
export type MarketState = { open: boolean; msTo: number; nextOpen: Date; label: string; detail: string };
export function marketState(now = new Date()): MarketState {
  const n = et(now); const mins = n.h * 60 + n.mi; const td = trading(n.date, n.wd);
  const open = td && mins >= 570 && mins < 960;
  let nextOpen: Date;
  if (td && mins < 570) nextOpen = new Date(etToUtc(n.y, n.m, n.d, 9, 30));
  else { let t = now.getTime(); for (let i = 0; i < 10; i++) { t += 86400000; const e = et(new Date(t)); if (trading(e.date, e.wd)) { nextOpen = new Date(etToUtc(e.y, e.m, e.d, 9, 30)); break; } } nextOpen = nextOpen! ?? new Date(now.getTime() + 86400000); }
  const close = new Date(etToUtc(n.y, n.m, n.d, 16, 0)); const target = open ? close : nextOpen;
  const msTo = Math.max(0, target.getTime() - now.getTime());
  const ist = (x: Date) => x.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
  const when = (x: Date) => `${x.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short" })}, ${ist(x)} IST · 09:30 ET`;
  return { open, msTo, nextOpen, label: open ? "Market open" : "Market closed", detail: open ? `closes ${ist(close)} IST · 16:00 ET` : `opens ${when(nextOpen)}` };
}
export function countdown(ms: number) {
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(s % 60).padStart(2, "0")}s`;
}
