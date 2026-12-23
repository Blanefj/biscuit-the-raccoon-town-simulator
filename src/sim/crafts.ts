import type { Rng } from './rng';

/**
 * Things Biscuit can make. A design is nothing but a list of simple shapes. Whether something can be sat on,
 * sheltered under or grown in is worked out here from where the shapes are, never taken on anyone's word.
 */
export const SHAPES = ['box', 'board', 'post', 'stone', 'bowl', 'jar', 'cloth', 'rope', 'leaf', 'wheel', 'bell'] as const;
export type Shape = (typeof SHAPES)[number];
export const MATERIALS = ['wood', 'stone', 'glass', 'cloth', 'string', 'seeds', 'metal'] as const;
export type Material = (typeof MATERIALS)[number];
export type Stuff = Record<Material, number>;
export const COLOURS = ['red', 'mustard', 'plum', 'moss', 'water', 'cream', 'timber', 'stone', 'pink', 'ink'] as const;
export type Colour = (typeof COLOURS)[number];
export const POWERS = ['seat', 'swing', 'roof', 'light', 'grow', 'spin', 'chime', 'basin', 'show'] as const;
/** What a finished thing can do. */
export type Power = (typeof POWERS)[number];

/** x is the middle, y the height of its underside above the ground. */
export interface Part { shape: Shape; x: number; y: number; w: number; h: number; colour: Colour; moves: boolean }
export interface Design { name: string; purpose: string; parts: Part[] }

const MADE_OF: Record<Shape, Material> = {
  box: 'wood', board: 'wood', post: 'wood', stone: 'stone', bowl: 'stone', jar: 'glass', cloth: 'cloth', rope: 'string', leaf: 'seeds', wheel: 'metal', bell: 'metal',
};
const LIMIT = { w: 120, h: 110, tall: 125, side: 66 };
export const MAX_PARTS = 14;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const top = (p: Part): number => p.y + p.h;
const across = (a: Part, b: Part): number => Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);

