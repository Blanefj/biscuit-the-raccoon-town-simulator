/**
 * The ferry hat, which he wished for. There is a post by the well with a peg on it and nothing on the peg, and nobody
 * mentions it. If he cares about Fergus's hat he may see what it is for. He dyes a bit of cloth, sews something tiny
 * and finds out what holds together. Once it is up, whoever passes thinks of Fergus, each in their own way and time.
 */
import { hypot } from './exact';
import type { Mark } from './growth';
import { warm } from './heart';
import { stageOf } from './loss';
import type { Rng } from './rng';
import type { SimState } from './state';
import type { Pt } from './town';
import { townsfolk, villager, type VillagerId } from './villagers';
import { windAt } from './weather';

export const HAT = { dye: ['moss', 'nettles', 'ivy'], stitches: ['tiny', 'big'], brim: ['narrow', 'wide'] } as const;
type Key = keyof typeof HAT;
export type Cut = { [K in Key]: (typeof HAT)[K][number] };
const KEYS = Object.keys(HAT) as Key[];
export const PEG: Pt = { x: 1082, y: 808 };

export interface Go { c: Cut; q: number; hours: number }
export interface Hat {
  /** Whether he has noticed the peg. */
  found: boolean;
  /** Finished, and not hung up yet. */
  ready: Cut | null;
  up: { c: Cut; since: number } | null;
  /** The wind has had it off. */
  fallen: boolean;
  goes: Go[]; known: { key: string; text: string }[]; made: number; righted: number;
  /** Who has seen it and when, who has told him what they thought, and what has been left beside it. */
  seen: Partial<Record<VillagerId, number>>; told: VillagerId[]; beside: { who: VillagerId; known: boolean }[];
  /** One morning it was wet. 1 while he hasn't noticed, 2 after. */
  worn: 0 | 1 | 2;
}
export const newHat = (): Hat => ({ found: false, ready: null, up: null, fallen: false, goes: [], known: [], made: 0, righted: 0, seen: {}, told: [], beside: [], worn: 0 });

/** What each goes like: 0 the wrong colour, 1 falls to bits, 2 flops, 3 a hat, 4 a good hat. */
export function sewn(c: Cut, care: number): number {
  if (c.dye === 'ivy') return 0;
  const hold = (c.stitches === 'tiny' ? 0.5 : 0.2) + care * 0.5;
  if (hold < 0.5) return 1;
  if (c.brim === 'wide' && hold < 0.85) return 2;
  return hold > 0.8 ? 4 : 3;
}
export const TURNED = ['a hat the colour of a puddle', 'two halves of a hat', 'a hat that flops like a pancake', 'a hat', 'a very good hat'] as const;
export const hatText = (c: Cut): string => `a tiny green hat with a ${c.brim} brim and ${c.stitches} stitches, dyed with ${c.dye}`;

const keen = (s: SimState): boolean => [...s.growth.interests.map((i) => i.name), ...s.growth.past].some((n) => /\bhats?\b/i.test(n));
/** It is only for Fergus, so there is nothing to do until he understands. And a peg is no use under water. */
const forFergus = (s: SimState): boolean => !s.me && s.lost?.who === 'fergus' && !!s.lost.grave && stageOf(s.lost, 'biscuit') === 4 && (s.calling?.drowned ?? null) === null;
export const canSew = (s: SimState): boolean => { const h = s.growth.hat; return h.found && forFergus(s) && !h.ready && !h.up && s.growth.stuff.cloth >= 1 && s.growth.stuff.string >= 1; };
export const canHang = (s: SimState): boolean => { const h = s.growth.hat; return forFergus(s) && (!!h.ready || (!!h.up && h.fallen)); };

const any = <T,>(r: Rng, from: readonly T[]): T => from[Math.floor(r.next() * from.length)]!;
const best = (h: Hat): Go | null => h.goes.reduce<Go | null>((b, t) => (!b || t.q >= b.q ? t : b), null);
const same = (a: Cut, b: Cut): boolean => KEYS.every((k) => a[k] === b[k]);
/** The first is whatever occurs to him. After that it is his best so far with one thing changed. */
export function nextHat(h: Hat, r: Rng): Cut {
  const b = best(h);
  if (!b) return { dye: any(r, HAT.dye), stitches: any(r, HAT.stitches), brim: any(r, HAT.brim) };
  const could = KEYS.flatMap((k) => HAT[k].filter((v) => v !== b.c[k]).map((v) => ({ ...b.c, [k]: v }) as Cut))
    .filter((n) => !h.goes.some((t) => same(t.c, n)) && !(h.known.some((x) => x.key === 'ivy') && n.dye === 'ivy'));
  return could.length ? any(r, could) : b.c;
}
function learn(h: Hat, t: Go): string | null {
  for (let i = h.goes.length - 1; i >= 0; i--) {
    const o = h.goes[i]!;
    const diff = KEYS.filter((k) => o.c[k] !== t.c[k]);
    if (diff.length !== 1 || o.q === t.q) continue;
    const k = diff[0]!;
    const [up, down] = t.q > o.q ? [t, o] : [o, t];
    const key = down.c.dye === 'ivy' ? 'ivy' : k;
    if (h.known.some((x) => x.key === key)) continue;
    const text = key === 'ivy' ? 'Ivy looks green and dyes like a puddle.' : k === 'stitches' ? `${up.c.stitches === 'tiny' ? 'Tiny' : 'Big'} stitches hold a tiny hat together better.` : `A ${up.c.brim} brim sits better on a tiny hat.`;
    h.known.push({ key, text });
    return text;
  }
  return null;
}

