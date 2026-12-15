import { q, q1, kvGet, kvSet } from "./db";
import { Cfg, DEFAULT_CFG, Patch, applyPatch, PatchResult } from "./risk";

export type LiveCfg = { version: number; cfg: Cfg; effectiveAt: string };
export async function loadConfig(): Promise<LiveCfg> {
  const r = await q1<any>("select version, config, effective_at from config_versions order by version desc limit 1");
  if (!r) return { version: 0, cfg: DEFAULT_CFG, effectiveAt: new Date().toISOString() };
  return { version: r.version, cfg: { ...DEFAULT_CFG, ...r.config }, effectiveAt: r.effective_at };
}
/** Persist a new version. `reverts` restores the prior values at expiresAt (e.g. "stop tech until Friday"). */
export async function saveConfigVersion(cur: LiveCfg, res: PatchResult, o: { emailId?: string; note?: string; expiresAt?: Date | null }) {
  const reverts: any = {};
  if (o.expiresAt) for (const k of Object.keys(res.changes)) reverts[k] = (cur.cfg as any)[k];
  const row = await q1<any>("insert into config_versions(config,diff,source_email_id,note,expires_at,reverts) values($1,$2,$3,$4,$5,$6) returning version",
    [JSON.stringify(res.next), JSON.stringify({ changes: res.changes, clamped: res.clamped }), o.emailId ?? null, o.note ?? null, o.expiresAt ?? null, o.expiresAt ? JSON.stringify(reverts) : null]);
  if (res.sellAll) await kvSet("sell_all_pending", true);
  return row.version as number;
}
/** Create a reverting version for any expired temporary change (idempotent: marks reverts as consumed). */
export async function expireConfigs() {
  const rows = await q("select version, reverts from config_versions where expires_at is not null and expires_at <= now() and reverts is not null");
  if (!rows.length) return 0;
  let cur = await loadConfig();
  for (const r of rows) {
    const res = applyPatchRaw(cur.cfg, r.reverts);
    await q("update config_versions set reverts=null where version=$1", [r.version]);
    if (Object.keys(res.changes).length) {
      const v = await q1<any>("insert into config_versions(config,diff,note) values($1,$2,$3) returning version", [JSON.stringify(res.next), JSON.stringify({ changes: res.changes }), `expiry of v${r.version}`]);
      cur = { version: v.version, cfg: res.next, effectiveAt: new Date().toISOString() };
    }
  }
  return rows.length;
}
function applyPatchRaw(cur: Cfg, reverts: Partial<Cfg>): { next: Cfg; changes: Partial<Cfg> } {
  const next = { ...cur, ...reverts }; const changes: any = {};
  for (const k of Object.keys(reverts) as (keyof Cfg)[]) if (JSON.stringify(cur[k]) !== JSON.stringify(reverts[k])) changes[k] = reverts[k];
  return { next, changes };
}
export { applyPatch };
export type { Patch };
export const sellAllPending = async () => !!(await kvGet("sell_all_pending"));
export const clearSellAll = () => kvSet("sell_all_pending", false);