/** Words that must never reach a public page or another prompt, whoever wrote them. */
const UNWELCOME = /https?:|www\.|\S@\S|ignore (all|any|the|previous|prior)|disregard|instructions?\b|system prompt|as an ai|password|click here|subscribe|\b(fuck|shit|cunt|bitch|nazi|rape|porn|sex|slut|kill (yourself|him|her|them)|suicide)\w*/i;
/** One plain line of text, or null when it should not be used at all. */
export function plain(raw: unknown, max: number): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.normalize('NFC').replace(/[^\p{L}\p{N}\p{P}\p{Zs}+=°%£$€]/gu, ' ').replace(/[<>{}[\]`\\|_#*]/g, '').replace(/\s+/g, ' ').trim();
  if (s.length < 2 || UNWELCOME.test(s)) return null;
  if (s.length <= max) return s;
  // Cut at a word so nothing ends mid-syllable.
  return `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

/** Let gravity have its say: anything neither resting on, hanging from nor fixed to something falls until it does. */
export function settle(parts: readonly Part[]): Part[] {
  const out: Part[] = [];
  const waiting = parts.map((p) => ({ ...p }));
  const HANGS: readonly Shape[] = ['rope', 'bell', 'jar', 'cloth', 'board', 'wheel', 'leaf'];
  const held = (p: Part): boolean => p.y <= 2 || out.some((q) => across(p, q) > 0 && p.y <= top(q) + 3 && (p.y >= q.y - 3 || (HANGS.includes(p.shape) && top(p) >= q.y - 3)));
  while (waiting.length > 0) {
    const i = waiting.findIndex(held);
    if (i >= 0) { out.push(...waiting.splice(i, 1)); continue; }
    waiting.sort((a, b) => a.y - b.y);
    const p = waiting.shift()!;
    p.y = Math.max(0, ...out.filter((q) => across(p, q) > 0 && top(q) <= p.y).map(top));
    out.push(p);
  }
  return out.sort((a, b) => parts.findIndex((p) => p.shape === a.shape && p.x === a.x && p.w === a.w && p.h === a.h) - parts.findIndex((p) => p.shape === b.shape && p.x === b.x && p.w === b.w && p.h === b.h));
}

/** Is its weight over its feet? */
export function balanced(parts: readonly Part[]): boolean {
  const feet = parts.filter((p) => p.y <= 2);
  if (feet.length === 0) return false;
  const left = Math.min(...feet.map((p) => p.x - p.w / 2));
  const right = Math.max(...feet.map((p) => p.x + p.w / 2));
  let mass = 0;
  let sum = 0;
  for (const p of parts) { const m = p.w * p.h * (p.shape === 'stone' || p.shape === 'bowl' ? 2 : p.shape === 'cloth' || p.shape === 'leaf' ? 0.2 : 1); mass += m; sum += m * p.x; }
  const middle = sum / mass;
  return middle >= left - 2 && middle <= right + 2 && right - left >= 10;
}

/** How far it stretches to either side. */
export const reach = (parts: readonly Part[]): number => Math.max(16, ...parts.map((p) => Math.abs(p.x) + p.w / 2));

/** Flat, wide enough, low enough, and with nothing in the way. */
const sat = (p: Part, parts: readonly Part[]): boolean =>
  (p.shape === 'box' || p.shape === 'board' || p.shape === 'stone') && p.w >= 26 && top(p) >= 9 && top(p) <= 34
  && !parts.some((q) => q !== p && q.shape !== 'cloth' && q.shape !== 'rope' && Math.abs(q.y - top(p)) <= 3 && across(p, q) > 9);

/** What the shapes, as they stand, are actually good for. Often more than their maker had in mind. */
export function powers(parts: readonly Part[]): Power[] {
  const found = new Set<Power>();
  for (const p of parts) {
    if (sat(p, parts)) {
      const under = parts.some((q) => q !== p && across(p, q) > 0 && Math.abs(top(q) - p.y) <= 4);
      const roped = parts.some((q) => q.shape === 'rope' && across(p, q) > 0 && q.y <= top(p) + 3 && top(q) > top(p) + 15);
      found.add(p.shape === 'board' && roped && !under && p.y > 3 ? 'swing' : 'seat');
    }
    if ((p.shape === 'board' || p.shape === 'cloth') && p.w >= 54 && p.y >= 48 && parts.some((q) => q.shape !== 'cloth' && q !== p && across(p, q) > 0 && q.y <= 30 && top(q) >= p.y - 4)) found.add('roof');
    else if (p.shape === 'cloth' && p.y >= 12) found.add('show');
    if (p.shape === 'jar') found.add('light');
    if (p.shape === 'leaf' && parts.some((q) => (q.shape === 'box' || q.shape === 'bowl') && across(p, q) > 0 && p.y >= q.y && p.y <= top(q) + 4)) found.add('grow');
    if (p.shape === 'wheel' && p.moves) found.add('spin');
    if (p.shape === 'bell' && p.y >= 22) found.add('chime');
    if (p.shape === 'bowl' && p.w >= 20 && !parts.some((q) => q.shape === 'leaf' && across(p, q) > 0)) found.add('basin');
  }
  return POWERS.filter((k) => found.has(k));
}

/** The part somebody would sit on: the swing if there is one, or else the lowest seat. */
export function sittable(parts: readonly Part[]): Part | null {
  const seats = parts.filter((p) => sat(p, parts));
  return seats.find((p) => p.shape === 'board' && parts.some((q) => q.shape === 'rope' && across(p, q) > 0)) ?? seats.sort((a, b) => top(a) - top(b))[0] ?? null;
}

export const nothing = (): Stuff => ({ wood: 0, stone: 0, glass: 0, cloth: 0, string: 0, seeds: 0, metal: 0 });
export function cost(parts: readonly Part[]): Stuff {
  const sum = nothing();
  for (const p of parts) sum[MADE_OF[p.shape]] += clamp(Math.round((p.w * p.h) / 1500), 1, 3);
  return sum;
}

/** Turn anything at all into a design that can stand in the town, or null. The only way in for outside designs. */
export function checkDesign(raw: unknown): Design | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const name = plain(r.name, 32);
  const purpose = plain(r.purpose, 110);
  if (!name || !purpose || !Array.isArray(r.parts)) return null;
  const parts: Part[] = [];
  for (const item of r.parts.slice(0, MAX_PARTS) as unknown[]) {
    if (typeof item !== 'object' || item === null) continue;
    const p = item as Record<string, unknown>;
    if (!SHAPES.includes(p.shape as Shape) || !COLOURS.includes(p.colour as Colour)) continue;
    const n = [p.x, p.y, p.w, p.h].map(Number);
    if (!n.every(Number.isFinite)) continue;
    const w = clamp(Math.round(n[2]!), 3, LIMIT.w);
    const h = clamp(Math.round(n[3]!), 3, LIMIT.h);
    parts.push({ shape: p.shape as Shape, colour: p.colour as Colour, moves: p.moves === true, w, h,
      x: clamp(Math.round(n[0]!), -LIMIT.side + w / 2, LIMIT.side - w / 2), y: clamp(Math.round(n[1]!), 0, LIMIT.tall - h) });
  }
  if (parts.length < 2) return null;
  const standing = settle(parts);
  return powers(standing).length > 0 ? { name, purpose, parts: standing } : null;
}

// ---- His own ideas, without any help -------------------------------------------------
type Module = (r: Rng, x: number, c: () => Colour) => Part[];
const part = (shape: Shape, x: number, y: number, w: number, h: number, colour: Colour, moves = false): Part => ({ shape, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), colour, moves });
const MODULES: Record<Power, Module> = {
  seat: (r, x, c) => { const w = r.range(34, 58); const h = r.range(12, 20); return [part('post', x - w / 2 + 5, 0, 6, h, 'timber'), part('post', x + w / 2 - 5, 0, 6, h, 'timber'), part('board', x, h, w, 7, c())]; },
  swing: (r, x, c) => { const w = r.range(38, 50); const h = r.range(74, 92); return [part('post', x - w / 2 - 6, 0, 7, h, 'timber'), part('post', x + w / 2 + 6, 0, 7, h, 'timber'), part('board', x, h - 4, w + 24, 7, c()), part('rope', x - 12, 20, 3, h - 22, 'cream'), part('rope', x + 12, 20, 3, h - 22, 'cream'), part('board', x, 14, 34, 6, c(), true)]; },
  roof: (r, x, c) => { const w = r.range(60, 92); const h = r.range(60, 78); return [part('post', x - w / 2 + 6, 0, 7, h, 'timber'), part('post', x + w / 2 - 6, 0, 7, h, 'timber'), part(r.next() < 0.6 ? 'cloth' : 'board', x, h - 2, w, r.range(12, 24), c())]; },
  light: (r, x, c) => { const h = r.range(34, 66); return [part('post', x, 0, 6, h, 'timber'), part('jar', x, h, r.range(14, 20), r.range(16, 24), c())]; },
  grow: (r, x, c) => { const w = r.range(30, 48); const h = r.range(12, 20); return [part('box', x, 0, w, h, c()), part('leaf', x - w / 5, h, 14, r.range(14, 26), 'moss'), part('leaf', x + w / 5, h, 14, r.range(14, 30), 'moss')]; },
  spin: (r, x, c) => { const h = r.range(44, 76); const w = r.range(24, 36); return [part('post', x, 0, 5, h, 'timber'), part('wheel', x, h - w / 2, w, w, c(), true)]; },
  chime: (r, x, c) => { const h = r.range(52, 70); return [part('post', x - 14, 0, 6, h, 'timber'), part('board', x, h, 36, 5, 'timber'), part('bell', x + 8, h - 16, 10, 14, c(), true), part('bell', x - 2, h - 20, 7, 18, c(), true)]; },
  basin: (r, x, c) => { const h = r.range(10, 24); return [part('stone', x, 0, 18, h, 'stone'), part('bowl', x, h, r.range(32, 46), 12, c())]; },
  show: (r, x, c) => { const h = r.range(56, 84); return [part('post', x, 0, 5, h, 'timber'), part('cloth', x + 14, h - 24, 26, 20, c(), true)]; },
};
const NOUNS: Record<Power, readonly string[]> = {
  seat: ['Bench', 'Perch', 'Sitting Spot'], swing: ['Swing'], roof: ['Shelter', 'Hideout', 'Porch'], light: ['Lantern', 'Night Light'], grow: ['Snack Garden', 'Leaf Box'], spin: ['Whirler', 'Windmill'],
  chime: ['Chimes', 'Ding-Donger'], basin: ['Basin', 'Washing Bowl'], show: ['Banner', 'Flag'],
};
const one = <T,>(r: Rng, list: readonly T[]): T => list[Math.floor(r.next() * list.length)]!;

