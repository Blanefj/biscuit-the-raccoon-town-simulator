/**
 * Kites. Somebody has left old newspapers outside the library, and nobody mentions it. If he cares about kites he may
 * see what they could be. The town knows how a kite flies; he doesn't. He makes one, takes it out, and goes by what it did.
 */
import type { Activity, Outcome } from './activities';
import type { Mark } from './growth';
import { stageOf } from './loss';
import type { Rng } from './rng';
import type { SimState } from './state';
import { hypot } from './exact';
import { OAK, type Pt } from './town';
import { villager, type VillagerId } from './villagers';
import { windAt } from './weather';

export const KITE = { shape: ['diamond', 'square', 'fish'], tail: ['none', 'short', 'long'], size: ['small', 'middling', 'big'] } as const;
type Key = keyof typeof KITE;
export type KiteShape = { [K in Key]: (typeof KITE)[K][number] };
const KEYS = Object.keys(KITE) as Key[];
export const FLYING = ['hilltop', 'meadow', 'oakShade'] as const;
export type Flying = (typeof FLYING)[number];
/** How much more, or less, of the wind each of them gets. */
const OPEN: Record<Flying, number> = { hilltop: 0.2, meadow: 0, oakShade: -0.08 };
const WHERE: Record<Flying, string> = { hilltop: 'on the hill', meadow: 'in the meadow', oakShade: 'by the oak' };
/** Where the old newspapers are, and where the oak keeps what it catches. */
export const PAPERS: Pt = { x: 948, y: 482 };
export const CAUGHT: Pt = { x: 1262, y: 1148 };

/** 0 never left the ground, 1 a hop, 2 round and round and down, 3 up but only just, 4 properly up, 5 a dot. */
export interface Flight { q: number; torn: boolean }
export interface Go extends Flight { r: KiteShape; care: number; where: Flying; wind: number; hours: number }
export interface Kites {
  /** Whether he has noticed the papers. */
  found: boolean;
  kite: { r: KiteShape; care: number } | null;
  /** He has thought of something to change about it. */
  redo: boolean;
  where: Flying;
  goes: Go[]; known: { key: string; text: string }[]; made: number; flown: number;
  /** In the oak, or lying under it. */
  oak: { r: KiteShape; care: number; down: boolean } | null;
  /** The one he left for Fergus. */
  left: { r: KiteShape; hours: number } | null;
}
export const newKites = (): Kites => ({ found: false, kite: null, redo: false, where: 'meadow', goes: [], known: [], made: 0, flown: 0, oak: null, left: null });

/** What the wind does with it. Nothing here is luck, so that he can learn from it. */
export function flight(r: KiteShape, care: number, wind: number): Flight {
  const lift = wind + { small: -0.1, middling: 0, big: 0.14 }[r.size] + { diamond: 0.08, square: 0, fish: -0.08 }[r.shape] - { none: 0, short: 0.03, long: 0.12 }[r.tail] + care * 0.08;
  const steady = { none: 0, short: 0.3, long: 0.55 }[r.tail] + { diamond: 0.15, square: 0, fish: 0.2 }[r.shape] + care * 0.25 - wind * 0.7;
  if (lift < 0.38) return { q: 0, torn: false };
  if (lift < 0.48) return { q: 1, torn: false };
  if (steady < 0) return { q: 2, torn: wind > 0.85 && r.size === 'big' };
  if (wind > 0.92 && r.size === 'big') return { q: 3, torn: true };
  return { q: lift < 0.6 ? 3 : lift < 0.8 ? 4 : 5, torn: false };
}
export const windFor = (s: SimState, where: Flying): number => Math.max(0, Math.min(1, windAt(s) + OPEN[where]));
/** What his kite is doing, or would do, this minute. */
export const flightNow = (s: SimState): Flight | null => { const { kite, where } = s.growth.kites; return kite && flight(kite.r, kite.care, windFor(s, where)); };

