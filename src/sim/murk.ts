/**
 * What he dreams about the well. Unlike his cheese (see nights.ts) there is nothing here to work out, so a dream brings
 * no hunch. It is made only of things he really noticed there, muddled up with something from his own days, and it
 * never says what is down there, because he doesn't know. How it leaves him depends on how he already felt about it.
 */
import { plain } from './crafts';
import type { Mark } from './growth';
import { rifts } from './heart';
import type { SimState } from './state';
import type { SignKind } from './well';

export interface Murk { id: number; at: number; /** What he had noticed, that went into it. */ from: string[]; /** Something of his own that got mixed in. */ among: string; /** Whether he would sooner go back there or keep away. */ drawn: boolean; said: string }
export interface Murks { tonight: Omit<Murk, 'id' | 'at' | 'said'> & { kinds: SignKind[]; n: number } | null; past: Murk[]; count: number; day: number; /** When he last fell asleep to one. */ last: number }
export const newMurks = (): Murks => ({ tonight: null, past: [], count: 0, day: -1, last: -999 });

/** Things he noticed longer ago than this have stopped coming back to him at night. */
const FADED = 24 * 7;
/** At most every other night, and only when there has been something new since the last one. */
const BETWEEN = 40;
/** Seconds asleep before there is anything to remember in the morning. */
const ENOUGH = 40;
const BITS: Record<SignKind, string> = { light: '…a light, down there…', marks: '…wet marks…', sound: '…something moving…', risen: '…it came back up…' };
const SEEN: Record<SignKind, string> = { light: 'a light at the bottom', marks: 'wet marks all over the stones', sound: 'something moving about in the water', risen: 'my lost things coming back up' };

/** The latest of each kind of thing he noticed, newest first. */
function noticed(s: SimState): { kind: SignKind; text: string }[] {
  const facts = (s.below?.facts ?? []).filter((f) => s.hours - f.hours < FADED).reverse();
  return facts.filter((f, i) => facts.findIndex((x) => x.kind === f.kind) === i).slice(0, 3);
}
/** Whatever else is on his mind, so that no two dreams are quite the same. */
function amongst(s: SimState): string {
  const g = s.growth;
  // Whatever has been hurting gets in first.
  const sore = rifts(s)[0];
  if (sore) return `falling out with ${sore.name}`;
  const all = [...g.interests.slice(0, 3).map((i) => i.name), ...g.pastimes.slice(-2).map((p) => p.name), ...g.doings.bag.slice(-2).map((k) => `my ${k}`), 'my supper'];
  return all[g.murks.count % all.length]!;
}
/** Once a second. Only his own real night's sleep counts. */
export function murky(s: SimState, mark: Mark): string | null {
  const m = s.growth.murks;
  const b = s.below;
  if (s.me || !b) return null;
  const hour = s.hours % 24;
  if (s.doing?.id === 'sleep' && s.body.pose === 'sleep') {
    if (m.tonight) { m.tonight.n++; return null; }
    const day = Math.floor((s.hours + 6) / 24);
    // One dream a night, and a puzzle comes first.
    if (day === m.day || (hour > 9 && hour < 18) || s.growth.nights.tonight) return null;
    m.day = day;
    if (s.hours - m.last < BETWEEN || !b.facts.some((f) => f.hours > m.last)) return null;
    const seen = noticed(s);
    if (!seen.length) return null;
    m.last = s.hours;
    m.tonight = { from: seen.map((f) => f.text), kinds: seen.map((f) => f.kind), among: amongst(s), drawn: b.drawn >= b.wary, n: 0 };
    return null;
  }
  // Up for a moment in the middle of the night isn't up.
  if (!m.tonight || hour < 4 || hour > 18) return null;
  const { kinds, n, ...t } = m.tonight;
  m.tonight = null;
  if (n < ENOUGH) return null;
  const said = `I dreamed about the well. There was ${kinds.slice(0, 2).map((k) => SEEN[k]).join(', and ')}, and ${t.among} got mixed up in it.`;
  m.past = [...m.past, { ...t, id: ++m.count, at: s.hours, said }].slice(-12);
  // A dream only nudges the way he was already going.
  if (t.drawn) { b.drawn = Math.min(1, b.drawn + 0.12); s.needs.curiosity = Math.max(0, s.needs.curiosity - 0.08); } else { b.wary = Math.min(1, b.wary + 0.1); s.needs.comfort = Math.max(0, s.needs.comfort - 0.05); }
  mark('aimed', said, dreamt(said), t.drawn ? 0.2 : -0.15);
  return said;
}
const dreamt = (said: string): string => `He had a dream: “${said}”`;
/** What he sees behind his eyes. */
export const glimpses = (s: SimState): string[] => (s.growth.murks.tonight?.kinds ?? []).map((k) => BITS[k]);
/** The dream he woke from, for the rest of that day. */
export const lastNight = (s: SimState): Murk | null => { const d = s.growth.murks.past.at(-1); return d && s.hours - d.at < 16 ? d : null; };

export const STUTTER = /^I dreamed (that )?(?=I dreamed )/;
/** Better words for it, and nothing more. */
export function rewordDream(s: SimState, id: number, raw: unknown): boolean {
  const d = s.growth.murks.past.at(-1);
  const said = plain(raw, 200);
  if (!d || d.id !== id || !said || said !== raw || said === d.said || !/^I dreamed .{15,}[.!?]$/.test(said) || /[@/]/.test(said) || STUTTER.test(said)) return false;
  const e = s.today.find((x) => x.what === d.said);
  const m = s.memories.find((x) => x.text === dreamt(d.said));
  if (e) { e.what = said; e.note = dreamt(said); }
  if (m) m.text = dreamt(said);
  if (s.thought.text === d.said) s.thought = { text: said, n: s.thought.n + 1 };
  d.said = said;
  return true;
}