type Think = (line: string) => void;
/** Nobody tells him that it is there. */
export function spotPeg(s: SimState, mark: Mark): string | null {
  const h = s.growth.hat;
  const b = s.body;
  const hour = s.hours % 24;
  if (h.found || b.inside || b.pose === 'sleep' || hour < 7 || hour > 20 || !keen(s) || !forFergus(s) || hypot(b.x - PEG.x, b.y - PEG.y) > 130) return null;
  h.found = true;
  mark('aimed', 'There’s a post by the well with a peg on it, and nothing on the peg. It’s quite low down. Fergus always took his hat off when he stopped to talk to anybody, and then he never had anywhere to put it.', 'He noticed an empty peg by the well, and thought of Fergus’s hat.', 0.35);
  return 'A peg with nothing on it. …It’s hat height. Tiny hat height.';
}

export function sew(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const h = s.growth.hat;
  if (!canSew(s)) return;
  const { stuff, skills } = s.growth;
  const c = nextHat(h, r);
  stuff.cloth--;
  stuff.string--;
  h.made++;
  const t: Go = { c, q: sewn(c, Math.min(1, skills.building * 0.6 + h.made * 0.07)), hours: s.hours };
  const lesson = learn(h, t);
  h.goes = [...h.goes, t].slice(-12);
  if (t.q >= 3) {
    h.ready = c;
    think('That’s a hat. That’s HIS hat, only tiny. And green.');
    mark('aimed', `I’ve made it. It’s ${hatText(c)}. Fergus’s was blue. But Fergus was green, so it still matches.${h.made > 1 ? ` It took ${h.made} goes.` : ''} I tried it on my thumb and then I had to sit down for a bit.`, 'He finished a tiny green hat for Fergus.', 0.5);
    return;
  }
  think(t.q === 0 ? 'That isn’t green. That’s puddle.' : t.q === 1 ? 'It was a hat for nearly a minute.' : 'It’s asleep. The hat’s asleep.');
  if (lesson) mark('aimed', `Hat news. ${lesson}`, `He learned something about hats: ${lesson[0]!.toLowerCase()}${lesson.slice(1)}`, 0.15);
  else if (h.made === 1) mark('aimed', `I tried to sew a tiny hat for Fergus. I got ${TURNED[t.q]}. I’m not leaving that one. He’d be polite about it.`, `His first go at a tiny hat gave ${TURNED[t.q]}.`, 0);
}

export function hang(s: SimState, mark: Mark, think: Think): void {
  const h = s.growth.hat;
  if (h.ready) {
    h.up = { c: h.ready, since: s.hours };
    h.ready = null;
    h.fallen = false;
    for (const i of s.growth.interests) if (/\bhats?\b/i.test(i.name)) i.heat = Math.min(1, i.heat + 0.2);
    s.spirits = Math.min(1, s.spirits + 0.12);
    think('There. Now you’ve got somewhere to put it.');
    mark('aimed', 'I hung the hat on the peg by the well. I didn’t say anything. I had something ready to say, and it went. Then I stood there for as long as Fergus used to stand there, which was ages.', 'He left a tiny green hat by the well, for Fergus.', 0.6);
  } else if (h.up && h.fallen) {
    h.fallen = false;
    h.righted++;
    think('Up you go. Hold on this time.');
    if (h.righted === 1) mark('aimed', 'The wind had taken Fergus’s hat off its peg. I brushed it and put it back. He was always losing the real one in the river, so it’s being accurate.', 'He put the little hat back on its peg after the wind.', 0.2);
  }
}

