/**
 * Pastry wheels, which he wished for. Marnie has put her old floury table out by the bakery door, and nobody mentions
 * it. If he cares about pastry wheels he may see what it is for. He makes a wheel out of what is in his pockets, rolls
 * something out with it, and finds out from what comes off the tray which wheel was any good.
 */
import { warm } from './heart';
import { hypot } from './exact';
import type { Mark } from './growth';
import type { Rng } from './rng';
import type { SimState } from './state';
import type { Pt } from './town';
import { villager, townsfolk, type VillagerId } from './villagers';

export const WHEEL = { disc: ['wood', 'stone', 'metal'], edge: ['smooth', 'wavy', 'jagged'], handle: ['short', 'long'] } as const;
type Key = keyof typeof WHEEL;
export type Cutter = { [K in Key]: (typeof WHEEL)[K][number] };
const KEYS = Object.keys(WHEEL) as Key[];
export type Filling = 'nothing' | 'berries' | 'cheese';
/** Where her old table is. */
export const TABLE: Pt = { x: 1338, y: 520 };

export interface Bake { w: Cutter; filling: Filling; q: number; burnt: boolean; hours: number }
export interface Pastry {
  /** Whether he has noticed the table. */
  found: boolean;
  wheel: { w: Cutter; care: number } | null;
  /** He has thought of something to change about it. */
  redo: boolean;
  bakes: Bake[]; known: { key: string; text: string }[]; made: number; baked: number;
  /** Something good enough that somebody else should have one, and who has had one. */
  share: string | null; fed: VillagerId[];
}
export const newPastry = (): Pastry => ({ found: false, wheel: null, redo: false, bakes: [], known: [], made: 0, baked: 0, share: null, fed: [] });

const DISC = { wood: 0.45, stone: 0.28, metal: 0.66 } as const;
const EDGE = { smooth: 0.06, wavy: 0.12, jagged: -0.14 } as const;
/** How cleanly a wheel cuts. */
export const cut = (w: Cutter, care: number): number => DISC[w.disc] + EDGE[w.edge] + (w.handle === 'short' ? 0.04 : -0.04) + care * 0.2;
/** 0 a lump, 1 torn bits, 2 crooked strips, 3 neat ones, 4 very good, 5 the sort people ask for. */
export function result(w: Cutter, care: number, cooking: number, filling: Filling): number {
  const c = cut(w, care);
  if (c < 0.36) return 0;
  if (c < 0.5) return 1;
  if (c < 0.68) return 2;
  return 3 + (filling !== 'nothing' && cooking > 0.3 ? 1 : 0) + (filling === 'cheese' ? 1 : 0);
}
export const CAME = ['a lump with a line in it', 'a tray of torn bits', 'crooked strips', 'neat little strips', 'very good pastry twists', 'pastries that people would ask for'] as const;

const knows = (p: Pastry, key: string): boolean => p.known.some((x) => x.key === key);
const keen = (s: SimState): boolean => [...s.growth.interests.map((i) => i.name), ...s.growth.past].some((n) => /\bpastr(y|ies)\b/i.test(n));

const has = (s: SimState): boolean => { const g = s.growth; // Once he has a handle, a new wheel is all he needs.
  return g.pastry.wheel ? g.stuff.stone >= 1 || g.stuff.metal >= 1 : g.stuff.wood >= 1 && (g.stuff.stone >= 1 || g.stuff.metal >= 1); };
export const canCut = (s: SimState): boolean => { const p = s.growth.pastry; return p.found && (!p.wheel || p.redo) && has(s); };
export const canBake = (s: SimState): boolean => { const p = s.growth.pastry; return !!p.wheel && !p.redo; };
export const wantsHandle = (s: SimState): boolean => { const p = s.growth.pastry; return p.found && !p.wheel && !has(s); };

const any = <T,>(r: Rng, from: readonly T[]): T => from[Math.floor(r.next() * from.length)]!;
const same = (a: Cutter, b: Cutter): boolean => KEYS.every((k) => a[k] === b[k]);
export const wheelText = (w: Cutter): string => `a ${w.disc} wheel with a ${w.edge} edge on a ${w.handle} handle`;
const best = (p: Pastry): Bake | null => p.bakes.reduce<Bake | null>((b, t) => (!t.burnt && (!b || t.q >= b.q) ? t : b), null);

