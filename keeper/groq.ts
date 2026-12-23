import type { Question } from './brain';
import { HttpError } from './gemini';
import type { Ledger } from './ledger';

export const GROQ_MODEL = 'openai/gpt-oss-120b';
/** Counted at the paid price, as with Gemini, though the free plan costs nothing. */
const PRICE = { in: 0.33e-6, out: 0.71e-6 };
/** The free plan allows 8,000 tokens a minute, and the room asked for an answer counts as used. */
const A_MINUTE = 7800;

export interface GroqReply { choices?: { finish_reason?: string; message?: { content?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } }
export type GroqSend = (body: Record<string, unknown>) => Promise<GroqReply>;

export const connectGroq = (key: string): GroqSend => async (body) => {
  for (let tries = 0; ; tries++) {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(40_000),
    });
    if (r.ok) return (await r.json()) as GroqReply;
    const wait = Number(r.headers.get('retry-after') ?? NaN);
    await r.body?.cancel();
    // Too soon after the last one? Wait as long as it asks, once. A day's worth gone means a much longer wait, so leave it.
    if (r.status !== 429 || tries > 0 || !(wait >= 0 && wait <= 60)) throw new HttpError(r.status);
    await new Promise((done) => { setTimeout(done, (wait + 1) * 1000); });
  }
};

/** It holds to a schema only if every object says that nothing else may be in it. */
const strict = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(strict);
  if (typeof v !== 'object' || v === null) return v;
  const o = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strict(x)]));
  return o.type === 'object' ? { ...o, additionalProperties: false } : o;
};

/** No tools are ever offered, so all it can do is answer. */
export const groq = (send: GroqSend, ledger: Ledger) => async (q: Question): Promise<unknown> => {
  const reading = Buffer.byteLength(q.system) + Buffer.byteLength(q.user) + Buffer.byteLength(JSON.stringify(q.schema)) + 600;
  // Its thinking comes out of the same allowance as its answer.
  const most = Math.min(q.maxTokens * 2, A_MINUTE - Math.ceil(reading / 3));
  if (most < 1000) return null;
  const ticket = ledger.reserve(q.kind, reading * PRICE.in + most * PRICE.out, q.share);
  if (!ticket) return null;
  let r: GroqReply;
  try {
    r = await send({
      model: GROQ_MODEL, messages: [{ role: 'system', content: q.system }, { role: 'user', content: q.user }],
      response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: strict(q.schema) } },
      max_completion_tokens: most, reasoning_effort: 'low', include_reasoning: false,
    });
  } catch (e) {
    // Turned away before any work was done, or Groq's own fault, which it doesn't charge for. Anything else may have cost something.
    if (e instanceof HttpError && (e.status >= 500 || [401, 403, 404, 413, 429].includes(e.status))) ledger.cancel(ticket);
    throw e;
  }
  const u = r.usage;
  if (u && Number.isFinite(u.prompt_tokens) && Number.isFinite(u.completion_tokens)) ledger.settle(ticket, u.prompt_tokens! * PRICE.in + u.completion_tokens! * PRICE.out);
  const c = r.choices?.[0];
  if (c?.finish_reason !== 'stop' || typeof c.message?.content !== 'string') return null;
  try { return JSON.parse(c.message.content) as unknown; } catch { return null; }
};
