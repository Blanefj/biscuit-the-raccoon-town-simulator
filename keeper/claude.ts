import Anthropic from '@anthropic-ai/sdk';
import type { Kind, Ledger } from './ledger';

/** Dollars per token, from the published price list. `long` applies to prompts over 100,000 tokens. */
interface Model { id: string; in: number; out: number; long?: { in: number; out: number } }
export const THINKER: Model = { id: 'claude-opus-5-6', in: 4e-6, out: 20e-6 };
export const READER: Model = { id: 'claude-haiku-5-5', in: 0.1e-6, out: 0.5e-6, long: { in: 0.5e-6, out: 2.5e-6 } };
export const PER_SEARCH = 0.01;
/** Far more than one search has room to return. Counted at the dearer rate when setting money aside. */
const SEARCH_READING = 200_000;

export interface Ask { kind: Kind; share: number; system: string; user: string; maxTokens: number; schema?: Record<string, unknown>; search?: { domains: string[] } }
export type Reply = Pick<Anthropic.Message, 'content' | 'stop_reason' | 'usage'>;
/** The one place that reaches the network. Tests put a pretend one here. */
export type Send = (body: Anthropic.MessageCreateParamsNonStreaming) => Promise<Reply>;

export const connect = (apiKey: string): Send => {
  // No retries: each would be a second charge that nobody had set money aside for.
  const client = new Anthropic({ apiKey, maxRetries: 0, timeout: 100_000 });
  return (body) => client.messages.create(body);
};

export function worstCase(a: Ask): number {
  const m = a.search ? READER : THINKER;
  // A token is never shorter than a byte, so bytes are a safe ceiling; the extra covers what the API adds itself.
  const reading = Buffer.byteLength(a.system) + Buffer.byteLength(a.user) + Buffer.byteLength(JSON.stringify(a.schema ?? '')) + 2500;
  if (!a.search) return reading * m.in + a.maxTokens * m.out;
  const dear = m.long ?? m;
  return (reading + SEARCH_READING) * dear.in + a.maxTokens * dear.out + PER_SEARCH;
}
export function costOf(m: Model, u: Reply['usage'] | undefined): number | null {
  if (!u || !Number.isFinite(u.input_tokens) || !Number.isFinite(u.output_tokens)) return null;
  const read = u.input_tokens + (u.cache_creation_input_tokens ?? 0) * 2 + (u.cache_read_input_tokens ?? 0);
  const rate = m.long && read > 100_000 ? m.long : m;
  return read * rate.in + u.output_tokens * rate.out + (u.server_tool_use?.web_search_requests ?? 0) * PER_SEARCH;
}

/** Make one call if there is money for it. null means carry on without. */
export async function ask(send: Send, ledger: Ledger, a: Ask): Promise<Reply | null> {
  const model = a.search ? READER : THINKER;
  const ticket = ledger.reserve(a.kind, worstCase(a), a.share);
  if (!ticket) return null;
  try {
    const reply = await send({
      model: model.id, max_tokens: a.maxTokens, system: a.system, messages: [{ role: 'user', content: a.user }],
      output_config: { effort: 'low', ...(a.schema ? { format: { type: 'json_schema' as const, schema: a.schema } } : {}) },
      // The plain search tool, called directly. The newer ones have the model write code to sift the results.
      ...(a.search ? { tools: [{ type: 'web_search_20250305' as const, name: 'web_search' as const, max_uses: 1, allowed_callers: ['direct' as const], ...(a.search.domains.length ? { allowed_domains: a.search.domains } : {}) }] } : {}),
    });
    const cost = costOf(model, reply.usage);
    if (cost !== null) ledger.settle(ticket, cost);
    return reply.stop_reason === 'end_turn' ? reply : null;
  } catch (e) {
    // A refusal at the door costs nothing. Anything murkier, such as a timeout, stays charged in full.
    if (e instanceof Anthropic.APIError && typeof e.status === 'number' && e.status >= 400 && e.status < 500 && e.status !== 408) ledger.settle(ticket, 0);
    throw e;
  }
}
export function lastJson(r: Reply): unknown {
  const text = r.content.filter((b) => b.type === 'text').at(-1);
  if (!text || text.type !== 'text') return null;
  try { return JSON.parse(text.text); } catch { return null; }
}
