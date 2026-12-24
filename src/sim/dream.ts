/**
 * What he does with a puzzle at night. He doesn't know how anything works, only what he has tried and what came of it.
 * Asleep, he makes up a thousand worlds, each with its own rules, and every one of them agrees with what he has seen.
 * In each he tries whatever would do best there. What wins in the most worlds is the hunch he wakes up with.
 * Nothing here knows the real rules, so he can only dream from his own experience, and he can be wrong.
 */
type Dice = { next(): number };
export interface Go { x: readonly number[]; y: number }
/** The things he could vary, by how many ways each can go, and what he has seen so far. */
export interface Puzzle { sizes: readonly number[]; seen: readonly Go[] }
export const WORLDS = 1000;

/** One world: a chain of made-up distinctions, down to cases that he has either seen or has to imagine. */
type World = { f: number; is: number; yes: World; no: World } | { y: number };
/** How many distinctions come to mind at once, how often he imagines something quite new, and how often he takes sameness at its word. */
const TUNE = { tries: 6, jump: 0.2, leaf: 0.5 };
const spread = (gs: readonly Go[]): number => { let a = 0; let b = 0; for (const g of gs) { a += g.y; b += g.y * g.y; } return gs.length ? b - (a * a) / gs.length : 0; };
function world(p: Puzzle, seen: readonly Go[], r: Dice, lo: number, hi: number, depth: number): World {
  const like = (): number => seen[Math.floor(r.next() * seen.length)]!.y;
  const settled = seen.every((g) => g.y === seen[0]!.y);
  // Where everything has come out the same, there may still be a difference he hasn't met.
  if (depth <= 0 || (settled && r.next() < TUNE.leaf)) return { y: like() };
  let cut: { f: number; is: number; yes: Go[]; no: Go[]; left: number } | null = null;
  // Of the few distinctions that come to mind, the one that explains the most.
  for (let i = settled ? 1 : TUNE.tries; i > 0; i--) {
    const f = Math.floor(r.next() * p.sizes.length);
    const is = Math.floor(r.next() * p.sizes[f]!);
    const yes = seen.filter((g) => g.x[f] === is);
    const no = seen.filter((g) => g.x[f] !== is);
    const left = spread(yes) + spread(no);
    if (!cut || left < cut.left) cut = { f, is, yes, no, left };
  }
  const side = (gs: Go[]): World => (gs.length ? world(p, gs, r, lo, hi, depth - 1) : { y: r.next() < TUNE.jump ? lo + r.next() * (hi - lo) : like() });
  return { f: cut!.f, is: cut!.is, yes: side(cut!.yes), no: side(cut!.no) };
}
function inside(w: World, x: readonly number[]): number {
  let at = w;
  while ('f' in at) at = x[at.f] === at.is ? at.yes : at.no;
  return at.y;
}
/** So many more worlds: adds to how many each way has won in. `ways` are the things he could do next. */
export function dream(p: Puzzle, ways: readonly (readonly number[])[], r: Dice, worlds: number, won: number[]): void {
  const ys = p.seen.map((g) => g.y);
  const lo = Math.min(...ys);
  const best = Math.max(...ys);
  // There might be something a little better than anything he has had.
  const hi = best + Math.max(0.5, (best - lo) * 0.3);
  for (let i = 0; i < worlds; i++) {
    const w = world(p, p.seen, r, lo, hi, 12);
    let top = -Infinity;
    let many: number[] = [];
    ways.forEach((x, k) => { const y = inside(w, x); if (y > top) { top = y; many = [k]; } else if (y === top) many.push(k); });
    // A world in which it makes no difference what he does has nothing to tell him.
    if (many.length < ways.length) won[many[Math.floor(r.next() * many.length)]!]!++;
  }
}
/** Which way won in the most. Null if none did. */
export const winner = (won: readonly number[]): number | null => { const top = Math.max(0, ...won); return top > 0 ? won.indexOf(top) : null; };
