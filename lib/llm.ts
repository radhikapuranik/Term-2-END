import { z } from "zod";
import { appEnv, env, redact } from "./env";
import { q, q1 } from "./db";
import { fetchJson } from "./retry";

/** Gemini list-price estimate constants (USD per 1M tokens). Estimates for the cost table — adjust if pricing differs. */
export const PRICING = { input_per_m: 0.10, output_per_m: 0.40, note: "list-price estimate for gemini flash-lite tier" };
export interface LLM { json(o: { purpose: string; system: string; prompt: string }): Promise<unknown>; }

export class LLMUnavailable extends Error {}

export class GeminiLLM implements LLM {
  async json({ purpose, system, prompt }: { purpose: string; system: string; prompt: string }): Promise<unknown> {
    const { geminiModel, llmDailyCap } = appEnv();
    const used = await q1<{ n: number }>("select count(*)::int n from llm_calls where at >= now() - interval '24 hours'");
    if ((used?.n ?? 0) >= llmDailyCap) throw new LLMUnavailable("daily LLM budget cap reached");
    let inTok = 0, outTok = 0;
    try {
      const j: any = await fetchJson(`https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": env("GEMINI_API_KEY"), "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json" },
        }),
      }, 30000);
      inTok = j.usageMetadata?.promptTokenCount ?? 0; outTok = j.usageMetadata?.candidatesTokenCount ?? 0;
      const text = j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
      await logCall(purpose, geminiModel, inTok, outTok, true);
      try { return JSON.parse(text.replace(/^```json\s*|```$/g, "").trim()); } catch { return undefined; } // invalid JSON -> schema fails -> one retry
    } catch (e: any) {
      await logCall(purpose, geminiModel, inTok, outTok, false, redact(String(e.message)));
      throw new LLMUnavailable(redact(String(e.message)));
    }
  }
}
async function logCall(purpose: string, model: string, i: number, o: number, ok: boolean, error?: string) {
  const cost = (i * PRICING.input_per_m + o * PRICING.output_per_m) / 1e6;
  await q("insert into llm_calls(purpose,model,in_tokens,out_tokens,cost_usd,ok,error) values($1,$2,$3,$4,$5,$6,$7)", [purpose, model, i, o, cost, ok, error ?? null]);
}
/** Run an LLM call, validate with zod, retry once on invalid JSON, else return null (caller skips). */
export async function jsonWithSchema<T>(llm: LLM, schema: z.ZodType<T>, o: { purpose: string; system: string; prompt: string }): Promise<T | null> {
  for (let i = 0; i < 2; i++) {
    let raw: unknown;
    try { raw = await llm.json(o); } catch (e) { if (e instanceof LLMUnavailable) throw e; continue; }
    const p = schema.safeParse(raw);
    if (p.success) return p.data;
  }
  return null;
}