/** The first is whatever occurs to him. After that it is his best so far with one thing changed. */
export function nextWheel(p: Pastry, r: Rng, stuff: Record<'wood' | 'stone' | 'metal', number>): Cutter {
  const discs = WHEEL.disc.filter((d) => stuff[d] >= (d === 'wood' ? 2 : 1));
  const from: readonly Cutter['disc'][] = discs.length ? discs : ['stone'];
  const b = best(p);
  if (!b) return { disc: any(r, from), edge: any(r, WHEEL.edge), handle: any(r, WHEEL.handle) };
  if (b.q >= 3) return b.w;
  const could = KEYS.flatMap((k) => WHEEL[k].filter((v) => v !== b.w[k]).map((v) => ({ ...b.w, [k]: v }) as Cutter))
    .filter((n) => from.includes(n.disc) && !p.bakes.some((t) => same(t.w, n)) && !(knows(p, 'jagged') && n.edge === 'jagged'));
  return could.length ? any(r, could) : b.w;
}

type Think = (line: string) => void;
/** Nobody tells him that it is there. */
export function spotTable(s: SimState, mark: Mark): string | null {
  const p = s.growth.pastry;
  const b = s.body;
  if (p.found || b.inside || b.pose === 'sleep' || !keen(s) || hypot(b.x - TABLE.x, b.y - TABLE.y) > 130) return null;
  p.found = true;
  mark('aimed', 'There’s an old table outside the bakery, all over flour, with a rolling pin on it. Nobody is using it. It hasn’t got a pastry wheel. A pastry wheel is a wheel and a handle, and I have been collecting both.', 'He found an old floury table outside the bakery, and thought of making a pastry wheel.', 0.5);
  return 'Flour. A table. No wheel. …I could do the wheel.';
}

export function makeWheel(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const p = s.growth.pastry;
  const { stuff, skills } = s.growth;
  if (!canCut(s)) return;
  const w = nextWheel(p, r, stuff);
  if (!p.wheel) stuff.wood = Math.max(0, stuff.wood - 1);
  stuff[w.disc] = Math.max(0, stuff[w.disc] - 1);
  p.made++;
  p.wheel = { w, care: Math.min(1, 0.15 + skills.building * 0.6 + p.made * 0.07) };
  p.redo = false;
  think(p.made === 1 ? 'Wheel, stick, pin. It goes round! It GOES ROUND.' : 'Different wheel. This one means business.');
  if (p.made === 1) mark('aimed', `I have made a pastry wheel. It’s ${wheelText(w)}. It goes round when you push it and also when you don’t mean to.`, 'He made his first pastry wheel.', 0.55);
}

/** What he can say for certain, by changing one thing at a time. */
function learn(p: Pastry, t: Bake): string | null {
  for (let i = p.bakes.length - 1; i >= 0; i--) {
    const o = p.bakes[i]!;
    const diff = KEYS.filter((k) => o.w[k] !== t.w[k]);
    if (o.burnt || diff.length !== 1 || o.q === t.q || o.filling !== t.filling) continue;
    const k = diff[0]!;
    const [up, down] = t.q > o.q ? [t, o] : [o, t];
    const key = k === 'edge' && down.w.edge === 'jagged' ? 'jagged' : `${k}:${up.w[k]}`;
    if (knows(p, key)) continue;
    const text = key === 'jagged' ? 'A jagged edge doesn’t cut. It chews.' : k === 'disc' ? `A ${up.w.disc} wheel cuts better than a ${down.w.disc} one.` : k === 'edge' ? `A ${up.w.edge} edge does better than a ${down.w.edge} one.` : `A ${up.w.handle} handle is easier to steer than a ${down.w.handle} one.`;
    p.known.push({ key, text });
    return text;
  }
  return null;
}

