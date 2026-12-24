/**
 * What lives in the dark water under the well. Each creature is a short list of habits, “when this, do that”, taken
 * from fixed lists of things to notice and things to do, and nothing else. When one splits, the copy comes out with
 * small mistakes. Nobody writes what they become: whatever finds food leaves more of itself, and the rest goes still.
 *
 * They can feel him walking about overhead, see how much light comes down the well, and see each other shine. Nothing
 * tells them what any of it means.
 */
import { hypot } from './exact';
import { Rng } from './rng';

export const WHENS = ['always', 'food', 'hungry', 'full', 'shaking', 'quiet', 'day', 'dark', 'crowd', 'alone', 'stranger', 'shining', 'under', 'far', 'thing', 'old'] as const;
export const DOS = ['wander', 'up', 'away', 'eat', 'split', 'shine', 'rest', 'bite', 'shove', 'follow'] as const;
export type When = (typeof WHENS)[number];
export type Do = (typeof DOS)[number];
/** What it notices, how much of it there has to be from 0 to 15, and what it does then. The first that fits is what it does. */
export type Habit = [when: number, much: number, does: number];
export const habit = (w: When, much: number, d: Do): Habit => [WHENS.indexOf(w), much, DOS.indexOf(d)];
const SAYS: Record<When, (n: number) => string> = {
  always: () => 'always', food: () => 'by food', hungry: (n) => `hungry (${n})`, full: (n) => `full (${n})`, shaking: (n) => `it shakes (${n})`, quiet: (n) => `it has been quiet (${n})`, day: (n) => `it is light (${n})`, dark: (n) => `it is dark (${n})`,
  crowd: (n) => `crowded (${n})`, alone: (n) => `alone (${n})`, stranger: () => 'by a stranger', shining: (n) => `others shine (${n})`, under: (n) => `near the light (${n})`, far: (n) => `far from the light (${n})`, thing: () => 'by a thing', old: (n) => `old (${n})`,
};
export const reads = ([w, n, d]: Habit): string => `when ${SAYS[WHENS[w]!](n)}, ${DOS[d]!}`;

export const WIDE = 52;
export const HIGH = 34;
/** Right under the well, where the light comes down and anything dropped comes to rest. */
export const MOUTH = { x: 26, y: 17 };
const MOST = 150;
const LONGEST = 10;
const FULL = 320;
/** What lives by scraping the rock, and how long what falls from above lasts before it is nothing. */
const GREEN = 24;
const FALLEN = 60;

export interface Creature { x: number; y: number; /** 0 right, 1 down, 2 left, 3 up. */ h: number; e: number; age: number; lit: number; /** How many splits lie between it and the first. */ gen: number; kind: number; code: Habit[] }
export interface Crumb { x: number; y: number; n: number; left: number }
/** Something that can't be eaten, and which of his things it is. */
export interface Lump { x: number; y: number; what: string; id: number }
export interface Deep {
  /** Ticks lived, one a second of real time and so one a minute of his. */
  t: number; rng: number; born: number; next: number; all: Creature[]; crumbs: Crumb[]; lumps: Lump[];
  /** Crumbs still on their way down. */
  falling: number;
  /** How long since anything last shook. */
  quiet: number;
}
/** What reaches them from above: how hard he is making the ground shake from 0 to 15, and the light from 0 to 15. */
export interface Above { shake: number; light: number }

const DX = [1, 0, -1, 0] as const;
const DY = [0, 1, 0, -1] as const;
const OPEN: boolean[] = [];
/** A rough oval of water with two walls of rock in it. */
for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) OPEN.push(hypot((x - MOUTH.x + 0.5) / 26, (y - MOUTH.y + 0.5) / 17) < 0.97 && !((x === 14 || x === 38) && y > 11 && y < 23 && y !== 17));
export const water = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < WIDE && y < HIGH && OPEN[y * WIDE + x]!;
const deepness = (x: number, y: number): number => hypot(x - MOUTH.x, y - MOUTH.y);

