export const PAPER_BASE = "https://paper-api.alpaca.markets";
export const DATA_BASE = "https://data.alpaca.markets";

/** R1: refuse to run against anything but the paper endpoint. No live URL exists anywhere in this codebase. */
export function assertPaper(base: string | undefined): string {
  const b = (base ?? PAPER_BASE).replace(/\/+$/, "");
  if (b !== PAPER_BASE) throw new Error(`R1 violation: ALPACA_BASE_URL must be ${PAPER_BASE}`);
  return b;
}
export function env(name: string, fallback?: string): string {
  const v = process.env[name];
  if (v === undefined || v === "") {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing env ${name}`);
  }
  return v;
}
export const opt = (name: string) => process.env[name] || undefined;
export const appEnv = () => ({
  alpacaBase: assertPaper(process.env.ALPACA_BASE_URL),
  keyId: env("ALPACA_KEY_ID"),
  secret: env("ALPACA_SECRET"),
  geminiModel: env("GEMINI_MODEL", "gemini-3.5-flash-lite"),
  reportTo: env("REPORT_TO", "squad_1@pg27.mesaschool.co"),
  pilotEnd: env("PILOT_END", "2026-12-18"),
  pilotStart: env("PILOT_START", "2026-12-14"),
  tradingEnabled: (process.env.TRADING_ENABLED ?? "true") !== "false",
  llmDailyCap: Number(process.env.LLM_DAILY_CALL_CAP ?? 400),
  secUA: opt("SEC_USER_AGENT") ?? "AnchorlinePilot research-bot",
});
/** Redact secrets from any string before logging/storing. */
export function redact(s: string): string {
  let out = s;
  for (const k of ["ALPACA_SECRET", "ALPACA_KEY_ID", "GEMINI_API_KEY", "DATABASE_URL", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN", "CRON_SECRET", "CRONJOB_API_KEY"]) {
    const v = process.env[k];
    if (v && v.length > 6) out = out.split(v).join(`[${k}]`);
  }
  return out;
}