/** What each of them thinks when they first see it, and what they say to him about it later on. */
const SEES: Record<VillagerId, string> = { marnie: 'Oh. That’s Fergus’s hat.', otto: 'Hm. …Hello, Fergus.', wren: 'Somebody’s made him a hat.', fergus: '', tam: 'That’s a small hat for a big peg.' };
const TELLS: Record<VillagerId, string> = {
  marnie: 'Marnie has seen the hat. Marnie said that Fergus used to buy two buns every morning, one for him and one for the river. Marnie still makes one too many. I’d wondered about that.',
  otto: 'Otto has seen the hat. Otto said that Fergus had the same library book for nineteen years, and brought it in every spring to have it stamped. Otto took his glasses off to tell me that, and then couldn’t find them.',
  wren: 'Wren has seen the hat. Wren once grew a pumpkin that wouldn’t go over the bridge, and Fergus rowed it across and called it madam the whole way. Wren doesn’t usually say that many words.',
  fergus: '',
  tam: 'Tam asked whose the little hat was, and I said Fergus’s. Tam never met him, and wanted to know if he’d have minded somebody new on his river. I said that he’d have told Tam where the good bits were.',
};
/** What they put beside it, some other day, without mentioning it. */
export const LEFT: Record<VillagerId, string> = { marnie: 'half a bun', otto: 'a page mark', wren: 'a sprig of something green', fergus: '', tam: 'a very good knot' };

/** Once a second: who is passing, what the wind is doing, and whether he is near enough to notice. */
export function stepHat(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const h = s.growth.hat;
  if (!h.up || !forFergus(s)) return;
  const hour = s.hours % 24;
  const b = s.body;
  const near = !b.inside && b.pose !== 'sleep' && hypot(b.x - PEG.x, b.y - PEG.y) < 130;
  if (!h.fallen && windAt(s) > 0.8 && !near && r.next() < 0.002) h.fallen = true;
  // Nobody was there, so nobody can say.
  if (!h.worn && !h.fallen && s.calling?.solved != null && s.hours - h.up.since > 24 * 9 && hour > 2 && hour < 3 && s.weather.kind !== 'rain' && s.weather.kind !== 'snow' && !near) h.worn = 1;
  if (!h.fallen && hour > 6 && hour < 22) for (const n of s.neighbours) {
    const m = s.folk?.[n.id];
    if (!m || n.down || n.home || hypot(n.x - PEG.x, n.y - PEG.y) > 170) continue;
    const at = h.seen[n.id];
    if (at === undefined) {
      h.seen[n.id] = s.hours;
      m.thought = { text: SEES[n.id], n: m.thought.n + 1 };
      if (n.id !== 'tam') m.memories.push({ hours: s.hours, act: 'hat', text: 'Somebody left a tiny hat by the well, for Fergus.', value: 0.4 });
    } else if (s.hours - at > 30 && !h.beside.some((x) => x.who === n.id) && r.next() < 0.004) h.beside.push({ who: n.id, known: near });
  }
  if (!near || s.doing?.id === 'vigil') return;
  if (h.worn === 1 && hour > 5) {
    h.worn = 2;
    think('It’s wet. It hasn’t rained.');
    mark('aimed', 'Fergus’s hat was wet when I came past, on the inside, and it hasn’t rained. It was on the peg, but it was on the wrong way round. I’ve turned it back. I don’t mind if somebody tried it on. I’d just like to know how small their head is.', 'He found the little hat wet inside, though it hadn’t rained.', -0.1);
    return;
  }
  const fresh = h.beside.find((x) => !x.known);
  if (fresh) {
    fresh.known = true;
    think('That wasn’t there before.');
    s.spirits = Math.min(1, s.spirits + 0.04);
    mark('aimed', `Somebody has left ${LEFT[fresh.who]} next to Fergus’s hat. ${['It wasn’t me. I’ve checked, by thinking.', 'That’s two things now. It’s getting to be a place.', 'I’m not going to ask who. I think that’s how it works.'][h.beside.filter((x) => x.known).length - 1] ?? 'I had to move the others up a bit.'}`, `Somebody left ${LEFT[fresh.who]} beside the little hat.`, 0.3);
  }
}

/** They have seen it, and now they've stopped to talk to him. */
export function speakOfHat(s: SimState, who: VillagerId, mark: Mark, think: Think): void {
  const h = s.growth.hat;
  if (!h.up || h.seen[who] === undefined || h.told.includes(who) || !TELLS[who] || !forFergus(s)) return;
  h.told.push(who);
  warm(s, who, 0.04);
  s.needs.social = Math.min(1, s.needs.social + 0.15);
  think('You saw it. You saw the hat.');
  const everyone = townsfolk(s).filter((v) => v.id !== 'fergus' && !s.neighbours.find((n) => n.id === v.id)?.down).every((v) => h.told.includes(v.id));
  mark('aimed', `${TELLS[who]}${everyone ? ' That’s everybody, now. Everybody’s got a bit of him.' : ''}`, `${villager(who).name} talked to him about ${who === 'tam' ? 'the little hat' : 'Fergus, because of the little hat'}.`, everyone ? 0.7 : 0.4);
}