const knows = (k: Kites, key: string): boolean => k.known.some((x) => x.key === key);
const keen = (s: SimState): boolean => [...s.growth.interests.map((i) => i.name), ...s.growth.past].some((n) => /\bkites?\b/i.test(n));
const has = (s: SimState): boolean => s.growth.stuff.string >= 1 && (!!s.growth.kites.kite || s.growth.stuff.wood >= 2);
export const canMake = (s: SimState): boolean => { const k = s.growth.kites; return k.found && (!k.kite || k.redo) && has(s); };
/** Sticks are the only thing he can run out of. */
export const wantsSticks = (s: SimState): boolean => { const k = s.growth.kites; return k.found && !k.kite && !has(s); };
/** He has to have learned that kites need wind before he thinks of waiting for any. */
export const canFly = (s: SimState): boolean => { const k = s.growth.kites; return !!k.kite && !k.redo && (!knows(k, 'wind') || windFor(s, k.where) > 0.45); };

const any = <T,>(r: Rng, from: readonly T[]): T => from[Math.floor(r.next() * from.length)]!;
const same = (a: KiteShape, b: KiteShape): boolean => KEYS.every((x) => a[x] === b[x]);
export const kiteText = (r: KiteShape): string => `a ${r.size} ${r.shape}${r.tail === 'none' ? ' with no tail' : ` with a ${r.tail} tail`}`;
const best = (k: Kites): Go | null => k.goes.reduce<Go | null>((b, t) => (!t.torn && (!b || t.q >= b.q) ? t : b), null);

/** The first is a guess. After that it is his best so far with one thing changed, and what he has found out rules some of it out. */
export function nextKite(k: Kites, r: Rng): KiteShape {
  const b = best(k);
  if (!b) return Object.fromEntries(KEYS.map((x) => [x, any(r, KITE[x])])) as KiteShape;
  // One that flew properly is worth making again.
  if (b.q >= 4) return b.r;
  const could = KEYS.flatMap((x) => KITE[x].filter((v) => v !== b.r[x]).map((v) => ({ ...b.r, [x]: v }) as KiteShape))
    .filter((n) => !k.goes.some((g) => same(g.r, n)) && !(knows(k, 'tail') && n.tail === 'none') && !(knows(k, 'big') && n.size === 'big'));
  return could.length ? any(r, could) : b.r;
}

export function kiteAct(s: SimState, base: Activity): Activity {
  const k = s.growth.kites;
  if (base.id === 'kite') return k.kite ? { ...base, label: 'changing something about his kite' } : base;
  const f = flightNow(s);
  const out: Outcome = !f || f.q === 0 ? { weight: 1, pose: 'idle', joy: -0.08, think: ['It’s just lying there.', 'Up. UP. Please?'] }
    : f.torn ? { weight: 1, pose: 'shelter', joy: -0.25, think: ['No no no no. Oh.'] }
      : f.q < 3 ? { weight: 1, pose: 'peer', joy: 0.02, think: f.q === 1 ? ['It hopped! I saw it hop!'] : ['It went round and round and then it went down.'] }
        : f.q === 3 ? { weight: 1, pose: 'peer', joy: 0.25, think: ['It’s up! It’s a bit up!'] }
          : { weight: 1, pose: 'cheer', joy: 0.55, think: ['It’s FLYING. I’m holding the SKY.', 'Look at it! Look at it GO!'] };
  return { ...base, label: `flying his kite ${WHERE[k.where]}`, steps: [{ ...base.steps[0]!, at: k.where }], outcomes: [out] };
}

