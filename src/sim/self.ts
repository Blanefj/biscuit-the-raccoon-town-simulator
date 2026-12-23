import { plain } from './crafts';
import type { Mark } from './growth';
import type { SimState } from './state';

/**
 * What he thinks he is, and what he thinks his world is. He holds at most one belief about each of these. They come
 * from what he is told, what he works out at night and what his own life shows him, and any of them can change.
 */
export const ABOUTS = ['me', 'mind', 'world', 'others', 'time'] as const;
export type About = (typeof ABOUTS)[number];
export interface Belief { about: About; text: string; /** From 0 to 1. */ sure: number; since: number; /** When it last came back to him. */ mused?: number }
export type Notice = Pick<Belief, 'about' | 'text'>;

/** How much weight each source carries against a belief he already has. */
export const WEIGHT = { told: 0.6, thought: 0.5, lived: 0.3 } as const;
const SETTLED = 0.85;

export function checkNotice(raw: unknown): Notice | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const text = plain(r.text, 130);
  return text && text.length > 8 && ABOUTS.includes(r.about as About) ? { about: r.about as About, text } : null;
}

/** Take a new idea about himself to heart, or at least let it shake the old one. */
export function believe(s: SimState, n: Notice, weight: number, mark: Mark): void {
  const g = s.growth;
  const old = g.self.find((b) => b.about === n.about);
  if (!old) {
    g.self.push({ ...n, sure: weight * 0.8, since: s.hours });
    mark('believes', n.text, `He worked something out: “${n.text}”`, 0.35);
  } else if (old.text === n.text) old.sure = Math.min(SETTLED, old.sure + 0.15);
  // The surer he is, the more it takes. Each knock still leaves him a little less sure.
  else if (weight <= old.sure) old.sure -= 0.2;
  else {
    Object.assign(old, { text: n.text, sure: weight * 0.8, since: s.hours });
    mark('rethinks', n.text, `He changed his mind: “${n.text}”`, 0.3);
  }
}

/** Every night: what he has believed for a while settles in, and now and then his own life teaches him something. */
export function sleepOnIt(s: SimState, mark: Mark): void {
  const g = s.growth;
  for (const b of g.self) b.sure = Math.min(SETTLED, b.sure + 0.01);
  if (Math.floor(s.hours / 24) % 5 !== 0) return;
  const lived: [boolean, About, string][] = [
    [g.creations.length >= 3, 'me', 'I’m somebody who makes things. The things are the proof.'],
    [Object.values(s.friends).some((f) => f >= 0.65), 'others', 'I think I’m partly made of the people who say hello to me.'],
    [g.pastimes.length >= 1, 'mind', 'Ideas turn up in my head before I ask for them. I don’t know who posts them.'],
    [s.diary.length >= 10, 'time', 'I’m the same one who was here yesterday. I’ve got it in writing.'],
    [(s.timesDone.explore ?? 0) >= 5, 'world', 'The woods have an edge, and nobody ever talks about it.'],
  ];
  const next = lived.find(([seen, about]) => seen && !g.self.some((b) => b.about === about));
  if (next) believe(s, { about: next[1], text: next[2] }, WEIGHT.lived, mark);
}

/** What he makes of big questions when there is nobody to help him think. */
export function wonder(said: string): Notice | null {
  const q = said.toLowerCase();
  if (/\b(simulat\w*|computers?|programs?|made of numbers|video ?games?)\b/.test(q)) return { about: 'world', text: 'Somebody says my town is worked out by a computer. The buns are still warm, so I’ll allow it.' };
  if (/\b(free will|choos\w*|choices?|decid\w*)\b/.test(q)) return { about: 'mind', text: 'Nobody picks what I do. I weigh it up and then my feet go. I think the weighing is me.' };
  if (/\b(conscious\w*|aware\w*|alive|exist\w*|are you real|what you are|who you are|what are you)\b/.test(q)) return { about: 'me', text: 'Something in here does the noticing. I think that’s me.' };
  if (/\b(memor(y|ies)|remember\w*|forgot|forget)\b/.test(q)) return { about: 'time', text: 'If I forgot everything, I think I’d still like buns. That part might be me.' };
  if (/\b(made you|made mossbell|creator|who made)\b/.test(q)) return { about: 'others', text: 'Somebody made Mossbell. I’d like to ask them why the bakery shuts at four.' };
  return null;
}

/** Things he does when he has something big to turn over. */
export const QUIET: readonly string[] = ['oak', 'watch', 'wish', 'sunset', 'stars', 'telescope', 'ponder'];
export const deepest = (s: SimState): Belief | null => s.growth.self.reduce<Belief | null>((a, b) => (!a || b.since > a.since ? b : a), null);
/** The one he hasn't thought about for longest, if it has been a good while. A thought that comes round every hour isn't a thought. */
export function muse(s: SimState): string | null {
  const b = s.growth.self.reduce<Belief | null>((a, x) => (!a || (x.mused ?? 0) < (a.mused ?? 0) ? x : a), null);
  if (!b || s.hours - Math.max(0, ...s.growth.self.map((x) => x.mused ?? 0)) < 9) return null;
  b.mused = s.hours;
  return b.text;
}
export const sureness = (b: Belief): string => (b.sure > 0.7 ? 'Sure of it' : b.sure > 0.4 ? 'Fairly sure' : b.sure > 0.2 ? 'Still wondering' : 'Having doubts');