/** The first one. It can do nothing but eat what it bumps into, split, and blunder about. */
export const FIRST: readonly Habit[] = [habit('full', 9, 'split'), habit('food', 0, 'eat'), habit('always', 0, 'wander')];

export const still = (seed: number): Deep => ({ t: 0, rng: seed, born: 0, next: 1, all: [], crumbs: [], lumps: [], falling: 0, quiet: 0 });

export function quicken(d: Deep, code: readonly Habit[] = FIRST, n = 8): void {
  const r = new Rng(d.rng);
  const kind = d.next++;
  for (let i = 0; i < n; i++) d.all.push({ x: MOUTH.x - 2 + (i % 4), y: MOUTH.y - 1 + Math.floor(i / 4), h: Math.floor(r.next() * 4), e: 150, age: Math.floor(r.next() * 200), lit: 0, gen: 0, kind, code: code.map((c) => [...c]) });
  d.rng = r.state;
}

/** Something comes down the well. Food breaks up as it sinks, and reaches the bottom a little at a time. */
export function drop(d: Deep, food: number, lump: { what: string; id: number } | null = null): void {
  d.falling = Math.min(120, d.falling + food);
  if (lump) { d.lumps.push({ x: MOUTH.x, y: MOUTH.y, ...lump }); if (d.lumps.length > 12) d.lumps.shift(); }
}

const any = (r: Rng): Habit => [Math.floor(r.next() * WHENS.length), Math.floor(r.next() * 16), Math.floor(r.next() * DOS.length)];
/** Copied out, not quite right. Returns the same list if there was no mistake. */
function copy(code: readonly Habit[], r: Rng): Habit[] {
  const out = code.map((c): Habit => [...c]);
  const k = r.next();
  if (k > 0.2) return out;
  const i = Math.floor(r.next() * out.length);
  const c = out[i]!;
  if (k < 0.05) out.splice(Math.floor(r.next() * (out.length + 1)), 0, any(r));
  else if (k < 0.08) { if (out.length > 1) out.splice(i, 1); }
  else if (k < 0.14) c[1] = Math.max(0, Math.min(15, c[1] + Math.floor(r.next() * 7) - 3));
  else if (k < 0.16) c[2] = Math.floor(r.next() * DOS.length);
  else if (k < 0.18) c[0] = Math.floor(r.next() * WHENS.length);
  else { const j = Math.floor(r.next() * out.length); out[i] = out[j]!; out[j] = c; }
  return out.slice(0, LONGEST);
}
/** Who and what is where, kept between moments only to save making it again. */
class Grid<T> {
  private at: (T | undefined)[] = new Array<T | undefined>(WIDE * (HIGH + 4)).fill(undefined);
  private used: number[] = [];
  clear(): void { for (const i of this.used) this.at[i] = undefined; this.used.length = 0; }
  get(i: number): T | undefined { return this.at[i]; }
  has(i: number): boolean { return this.at[i] !== undefined; }
  set(i: number, v: T): void { this.at[i] = v; this.used.push(i); }
  delete(i: number): void { this.at[i] = undefined; }
}
const WHO = new Grid<Creature>();
const FOOD = new Grid<Crumb>();
const DEEPNESS: number[] = [];
for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) DEEPNESS.push(deepness(x, y));
const W = Object.fromEntries(WHENS.map((w, i) => [w, i])) as Record<When, number>;
const same = (a: Creature, b: Creature): boolean => a.kind === b.kind;