export function bake(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const p = s.growth.pastry;
  if (!p.wheel) return;
  const { w, care } = p.wheel;
  const { dairy, skills } = s.growth;
  // His own cheese goes in, once he has made any worth having.
  const cheese = dairy.tries.some((t) => t.q >= 4);
  const filling: Filling = cheese && r.next() < 0.6 ? 'cheese' : r.next() < 0.5 ? 'berries' : 'nothing';
  const burnt = r.next() < 0.22 * (1 - skills.cooking);
  const t: Bake = { w, filling, q: burnt ? 0 : result(w, care, skills.cooking, filling), burnt, hours: s.hours };
  const before = best(p)?.q ?? -1;
  const lesson = burnt ? null : learn(p, t);
  p.bakes.push(t);
  if (p.bakes.length > 24) p.bakes.splice(p.bakes.findIndex((x) => x !== best(p)), 1);
  p.baked++;
  skills.cooking = Math.min(1, skills.cooking + 0.012);
  for (const i of s.growth.interests) if (/\bpastr(y|ies)\b/i.test(i.name)) i.heat = Math.min(1, i.heat + (t.q >= 3 ? 0.12 : 0.04));
  p.redo = !burnt && (t.q < 3 || (t.q === 3 && r.next() < 0.25));
  s.spirits = Math.max(-1, Math.min(1, s.spirits + (t.q - 2) * 0.05));
  s.needs.hunger = Math.min(1, s.needs.hunger + (t.q >= 2 ? 0.25 : 0.05));
  const name = filling === 'cheese' && t.q >= 3 ? 'cheese twists' : filling === 'berries' && t.q >= 3 ? 'berry twists' : CAME[t.q]!;
  if (t.q >= 3) p.share = name;
  think(burnt ? 'Smoke. That’s not an ingredient.' : t.q >= 4 ? 'Look at the EDGES. Look at them!' : t.q === 3 ? 'They’re the same shape as each other. Nearly.' : 'Hm. That’s more torn than cut.');
  if (burnt) mark('aimed', 'My pastry went black while I was looking at something else. The wheel is not to blame.', 'His pastry burnt.', -0.15);
  else if (t.q >= 3 && before < 3) mark('aimed', `IT CUTS. I rolled it over the pastry and it came away in ${CAME[t.q]}, just like a real one. It’s ${wheelText(w)}. I’m going to give them to people.`, 'His pastry wheel worked for the first time.', 0.9);
  else if (lesson) mark('aimed', `Pastry news. ${lesson}`, `He learned something about pastry wheels: ${lesson[0]!.toLowerCase()}${lesson.slice(1)}`, 0.25);
  else if (p.baked === 1) mark('aimed', `I used my wheel for the first time. I got ${CAME[t.q]}. I ate the evidence.`, `His first go with the wheel gave ${CAME[t.q]}.`, 0.05);
  else if (t.q >= 4 && before < t.q) mark('aimed', `Today I made ${name}. The best so far.`, `He made ${name}.`, 0.5);
}

/** Each neighbour he stops to talk to gets one, and he keeps count, because he said everyone. */
export function handRound(s: SimState, who: VillagerId, mark: Mark, think: Think): void {
  const p = s.growth.pastry;
  const got = p.share;
  if (!got) return;
  p.share = null;
  const name = villager(who).name;
  const m = s.folk?.[who];
  if (m) m.thought = { text: who === 'marnie' ? 'Who cut these? They’re lovely.' : 'For me? Oh, go on then.', n: m.thought.n + 1 };
  s.needs.social = Math.min(1, s.needs.social + 0.25);
  warm(s, who, 0.03);
  think('I cut these. With a wheel. That I made.');
  const first = !p.fed.includes(who);
  if (first) p.fed.push(who);
  const living = townsfolk(s).filter((v) => !s.neighbours.find((n) => n.id === v.id)?.down);
  if (first && living.every((v) => p.fed.includes(v.id))) mark('aimed', `${name} has had one of my pastries, and that makes everyone. I said I’d do it for everyone.${s.lost ? ' I kept one back by the river, for Fergus.' : ''}`, 'Everyone in Mossbell has now had one of his pastries.', 0.8);
  else mark('aimed', `I gave ${name} some ${got.replace(/^a tray of /, '')}. They ate it and didn’t pull a face.`, `${name} tried his pastry.`, 0.3);
}
