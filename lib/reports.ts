import { DateTime } from "luxon";
import { q, q1 } from "./db";
import { CalDay, ET, IST, fmtBoth, holdDay, etDate } from "./clock";
import { enqueue, flushOutbox, Mailer } from "./gmail";
import { loadConfig } from "./configstore";
import { DEFAULT_CFG } from "./risk";
import { appEnv } from "./env";
import type { Snap } from "./trader";

/** Pure: which report_date (if any) should be sent now? Idempotent against `existing`. First deploy sends immediately. */
export function reportDue(cal: CalDay[], now: DateTime, timeIst: string, existing: Set<string>, start: string): string | null {
  const today = now.setZone(ET).toISODate()!;
  const days = cal.map((d) => d.date).filter((d) => d <= today && d >= start);
  if (!days.length) return null;
  if (existing.size === 0) return days[days.length - 1]; // first deploy: send immediately
  const [hh, mm] = timeIst.split(":").map(Number);
  const lastDone = [...existing].sort().pop()!;
  const due = days.filter((d) => d > lastDone && DateTime.fromISO(d, { zone: IST }).set({ hour: hh, minute: mm }) <= now);
  return due.length ? due[due.length - 1] : null;
}

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (s: any) => String(s ?? "").replace(/[&<>"]/g, (c) => ESC[c]);
const pct = (x: number | null | undefined) => (x === null || x === undefined ? "n/a" : `${x >= 0 ? "+" : ""}${(+x).toFixed(2)}%`);
const usd = (x: number) => `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export async function buildReport(date: string, s: Snap) {
  const last = await q1<any>("select sent_at from reports order by report_date desc limit 1");
  const cutoff: Date = last?.sent_at ? new Date(last.sent_at) : new Date(Date.now() - 86400e3 * 2);
  const { equity, cash, last_equity } = s.account;
  const completed = (await q1<any>("select count(*)::int n from trades where state='CLOSED'"))!.n;
  const wins = (await q1<any>("select count(*)::int n from trades where state='CLOSED' and realised_pct>0"))!.n;
  const buys = await q<any>("select * from trades where created_at > $1 and state<>'FAILED' order by created_at", [cutoff]);
  const sells = await q<any>("select * from trades where exit_time > $1 order by exit_time", [cutoff]);
  const openT = await q<any>("select *, entry_date::text ed from trades where state in ('OPEN','SELL_ORDERED','BUY_ORDERED') order by created_at");
  const cfgNow = await loadConfig();
  const cfgChanges = await q<any>("select version, effective_at, diff, note from config_versions where effective_at > $1 and version > 1 order by version", [cutoff]);
  const trust = await q<any>("select name as source, trust, alpha, beta from sources order by trust desc");
  const trustMoves = await q<any>("select source, trust, win, at from source_stats where at > $1 order by at", [cutoff]);
  const cost = await q1<any>("select count(*)::int calls, coalesce(sum(in_tokens),0)::int i, coalesce(sum(out_tokens),0)::int o, coalesce(sum(cost_usd),0) usd from llm_calls where at > now() - interval '24 hours'");
  const rejects = await q<any>("select ticker, headline, reject_reason, score from signals where decision='REJECT' and considered_at > $1 and ticker is not null order by abs(score) desc limit 5", [cutoff]);
  const dayPl = equity - last_equity, totalPl = equity - 100000;
  const condText: string[] = [];
  const c = cfgNow.cfg, d = DEFAULT_CFG;
  if (c.halted) condText.push("Trading is HALTED by committee instruction (existing positions still managed).");
  for (const k of Object.keys(d) as (keyof typeof d)[]) if (k !== "halted" && JSON.stringify(c[k]) !== JSON.stringify(d[k])) condText.push(`${k} = ${JSON.stringify(c[k])}`);
  if (!condText.length) condText.push("Standard conditions (no committee overrides).");
  const recv = cfgChanges.map((x: any) => `v${x.version} (${fmtBoth(x.effective_at)}): ${JSON.stringify(x.diff?.changes ?? {})}${x.note ? " — " + x.note : ""}`);

  const T: string[] = [`Anchorline Pilot — daily report ${date}`, "",
    `Equity ${usd(equity)} | day P&L ${usd(dayPl)} (${pct((dayPl / last_equity) * 100)}) | total P&L ${usd(totalPl)} (${pct((totalPl / 100000) * 100)}) | cash ${usd(cash)} | completed round trips ${completed}/20 | wins ${wins}`, ""];
  const H: string[] = [`<h2 style="font-family:Georgia,serif">Anchorline Pilot — daily report ${esc(date)}</h2>`,
    `<p><b>Equity</b> ${usd(equity)} · <b>Day P&amp;L</b> ${usd(dayPl)} (${pct((dayPl / last_equity) * 100)}) · <b>Total P&amp;L</b> ${usd(totalPl)} (${pct((totalPl / 100000) * 100)}) · <b>Cash</b> ${usd(cash)} · <b>Completed</b> ${completed}/20 (wins ${wins})</p>`];
  const sec = (title: string, lines: string[], htmlLines?: string[]) => {
    T.push(title.toUpperCase(), ...lines.map((l) => "  " + l), "");
    H.push(`<h3 style="font-family:Georgia,serif;margin-bottom:4px">${esc(title)}</h3><ul>${(htmlLines ?? lines.map(esc)).map((l) => `<li>${l}</li>`).join("")}</ul>`);
  };
  if (!buys.length && !sells.length) {
    const why = rejects.length ? rejects.map((r) => `${r.ticker}: ${r.reject_reason} (score ${(+r.score).toFixed(2)}) — ${r.headline}`) : ["No qualifying news met the gates (market closed / no material events)."];
    const prefix = c.halted ? ["Trading was halted by Karthik/committee instruction."] : [];
    sec("No trades today.", [...prefix, "Why: top rejected candidates —", ...why]);
  } else {
    sec("Buys since last report", buys.map((t) => `${t.reason_buy ?? `Bought ${t.symbol}`} Link: ${t.url}`), buys.map((t) => `${esc(t.reason_buy)} <a href="${esc(t.url)}">source</a>`));
    sec("Sells since last report", sells.map((t) => `${t.reason_sell} (${t.realised_pct > 0 ? "win" : "loss"}; ${t.url})`), sells.map((t) => `${esc(t.reason_sell)} — ${t.realised_pct > 0 ? "win" : "loss"} · <a href="${esc(t.url)}">source</a>`));
  }
  if (openT.length) sec("Earlier trades still open", openT.map((t) => {
    const p = s.positions.find((x) => x.symbol === t.symbol);
    return `${t.symbol}: day ${t.ed ? holdDay(s.cal, t.ed, etDate()) : 1}/${c.max_hold_days}, unrealised ${pct(p ? p.unrealized_plpc * 100 : null)} (${t.state})`;
  }));
  sec("Active conditions", [...condText, ...(recv.length ? ["Changes received since last report:", ...recv] : [])]);
  sec("Source trust", trust.map((t: any) => `${t.source}: trust ${(+t.trust).toFixed(2)} (alpha ${t.alpha}, beta ${t.beta})`).concat(trustMoves.map((m: any) => `update: ${m.source} -> ${(+m.trust).toFixed(2)} after a ${m.win ? "win" : "loss"}`)));
  sec("Yesterday's cost", [`LLM calls ${cost.calls}, tokens in/out ${cost.i}/${cost.o}, est. $${(+cost.usd).toFixed(4)}; infrastructure $0 (free tiers)`]);
  T.push("Learning exercise, not investment advice.");
  H.push(`<p style="color:#777;font-size:12px">Learning exercise, not investment advice.</p>`);
  return { subject: `[Anchorline] Daily report ${date}`, text: T.join("\n"), html: `<div style="font-family:system-ui,sans-serif;max-width:720px">${H.join("")}</div>`, summary: { equity, dayPl, totalPl, completed, buys: buys.length, sells: sells.length } };
}

export async function maybeSendReport(s: Snap, now = DateTime.now()) {
  const existing = new Set((await q<any>("select report_date::text d from reports")).map((r) => r.d));
  const date = reportDue(s.cal, now, s.cfg.cfg.report_time_ist, existing, appEnv().pilotStart);
  if (!date) return null;
  const claim = await q1<any>("insert into reports(report_date) values($1) on conflict(report_date) do nothing returning id", [date]);
  if (!claim) return null;
  const r = await buildReport(date, s);
  const cc = s.cfg.cfg.report_cc.join(",") || undefined;
  const id = await enqueue({ dedupeKey: `report:${date}`, kind: "report", to: appEnv().reportTo, cc, subject: r.subject, html: r.html, text: r.text });
  await q("update reports set email_out_id=$2, summary=$3 where id=$1", [claim.id, id ?? null, JSON.stringify(r.summary)]);
  return date;
}
export { flushOutbox };
