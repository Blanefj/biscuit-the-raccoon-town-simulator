/**
 * The puzzle he takes to bed with him, the hunch he wakes up with, and whether there was anything in it. A dream is
 * only any help with something that has rules to work out and that he has already had a few goes at. So far that is his
 * cheese. What the neighbours like and what goes on down the well were tried too, and dreaming about them told him nothing.
 * He does dream about the well, but only as anybody might (see murk.ts).
 */
import { bestOf, indexes, recipeOf, recipes, recipeText, SIZES } from './dairy';
import { dream, winner, WORLDS, type Go } from './dream';
import type { Mark } from './growth';
import { Rng } from './rng';
import type { SimState } from './state';

export interface Hunch { x: number[]; /** How many of the worlds he dreamed it did best in. */ won: number; of: number; at: number; /** Null until he has tried it. */ right: boolean | null; got: string }
export interface Nights {
  tonight: { ways: number[][]; won: number[]; n: number; rng: number } | null;
  /** What he means to try. */
  hunch: Hunch | null;
  past: Hunch[];
  day: number;
}
export const newNights = (): Nights => ({ tonight: null, hunch: null, past: [], day: -1 });

const EACH_SECOND = 5;
/** Too short a night to have settled anything. */
const ENOUGH = 200;
/** How many hunches in a row can come to nothing before he is happy with what he has. */
const PATIENCE = 10;
/** He has something good, and nothing he has dreamed since has beaten it. */
export function satisfied(s: SimState): boolean {
  const best = bestOf(s.growth.dairy);
  if (!best || best.q <= 0) return false;
  // Counted from the first time he made it, not the latest.
  const since = s.growth.dairy.tries.find((t) => t.q === best.q)!.hours;
  return s.growth.nights.past.filter((h) => h.at > since && !h.right).length >= PATIENCE;
}
function puzzle(s: SimState): { seen: Go[]; ways: number[][] } | null {
  const d = s.growth.dairy;
  const seen = d.tries.map((t) => ({ x: indexes(t.r), y: t.q }));
  // With next to nothing to go on, or when it has always come out the same, there is nothing to dream about.
  if (seen.length < 6 || seen.every((g) => g.y === seen[0]!.y) || satisfied(s)) return null;
  const done = [...seen.map((g) => g.x), ...(d.batch ? [indexes(d.batch.r)] : [])];
  const ways = recipes().filter((w) => !done.some((x) => x.every((v, i) => v === w[i])));
  return ways.length ? { seen, ways } : null;
}
/** Once a second. Only his own real night's sleep counts, and he does one puzzle a night. */
export function nightly(s: SimState, mark: Mark): string | null {
  const n = s.growth.nights;
  if (s.me) return null;
  const hour = s.hours % 24;
  if (s.doing?.id === 'sleep' && s.body.pose === 'sleep') {
    if (!n.tonight) {
      const day = Math.floor((s.hours + 6) / 24);
      if (day === n.day || n.hunch || (hour > 9 && hour < 18)) return null;
      n.day = day;
      const p = puzzle(s);
      // The dice don't start from the town's own number, which is only right just after he has been saved.
      if (p) n.tonight = { ways: p.ways, won: p.ways.map(() => 0), n: 0, rng: Math.imul(Math.floor(s.hours * 1200), 0x5bd1e995) ^ Math.floor(s.body.travelled) };
      return null;
    }
    const t = n.tonight;
    const p = t.n < WORLDS ? puzzle(s) : null;
    if (!p) return null;
    const r = new Rng(t.rng);
    dream({ sizes: SIZES, seen: p.seen }, t.ways, r, EACH_SECOND, t.won);
    t.rng = r.state;
    t.n += EACH_SECOND;
    return null;
  }
  // Up for a moment in the middle of the night isn't up.
  if (!n.tonight || hour < 4 || hour > 18) return null;
  const t = n.tonight;
  n.tonight = null;
  const w = winner(t.won);
  if (t.n < ENOUGH || w === null) return null;
  n.hunch = { x: t.ways[w]!, won: t.won[w]!, of: t.n, at: s.hours, right: null, got: '' };
  mark('aimed', `I dreamed about cheese all night, a different way every time. I’ve woken up with a hunch. It goes: ${hunchText(n.hunch)}.`, `He woke up from a dream with a hunch about cheese: ${hunchText(n.hunch)}.`, 0.15);
  return 'I dreamed about cheese. All night. I’ve got a hunch.';
}
export const hunchText = (h: Pick<Hunch, 'x'>): string => recipeText(recipeOf(h.x));
/** What he sees behind his eyes: bits of whatever is doing best so far. */
export function visions(s: SimState): string[] {
  const t = s.growth.nights.tonight;
  const w = t && t.n > 50 ? winner(t.won) : null;
  return t && w !== null ? hunchText({ x: t.ways[w]! }).split(', ').map((b) => `…${b}…`) : [];
}
/** He has tasted what he dreamed of. */
export function cameOf(s: SimState, right: boolean, got: string): void {
  const n = s.growth.nights;
  if (!n.hunch) return;
  n.past = [...n.past, { ...n.hunch, at: s.hours, right, got }].slice(-20);
  n.hunch = null;
}
