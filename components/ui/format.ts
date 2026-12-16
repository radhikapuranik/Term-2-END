export const usd = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "–" : `${+x < 0 && Math.abs(+x) >= 0.5 * 10 ** -d ? "-" : ""}$${Math.abs(+x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`);
export const pct = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "–" : `${x >= 0 ? "+" : ""}${(+x).toFixed(d)}%`);
export const tone = (x: number | null | undefined) => (x === null || x === undefined ? "" : x > 0 ? "tone-gain" : x < 0 ? "tone-loss" : "");
export const both = (iso?: string | null) => {
  if (!iso) return "–";
  const d = new Date(iso);
  const f = (tz: string) => d.toLocaleString("en-GB", { timeZone: tz, month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  return `${f("America/New_York")} ET · ${d.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })} IST`;
};
export const etShort = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "America/New_York", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });
