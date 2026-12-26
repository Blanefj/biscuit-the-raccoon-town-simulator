/**
 * Where the water under the well meets the town. This file holds only what is really there: what goes down, what can
 * be seen or heard from above, and what Biscuit happens to be near enough to notice. It never says what he should
 * think of it. How a thing strikes him is worked out from the state he is in at that moment, and what he tries next
 * from what has got him anywhere before.
 */
import { dread, lately } from './calling';
import { drop, flow, light, MOUTH, quicken, still, under, type Deep } from './deep';
import { hypot } from './exact';
import type { Mark } from './growth';
import type { Pose } from './poses';
import { SPOTS } from './spots';
import type { SimState } from './state';
import type { VillagerId } from './villagers';

export const SIGNS = ['light', 'marks', 'sound', 'risen'] as const;
export type SignKind = (typeof SIGNS)[number];
/** Damp marks on the stones by the well: wherever they were pressed against the light, five by five. */
export interface Damp { hours: number; shape: number; seen: boolean }
/** Something of his that has come back up. */
export interface Risen { what: string; hours: number; went: number; seen: boolean }
export const WAYS = ['food', 'thing', 'watch', 'noise', 'ask'] as const;
/** The ways he has of going about it. Nothing says which of them is any use. */
export type Way = (typeof WAYS)[number];
export interface Below {
  /** Null until something of his goes down the well. */
  deep: Deep | null;
  since: number;
  damp: Damp[]; risen: Risen[];
  /** The shapes he has seen before. */
  shapes: number[];
  /** How many there usually are under the well, so that an odd night can be told from an ordinary one. */
  usual: number;
  /** How the ground still rings from him, and when he last left crumbs. */
  ring: number; crumbs: number;
  /** How many times he has noticed each, and when last. */
  met: Record<SignKind, number>; last: Record<SignKind, number>;
  /** Plain statements of what he noticed. */
  facts: { hours: number; kind: SignKind; text: string }[];
  /** How much he wants to go there, and how much he would rather not. Both start at nothing. */
  drawn: number; wary: number;
  /** What each way of going about it has been worth to him so far. */
  worth: Partial<Record<Way, number>>;
  /** What he tried last, until he knows whether anything came of it. */
  trying: { way: Way; until: number } | null;
  /** Neighbours who have been near enough to notice something too. */
  others: Partial<Record<VillagerId, number>>;
}
const each = <T,>(v: T): Record<SignKind, T> => ({ light: v, marks: v, sound: v, risen: v });
export const newBelow = (hours: number): Below => ({ deep: null, since: hours, damp: [], risen: [], shapes: [], usual: 0, ring: 0, crumbs: hours, met: each(0), last: each(-99), facts: [], drawn: 0, wary: 0, worth: {}, trying: null, others: {} });

const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const WELL = SPOTS.well;
const from = (p: { x: number; y: number }): number => hypot(p.x - WELL.x, p.y - WELL.y);
const day = (hour: number): number => Math.round(15 * clamp(Math.min(hour - 5.5, 20.5 - hour) / 2));
const isDark = (hour: number): boolean => hour < 6 || hour > 20;
const LOUD: Partial<Record<Pose, number>> = { dance: 15, cheer: 15, dig: 14, run: 13, toss: 12, chat: 9, sit: 4, sleep: 0 };

/** Something of his goes down the well. The first time, that is all it takes. */
export function goesDown(s: SimState, what: string, food: boolean): void {
  const b = s.below;
  if (!b) return;
  if (!b.deep) { b.deep = still(Math.floor(s.hours * 977) | 0); b.since = s.hours; }
  if (!b.deep.all.length) quicken(b.deep);
  if (food && s.growth.book) s.growth.book.fed = s.hours;
  drop(b.deep, food ? 60 : 4, food ? null : { what, id: Math.round(s.hours * 1000) });
}

/** The marks they leave, as one number: a bit for each of the 25 squares under the well with somebody in it. */
export function shapeOf(d: Deep): number {
  let n = 0;
  for (const c of d.all) { const x = Math.floor((c.x - MOUTH.x + 5) / 2); const y = Math.floor((c.y - MOUTH.y + 5) / 2); if (x >= 0 && x < 5 && y >= 0 && y < 5) n |= 1 << (y * 5 + x); }
  return n;
}
const bits = (n: number): number => { let c = 0; for (let v = n; v; v &= v - 1) c++; return c; };
/** Near enough the same that anybody would say so. */
export const alike = (a: number, b: number): boolean => bits(a ^ b) <= 3;

