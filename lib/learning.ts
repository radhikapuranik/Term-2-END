import { q, q1 } from "./db";
import { trustOf } from "./risk";

/** Called exactly once when a trade transitions to CLOSED. win = realised% > 0 ; attribute to every contributing source. */
export async function learnFromClose(trade: { id: number; sources: string[]; source: string; realised_pct: number }) {
  const win = trade.realised_pct > 0 ? 1 : 0;
  const srcs = [...new Set([...(trade.sources ?? []), trade.source].filter(Boolean))];
  for (const s of srcs) {
    await q("insert into sources(name,alpha,beta) values($1,2,2) on conflict do nothing", [s]);
    const r = await q1<any>("update sources set alpha=alpha+$2, beta=beta+$3, updated_at=now() where name=$1 returning alpha,beta", [s, win, 1 - win]);
    const t = trustOf(r.alpha, r.beta);
    await q("update sources set trust=$2 where name=$1", [s, t]);
    await q("insert into source_stats(source,trade_id,win,alpha,beta,trust) values($1,$2,$3,$4,$5,$6)", [s, trade.id, !!win, r.alpha, r.beta, t]);
  }
}
