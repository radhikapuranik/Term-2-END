import "dotenv/config";
import { config } from "dotenv";
config({ path: ".env.local" });
import { readFileSync, readdirSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { DEFAULT_CFG } from "../lib/risk";

async function main() {
  const sql: any = neon(process.env.DATABASE_URL!);
  await sql.query("select 1");
  for (const f of readdirSync("migrations").filter((f) => f.endsWith(".sql")).sort()) {
    const stmts = readFileSync(`migrations/${f}`, "utf8").split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);
    for (const s of stmts) await sql.query(s);
    console.log("migrated", f, stmts.length, "statements");
  }
  // seed
  const cv = await sql.query("select count(*)::int n from config_versions");
  if (cv[0].n === 0) await sql.query("insert into config_versions(config,diff,note) values($1,'{}','initial defaults')", [JSON.stringify(DEFAULT_CFG)]);
  const fam = await sql.query("select count(*)::int n from families");
  if (fam[0].n === 0) {
    const names = ["Harrowgate Family", "Lindqvist Holdings", "Okonkwo-Reyes Trust", "Marlowe Partners", "Castellan Family", "Whitcombe Estate", "Nakamura-Bell Family", "Ashdown Trust", "Verhoeven Family", "Pemberton Group", "Salazar-Quinn Family", "Thackeray Trust", "Abernathy Family", "Fontaine Holdings"];
    const shares = [12, 10, 10, 9, 9, 8, 8, 7, 6, 6, 5, 4, 3, 3];
    for (let i = 0; i < names.length; i++) await sql.query("insert into families(name,share_pct,contact) values($1,$2,$3)", [names[i], shares[i], `Contact ${i + 1} (placeholder)`]);
  }
  for (const [n, a, b] of [["SEC EDGAR", 3, 2], ["Federal Reserve", 2, 2]] as const)
    await sql.query("insert into sources(name,alpha,beta) values($1,$2,$3) on conflict do nothing", [n, a, b]);
  console.log("seed ok");
}
main().catch((e) => { console.error("migrate failed:", String(e.message).replace(/postgres(ql)?:\/\/\S+/g, "[db]")); process.exit(1); });