type Think = (line: string) => void;
/** Nobody tells him that they are there. */
export function spotPapers(s: SimState, mark: Mark): string | null {
  const k = s.growth.kites;
  const b = s.body;
  if (b.inside || b.pose === 'sleep') return null;
  if (!k.found) {
    if (!keen(s) || hypot(b.x - PAPERS.x, b.y - PAPERS.y) > 130) return null;
    k.found = true;
    mark('aimed', 'Somebody has left a pile of old newspapers outside the library. Everybody has walked past it. But paper is thin, and light, and there’s string round it. I think I know what that is. That’s a KITE that nobody has made yet.', 'He found old newspapers by the library, and thought of making a kite.', 0.5);
    return 'Paper. And string. …Oh. OH.';
  }
  if (k.oak?.down && hypot(b.x - OAK.x, b.y - OAK.y) < 150) {
    const { r, care } = k.oak;
    k.oak = null;
    if (!k.kite) { k.kite = { r, care }; k.redo = false; }
    mark('aimed', 'The oak has given my kite back. It was lying in the roots as if nothing had happened. We’ve agreed not to talk about it.', 'He found his kite lying under the oak.', 0.4);
    return 'My kite! You gave it back!';
  }
  return null;
}
/** Once an hour the wind has a go at whatever is in the oak. */
export function shake(s: SimState, r: Rng): void {
  const { oak } = s.growth.kites;
  if (oak && !oak.down && r.next() < windAt(s) * 0.05) oak.down = true;
}

export function makeKite(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const k = s.growth.kites;
  const { stuff, skills } = s.growth;
  if (!canMake(s)) return;
  const old = k.kite;
  const shape = nextKite(k, r);
  stuff.string--;
  if (!old) stuff.wood -= 2;
  k.made++;
  k.kite = { r: shape, care: Math.min(1, 0.15 + skills.building * 0.5 + k.made * 0.06) };
  k.redo = false;
  think(k.made === 1 ? 'It has corners. Kites have corners. I think that’s all of it.' : old ? 'There. Different. Different is good.' : 'Another one. This one knows what the last one did.');
  if (k.made === 1) mark('aimed', `I have made a kite. It’s ${kiteText(shape)}. I don’t know if it’s right, because I’ve never seen one up close.`, 'He made his first kite.', 0.45);
}

/** What he can say for certain, from this go and the ones before. */
function learn(k: Kites, t: Go): string | null {
  const found = (key: string, text: string): string | null => { if (knows(k, key)) return null; k.known.push({ key, text }); return text; };
  if (t.torn) return found('big', 'A big kite in a big wind stops being a kite.');
  if (t.q === 0 && t.wind < 0.45) return found('wind', 'A kite needs wind. I can’t do that part for it.');
  for (let i = k.goes.length - 1; i >= 0; i--) {
    const o = k.goes[i]!;
    const diff = KEYS.filter((x) => o.r[x] !== t.r[x]);
    if (diff.length === 0 && t.q > o.q && t.wind > o.wind + 0.12) { const f = found('wind', 'It’s the same kite, and it went higher, because there was more wind.'); if (f) return f; }
    // Only like with like: one thing different, on much the same sort of day.
    if (diff.length !== 1 || Math.abs(t.wind - o.wind) > 0.15) continue;
    const [up, down] = t.q > o.q ? [t, o] : [o, t];
    if (diff[0] === 'tail' && down.q === 2 && up.q > 2 && down.r.tail === 'none') { const f = found('tail', 'It’s the tail that stops it going round and round.'); if (f) return f; }
    if (diff[0] === 'size' && up.q > down.q && down.q < 2) { const f = found('size', `A ${up.r.size} one gets off the ground more easily than a ${down.r.size} one.`); if (f) return f; }
  }
  const lower = k.goes.find((o) => o.where !== 'hilltop' && Math.abs(o.hours - t.hours) < 60);
  return t.where === 'hilltop' && lower && t.wind > lower.wind + 0.1 ? found('hill', 'There’s more wind on top of the hill. It must be nearer to where they keep it.') : null;
}

const WENT = ['lay on the ground', 'hopped twice and sat down', 'went round and round and came down on its nose', 'went up a bit, about as high as a roof', 'flew properly, higher than the trees', 'flew so high that it was only a dot'] as const;
export const wentText = (q: number): string => WENT[q]!;

