import { createHash } from 'node:crypto';
import { meetFriend, writeBack } from '../keeper/friend';
import { writeLabel } from '../keeper/labels';
import { askLocal, dreamOf, dwellOn, guess, mull, newsFor, page, talkWith, wish, type LocalSend } from '../keeper/local';
import { readPage } from '../keeper/reading';
import type { Kind, Moment } from './moments';

/** One question that went to his mind, and what came back before anything was checked. */
export interface Call { told: string; said: Record<string, unknown> | null; cut: boolean; ms: number; tokens: number; perSecond: number }
export interface Pick { place: number; of: number; usual: boolean; strongest: boolean }
export interface Answer { id: string; go: number; kind: Kind; words: string[]; landed: boolean; pick?: Pick; calls: Call[]; ms: number }

interface Reply { choices?: { finish_reason?: string; message?: { content?: string | null } }[]; usage?: { completion_tokens?: number }; timings?: { predicted_per_second?: number } }
const seedOf = (x: string): number => createHash('sha256').update(x).digest().readUInt32BE(0) >>> 1;

/** The same way of asking as the keeper has, with somebody listening. The seed goes with the moment, so a run can be done again. */
export function listening(send: LocalSend, id: string, calls: Call[], clock: () => number = Date.now): LocalSend {
  return async (body) => {
    const from = clock();
    const r = (await send({ ...body, seed: seedOf(`${id}#${calls.length}`) })) as Reply;
    const c = r.choices?.[0];
    let said: Call['said'] = null;
    try { said = JSON.parse(c?.message?.content ?? '') as Record<string, unknown>; } catch { /* It didn’t come out whole. */ }
    calls.push({ told: (body.messages as { content: string }[]).map((m) => m.content).join('\n'), said, cut: c?.finish_reason === 'length', ms: clock() - from, tokens: r.usage?.completion_tokens ?? 0, perSecond: r.timings?.predicted_per_second ?? 0 });
    return r;
  };
}

type Ask = ReturnType<typeof askLocal>;
/** Nothing where there should have been words. */
const some = (...x: (string | null | undefined)[]): string[] => x.filter((t): t is string => !!t);
async function words(ask: Ask, m: Moment): Promise<{ words: string[]; landed: boolean; pick?: Pick } | null> {
  const s = structuredClone(m.state);
  switch (m.kind) {
    case 'choice': {
      const r = await mull(ask, s, m.about);
      if (!r) return null;
      const { could, id, usual } = m.about;
      const at = could.findIndex((o) => o.key === r.key);
      const most = Math.max(...could.map((o) => o.pull));
      // The list was turned round before he saw it.
      return { words: some(r.thought, r.musing), landed: !!r.thought, pick: { place: (at - (id % could.length) + could.length) % could.length, of: could.length, usual: at === usual, strongest: could[at]!.pull === most } };
    }
    case 'talk': { const r = await talkWith(ask, s, m.about); return r && { words: [...r.lines, r.kept], landed: true }; }
    case 'page': { const r = await page(ask, s, m.about); return r && { words: r, landed: true }; }
    case 'dream': { const r = await dreamOf(ask, s, m.about); return r ? { words: [r], landed: true } : null; }
    case 'story': { const r = await dwellOn(ask, s, m.about); return r && { words: [r.words], landed: true }; }
    case 'news': { const r = await newsFor(ask, s); return r && { words: r, landed: r.length === 3 }; }
    case 'passage': { const r = await readPage(ask, s, m.about); return r && { words: some(r.made, r.whole, r.belief), landed: true }; }
    case 'label': { const r = await writeLabel(ask, s, m.about); return r && { words: [r.words], landed: true }; }
    case 'friend': { const r = await meetFriend(ask, s, m.about); return r && { words: some(r.made, r.picture, r.ask), landed: !!r.picture && !!r.ask }; }
    case 'note': { const r = await writeBack(ask, s, m.about); return r ? { words: [r], landed: true } : null; }
    case 'guess': { const r = await guess(ask, s, m.about); return r && { words: some(r.why), landed: !!r.why }; }
    case 'wish': { const r = await wish(ask, s, m.about); return r ? { words: [r], landed: true } : null; }
  }
}
export async function answer(send: LocalSend, m: Moment, go = 0, luck = '', clock: () => number = Date.now): Promise<Answer> {
  const calls: Call[] = [];
  const from = clock();
  // A new one each time, or he would remember having answered.
  const r = await words(askLocal(listening(send, `${m.id}#${go}${luck}`, calls, clock)), m);
  return { id: m.id, go, kind: m.kind, words: r?.words ?? [], landed: r?.landed ?? false, ...(r?.pick ? { pick: r.pick } : {}), calls, ms: clock() - from };
}
