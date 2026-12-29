import { KIND_NAMES, alive, thingOf } from '../src/sim/things';
import { count, labelWords, of, type Fate, type Museum } from '../src/sim/museum';
import type { SimState } from '../src/sim/state';
import { villager } from '../src/sim/villagers';
import { alike } from '../src/sim/will';
import { mindOf, type askLocal } from './local';

export interface Labelled { fate: Fate; words: string }
/** Something different to look at each time, or every label comes out the same. */
const NOTICES: readonly string[] = ['what it looks like from very close', 'what it was probably doing when he found it', 'what it reminds him of', 'what he would ask it', 'the thing about it that nobody else would mention', 'what he got wrong about it at first', 'what somebody should know before they look at it'];

/** He is sitting in the back room with something he has found, and decides what becomes of it, and what to write. */
export async function writeLabel(ask: ReturnType<typeof askLocal>, s: SimState, now: NonNullable<Museum['now']>): Promise<Labelled | null> {
  const t = thingOf(now.thing);
  const { pieces, find } = s.growth.museum;
  const mine = pieces.slice(-4).map((p) => p.words);
  const what = alive(t) ? `his drawing of ${t.name}. He let the real one go` : t.name;
  const meaning = (f: Fate): string => (f === 'museum' ? 'museum (on the shelf, for everybody to see)' : f === 'home' ? 'home (he keeps it for himself)' : `${f} (he gives it to ${villager(f).name}, because it’s right for them)`);
  const turn = now.id % now.could.length;
  const could = [...now.could.slice(turn), ...now.could.slice(0, turn)];
  const question = {
    system: mindOf(s), maxTokens: 160,
    user: `<data>${JSON.stringify({ what_he_has: what, length: find?.cm ? `${find.cm} centimetres` : undefined, rare: t.luck < 0.01 || undefined, in_the_museum: `${count(s, t.kind)} of ${of(t.kind)} ${KIND_NAMES[t.kind].toLowerCase()}`, his_last_labels: mine.length ? mine : undefined }).replaceAll('<', '\\u003c')}</data>
Biscuit looks after the little museum at the back of the library. He is sitting there with "what_he_has" and a pencil. There is a gap for it on the shelf.
fate: what he wants to do with it: ${could.map(meaning).join('; ')}. The museum is what the room is for, but it is his to decide.
label: what he writes to go with it: ${NOTICES[now.id % NOTICES.length]!}. One or two short plain sentences in his own voice, under 110 characters in all. It must be plain which thing it is about, and true of a real one. Not like his last labels. The thing is “it”.`,
    schema: { type: 'object', properties: { fate: { type: 'string', enum: could }, label: { type: 'string', maxLength: 130 } }, required: ['fate', 'label'], additionalProperties: false },
  };
  for (let go = 0; go < 2; go++) {
    const r = (await ask(question)) as Record<string, unknown> | null;
    const words = typeof r?.label === 'string' ? r.label.replace(/\s+/g, ' ').trim().replace(/^[“"]|[”"]$/g, '').replace(/'/g, '’').replace(/([^.!?…])$/, '$1.') : '';
    const fate = now.could.find((x) => x === r?.fate);
    if (!fate || !labelWords(words) || /\bBiscuit\b/.test(words) || pieces.some((p) => alike(p.words, words))) continue;
    return { fate, words };
  }
  return null;
}
