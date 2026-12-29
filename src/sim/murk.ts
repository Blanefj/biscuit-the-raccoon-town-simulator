/**
 * What he dreams about, when it isn't cheese. Some nights it is the voice that talks to him: whoever writes him letters.
 * A dream of that is made of something they really said, muddled up with something of his own. He has never seen them, and
 * the dream doesn't tell him who they are. The rest of the time it is the well.
 *
 * What he dreams about the well. Unlike his cheese (see nights.ts) there is nothing here to work out, so a dream brings
 * no hunch. It is made only of things he really noticed there, muddled up with something from his own days, and it
 * never says what is down there, because he doesn't know. How it leaves him depends on how he already felt about it.
 */
import { plain } from './crafts';
import type { Mark } from './growth';
import { rifts } from './heart';
import type { SimState } from './state';
import type { SignKind } from './well';

export interface Murk { id: number; at: number; /** Who it was about, if it wasn't the well. */ of?: 'voice'; /** What he had noticed or been told, that went into it. */ from: string[]; /** Something of his own that got mixed in. */ among: string; /** Whether he would sooner go back there or keep away. */ drawn: boolean; said: string }
export interface Murks { tonight: Omit<Murk, 'id' | 'at' | 'said'> & { kinds: SignKind[]; n: number } | null; past: Murk[]; count: number; day: number; /** When he last fell asleep to one. */ last: number; /** What the voice has said to him, newest last, and when he last dreamed of it. */ voices?: Heard[]; heard?: number }
export interface Heard { said: string; feeling: number; at: number }
export const newMurks = (): Murks => ({ tonight: null, past: [], count: 0, day: -1, last: -999 });

/** Things he noticed longer ago than this have stopped coming back to him at night. */
const FADED = 24 * 7;
/** At most every other night, and only when there has been something new since the last one. */
const BETWEEN = 40;
/** Something the voice has just said comes into his next night or two. After that it comes back every so often. */
const RINGING = 48;
const AGAIN = 24 * 6;
/** How much of what it has said he holds on to. */
const HELD = 6;
/** Seconds asleep before there is anything to remember in the morning. */
const ENOUGH = 40;
const BITS: Record<SignKind, string> = { light: '…a light, down there…', marks: '…wet marks…', sound: '…something moving…', risen: '…it came back up…' };
const SEEN: Record<SignKind, string> = { light: 'a light at the bottom', marks: 'wet marks all over the stones', sound: 'something moving about in the water', risen: 'my lost things coming back up' };