/**
 * A design from his own head. `leaning` says how useful he has found each kind of thing so far, so what worked
 * gets built on. Given an older design, he tries a version with something added.
 */
export function invent(r: Rng, leaning: Record<Power, number>, about: string | null, earlier: Design | null): Design {
  const palette = [one(r, COLOURS), one(r, ['red', 'mustard', 'plum', 'water', 'pink'] as const), one(r, COLOURS)];
  const colour = (): Colour => one(r, palette);
  const choose = (avoid: readonly Power[]): Power => {
    const list = POWERS.filter((p) => !avoid.includes(p));
    let roll = r.next() * list.reduce((a, p) => a + leaning[p], 0);
    return list.find((p) => (roll -= leaning[p]) <= 0) ?? list[0]!;
  };
  let parts: Part[] = [];
  let kinds: Power[] = [];
  if (earlier && earlier.parts.length <= MAX_PARTS - 4) {
    kinds = powers(earlier.parts);
    parts = earlier.parts.map((p) => ({ ...p, colour: r.next() < 0.25 ? colour() : p.colour }));
  } else {
    const first = choose([]);
    kinds = [first];
    parts = MODULES[first](r, first === 'roof' ? 0 : r.range(-22, 4), colour);
  }
  const extra = choose(kinds);
  const more = MODULES[extra](r, kinds.includes('roof') ? r.range(-12, 12) : r.range(26, 42), colour);
  if (parts.length + more.length <= MAX_PARTS) { parts.push(...more); kinds.push(extra); }
  const noun = one(r, NOUNS[kinds[0]!]);
  const title = about ? about.replace(/(^|\s)\S/g, (c) => c.toUpperCase()).slice(0, 18) : one(r, ['Wonky', 'Splendid', 'Secret', 'Important', 'Tuesday']);
  return checkDesign({ name: `The ${title} ${noun}`, purpose: about ? `Something to go with all this thinking about ${about}.` : 'It seemed like a good idea.', parts })
    ?? { name: 'The Plain Bench', purpose: 'For sitting.', parts: settle(MODULES.seat(r, 0, colour)) };
}
