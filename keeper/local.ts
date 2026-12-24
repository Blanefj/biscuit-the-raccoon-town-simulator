import type { Question } from './brain';
import { lastJson } from './claude';
import type { Ask } from './gemini';
import { SELF_NOTE } from './self-note';
import { ruleText } from '../src/sim/rules';
import type { SimState } from '../src/sim/state';
import { musingNow, type Choice } from '../src/sim/will';

/**
 * His own small mind: a free, open model running on the same machine as the keeper, so it costs nothing and is never
 * busy. It is started by the workflow before any key is about, hears only what is written here, and can only answer.
 */
export type LocalSend = (body: Record<string, unknown>) => Promise<{ choices?: { finish_reason?: string; message?: { content?: string | null } }[] }>;
/** Nothing but this machine will do. */
export function localUrl(raw: string | undefined): string | null {
  const port = /^http:\/\/127\.0\.0\.1:(\d{2,5})$/.exec(raw?.trim() ?? '')?.[1];
  return port ? `http://127.0.0.1:${port}/v1/chat/completions` : null;
}
export const connectLocal = (url: string, ms = 90_000): LocalSend => async (body) => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`the small mind said ${r.status}`);
  return (await r.json()) as Awaited<ReturnType<LocalSend>>;
};
export const askLocal = (send: LocalSend): Ask => async (q: Pick<Question, 'system' | 'user' | 'schema' | 'maxTokens'>) => {
  const r = await send({
    messages: [{ role: 'system', content: q.system }, { role: 'user', content: q.user }], max_tokens: q.maxTokens, temperature: 0.7, top_p: 0.8,
    chat_template_kwargs: { enable_thinking: false }, response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema: q.schema } },
  });
  const c = r.choices?.[0];
  return c?.message?.content && c.finish_reason !== 'length' ? lastJson({ content: [{ type: 'text', text: c.message.content }] } as never) : null;
};