/** One moment in the water. Returns whatever came up out of the well, if anything did. */
export function flow(d: Deep, above: Above): Lump[] {
  const up: Lump[] = [];
  d.t++;
  d.quiet = above.shake > 0 ? 0 : d.quiet + 1;
  if (!d.all.length) return up;
  const r = new Rng(d.rng);
  const who = WHO;
  const food = FOOD;
  who.clear();
  food.clear();
  for (const c of d.all) who.set(c.y * WIDE + c.x, c);
  // Thin green stuff grows on the rock, away from the well, so there is always a living to be scraped somewhere.
  for (let i = 0; i < 4 && d.crumbs.length < 220; i++) {
    const x = Math.floor(r.next() * WIDE);
    const y = Math.floor(r.next() * HIGH);
    if (water(x, y) && deepness(x, y) > 8) d.crumbs.push({ x, y, n: GREEN, left: 2000 });
  }
  if (d.falling > 0) { d.falling--; d.crumbs.push({ x: MOUTH.x + Math.floor(r.range(-2, 3)), y: MOUTH.y + Math.floor(r.range(-2, 3)), n: FALLEN, left: 40 }); }
  d.crumbs = d.crumbs.filter((c) => --c.left > 0 && c.n > 0);
  for (const c of d.crumbs) food.set(c.y * WIDE + c.x, c);
  const lump = new Map<number, Lump>(d.lumps.map((l) => [l.y * WIDE + l.x, l]));
  const born: Creature[] = [];
  const beside = (c: Creature, h: number): number => (c.y + DY[h]!) * WIDE + c.x + DX[h]!;
  const near = (c: Creature): { n: number; lit: number; to: Creature | null } => {
    let [n, lit] = [0, 0];
    let to: Creature | null = null;
    const left = Math.max(0, c.x - 3);
    const right = Math.min(WIDE - 1, c.x + 3);
    for (let y = Math.max(0, c.y - 3); y <= c.y + 3; y++) for (let i = y * WIDE + left; i <= y * WIDE + right; i++) { const o = who.get(i); if (o && o !== c) { n++; if (o.lit > 0) { lit++; to = o; } } }
    return { n, lit, to };
  };
  const go = (c: Creature, h: number): void => {
    c.e -= 0.3;
    // Slide round whatever is in the way.
    for (const t of [h, (h + (r.next() < 0.5 ? 1 : 3)) % 4]) {
      const at = beside(c, t);
      if (!water(c.x + DX[t]!, c.y + DY[t]!) || who.has(at) || lump.has(at)) continue;
      who.delete(c.y * WIDE + c.x);
      c.x += DX[t]!; c.y += DY[t]!; c.h = t;
      who.set(at, c);
      return;
    }
    c.h = Math.floor(r.next() * 4);
  };
  const toward = (c: Creature, x: number, y: number): number => { const [gx, gy] = [x - c.x, y - c.y]; return Math.abs(gx) > Math.abs(gy) ? (gx > 0 ? 0 : 2) : gy > 0 ? 1 : 3; };
  const bite = (c: Creature): number | undefined => {
    for (let k = -1; k < 4; k++) { const h = k < 0 ? c.h : k; const o = who.get(beside(c, h)); if (o && !same(c, o)) return h; }
    return undefined;
  };

  for (const c of d.all) {
    if (c.e <= 0) continue;
    c.age++;
    c.lit = Math.max(0, c.lit - 1);
    c.e -= 0.5 + (c.age > 600 ? (c.age - 600) / 80 : 0);
    let round: ReturnType<typeof near> | null = null;
    const here = c.y * WIDE + c.x;
    // Nothing moves until it has made up its mind, so one look round will do.
    let f = food.get(here);
    if (!f || f.n <= 0) f = undefined;
    for (let k = -1; !f && k < 4; k++) { const g = food.get(beside(c, k < 0 ? c.h : k)); if (g && g.n > 0) f = g; }
    let does = 'rest' as Do;
    for (let q = 0; q < c.code.length; q++) {
      const [w, n, a] = c.code[q]!;
      let yes = false;
      switch (w) {
        case W.always: yes = true; break;
        case W.food: yes = f !== undefined; break;
        case W.hungry: yes = c.e < (n + 1) * 14; break;
        case W.full: yes = c.e > (n + 1) * 18; break;
        case W.shaking: yes = above.shake > n; break;
        case W.quiet: yes = d.quiet > n * n * 5; break;
        case W.day: yes = above.light > n; break;
        case W.dark: yes = above.light < n; break;
        case W.crowd: yes = (round ??= near(c)).n > n / 2; break;
        case W.alone: yes = (round ??= near(c)).n < n / 4; break;
        case W.shining: yes = (round ??= near(c)).lit > n / 3; break;
        case W.stranger: yes = bite(c) !== undefined; break;
        case W.under: yes = DEEPNESS[here]! < n; break;
        case W.far: yes = DEEPNESS[here]! > n * 1.6; break;
        case W.thing: yes = d.lumps.length > 0 && [0, 1, 2, 3].some((h) => lump.has(beside(c, h))); break;
        default: yes = c.age > n * 40;
      }
      if (!yes) continue;
      does = DOS[a]!;
      break;
    }
    if (does === 'wander') { if (r.next() < 0.15) c.h = Math.floor(r.next() * 4); go(c, c.h); }
    else if (does === 'up') { if (deepness(c.x, c.y) > 0.5) go(c, toward(c, MOUTH.x, MOUTH.y)); }
    else if (does === 'away') go(c, (toward(c, MOUTH.x, MOUTH.y) + 2) % 4);
    else if (does === 'follow') { const { to } = (round ??= near(c)); go(c, to ? toward(c, to.x, to.y) : c.h); }
    else if (does === 'eat') { if (f) { c.e = Math.min(FULL, c.e + f.n); f.n = 0; } }
    else if (does === 'shine') { c.e -= 0.4; c.lit = 3; }
    else if (does === 'bite') { c.e -= 1; const h = bite(c); const o = h === undefined ? undefined : who.get(beside(c, h)); if (o && o.e > 0) { const take = Math.min(o.e, 25); o.e -= take; c.e = Math.min(FULL, c.e + take * 0.6); } }
    else if (does === 'shove') {
      c.e -= 0.5;
      const h = [0, 1, 2, 3].find((k) => lump.has(beside(c, k)));
      if (h !== undefined) { const l = lump.get(beside(c, h))!; const [x, y] = [l.x + DX[h]!, l.y + DY[h]!]; if (water(x, y) && !lump.has(y * WIDE + x) && !who.has(y * WIDE + x)) { lump.delete(l.y * WIDE + l.x); l.x = x; l.y = y; lump.set(y * WIDE + x, l); } }
    } else if (does === 'split' && c.e > 100 && c.age > 30 && d.all.length + born.length < MOST) {
      const h = [0, 1, 2, 3].map((k) => (c.h + k) % 4).find((k) => water(c.x + DX[k]!, c.y + DY[k]!) && !who.has(beside(c, k)) && !lump.has(beside(c, k)));
      if (h === undefined) continue;
      c.e = c.e / 2 - 4;
      // Now and then one is odd enough that the others no longer take it for one of their own.
      const kid: Creature = { x: c.x + DX[h]!, y: c.y + DY[h]!, h: Math.floor(r.next() * 4), e: c.e, age: 0, lit: 0, gen: c.gen + 1, kind: r.next() < 0.004 ? d.next++ : c.kind, code: copy(c.code, r) };
      born.push(kid);
      who.set(kid.y * WIDE + kid.x, kid);
      d.born++;
    }
  }
  // Whatever goes still becomes food in its turn.
  const alive: Creature[] = [];
  for (const c of d.all) { if (c.e > 0) alive.push(c); else d.crumbs.push({ x: c.x, y: c.y, n: 16, left: 300 }); }
  d.all = alive.concat(born);
  // With enough of them pressed close round it, all shining, a thing rises.
  for (const l of [...d.lumps]) if (deepness(l.x, l.y) < 2.5 && light(d, 4) >= 6 && r.next() < 0.03) { d.lumps.splice(d.lumps.indexOf(l), 1); up.push(l); }
  d.rng = r.state;
  return up;
}
/** How many are gathered under the well, and how many of those shine. */
export const under = (d: Deep, within = 6): number => d.all.filter((c) => deepness(c.x, c.y) <= within).length;
export const light = (d: Deep, within = 6): number => d.all.filter((c) => c.lit > 0 && deepness(c.x, c.y) <= within).length;