/** Once a second: the water, and then whatever he is near enough to notice. Returns what goes through his head, if anything. */
export function below(s: SimState, mark: Mark, struck: (sign: SignKind) => void = () => {}): string | null {
  const b = s.below;
  const d = b?.deep;
  if (!b || !d) return null;
  const hour = s.hours % 24;
  const far = from(s.body);
  const out = !s.body.inside && s.body.pose !== 'sleep';
  const tread = out && far < 260 ? Math.round((s.doing?.stage === 'perform' ? LOUD[s.body.pose] ?? 7 : LOUD[s.body.pose] ?? 10) * (1 - far / 400)) : 0;
  b.ring = Math.max(tread, b.ring - 0.3);
  // He is a messy eater, and there is always something in his fur.
  if (out && far < 150 && s.hours - b.crumbs > 1) { b.crumbs = s.hours; drop(d, 18); }
  for (const l of flow(d, { shake: Math.floor(b.ring), light: day(hour) })) b.risen = [...b.risen, { what: l.what, hours: s.hours, went: l.id / 1000, seen: false }].slice(-12);

  const crowd = under(d, 5);
  b.usual += (crowd - b.usual) * 0.0005;
  const odd = crowd >= Math.max(8, b.usual * 3);

  const wet = s.weather.kind === 'rain';
  if (wet) b.damp = [];
  else if (d.t % 10 === 0) {
    // The sun dries them, so only what is left in the dark is there to be found.
    if (day(hour) > 12) b.damp = [];
    if (odd && isDark(hour) && !b.damp.length) b.damp.push({ hours: s.hours, shape: shapeOf(d), seen: false });
  }
  b.wary *= 0.99985;
  b.drawn *= 0.9999;
  if (b.trying && s.hours > b.trying.until) settleUp(b, -0.25);
  // The others live here too.
  const shows = isDark(hour) && light(d) >= 4;
  if (d.t % 30 === 0 && (shows || b.damp.length)) for (const n of s.neighbours) if (!n.home && !n.down && from(n) < 130) b.others[n.id] = (b.others[n.id] ?? 0) + 1;

  if (!out || far > 150) return null;
  const fresh = (k: SignKind): boolean => s.hours - b.last[k] > 5;
  const risen = b.risen.find((x) => !x.seen);
  if (risen && far < 110) {
    risen.seen = true;
    const days = Math.floor((s.hours - risen.went) / 24);
    return notice(s, b, 'risen', `The ${risen.what} that went down the well was lying next to it. It was wet.${days > 0 ? ` That was ${days === 1 ? 'a day' : `${days} days`} later.` : ''}`, `He found the ${risen.what} that had gone down the well lying beside it.`, mark, struck);
  }
  const damp = b.damp.find((x) => !x.seen);
  if (damp && far < 110) {
    damp.seen = true;
    const again = b.shapes.some((x) => alike(x, damp.shape));
    b.shapes = [...b.shapes, damp.shape].slice(-12);
    return notice(s, b, 'marks', `There were wet marks on the stones by the well, ${bits(damp.shape)} of them${again ? ', in the same shape as before' : ''}. It hadn’t rained.`, `He saw wet marks on the stones by the well${again ? ', in the same shape as before' : ''}, though it hadn’t rained.`, mark, struck);
  }
  if (shows && fresh('light')) return notice(s, b, 'light', `There was a light down the well. ${b.ring > 6 ? 'It was there when I walked up.' : 'I was standing quite still.'}`, 'He saw a light down the well.', mark, struck);
  if (far < 90 && s.hours - b.last.sound > 12 && odd) return notice(s, b, 'sound', 'I could hear something moving about in the water at the bottom of the well.', 'He heard something moving in the water at the bottom of the well.', mark, struck);
  return null;
}
function settleUp(b: Below, by: number): void {
  const w = b.trying!.way;
  b.worth[w] = clamp((b.worth[w] ?? 0) * 0.7 + by, -1);
  b.trying = null;
}
/** How it strikes him depends on how new it is, and on how things are with him just then. */
function notice(s: SimState, b: Below, kind: SignKind, text: string, note: string, mark: Mark, struck: (sign: SignKind) => void): string {
  const hour = s.hours % 24;
  const strange = 1 / (1 + b.met[kind] * 0.35);
  const company = s.neighbours.some((n) => !n.home && !n.down && hypot(n.x - s.body.x, n.y - s.body.y) < 220);
  const steady = clamp((s.needs.comfort + s.needs.energy + s.needs.social) / 3 + s.spirits * 0.4);
  const fright = strange * (isDark(hour) ? 0.7 : 0.25) * (company ? 0.5 : 1) * (1.35 - steady);
  const pull = strange * (0.25 + (1 - s.needs.curiosity) * 0.5) * (0.5 + steady * 0.7);
  b.wary = clamp(b.wary + fright);
  b.drawn = clamp(b.drawn + pull);
  s.needs.comfort = clamp(s.needs.comfort - fright * 0.25);
  s.needs.curiosity = clamp(s.needs.curiosity + pull * 0.2);
  s.spirits = clamp(s.spirits + (pull - fright) * 0.4, -1);
  struck(kind);
  b.met[kind]++;
  b.last[kind] = s.hours;
  b.facts.push({ hours: s.hours, kind, text });
  if (b.facts.length > 24) b.facts.shift();
  if (b.trying) settleUp(b, clamp((pull - fright) * 1.2 + 0.25, -1));
  mark('aimed', text, note, clamp(pull - fright + (pull > fright ? 0.15 : -0.15), -0.8, 0.8));
  return text.split('. ')[0]!.replace(/\.?$/, '.');
}
/** What there is to see and hear there just now, for someone who has come to look. */
export function signsNow(s: SimState): Record<Exclude<SignKind, 'risen'>, boolean> {
  const b = s.below;
  const d = b?.deep;
  if (!b || !d) return { light: false, marks: false, sound: false };
  return { light: isDark(s.hours % 24) && light(d) >= 4, marks: b.damp.length > 0, sound: under(d, 5) >= Math.max(8, b.usual * 3) };
}
/** Leaning toward the well, or away from it, by how things stand. 1 is neither. */
export const leaning = (s: SimState, p: { x: number; y: number }): number => (s.below && from(p) < 160 ? clamp(1 + s.below.drawn * 0.8 - s.below.wary * 0.9, 0.2, 1.8) * (1 - 0.85 * dread(s)) : 1);
/** Plain facts, for whoever is helping him think. They fade in a few days, so that nothing keeps bringing him back to it but himself. */
export const strange = (s: SimState, most = 6): string[] => [...(s.below?.facts ?? []).filter((f) => s.hours - f.hours < 72), ...lately(s)].sort((a, b) => a.hours - b.hours).slice(-most).map((f) => `Day ${Math.floor(f.hours / 24) + 1}, ${Math.floor(f.hours % 24)}:00: ${f.text}`);
