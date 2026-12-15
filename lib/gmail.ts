import { google } from "googleapis";
import { q, q1 } from "./db";
import { env, redact } from "./env";

export interface Mailer {
  send(m: { to: string; cc?: string; subject: string; html?: string; text: string; threadId?: string; inReplyTo?: string }): Promise<string>;
  listIds(query: string): Promise<string[]>;
  get(id: string): Promise<{ id: string; threadId: string; from: string; subject: string; messageId: string; body: string; date: Date }>;
  label(id: string, labelName: string): Promise<void>;
}
const b64u = (s: string) => Buffer.from(s).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const enc = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString("base64")}?=`);
const decodePart = (d?: string) => (d ? Buffer.from(d.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8") : "");
function bodyOf(p: any): string {
  if (!p) return "";
  if (p.mimeType === "text/plain" && p.body?.data) return decodePart(p.body.data);
  for (const x of p.parts ?? []) { const t = bodyOf(x); if (t) return t; }
  if (p.mimeType === "text/html" && p.body?.data) return decodePart(p.body.data).replace(/<[^>]+>/g, " ");
  return "";
}
export class GmailMailer implements Mailer {
  private g = (() => {
    const auth = new google.auth.OAuth2(env("GOOGLE_CLIENT_ID"), env("GOOGLE_CLIENT_SECRET"));
    auth.setCredentials({ refresh_token: env("GOOGLE_REFRESH_TOKEN") });
    return google.gmail({ version: "v1", auth });
  })();
  private labelIds = new Map<string, string>();
  async send(m: { to: string; cc?: string; subject: string; html?: string; text: string; threadId?: string; inReplyTo?: string }) {
    const from = env("GMAIL_ADDRESS"), bnd = "ac_" + Math.random().toString(36).slice(2);
    const head = [`From: Anchorline Pilot <${from}>`, `To: ${m.to}`, m.cc ? `Cc: ${m.cc}` : "", `Subject: ${enc(m.subject)}`, "MIME-Version: 1.0",
      m.inReplyTo ? `In-Reply-To: ${m.inReplyTo}\r\nReferences: ${m.inReplyTo}` : ""].filter(Boolean).join("\r\n");
    const body = m.html
      ? `Content-Type: multipart/alternative; boundary="${bnd}"\r\n\r\n--${bnd}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${m.text}\r\n--${bnd}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n${m.html}\r\n--${bnd}--`
      : `Content-Type: text/plain; charset=UTF-8\r\n\r\n${m.text}`;
    const r = await this.g.users.messages.send({ userId: "me", requestBody: { raw: b64u(head + "\r\n" + body), threadId: m.threadId } });
    return r.data.id!;
  }
  async listIds(query: string) {
    const r = await this.g.users.messages.list({ userId: "me", q: query, maxResults: 25 });
    return (r.data.messages ?? []).map((x) => x.id!);
  }
  async get(id: string) {
    const r = await this.g.users.messages.get({ userId: "me", id, format: "full" });
    const h = (n: string) => r.data.payload?.headers?.find((x) => x.name?.toLowerCase() === n)?.value ?? "";
    return { id, threadId: r.data.threadId!, from: h("from"), subject: h("subject"), messageId: h("message-id"), body: bodyOf(r.data.payload).slice(0, 8000), date: new Date(Number(r.data.internalDate)) };
  }
  /** Only labels WE create (AC-Done). Never touches pre-existing labels. */
  private async ensure(name: string) {
    if (this.labelIds.has(name)) return this.labelIds.get(name)!;
    const l = await this.g.users.labels.list({ userId: "me" });
    let id = l.data.labels?.find((x) => x.name === name)?.id;
    if (!id) id = (await this.g.users.labels.create({ userId: "me", requestBody: { name, labelListVisibility: "labelShow", messageListVisibility: "show" } })).data.id!;
    this.labelIds.set(name, id);
    return id;
  }
  async label(id: string, name: string) {
    const lid = await this.ensure(name);
    await this.g.users.messages.modify({ userId: "me", id, requestBody: { addLabelIds: [lid] } });
  }
}

/** Queue then send; failures stay queued and retry next tick so a report is never lost. */
export async function enqueue(m: { dedupeKey?: string; kind: string; to: string; cc?: string; subject: string; html?: string; text: string; threadId?: string; inReplyTo?: string }) {
  const r = await q1<any>("insert into emails_out(dedupe_key,kind,to_addr,cc,subject,html,text,thread_id,in_reply_to) values($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict(dedupe_key) do nothing returning id",
    [m.dedupeKey ?? null, m.kind, m.to, m.cc ?? null, m.subject, m.html ?? null, m.text, m.threadId ?? null, m.inReplyTo ?? null]);
  return r?.id as number | undefined;
}
export async function flushOutbox(mailer: Mailer, limit = 5) {
  const rows = await q<any>("select * from emails_out where status='queued' and attempts < 20 order by id limit $1", [limit]);
  let sent = 0;
  for (const r of rows) {
    try {
      const id = await mailer.send({ to: r.to_addr, cc: r.cc ?? undefined, subject: r.subject, html: r.html ?? undefined, text: r.text, threadId: r.thread_id ?? undefined, inReplyTo: r.in_reply_to ?? undefined });
      await q("update emails_out set status='sent', gmail_id=$2, sent_at=now(), attempts=attempts+1 where id=$1", [r.id, id]);
      sent++;
    } catch (e: any) {
      await q("update emails_out set attempts=attempts+1, error=$2 where id=$1", [r.id, redact(String(e.message)).slice(0, 300)]);
    }
  }
  return sent;
}
