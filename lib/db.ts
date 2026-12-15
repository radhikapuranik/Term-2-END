import { neon } from "@neondatabase/serverless";
let _sql: ReturnType<typeof neon> | undefined;
function client() {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Missing env DATABASE_URL");
    _sql = neon(url);
  }
  return _sql;
}
/** Parameterised query -> rows. */
export async function q<T = any>(text: string, params: any[] = []): Promise<T[]> {
  return (await (client() as any).query(text, params)) as T[];
}
export async function q1<T = any>(text: string, params: any[] = []): Promise<T | undefined> {
  return (await q<T>(text, params))[0];
}
export async function kvGet<T = any>(key: string): Promise<T | undefined> {
  const r = await q1<{ value: T }>("select value from kv where key=$1", [key]);
  return r?.value;
}
export async function kvSet(key: string, value: any) {
  await q("insert into kv(key,value,updated_at) values($1,$2,now()) on conflict(key) do update set value=$2, updated_at=now()", [key, JSON.stringify(value)]);
}