/** The latest of each kind of thing he noticed, newest first. */
function noticed(s: SimState): { kind: SignKind; text: string }[] {
  const facts = (s.below?.facts ?? []).filter((f) => s.hours - f.hours < FADED).reverse();
  return facts.filter((f, i) => facts.findIndex((x) => x.kind === f.kind) === i).slice(0, 3);
}
/** The voice, or what they are called if he knows. */
const them = (s: SimState): string => s.growth.friend.name ?? 'the voice';
/** Whatever else is on his mind, so that no two dreams are quite the same. */
function amongst(s: SimState): string {
  const g = s.growth;
  // Whatever has been hurting gets in first.
  const sore = rifts(s)[0];
  if (sore) return `falling out with ${sore.name}`;
  const all = [...g.interests.slice(0, 3).map((i) => i.name), ...g.pastimes.slice(-2).map((p) => p.name), ...g.doings.bag.slice(-2).map((k) => `my ${k}`), 'my supper'];
  return all[g.murks.count % all.length]!;
}
/** Whatever he has been told stays with him long after he has stopped thinking about it. */
export function keepVoice(s: SimState, h: Heard): void { const m = s.growth.murks; m.voices = [...voices(s), h].slice(-HELD); }
/** A life from before he kept them still has the last one. */
const voices = (s: SimState): Heard[] => { const { murks: m, told: t } = s.growth; return m.voices ?? (t ? [{ said: t.said, feeling: t.feeling, at: t.at }] : []); };
/** What it said that is in his dream tonight, if it is that sort of night. */
function ringing(s: SimState): Heard | null {
  const all = voices(s);
  const last = all.at(-1);
  if (!last) return null;
  const since = s.growth.murks.heard ?? -999;
  if (last.at > since && s.hours - last.at < RINGING) return last;
  return s.hours - since >= AGAIN ? all[s.growth.murks.count % all.length]! : null;
}
/** Once a second. Only his own real night's sleep counts. */
export function murky(s: SimState, mark: Mark): string | null {
  const m = s.growth.murks;
  const b = s.below;
  if (s.me) return null;
  const hour = s.hours % 24;
  if (s.doing?.id === 'sleep' && s.body.pose === 'sleep') {
    if (m.tonight) { m.tonight.n++; return null; }
    const day = Math.floor((s.hours + 6) / 24);
    // One dream a night, and a puzzle comes first.
    if (day === m.day || (hour > 9 && hour < 18) || s.growth.nights.tonight) return null;
    m.day = day;
    const voice = ringing(s);
    if (voice) {
      m.heard = s.hours;
      m.tonight = { of: 'voice', from: [voice.said], kinds: [], among: amongst(s), drawn: voice.feeling >= 0, n: 0 };
      return null;
    }
    if (!b || s.hours - m.last < BETWEEN || !b.facts.some((f) => f.hours > m.last)) return null;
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
  if (t.of === 'voice') {
    const said = `I dreamed about ${s.growth.friend.name ?? 'the voice that talks to me'}. I couldn’t see who it was, and ${t.among} got mixed up in it.`;
    m.past = [...m.past, { ...t, id: ++m.count, at: s.hours, said }].slice(-12);
    // It is company, of a sort. Unless the last thing it said was unkind.
    if (t.drawn) { s.needs.social = Math.min(1, s.needs.social + 0.08); s.needs.comfort = Math.min(1, s.needs.comfort + 0.06); } else s.needs.comfort = Math.max(0, s.needs.comfort - 0.05);
    mark('aimed', said, dreamt(said), t.drawn ? 0.3 : -0.15);
    return said;
  }
  if (!b) return null;
  const said = `I dreamed about the well. There was ${kinds.slice(0, 2).map((k) => SEEN[k]).join(', and ')}, and ${t.among} got mixed up in it.`;
  m.past = [...m.past, { ...t, id: ++m.count, at: s.hours, said }].slice(-12);
  // A dream only nudges the way he was already going.
  if (t.drawn) { b.drawn = Math.min(1, b.drawn + 0.12); s.needs.curiosity = Math.max(0, s.needs.curiosity - 0.08); } else { b.wary = Math.min(1, b.wary + 0.1); s.needs.comfort = Math.max(0, s.needs.comfort - 0.05); }
  mark('aimed', said, dreamt(said), t.drawn ? 0.2 : -0.15);
  return said;
}
const dreamt = (said: string): string => `He had a dream: “${said}”`;
/** What he sees behind his eyes. */
export const glimpses = (s: SimState): string[] => (s.growth.murks.tonight?.of === 'voice' ? ['…who’s there?…', '…they read it…'] : (s.growth.murks.tonight?.kinds ?? []).map((k) => BITS[k]));
/** The dream he woke from, for the rest of that day. */
export const lastNight = (s: SimState): Murk | null => { const d = s.growth.murks.past.at(-1); return d && s.hours - d.at < 16 ? d : null; };

/** Going round and round. */
const LOOPS = /\bI dreamed\b.*\bI dreamed\b/;
/** Whoever it is, he doesn't know them. They are only ever “they”. */
const ABOUT_THEM = /\b(voice|reader|somebody|someone|they|them|friend)\b/i;
const TOO_SURE = /\b(he|she|him|her|his|hers|himself|herself)\b/i;
export const STUTTER = /^I dreamed (that )?(?=I dreamed )/;
/** Better words for it, and nothing more. */
export function rewordDream(s: SimState, id: number, raw: unknown): boolean {
  const d = s.growth.murks.past.at(-1);
  const said = plain(raw, 200);
  if (!d || d.id !== id || !said || said !== raw || said === d.said || !/^I dreamed .{15,}[.!?]$/.test(said) || /[@/]/.test(said) || STUTTER.test(said) || LOOPS.test(said)) return false;
  if (d.of === 'voice' && (!(ABOUT_THEM.test(said) || said.includes(them(s))) || TOO_SURE.test(said))) return false;
  const e = s.today.find((x) => x.what === d.said);
  const m = s.memories.find((x) => x.text === dreamt(d.said));
  if (e) { e.what = said; e.note = dreamt(said); }
  if (m) m.text = dreamt(said);
  if (s.thought.text === d.said) s.thought = { text: said, n: s.thought.n + 1 };
  d.said = said;
  return true;
}