export function flyKite(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const k = s.growth.kites;
  if (!k.kite) return;
  const { r: shape, care } = k.kite;
  const { where } = k;
  const wind = windFor(s, where);
  const t: Go = { r: shape, care, where, wind, hours: s.hours, ...flight(shape, care, wind) };
  const before = best(k)?.q ?? -1;
  const lesson = learn(k, t);
  k.goes.push(t);
  if (k.goes.length > 24) k.goes.splice(k.goes.findIndex((x) => x !== best(k)), 1);
  k.flown++;
  // Having it really happen keeps him keener than any book did.
  for (const i of s.growth.interests) if (/\bkites?\b/i.test(i.name)) i.heat = Math.min(1, i.heat + (t.q >= 3 ? 0.15 : 0.05));
  const caught = where === 'oakShade' && t.q >= 3 && !t.torn && !k.oak && r.next() < 0.5;
  if (caught) { k.oak = { r: shape, care, down: false }; k.kite = null; if (!knows(k, 'oak')) k.known.push({ key: 'oak', text: 'The oak eats kites.' }); }
  if (t.torn) k.kite = null;
  // No wind is not the kite's fault, once he can tell.
  k.redo = !!k.kite && !(t.q < 2 && wind < 0.45) && (t.q < 3 || (t.q === 3 && r.next() < 0.5));
  const open = FLYING.filter((w) => !(w === 'oakShade' && knows(k, 'oak')));
  k.where = knows(k, 'hill') && r.next() < 0.75 ? 'hilltop' : any(r, open);

  const seen = t.q >= 4 ? watching(s) : null;
  if (caught) { think('Give it back. Give it BACK. That’s not yours.'); mark('aimed', 'The oak has eaten my kite. It was flying beautifully and then it was in the tree. I asked nicely. I asked less nicely. It’s still up there.', 'His kite got stuck in the oak.', -0.2); }
  else if (t.torn) mark('aimed', `My kite went up in an enormous wind and came down as several smaller things.${lesson ? ` ${lesson}` : ''}`, 'The wind tore his kite to bits.', -0.25);
  else if (t.q >= 4 && before < 4) mark('aimed', `IT FLEW. My kite. It ${WENT[t.q]}, ${WHERE[where]}, and I could feel it pulling, as if it wanted to show me something. It was ${kiteText(shape)}.${seen ? ` ${seen} stopped to look.` : ''}`, 'His kite flew properly for the first time.', 0.9);
  else if (lesson) mark('aimed', `Kite news. ${lesson}`, `He learned something about kites: ${lesson[0]!.toLowerCase()}${lesson.slice(1)}`, 0.25);
  else if (k.flown === 1) mark('aimed', `I took my kite out for the first time. It ${WENT[t.q]}. I think it’s shy.`, `His first kite ${WENT[t.q]}.`, 0.05);
  else if (seen) mark('aimed', `I flew my kite ${WHERE[where]} and it ${WENT[t.q]}. ${seen} stopped to look. I pretended not to notice.`, `${seen} watched him fly his kite.`, 0.35);
}
/** Whoever is out and near enough can't very well miss it. */
function watching(s: SimState): string | null {
  let near: { id: VillagerId; far: number } | null = null;
  for (const n of s.neighbours) {
    const far = hypot(n.x - s.body.x, n.y - s.body.y);
    if (!n.home && !n.down && far < 420 && (!near || far < near.far)) near = { id: n.id, far };
  }
  const m = near && s.folk?.[near.id];
  if (!near || !m) return null;
  m.thought = { text: 'Is that a KITE? Well I never.', n: m.thought.n + 1 };
  m.spirits = Math.min(1, m.spirits + 0.1);
  s.needs.social = Math.min(1, s.needs.social + 0.1);
  return villager(near.id).name;
}
/** Only one that has really flown is good enough for this, and he only does it the once. */
export function leaveKite(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const k = s.growth.kites;
  if (!k.kite || k.left || !s.lost?.grave || stageOf(s.lost, 'biscuit') < 4 || !k.goes.some((g) => g.q >= 4 && same(g.r, k.kite!.r)) || r.next() > 0.35) return;
  k.left = { r: k.kite.r, hours: s.hours };
  k.kite = null;
  think('This one’s yours. It knows the way up.');
  mark('aimed', 'I left my kite with Fergus, by the stone. It’s the one that flew. I can make another one, and he can’t.', 'He left his best kite at Fergus’s grave.', 0.3);
}
