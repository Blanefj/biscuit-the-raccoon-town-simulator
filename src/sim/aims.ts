import { soften, upset, warm } from './heart';
import { stageOf } from './loss';
import { goesDown, WAYS, type Way } from './well';
import { lookFor, nextTest, strike } from './notebook';
import { glimpses } from './murk';
import { visions } from './nights';
import { called, owesNote, knows as hasFriend } from './friend';
import { answered, gatherNotes, keepNote } from './notes';
import type { Activity, Outcome } from './activities';
import { plain } from './crafts';
import { hypot, pow } from './exact';
import type { Mark } from './growth';
import type { Pose } from './poses';
import type { Rng } from './rng';
import { SPOTS, type SpotId } from './spots';
import type { Doing, SimState } from './state';
import { villager, VILLAGERS, townsfolk, type VillagerId } from './villagers';

/**
 * What he wants, beyond the next hour. An aim is a handful of small acts (get, give, leave, bury, look, ask, try) done
 * over hours or days. Nothing here says how one turns out: things he puts down really lie there, whoever comes by may
 * really take them, seeds grow if they are seeds, and people like what they like. What he finds is what he acts on next.
 */
export const KINDS = ['bun', 'cheese', 'berries', 'carrot', 'flower', 'acorn', 'stone', 'feather', 'button', 'note'] as const;
export type Kind = (typeof KINDS)[number];
export const ACTS = ['get', 'give', 'leave', 'bury', 'look', 'ask', 'try', 'drop'] as const;
export type Act = (typeof ACTS)[number];
/** Out of doors, where things can lie about. */
export const GROUND = ['porch', 'laneBench', 'parkBench', 'oakShade', 'oakRoots', 'plaza', 'well', 'flowers', 'cabbages', 'dockEnd', 'dockSide', 'bridge', 'riverbank', 'hilltop', 'meadow', 'woodsWest', 'woodsNorth', 'woodsEast', 'woodsSouth'] as const satisfies readonly SpotId[];
export type Ground = (typeof GROUND)[number];
const SOFT: readonly Ground[] = ['porch', 'oakRoots', 'flowers', 'cabbages', 'riverbank', 'hilltop', 'meadow', 'woodsWest', 'woodsNorth', 'woodsSouth'];
export const TRIES = ['sit', 'peer', 'dig', 'dance', 'toss', 'stargaze', 'sniff', 'cheer', 'wave', 'read'] as const satisfies readonly Pose[];

export interface AimStep { do: Act; what: Kind | null; who: VillagerId | null; where: Ground | null; pose: (typeof TRIES)[number] | null; think: string; /** In-game hours to let pass first. */ wait: number }
export interface Scheme { name: string; why: string; steps: AimStep[] }
export interface Aim extends Scheme {
  id: number; /** What kind of idea it was, so that he looks for a different one next. */ key: string;
  at: number; tries: number; began: number; touched: number;
  /** The disappearance or the present he is trying to get to the bottom of. */
  puzzle: number | null; asked: VillagerId[];
  /** Whom a present is said to be from, when he is matchmaking. */
  from: VillagerId | null;
}
export interface Lying { id: number; kind: Kind; spot: Ground; by: VillagerId | 'biscuit'; for: VillagerId | 'biscuit' | null; since: number; buried: boolean; /** 0 as it was put down, 1 a sprout, 2 grown. */ stage: 0 | 1 | 2; grown: number; seen: boolean; says?: string }
/** What became of something. He is not told: he has to notice, and then find out. */
export interface Gone { id: number; kind: Kind; spot: Ground; by: VillagerId | 'fish' | 'wind'; hours: number; seen: boolean }
export interface Urge { kind: 'missing' | 'gift' | 'amends' | 'thanks' | 'cheer' | 'share' | 'hide'; who: VillagerId | null; what: Kind | null; spot: Ground | null; id: number | null; since: number }
export interface Known { key: string; text: string; hours: number; yes: boolean }
export interface Doings {
  aim: Aim | null; /** One that came to him from outside while he was hatching a plan. */ scheme: Scheme | null; past: { key: string; name: string; done: boolean; hours: number }[]; last: number;
  bag: Kind[]; lying: Lying[]; gone: Gone[]; urges: Urge[]; known: Known[];
  /** How a present went down, as far as he has seen. */
  tastes: Record<string, number>;
  owe: Partial<Record<VillagerId, number>>; cross: Partial<Record<VillagerId, number>>; cheered: Partial<Record<VillagerId, number>>;
}
export const newDoings = (hours: number): Doings => ({ aim: null, scheme: null, past: [], last: hours - 10, bag: [], lying: [], gone: [], urges: [], known: [], tastes: {}, owe: {}, cross: {}, cheered: {} });

const A: Record<Kind, string> = { bun: 'a bun', cheese: 'a bit of cheese', berries: 'some berries', carrot: 'a carrot', flower: 'a flower', acorn: 'an acorn', stone: 'a good stone', feather: 'a feather', button: 'a button', note: 'a note' };
const THE: Record<Kind, string> = { bun: 'the bun', cheese: 'the cheese', berries: 'the berries', carrot: 'the carrot', flower: 'the flower', acorn: 'the acorn', stone: 'the stone', feather: 'the feather', button: 'the button', note: 'the note' };
const AT: Record<Ground, string> = {
  porch: 'by his front door', laneBench: 'by the bench on the lane', parkBench: 'by the park bench', oakShade: 'under the oak', oakRoots: 'among the oak roots', plaza: 'on the plaza', well: 'by the well', flowers: 'by the flower bed', cabbages: 'by the cabbages', dockEnd: 'at the end of the dock',
  dockSide: 'on the dock', bridge: 'on the bridge', riverbank: 'on the riverbank', hilltop: 'on top of the hill', meadow: 'in the meadow', woodsWest: 'at the west edge of the woods', woodsNorth: 'at the north edge of the woods', woodsEast: 'at the east edge of the woods', woodsSouth: 'at the south edge of the woods',
};
export const itemName = (k: Kind): string => A[k];
export const placeName = (g: Ground): string => AT[g];
const my = (g: Ground): string => AT[g].replace('his', 'my');
const name = (id: VillagerId): string => villager(id).name;
const FOOD: readonly Kind[] = ['bun', 'cheese', 'berries', 'carrot'];
/** Which of them are seeds. He has no idea. */
const SEEDS: readonly Kind[] = ['berries', 'acorn', 'flower', 'carrot'];
const plural = (k: Kind): string => ({ bun: 'buns', cheese: 'cheese', berries: 'berries', carrot: 'carrots', flower: 'flowers', acorn: 'acorns', stone: 'stones', feather: 'feathers', button: 'buttons', note: 'notes' })[k];

/** Where each thing comes from, and how likely he is to come away with one. */
const SOURCE: Record<Kind, { at: SpotId | 'woods'; pose: Pose; chance: number; label: string; shop?: 'bakery' | 'market'; missed: string }> = {
  bun: { at: 'bakeryCounter', pose: 'peer', chance: 1, shop: 'bakery', label: 'getting a bun, and not eating it', missed: 'Gone.' }, cheese: { at: 'stallCheese', pose: 'peer', chance: 1, shop: 'market', label: 'choosing some cheese for later', missed: 'Gone.' },
  berries: { at: 'woods', pose: 'sniff', chance: 0.85, label: 'picking berries to keep', missed: 'I found some. Then I ate them. Start again.' }, carrot: { at: 'carrots', pose: 'dig', chance: 0.75, label: 'borrowing a carrot', missed: 'Somebody’s coming! Act like a cabbage.' },
  flower: { at: 'flowers', pose: 'sniff', chance: 0.95, label: 'choosing a flower', missed: 'That one had a bee in it.' }, acorn: { at: 'oakRoots', pose: 'dig', chance: 0.8, label: 'hunting for acorns', missed: 'The squirrels have been. Typical.' },
  stone: { at: 'riverbank', pose: 'peer', chance: 0.9, label: 'looking for a good stone', missed: 'These are all quite bad stones.' }, feather: { at: 'woods', pose: 'peer', chance: 0.6, label: 'looking for a feather', missed: 'No feathers. The birds are keeping them on.' },
  button: { at: 'cafeBins', pose: 'dig', chance: 0.5, label: 'searching the bins for a button', missed: 'No button. Half a scone, though.' }, note: { at: 'porch', pose: 'read', chance: 1, label: 'writing a note', missed: 'I can’t spell it.' },
};
/** What they really like. He finds out by giving. */
const TASTES: Record<VillagerId, Record<Kind, number>> = {
  marnie: { bun: -0.1, cheese: 0.4, berries: 0.7, carrot: 0.3, flower: 0.9, acorn: -0.2, stone: -0.1, feather: 0.3, button: 0.5, note: 0.6 },
  otto: { bun: 0.6, cheese: 0.5, berries: 0.3, carrot: 0, flower: -0.2, acorn: 0.3, stone: 0.4, feather: 0.8, button: 0.2, note: 0.9 },
  wren: { bun: 0.7, cheese: 0.3, berries: 0.6, carrot: -0.6, flower: -0.4, acorn: 0.8, stone: -0.2, feather: 0.4, button: 0.1, note: 0.5 },
  fergus: { bun: 0.5, cheese: 0.6, berries: 0.2, carrot: -0.1, flower: 0.2, acorn: 0, stone: 0.8, feather: 0.5, button: 0.7, note: 0.4 },
  tam: { bun: 0.6, cheese: -0.2, berries: 0.4, carrot: 0.1, flower: 0.1, acorn: 0.2, stone: 0.5, feather: 0.3, button: 0.9, note: 0.6 },
};
const DISLIKED: Partial<Record<string, string>> = { 'wren:flower': 'It was one of Wren’s own flowers', 'wren:carrot': 'It was one of Wren’s own carrots', 'otto:flower': 'It made Otto sneeze', 'marnie:bun': 'Marnie had made it herself' };
const REPLIES: Record<VillagerId, readonly string[]> = {
  marnie: ['Come by before four. I’ll keep a warm one back.', 'You spelt bun with two Ns. I liked it.', 'I’ve put your note up by the oven.'], otto: ['Received with thanks. No fine is due.', 'A good letter. The ending surprised me.', 'I’ve filed this under B, for you.'],
  wren: ['There’s mud on this. Good. That’s how I knew it was you.', 'The pumpkins say hello back.', 'Come and see the slugs some time.'], fergus: ['Read it to the river. It approved.', 'My knees say rain. Bring a hat.', 'Nobody’s written to me since the ferry stopped.'],
  tam: ['First post I’ve had in years. I didn’t know I had an address.', 'Kettle’s on. It’s always on.', 'I’ve pinned this up over the bed.'],
};
const step = (act: Act, think: string, o: Partial<AimStep> = {}): AimStep => ({ do: act, what: null, who: null, where: null, pose: null, wait: 0, think, ...o });
const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const one = <T,>(r: Rng, from: readonly T[]): T => from[Math.floor(r.next() * from.length)]!;
const knows = (g: Doings, key: string): Known | undefined => g.known.find((k) => k.key === key);
/** Where a thing lies: beside the spot, not under his feet. */
export function lies(l: Pick<Lying, 'spot' | 'id'>): { x: number; y: number } {
  const p = SPOTS[l.spot];
  const side = l.spot === 'riverbank' || l.spot === 'woodsEast' ? -1 : 1;
  return { x: p.x + side * (18 + (l.id % 4) * 14), y: p.y + 6 + (l.id % 3) * 5 };
}

function found(s: SimState, key: string, yes: boolean, text: string, note: string, mark: Mark): void {
  const g = s.growth.doings;
  const old = knows(g, key);
  if (old?.yes === yes) { old.hours = s.hours; return; }
  if (old) g.known.splice(g.known.indexOf(old), 1);
  g.known.push({ key, text, hours: s.hours, yes });
  if (g.known.length > 24) g.known.shift();
  mark('aimed', text, note, 0.45);
}
function urge(s: SimState, u: Partial<Urge> & Pick<Urge, 'kind'>): void {
  const g = s.growth.doings;
  if (g.urges.some((x) => x.kind === u.kind && x.who === (u.who ?? null) && x.id === (u.id ?? null))) return;
  g.urges.push({ who: null, what: null, spot: null, id: null, ...u, since: s.hours });
  if (g.urges.length > 6) g.urges.shift();
}
const cheerUp = (s: SimState, who: VillagerId, by: number): void => { const m = s.folk?.[who]; if (m) m.spirits = clamp(m.spirits + by, -1); };

// ---- What the world does with what he leaves in it ---------------------------------------------------------
/** Once an in-game hour. */
export function settle(s: SimState, r: Rng, mark: Mark): void {
  const g = s.growth.doings;
  const wet = s.weather.kind === 'rain';
  gatherNotes(s);
  const lose = (l: Lying, by: Gone['by']): void => {
    g.lying.splice(g.lying.indexOf(l), 1);
    if (l.by === 'biscuit') { g.gone.push({ id: l.id, kind: l.kind, spot: l.spot, by, hours: s.hours, seen: false }); if (g.gone.length > 12) g.gone.shift(); }
  };
  for (const l of [...g.lying]) {
    const age = s.hours - l.since;
    if (l.buried) {
      if (SEEDS.includes(l.kind) && l.stage < 2) { l.grown += wet ? 2.5 : 1; const now = l.grown > 64 ? 2 : l.grown > 18 ? 1 : 0; if (now !== l.stage) { l.stage = now; l.seen = false; } }
      if (age > 24 * 30) lose(l, 'wind');
      continue;
    }
    const at = lies(l);
    const near = s.neighbours.filter((n) => !n.home && !n.down && hypot(n.x - at.x, n.y - at.y) < (l.for === n.id ? 420 : 210));
    const meant = near.find((n) => n.id === l.for && !n.down);
    if (meant) {
      lose(l, meant.id);
      warm(s, meant.id, 0.04);
      soften(s, meant.id);
      g.owe[meant.id] = (g.owe[meant.id] ?? 0) + 0.35 + Math.max(0, TASTES[meant.id][l.kind]) * 0.5;
      cheerUp(s, meant.id, 0.4);
      g.gone.at(-1)!.seen = true;
      if (l.kind === 'note') g.lying.push({ id: s.growth.nextId++, kind: 'note', spot: 'porch', by: meant.id, for: 'biscuit', since: s.hours, buried: false, stage: 0, grown: 0, seen: false, says: one(r, REPLIES[meant.id]) });
      continue;
    }
    if (l.by !== 'biscuit') { if (age > 24 * 6) lose(l, 'wind'); continue; }
    const thief = FOOD.includes(l.kind) || l.kind === 'button' ? near.find((n) => TASTES[n.id][l.kind] > 0.25) : undefined;
    if (thief && r.next() < 0.3) { lose(l, thief.id); cheerUp(s, thief.id, 0.25); }
    else if (FOOD.includes(l.kind) && l.spot.startsWith('dock') && r.next() < (l.kind === 'cheese' ? 0.35 : l.kind === 'bun' ? 0.2 : 0.04)) lose(l, 'fish');
    else if (r.next() < (l.kind === 'feather' ? 0.05 : l.kind === 'note' && wet ? 0.3 : l.kind === 'stone' ? 0 : FOOD.includes(l.kind) ? 0.012 : 0.003)) lose(l, 'wind');
  }
  if (g.lying.length > 22) g.lying.splice(0, g.lying.length - 22);

  const hour = s.hours % 24;
  for (const { id } of townsfolk(s)) {
    g.cross[id] = Math.max(0, (g.cross[id] ?? 0) - 0.004);
    // Kindness comes back, but not at once, and nobody says who it was.
    if ((g.owe[id] ?? 0) >= 0.7 && hour > 8 && hour < 18 && !wet && r.next() < 0.05) {
      g.owe[id]! -= 0.7;
      const likes = KINDS.filter((k) => k !== 'note' && k !== 'stone');
      g.lying.push({ id: s.growth.nextId++, kind: one(r, likes), spot: 'porch', by: id, for: 'biscuit', since: s.hours, buried: false, stage: 0, grown: 0, seen: false });
    }
  }
  g.urges = g.urges.filter((u) => s.hours - u.since < 72);
  // A plan that never gets anywhere is let go in the end, and he remembers that too.
  if (g.aim && s.doing?.id !== 'aim' && s.hours - g.aim.touched > 48 + g.aim.steps[g.aim.at]!.wait) giveUp(s, mark);
}
function giveUp(s: SimState, mark: Mark): void {
  const g = s.growth.doings;
  const a = g.aim!;
  close(s, false);
  mark('aimed', `I’ve given up on my plan to ${mineOf(a.name)}. It was a good plan. The world wasn’t ready.`, `He gave up on his plan to ${a.name}.`, -0.15);
}
const mineOf = (t: string): string => t.replace(/\bhis\b/g, 'my').replace(/\bhim\b/g, 'me').replace(/\bhe’s\b/g, 'I’m').replace(/\bhe\b/g, 'I');
export const aimName = (a: Pick<Aim, 'name'>): string => mineOf(a.name);
function close(s: SimState, done: boolean): void {
  const g = s.growth.doings;
  const a = g.aim!;
  g.past.push({ key: a.key, name: a.name, done, hours: s.hours });
  if (g.past.length > 40) g.past.shift();
  g.aim = null;
  g.last = s.hours;
}

/** Once a second while he is out and about: does anything catch his eye? Returns what he thinks, if so. */
export function lookAbout(s: SimState, mark: Mark): string | null {
  const g = s.growth.doings;
  const b = s.body;
  if (b.inside || b.pose === 'sleep') return null;
  const near = (p: { x: number; y: number }, d: number): boolean => hypot(p.x - b.x, p.y - b.y) < d;
  for (const l of g.lying) {
    if (l.seen || !near(lies(l), 95)) continue;
    l.seen = true;
    if (l.by === 'biscuit') {
      if (l.stage > 0) return grew(s, l, mark);
      continue;
    }
    g.lying.splice(g.lying.indexOf(l), 1);
    if (l.says) {
      answered(s, l.by, l.says);
      mark('aimed', `${name(l.by)} wrote back to me! It said: “${l.says}”`, `${name(l.by)} wrote back to him: “${l.says}”`, 0.45);
      s.spirits = clamp(s.spirits + 0.3, -1);
      return `A note! For ME! “${l.says}”`;
    }
    if (g.bag.length < 4) g.bag.push(l.kind);
    urge(s, { kind: 'gift', who: l.by, what: l.kind, spot: l.spot, id: l.id });
    mark('aimed', `Somebody left ${A[l.kind]} ${my(l.spot)}, and didn’t say who. I intend to find out.`, `Somebody left ${A[l.kind]} ${AT[l.spot]} for him.`, 0.4);
    return `${A[l.kind][0]!.toUpperCase()}${A[l.kind].slice(1)}? Who left that?`;
  }
  for (const x of g.gone) {
    if (x.seen || !near(lies(x), 80)) continue;
    x.seen = true;
    // Part of a test, so it goes in the notebook when he comes to look.
    if (g.aim?.key.startsWith('book:') && g.aim.steps[g.aim.at]?.where === x.spot && x.hours > g.aim.began) continue;
    urge(s, { kind: 'missing', what: x.kind, spot: x.spot, id: x.id });
    strike(s, { of: 'taken', spot: x.spot, what: x.kind });
    // So much for saving it.
    if (g.aim?.key.startsWith('stash:') && g.aim.at === g.aim.steps.length - 1 && g.aim.steps[g.aim.at]!.where === x.spot) close(s, false);
    mark('aimed', `${THE[x.kind][0]!.toUpperCase()}${THE[x.kind].slice(1)} I left ${my(x.spot)} ${x.kind === 'berries' ? 'have' : 'has'} GONE. ${x.kind === 'berries' ? 'They' : 'It'} didn’t walk off by ${x.kind === 'berries' ? 'themselves' : 'itself'}. I checked the ground for little feet.`, `He noticed that ${THE[x.kind]} he left ${AT[x.spot]} ${x.kind === 'berries' ? 'were' : 'was'} gone.`, -0.1);
    return `Wait. Where ${x.kind === 'berries' ? 'are' : 'is'} my ${x.kind}?`;
  }
  // He can tell when a neighbour isn't themselves.
  for (const n of s.neighbours) {
    const m = s.folk?.[n.id];
    if (!m || n.home || n.down || s.friends[n.id] < 0.2 || s.hours - (g.cheered[n.id] ?? -999) < 24 * 9 || !near(n, 150)) continue;
    if (m.spirits > -0.2 && m.needs.fun > 0.08 && m.needs.social > 0.08) continue;
    g.cheered[n.id] = s.hours;
    urge(s, { kind: 'cheer', who: n.id });
    return `${name(n.id)} looks a bit flat today.`;
  }
  return null;
}
function grew(s: SimState, l: Lying, mark: Mark): string {
  const what = { berries: 'a berry bush', acorn: 'a tiny oak', flower: 'more flowers', carrot: 'a carrot top' }[l.kind as 'berries'] ?? 'something';
  if (l.stage === 2) mark('aimed', `The ${l.kind === 'acorn' ? 'acorn' : plural(l.kind)} I buried ${my(l.spot)}: it’s ${what} now. I did that. Me and the rain.`, `${what[0]!.toUpperCase()}${what.slice(1)} grew where he buried ${A[l.kind]}, ${AT[l.spot]}.`, 0.5);
  s.spirits = clamp(s.spirits + 0.25, -1);
  found(s, `grows:${l.kind}`, true, `If you bury ${plural(l.kind)}, they come up. I’ve seen it.`, `He found out that ${plural(l.kind)} grow if you bury them.`, mark);
  return l.stage === 1 ? 'Something’s coming UP! I put that there!' : `It’s ${what}!`;
}
/** Things he does that other people mind, or that come up in conversation. */
export function noted(s: SimState, r: Rng, d: Doing, mark: Mark): void {
  const g = s.growth.doings;
  if (d.id === 'carrot') pinched(s, r);
  if (d.id === 'chat' && d.who && d.who !== s.lost?.who && (g.cross[d.who] ?? 0) > 0.3 && !g.urges.some((u) => u.kind === 'amends')) {
    urge(s, { kind: 'amends', who: d.who });
    const what = `${name(d.who)} asked me about the missing carrots. I said “what carrots?” with a carrot face. I feel bad about it.`;
    const note = `${name(d.who)} is cross with him about the carrots.`;
    if (!upset(s, d.who, 'his', 'the carrots', what, note, mark)) mark('aimed', what, note, -0.35);
  }
}
function pinched(s: SimState, r: Rng): void {
  const wren = s.neighbours.find((n) => n.id === 'wren')!;
  const seen = !wren.home && hypot(wren.x - SPOTS.carrots.x, wren.y - SPOTS.carrots.y) < 420;
  if (r.next() < (seen ? 0.7 : 0.25)) s.growth.doings.cross.wren = clamp((s.growth.doings.cross.wren ?? 0) + 0.2);
}

// ---- Having an idea ------------------------------------------------------------------------------------------
export const readyToScheme = (s: SimState): boolean => { const g = s.growth.doings; return !g.aim && s.hours - g.last > (g.urges.length ? 1 : 3); };
/** Some things he has to get to the bottom of himself, because only he knows what he saw. */
export const puzzled = (g: Doings): boolean => g.urges.some((u) => u.kind === 'missing' || u.kind === 'gift' || u.kind === 'amends');

/** Whether his notebook gets the next go. He has the rest of his life to be getting on with too. */
export const testDue = (s: SimState): boolean => !!s.growth.book?.asking && s.growth.book.asking.matter.of !== 'rain' && !s.growth.doings.past.slice(-2).some((p) => p.key.startsWith('book:'));

type Idea = Scheme & { key: string; puzzle?: number; from?: VillagerId; want: number; urge?: Urge };
/** What he would give somebody: whatever has gone down well, or something he hasn't tried yet. */
function present(s: SimState, r: Rng, who: VillagerId): Kind {
  const g = s.growth.doings;
  const v = (k: Kind): number => (g.tastes[`${who}:${k}`] ?? 0.35) + (g.bag.includes(k) ? 0.25 : 0) + r.next() * 0.45;
  return KINDS.filter((k) => k !== 'note').map((k) => ({ k, v: v(k) })).sort((a, b) => b.v - a.v)[0]!.k;
}
const wanting = (s: SimState, k: Kind, think: string): AimStep[] => (s.growth.doings.bag.includes(k) ? [] : [step('get', think, { what: k })]);

export function ideas(s: SimState, r: Rng): Idea[] {
  const g = s.growth.doings;
  const out: Idea[] = [];
  const pals = townsfolk(s).map((v) => v.id);
  const keen = (t: string): number => Math.max(0, ...s.growth.interests.filter((i) => i.theme === t).map((i) => i.heat));
  const suspects = (not: readonly VillagerId[] = []): VillagerId[] => pals.filter((p) => !not.includes(p)).map((p) => ({ p, v: r.next() + s.friends[p] * 0.5 })).sort((a, b) => b.v - a.v).map(({ p }) => p);

  for (const u of g.urges) {
    if (u.kind === 'missing' && u.spot && u.what) {
      out.push({ key: 'who-took', want: 3, urge: u, puzzle: u.id!, name: `find out who took the ${u.what}`, why: `I left ${A[u.what]} ${my(u.spot)}, and now I haven’t.`,
        steps: [step('look', 'Clues. Crumbs are clues.', { where: u.spot }), step('ask', 'I’m just asking EVERYBODY. No reason.', { who: suspects()[0]! })] });
    } else if (u.kind === 'gift' && u.what && u.spot) {
      out.push({ key: `who-gave:${u.who}`, want: 3, urge: u, puzzle: u.id!, name: `find out who left ${A[u.what]}`, why: 'Somebody was kind to me and got away with it.', steps: [step('ask', 'Did you leave something somewhere? For somebody? Who is me?', { who: suspects()[0]! })] });
    } else if (u.who && ['amends', 'thanks', 'cheer', 'share'].includes(u.kind)) {
      const k = u.kind === 'amends' && r.next() < 0.7 ? one(r, (['bun', 'berries', 'acorn', 'button'] as const).filter((x) => (g.tastes[`${u.who}:${x}`] ?? 0) >= 0).concat('button')) : present(s, r, u.who);
      const n = name(u.who);
      const T = { amends: [`make it up to ${n}`, `${n}’s cross with me, and ${n}’s right.`, 'Sorry. This is a sorry one.'], thanks: [`thank ${n} properly`, `It was ${n} all along!`, 'I found you out. Thank you.'], cheer: [`cheer ${n} up`, `${n} looked flat, and I’ve got ideas.`, 'I brought you this. No reason. You.'], share: [`leave something out for ${n} on purpose`, `If ${n}’s going to take my things, it might as well be a present.`, 'There. Now it isn’t stealing.'] }[u.kind as 'amends']!;
      out.push({ key: `${u.kind}:${u.who}`, want: u.kind === 'cheer' ? 0.9 : 2.4, urge: u, name: T[0]!, why: T[1]!,
        steps: [...wanting(s, k, `${n} might like ${A[k]}.`), u.kind === 'share' ? step('leave', T[2]!, { what: k, where: one(r, ['laneBench', 'plaza', 'parkBench'] as const), who: u.who }) : step('give', T[2]!, { what: k, who: u.who })] });
    } else if (u.kind === 'hide' && u.what) {
      const where = one(r, SOFT);
      out.push({ key: 'hide', want: 2, urge: u, name: `hide ${A[u.what]} where nobody will look`, why: 'I’m not cross. I’m just going underground.', steps: [...wanting(s, u.what, 'This one’s mine. MINE mine.'), step('bury', 'Nobody saw. The tree saw.', { what: u.what, where }), step('look', 'Is it still there? I have to know.', { where, wait: 30 })] });
    }
  }

  // Does it grow? He can only find out by burying one.
  for (const k of KINDS) {
    if (k === 'note' || knows(g, `grows:${k}`) || g.lying.some((l) => l.buried && l.kind === k)) continue;
    const where = one(r, SOFT);
    out.push({ key: `grow:${k}`, want: 0.55 + keen('plants') * 0.6 + (FOOD.includes(k) ? keen('food') * 0.5 : 0), name: `find out if ${plural(k)} grow${k === 'cheese' ? 's' : ''}`, why: `Seeds grow. ${plural(k)[0]!.toUpperCase()}${plural(k).slice(1)} might. Has anybody checked?`,
      steps: [...wanting(s, k, `I need ${A[k]}. For science.`), step('bury', 'Goodnight. Grow well.', { what: k, where }), step('look', 'Anything? ANYTHING?', { where, wait: 14 }), step('look', 'Last look. I’ll be very quiet.', { where, wait: 18 })] });
  }
  for (const who of pals) {
    if (s.friends[who] < 0.03) continue;
    const k = present(s, r, who);
    const tried = g.tastes[`${who}:${k}`];
    out.push({ key: `give:${who}:${k}`, want: 0.35 + s.friends[who] * 0.55, name: tried === undefined ? `find out if ${name(who)} likes ${plural(k)}` : `take ${name(who)} ${A[k]}`, why: tried === undefined ? 'I don’t know, and I can’t ask, because then it isn’t a surprise.' : `Last time, ${name(who)}’s whole face changed.`,
      steps: [...wanting(s, k, `One of these for ${name(who)}. And none for me. Fine.`), step('give', 'Close your eyes. Open your paws.', { what: k, who })] });
    out.push({ key: `letter:${who}`, want: 0.35 + keen('stories') * 0.6 + s.friends[who] * 0.3, name: `write to ${name(who)} and see if ${name(who)} writes back`, why: 'If you leave words somewhere, sometimes more words come back.',
      steps: [step('get', 'Dear… no. Hello… no. OI. No.', { what: 'note' }), step('leave', 'Now I walk away as if I’ve never seen a note before.', { what: 'note', who, where: { marnie: 'laneBench', otto: 'laneBench', wren: 'cabbages', fergus: 'dockSide', tam: 'riverbank' }[who] as Ground })] });
  }
  // Whoever writes to him. He goes up the hill to leave it, since that is as far out as he can get.
  if (hasFriend(s)) { const f = s.growth.friend; const owes = owesNote(s); out.push({ key: `pen:${Math.floor(f.heard)}`, want: owes ? 2.2 : f.ask ? 0.7 : 0.3, name: `leave a note on the hill for ${called(s)}`, why: owes ? 'They wrote to me. If you get a letter, you write back.' : 'I’ve thought of something I want to ask them.',
    steps: [step('get', 'Dear you. No. Dear… yes. I know what to put.', { what: 'note' }), step('leave', 'This is as far out as I can get it. The rest is up to them.', { what: 'note', where: 'hilltop' })] }); }
  // Something nice for later, left where anybody might find it. It hasn't crossed his mind that anybody might.
  const later = one(r, ['bun', 'cheese', 'berries'] as const);
  const nook = one(r, ['laneBench', 'parkBench', 'oakShade', 'well', 'plaza', 'cabbages'] as const);
  if (!knows(g, 'hiding')) out.push({ key: `stash:${later}`, want: 0.7 + keen('food') * 0.5, name: `save ${A[later]} for tomorrow`, why: 'Tomorrow me is always hungry, and nobody ever thinks of him.',
    steps: [...wanting(s, later, 'This is for tomorrow. Not now. TOMORROW.'), step('leave', 'Nobody will touch it. Why would anybody touch it?', { what: later, where: nook }), step('look', 'It’s tomorrow! Lunch!', { where: nook, wait: 14 })] });
  // Two people who hardly speak, and a raccoon with a plan.
  const pairs = pals.flatMap((a) => pals.filter((b) => b !== a).map((b) => ({ a, b, bond: s.folk?.[b]?.friends[a] ?? 1 }))).sort((x, y) => x.bond - y.bond);
  const pair = pairs[Math.floor(r.next() * 3)];
  if (pair && pair.bond < 0.5 && s.friends[pair.a] > 0.2 && s.friends[pair.b] > 0.2) {
    const k = present(s, r, pair.b);
    out.push({ key: `match:${pair.a}:${pair.b}`, want: 0.7, from: pair.a, name: `make ${name(pair.a)} and ${name(pair.b)} friends`, why: `They’re both my friends. They ought to be each other’s. It’s just adding up.`, steps: [...wanting(s, k, `This is going to be from ${name(pair.a)}. ${name(pair.a)} doesn’t know that.`), step('give', `It’s not from me. It’s from ${name(pair.a)}. I’m only the post.`, { what: k, who: pair.b })] });
  }
  for (const k of ['cheese', 'bun', 'berries', 'carrot'] as const) if (!knows(g, `fish:${k}`)) out.push({ key: `fish:${k}`, want: 0.5 + keen('water') * 0.7, name: `find out if the fish likes ${plural(k)}`, why: 'The fish knows something about me. I’d like to know something about the fish.',
    steps: [...wanting(s, k, 'Fish food. Not me food.'), step('leave', 'It’s for you. I’m not looking. I’m looking a bit.', { what: k, where: 'dockEnd' }), step('look', 'Well? Did you?', { where: 'dockEnd', wait: 7 })] });
  // The big questions, tried out with a stone.
  const deep = s.growth.self.find((b) => b.about === 'world' || b.about === 'time');
  const where = one(r, ['woodsEast', 'woodsWest', 'hilltop', 'bridge'] as const);
  if (deep && !g.known.some((k) => k.key.startsWith('still:'))) out.push({ key: `still:${where}`, want: 0.85, name: 'find out if things stay put when nobody’s looking', why: 'If my town only happens when somebody looks, a stone would know.',
    steps: [step('get', 'It has to be a stone I’d recognise.', { what: 'stone' }), step('leave', 'Stay. I’m going to stop looking at you NOW.', { what: 'stone', where }), step('look', 'Don’t tell me. Let me guess. Right, tell me.', { where, wait: 22 })] });
  const collect = one(r, ['feather', 'button', 'stone', 'acorn'] as const);
  out.push({ key: `collect:${collect}`, want: 0.5 + keen('digging') * 0.3, name: `start a collection of ${plural(collect)}`, why: `One of a thing is just a thing. Three ${plural(collect)} is a MUSEUM.`, steps: [0, 1, 2].flatMap((i) => [step('get', ['Number one.', 'Another! Different, but the same.', 'The best one yet. They’re all the best one yet.'][i]!, { what: collect }), step('leave', ['Exhibit one.', 'Exhibit two. Please don’t touch.', 'The museum is open.'][i]!, { what: collect, where: 'porch' })]) });
  out.push(...aboutTheWell(s, r));
  const bush = g.lying.find((l) => l.stage === 2);
  if (bush) out.push({ key: `visit:${bush.id}`, want: 0.45, name: `see how his ${bush.kind === 'acorn' ? 'tiny oak' : bush.kind === 'berries' ? 'berry bush' : 'garden'} is getting on`, why: 'I planted it, so I’m sort of its uncle.', steps: [step('look', 'You’ve grown. Everybody says that, but you have.', { where: bush.spot }), step('try', 'I’m singing to it. Quietly. It’s shy.', { where: bush.spot, pose: 'sit' })] });
  return out;
}
/** He takes to whatever fits him best just now, and tires of ideas he has already had. */
export function hatch(s: SimState, r: Rng, mark: Mark): void {
  const g = s.growth.doings;
  // A question of his own comes before a plan somebody lends him, but not every time.
  const test = !puzzled(g) && testDue(s) ? nextTest(s) : null;
  const lent = !puzzled(g) && !test ? g.scheme : null;
  g.scheme = null;
  if (s.growth.want?.kind === 'aim') s.growth.want = null;
  let pick: Idea | null = test ? { ...test, want: 1 } : lent && { ...lent, key: `own:${lent.name}`, want: 1 };
  if (!pick) {
    const family = (k: string): string => k.split(':')[0]!;
    const recent = g.past.slice(-5).map((p) => family(p.key));
    // No more plans for someone he knows is gone.
    const gone = stageOf(s.lost, 'biscuit') >= 3 ? s.lost!.who : null;
    const all = ideas(s, r).filter((i) => !gone || (i.from !== gone && !i.steps.some((t) => t.who === gone))).map((i) => ({ i, v: i.want * pow(0.35, i.urge ? 0 : g.past.filter((p) => p.key === i.key).length) * (i.urge ? 1 : pow(0.45, recent.filter((f) => f === family(i.key)).length)) * (0.5 + r.next()) }));
    pick = all.sort((a, b) => b.v - a.v)[0]?.i ?? null;
  }
  if (!pick) return;
  if (pick.urge) g.urges.splice(g.urges.indexOf(pick.urge), 1);
  g.aim = { id: s.growth.nextId++, key: pick.key, name: pick.name, why: pick.why, steps: pick.steps, at: 0, tries: 0, began: s.hours, touched: s.hours, puzzle: pick.puzzle ?? null, asked: [], from: pick.from ?? null };
  mark('aimed', `I’ve got a plan. I’m going to ${mineOf(pick.name)}. ${pick.why}`, `He decided to ${pick.name}.`, 0.12);
}

const isGround = (v: unknown): v is Ground => GROUND.includes(v as Ground);
/** The only way in for a plan from outside. Every act has to be one he can do, with things he will really have. */
export function checkScheme(raw: unknown, s: SimState): Scheme | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const title = plain(r.name, 60)?.replace(/^to /i, '').replace(/[.!…]+$/, '');
  const why = plain(r.why, 120);
  if (!title || title.length < 6 || !/^[a-z]+ /.test(title) || !why || !Array.isArray(r.steps) || r.steps.length < 2 || r.steps.length > 7) return null;
  if (s.growth.doings.past.some((p) => p.name.toLowerCase() === title.toLowerCase())) return null;
  const has = [...s.growth.doings.bag];
  const steps: AimStep[] = [];
  for (const x of r.steps as unknown[]) {
    if (typeof x !== 'object' || x === null) return null;
    const t = x as Record<string, unknown>;
    const think = plain(t.think, 90);
    const act = ACTS.find((a) => a === t.do);
    if (!act || !think) return null;
    const what = KINDS.find((k) => k === t.what) ?? null;
    const who = VILLAGERS.find((v) => v.id === t.who)?.id ?? null;
    const where = isGround(t.where) ? t.where : null;
    const pose = TRIES.find((p) => p === t.pose) ?? null;
    if (act === 'get') { if (!what || has.length >= 4) return null; has.push(what); }
    if (act === 'drop' && !s.below) return null;
    if (act === 'give' || act === 'leave' || act === 'bury' || act === 'drop') { if (!what || !has.includes(what)) return null; has.splice(has.indexOf(what), 1); }
    if ((act === 'give' || act === 'ask') && !who) return null;
    if ((act === 'leave' || act === 'look' || act === 'bury' || act === 'try') && !where) return null;
    if (act === 'bury' && !SOFT.includes(where!)) return null;
    if (act === 'try' && !pose) return null;
    const wait = typeof t.wait === 'number' && Number.isFinite(t.wait) ? Math.round(clamp(t.wait, 0, 36)) : 0;
    steps.push(step(act, think, { wait, what: ['get', 'give', 'leave', 'bury', 'drop'].includes(act) ? what : null, who: ['give', 'ask', 'leave'].includes(act) ? who : null, where: act === 'drop' ? 'well' : act === 'get' || act === 'give' || act === 'ask' ? null : where, pose: act === 'try' ? pose : null }));
  }
  return { name: title, why, steps };
}

// ---- Doing it ----------------------------------------------------------------------------------------------------
export const stepOf = (s: SimState): AimStep | null => { const a = s.growth.doings.aim; return a?.steps[a.at] ?? null; };
/** Is it time for the next step, and is whoever it needs about? */
export function aimReady(s: SimState): boolean {
  const a = s.growth.doings.aim;
  const t = stepOf(s);
  if (!a || !t || s.hours < a.touched + t.wait) return false;
  const hour = s.hours % 24;
  if (hour < 6.5 || hour > 21.5) return false;
  return !t.who || t.do === 'leave' || s.neighbours.some((n) => n.id === t.who && !n.home && !n.walking);
}
const DOES = (t: AimStep): string => {
  const w = t.where ? AT[t.where] : '';
  return t.do === 'get' ? SOURCE[t.what!].label : t.do === 'give' ? `giving ${name(t.who!)} ${A[t.what!]}` : t.do === 'leave' ? `leaving ${A[t.what!]} ${w}` : t.do === 'drop' ? `dropping ${A[t.what!]} down the well` : t.do === 'bury' ? `burying ${A[t.what!]} ${w}` : t.do === 'look' ? `having a careful look ${w}` : t.do === 'ask' ? `asking ${name(t.who!)} some questions`
    : `${{ sit: 'sitting', peer: 'investigating', dig: 'digging', dance: 'dancing', toss: 'throwing things', stargaze: 'looking up', sniff: 'sniffing', cheer: 'jumping about', wave: 'waving', read: 'reading aloud' }[t.pose!]} ${w}`;
};
/** One line of his plan, for anyone who wants to read it. */
export const stepText = (t: AimStep): string => { const d = DOES(t); const i = d.indexOf(' '); return `${({ getting: 'get', choosing: 'choose', picking: 'pick', borrowing: 'borrow', hunting: 'hunt', looking: 'look', searching: 'search', writing: 'write', giving: 'give', leaving: 'leave', burying: 'bury', dropping: 'drop', having: 'have', asking: 'ask', sitting: 'sit', investigating: 'investigate', digging: 'dig', dancing: 'dance', throwing: 'throw', sniffing: 'sniff', jumping: 'jump', waving: 'wave', reading: 'read' } as Record<string, string>)[d.slice(0, i)] ?? d.slice(0, i)}${d.slice(i)}`; };

const MULL: Record<Act, readonly string[]> = {
  get: ['Not that one. Not that one either.', 'I’ll know it when I see it.', 'Quality matters.'], give: ['Act natural.', 'What if it’s wrong? What if it’s RIGHT?', 'Hold still, present.'], leave: ['A bit to the left.', 'Somebody could find this. That’s the exciting part.', 'Walk away. Don’t look back. I looked back.'],
  bury: ['Deep, but not too deep.', 'Nobody look.', 'Pat, pat, pat.'], look: ['Right. Eyes on.', 'Don’t get your hopes up. They’re up.', 'Let’s see, let’s see.'], ask: ['I’ll watch the ears. The ears always tell.', 'I’m being very casual.', 'One question. Maybe nine.'], drop: ['One, two…', 'Down it goes.', 'I’m counting until it lands.'], try: ['This is how discoveries happen.', 'For science, or something next to it.', 'Is it working? How would I know?'],
};

export function aimAct(s: SimState, base: Activity): Activity {
  const t = stepOf(s);
  const a = s.growth.doings.aim;
  if (!t || !a) return base;
  const src = t.do === 'get' ? SOURCE[t.what!] : null;
  // Something he grew himself is as good as anybody's.
  const grown = src ? s.growth.doings.lying.find((l) => l.kind === t.what && l.stage === 2) : undefined;
  const chance = src ? clamp(grown ? 1 : src.chance + s.growth.skills.noticing * 0.2) : 1;
  const good: Outcome = { weight: chance, pose: t.do === 'try' || t.do === 'give' ? 'cheer' : 'peer', joy: 0.12, think: [t.do === 'get' ? `Got ${A[t.what!].replace(/^some /, 'the ')}!` : t.do === 'bury' || t.do === 'leave' || t.do === 'drop' ? 'There.' : 'Hm!'] };
  const bad: Outcome = { weight: 1 - chance, pose: 'idle', joy: -0.02, think: [src?.missed ?? 'Oh.'] };
  return {
    ...base, label: DOES(t), idea: [t.think, ...MULL[t.do]], outcomes: [good, bad],
    gain: { curiosity: 0.15, fun: 0.14, comfort: 0.05, ...(t.who && t.do !== 'leave' ? { social: 0.2 } : {}) },
    steps: [{ at: src ? grown?.spot ?? src.at : t.do === 'give' || t.do === 'ask' ? 'who' : t.where!, pose: src ? src.pose : t.do === 'give' || t.do === 'ask' ? 'chat' : t.do === 'bury' ? 'dig' : t.do === 'drop' ? 'toss' : t.do === 'try' ? t.pose! : 'peer', secs: src ? [16, 26] : t.do === 'bury' || t.do === 'try' ? [16, 24] : [11, 17], think: [t.think, ...MULL[t.do]] }],
    ...(src?.shop && !grown ? { shop: src.shop } : {}),
  };
}

/** Called when a step is over. What happens next depends on what he really finds. */
export function carryOn(s: SimState, r: Rng, d: Doing, mark: Mark, think: (t: string) => void): void {
  const g = s.growth.doings;
  const a = g.aim;
  const t = stepOf(s);
  if (!a || !t) return;
  a.touched = s.hours;
  // Nobody takes it from his paw, and there is no answer to a question.
  if (t.who && t.who === s.lost?.who && t.do !== 'leave') {
    if (t.do === 'give' && g.bag.includes(t.what!)) {
      g.bag.splice(g.bag.indexOf(t.what!), 1);
      mark('aimed', `I put ${THE[t.what!]} down next to ${name(t.who)}. He can have it when he likes.`, `He left ${A[t.what!]} beside ${name(t.who)}.`, -0.2);
    }
    think('I’ll leave it here for you.');
    return close(s, false);
  }
  if (d.outcome !== 0) {
    if (t.what === 'carrot') pinched(s, r);
    if (++a.tries >= 4) giveUp(s, mark);
    return;
  }
  const put = (buried: boolean): void => {
    g.bag.splice(g.bag.indexOf(t.what!), 1);
    g.lying.push({ id: s.growth.nextId++, kind: t.what!, spot: t.where!, by: 'biscuit', for: buried ? null : t.who, since: s.hours, buried, stage: 0, grown: 0, seen: true });
    if (t.what === 'note' && !buried) keepNote(s, s.hours, t.where!, t.who);
  };
  if (t.do === 'get') { if (g.bag.length >= 4) g.bag.shift(); g.bag.push(t.what!); if (t.what === 'carrot') pinched(s, r); }
  else if ((t.do === 'leave' || t.do === 'bury' || t.do === 'give' || t.do === 'drop') && !g.bag.includes(t.what!)) { a.steps.splice(a.at, 0, step('get', 'I had one. Where did it go? Another one, then.', { what: t.what })); return; }
  else if (t.do === 'leave') put(false);
  else if (t.do === 'bury') put(true);
  else if (t.do === 'drop') { g.bag.splice(g.bag.indexOf(t.what!), 1); goesDown(s, t.what!, FOOD.includes(t.what!)); }
  else if (t.do === 'give') gave(s, r, a, t.who!, t.what!, mark, think);
  else if (t.do === 'look') looked(s, r, a, t.where!, mark, think);
  else if (t.do === 'ask' && a.key === 'well:ask') askedAbout(s, t.who!, mark, think);
  else if (t.do === 'ask' && a.puzzle !== null) asked(s, r, a, t.who!, mark, think);
  if (t.do === 'try' && t.where === 'well' && ['dance', 'cheer', 'dig', 'toss'].includes(t.pose!)) s.growth.book.loud = s.hours;
  // Whatever he sees by the well in the next while, he puts down to this.
  if (s.below && a.key.startsWith('well:')) s.below.trying = { way: a.key.slice(5) as Way, until: s.hours + 16 };
  a.tries = 0;
  a.at++;
  if (g.aim === a && a.at >= a.steps.length) {
    const own = a.key.startsWith('own:') || a.key.startsWith('collect:');
    close(s, true);
    if (own) mark('aimed', `I did it. I said I’d ${mineOf(a.name)}, and I DID.`, `He managed to ${a.name}.`, 0.55);
    s.spirits = clamp(s.spirits + 0.25, -1);
  }
}
/** They can only tell him what they have been near enough to see. */
function askedAbout(s: SimState, who: VillagerId, mark: Mark, think: (t: string) => void): void {
  const n = name(who);
  const saw = (s.below?.others[who] ?? 0) > 0;
  mark('aimed', saw ? `I asked ${n} about the well. ${n} has noticed something there too.` : `I asked ${n} about the well. ${n} hasn’t noticed anything.`, `He asked ${n} about the well. ${n} ${saw ? 'has noticed something there too' : 'hasn’t noticed anything'}.`, saw ? 0.2 : -0.1);
  think(saw ? `${n} has seen it too.` : `${n} hasn’t seen it.`);
  if (s.below?.trying) s.below.trying = null;
  if (s.below) s.below.worth.ask = clamp((s.below.worth.ask ?? 0) * 0.7 + (saw ? 0.4 : -0.3), -1);
}
/** Ways of going about the well. Which he takes to depends on what each has been worth to him, and none is the right one. */
function aboutTheWell(s: SimState, r: Rng): Idea[] {
  const b = s.below;
  const last = b?.facts.at(-1);
  if (!b || !last) return [];
  const food = one(r, FOOD);
  const thing = one(r, ['button', 'stone', 'feather', 'note', 'acorn'] as const);
  const pose = one(r, ['dance', 'cheer', 'wave', 'read', 'dig'] as const);
  const who = one(r, townsfolk(s).filter((v) => v.id !== s.lost?.who)).id;
  const at = 'well' as const;
  // He looks into the well at whatever time he likes, but some things are only there after dark.
  const till = Math.round((((21 - (s.hours % 24)) % 24) + 24) % 24);
  const ways: Record<Way, Pick<Idea, 'name' | 'steps'>> = {
    food: { name: `drop ${A[food]} down the well and see what happens`, steps: [...wanting(s, food, `I need ${A[food]} for the well.`), step('drop', 'Down it goes.', { what: food, where: at }), step('look', 'I’m having another look.', { where: at, wait: 3 })] },
    thing: { name: `drop ${A[thing]} down the well and see what happens`, steps: [...wanting(s, thing, `I need ${A[thing]} for the well.`), step('drop', 'Down it goes.', { what: thing, where: at }), step('look', 'I’m having another look.', { where: at, wait: 12 })] },
    watch: { name: 'watch the well after dark', steps: [step('try', 'I’m watching.', { where: at, pose: 'sit', wait: till })] },
    noise: { name: 'make a noise at the well', steps: [step('try', 'Hello?', { where: at, pose }), step('look', 'I’m listening.', { where: at, wait: 1 })] },
    ask: { name: `ask ${name(who)} about the well`, steps: [step('ask', 'Have you noticed anything about the well?', { who })] },
  };
  const wants = 0.4 + b.drawn * 1.6 - b.wary * 0.9;
  return WAYS.map((w) => ({ key: `well:${w}`, why: last.text, ...ways[w], want: Math.max(0.02, (w === 'ask' ? 0.4 + b.drawn + b.wary * 0.6 : wants) + (b.worth[w] ?? 0)) }));
}
function gave(s: SimState, r: Rng, a: Aim, who: VillagerId, k: Kind, mark: Mark, think: (t: string) => void): void {
  const g = s.growth.doings;
  const n = name(who);
  const like = TASTES[who][k];
  g.bag.splice(g.bag.indexOf(k), 1);
  g.tastes[`${who}:${k}`] = like;
  warm(s, who, like * 0.07);
  if (like > 0) soften(s, who);
  cheerUp(s, who, like * 0.7);
  g.cross[who] = Math.max(0, (g.cross[who] ?? 0) - 0.15 - Math.max(0, like) * 0.6);
  if (a.from && like > 0) {
    const [x, y] = [s.folk?.[who], s.folk?.[a.from]];
    if (x) x.friends[a.from] = clamp(x.friends[a.from] + 0.2);
    if (y) y.friends[who] = clamp(y.friends[who] + 0.1);
    mark('aimed', `I told ${n} it was from ${name(a.from)}. ${n} went to say thank you. ${name(a.from)} looked confused, and then pleased. My work is done.`, `He gave ${n} ${A[k]} and said it was from ${name(a.from)}.`, 0.5);
    return think('They’re TALKING. Act normal.');
  }
  if (like > 0.25) {
    // A thank-you is the end of it, or they would be at it for ever.
    if (!a.key.startsWith('thanks')) g.owe[who] = (g.owe[who] ?? 0) + like * 0.6;
    mark('aimed', `${n} likes ${plural(k)}! I gave ${n} ${A[k]} and got a real smile back. I’m writing that down so I don’t lose it.`, `He gave ${n} ${A[k]}, and ${n} loved it.`, 0.45);
    think(`${n} LIKES it!`);
  } else if (like < 0) {
    mark('aimed', `I gave ${n} ${A[k]}. It didn’t go well. ${DISLIKED[`${who}:${k}`] ?? `${n} said “oh”`}. I know more now than I did.`, `He gave ${n} ${A[k]}, and it was the wrong thing.`, -0.2);
    think('Oh. Not that, then.');
    if (r.next() < 0.6) urge(s, { kind: 'amends', who });
  } else { mark('aimed', `I gave ${n} ${A[k]}. ${n} said “how… nice”. There was a gap in the middle.`, `He gave ${n} ${A[k]}. ${n} was polite about it.`, 0.08); think('That was a polite face. I know polite.'); }
}
function looked(s: SimState, r: Rng, a: Aim, where: Ground, mark: Mark, think: (t: string) => void): void {
  const g = s.growth.doings;
  if (a.key.startsWith('book:')) {
    const saw = lookFor(s, a.key, where, a.began);
    if (saw) return think(saw);
    // Too early to be any use. He comes back when it is dark, once.
    if (s.growth.book.asking?.matter.of === 'well' && a.steps.length < 6) a.steps.push(step('look', 'I’ll look again.', { where, wait: Math.round((((20.5 - (s.hours % 24)) % 24) + 24) % 24) }));
    return;
  }
  const last = a.steps.slice(a.at + 1).every((t) => t.do !== 'look');
  const here = g.lying.filter((l) => l.by === 'biscuit' && l.spot === where);
  const buried = here.find((l) => l.buried);
  const taken = g.gone.find((x) => x.spot === where && x.hours > a.began);
  const [kind, about = ''] = a.key.split(':');
  if (kind === 'who-took') return think(g.gone.find((x) => x.id === a.puzzle)?.by === 'wind' ? 'No crumbs. No footprints. Suspicious.' : 'Crumbs! They go… that way. Everything goes that way.');
  if (kind === 'grow' && buried) {
    if (buried.stage > 0) { buried.seen = true; think(grew(s, buried, mark)); a.steps.length = a.at + 1; return; }
    if (!last) return think('Nothing yet. It’s probably thinking about it.');
    if (SEEDS.includes(buried.kind)) return think('Nothing. But I’ve got a feeling about this one.');
    g.lying.splice(g.lying.indexOf(buried), 1);
    if (FOOD.includes(buried.kind)) s.needs.hunger = clamp(s.needs.hunger + 0.1);
    think('It’s just the same, but with mud on.');
    return found(s, `grows:${buried.kind}`, false, `${plural(buried.kind)[0]!.toUpperCase()}${plural(buried.kind).slice(1)} ${buried.kind === 'cheese' ? 'doesn’t' : 'don’t'} grow. I dug it up to make sure, and it was exactly as old as before, with mud on.`, `He found out that ${plural(buried.kind)} ${buried.kind === 'cheese' ? 'doesn’t' : 'don’t'} grow.`, mark);
  }
  if (kind === 'fish') {
    if (taken) taken.seen = true;
    if (taken?.by === 'fish') { g.urges = g.urges.filter((u) => u.id !== taken.id); think('It ATE it! There’s a splash mark!'); return found(s, a.key, true, `The fish likes ${plural(about as Kind)}. There was a splash mark. We have something in common now.`, `He found out that the fish likes ${plural(about as Kind)}.`, mark); }
    if (taken) { urge(s, { kind: 'missing', what: taken.kind, spot: where, id: taken.id }); mark('aimed', `Something took the fish’s ${taken.kind}, and I don’t think it was the fish. There were CRUMBS.`, `Something took what he left for the fish, and he doubts it was the fish.`, 0.1); return think('Fish don’t leave crumbs…'); }
    const left = here.find((l) => l.kind === about && !l.buried);
    if (left) g.lying.splice(g.lying.indexOf(left), 1);
    think('Still there. Fussy.');
    return found(s, a.key, false, `The fish doesn’t like ${plural(about as Kind)}, or it does and it’s too proud to say.`, `He found out that the fish won’t touch ${plural(about as Kind)}.`, mark);
  }
  if (kind === 'still') {
    if (taken) { taken.seen = true; mark('aimed', 'My stone MOVED while I wasn’t looking. This is the biggest thing that’s ever happened, and it’s about a stone.', 'The stone he left had moved while he wasn’t looking.', 0.3); return think('It’s not where I left it.'); }
    think('Same place. Same stone. Hello, stone.');
    return found(s, a.key, true, `I left a stone ${my(where)} and didn’t look at it for a day. It stayed. So the town carries on without me watching. That’s a relief, and also a bit rude.`, 'He found out that his town carries on when he isn’t looking.', mark);
  }
  const kept = here.find((l) => !l.buried && l.kind === about);
  if (kept && kind === 'stash') {
    g.lying.splice(g.lying.indexOf(kept), 1);
    s.needs.hunger = clamp(s.needs.hunger + 0.3);
    const [was, it] = kept.kind === 'berries' ? ['were', 'them'] : ['was', 'it'];
    mark('aimed', `The ${about} ${was} still there! Yesterday me left me lunch. What a raccoon.`, `The ${about} he saved ${was} still there the next day, so he ate ${it}.`, 0.3);
    return think('Thank you, yesterday me.');
  }
  if (buried && kind === 'hide') {
    g.lying.splice(g.lying.indexOf(buried), 1);
    s.needs.hunger = clamp(s.needs.hunger + 0.25);
    think('Still here! Nobody knew! …and now it’s eaten.');
    return found(s, 'hiding', true, 'If you bury it, nobody takes it. The ground can keep a secret.', 'He found out that nobody takes what he buries.', mark);
  }
  // Somebody else's plan, or a visit: he makes what he can of whatever is there.
  if (taken && !taken.seen) { taken.seen = true; urge(s, { kind: 'missing', what: taken.kind, spot: where, id: taken.id }); mark('aimed', `I went back to look, and the ${taken.kind} I left ${my(where)} ${taken.kind === 'berries' ? 'were' : 'was'} gone.`, `He went back, and the ${taken.kind} he left ${AT[where]} ${taken.kind === 'berries' ? 'were' : 'was'} gone.`, 0.05); return think('GONE!'); }
  const grown = here.find((l) => l.stage > 0);
  think(grown ? 'You’re doing very well.' : here.length ? 'Still here. Good.' : r.next() < 0.5 ? 'Nothing. But a careful sort of nothing.' : 'I looked at it properly. Not everybody does.');
}
function asked(s: SimState, r: Rng, a: Aim, who: VillagerId, mark: Mark, think: (t: string) => void): void {
  const g = s.growth.doings;
  const n = name(who);
  a.asked.push(who);
  const theft = a.key === 'who-took';
  const x = g.gone.find((o) => o.id === a.puzzle);
  const by = theft ? x?.by : giver(a);
  // Nobody to be found by the river, once he knows.
  const gone = stageOf(s.lost, 'biscuit') >= 3 ? s.lost!.who : null;
  const left = townsfolk(s).map((v) => v.id).filter((v) => v !== gone && !a.asked.includes(v));
  if (by === who) {
    a.steps.length = a.at + 1;
    if (!theft) {
      urge(s, { kind: 'thanks', who });
      mark('aimed', `It was ${n}! ${n} left it for me, and thought I wouldn’t work it out. I’m a detective now, as well as a raccoon.`, `He worked out that ${n} had left him a present.`, 0.55);
      return think(`It was YOU!`);
    }
    // What he does about it depends on how things stand between them.
    const kind = r.next() < 0.25 + s.friends[who] * 0.7;
    urge(s, kind ? { kind: 'share', who } : { kind: 'hide', what: x!.kind });
    const theirs = `${n} took my ${x!.kind}. ${n} said sorry. I said it was fine. It wasn’t completely fine.`;
    if (!kind && upset(s, who, 'theirs', `the ${x!.kind}`, theirs, `He found out that ${n} took the ${x!.kind}, and he minded.`, mark)) return think('I KNEW it. I didn’t. But I do now.');
    mark('aimed', kind ? `${n} took my ${x!.kind}! ${n} thought nobody wanted it. I was going to be cross, but ${n} looked so happy about it.` : `${n} took my ${x!.kind}. ${n} said sorry. I said it was fine. It was a bit fine.`, `He found out that ${n} took the ${x!.kind}.`, 0.35);
    return think(kind ? 'Well. You could have said. I’d have shared.' : 'I KNEW it. I didn’t. But I do now.');
  }
  const saw = by && by !== 'fish' && by !== 'wind' && r.next() < 0.2 + s.friends[who] * 0.5;
  if (saw) {
    a.steps.push(step('ask', `${n} says you know something.`, { who: by as VillagerId }));
    mark('aimed', `${n} says to ask ${name(by as VillagerId)}. The plot has got thicker, like soup.`, `${n} told him to ask ${name(by as VillagerId)}.`, 0.15);
    return think(`${name(by as VillagerId)}? Interesting.`);
  }
  if (left.length) { a.steps.push(step('ask', `It wasn’t ${n}. That leaves everybody else.`, { who: left[Math.floor(r.next() * left.length)]! })); return think(`Not ${n}. Cross ${n} off.`); }
  mark('aimed', theft ? `I’ve asked everybody, and nobody took the ${x?.kind ?? 'thing'}. So it was the wind, or the fish, or something we don’t have a word for.` : 'I’ve asked everybody, and nobody will admit to being kind to me. It’s an outrage.', theft ? `He never found out what happened to the ${x?.kind ?? 'thing he left'}.` : 'He never found out who left it.', 0.1);
  think('A mystery. A proper one.');
}
/** Kept in the aim's own key, so that the truth is still there when he gets to it. */
const giver = (a: Aim): VillagerId | undefined => VILLAGERS.find((v) => a.key.endsWith(`:${v.id}`))?.id;
/** What goes round his head at night: whatever has been going on. */
export function dreams(s: SimState): string[] {
  const g = s.growth.doings;
  const last = g.past.at(-1);
  return [...visions(s), ...glimpses(s), ...(g.aim ? [`…must ${aimName(g.aim)}…`] : []), ...(last ? [last.done ? '…I did it…' : '…next time… next time…'] : []), ...g.bag.slice(-2).map((k) => `…my ${k}…`), ...g.lying.filter((l) => l.buried && l.by === 'biscuit').slice(-1).map(() => '…grow… grow…'),
    ...s.growth.interests.slice(0, 3).map((i) => `…${i.name}…`), ...g.urges.slice(-1).map((u) => (u.who && u.kind !== 'gift' ? `…${name(u.who)}…` : u.kind === 'gift' ? '…who was it…' : '…crumbs…'))];
}
/** What he mutters about it while he is doing something else. */
export function mutter(s: SimState): string | null {
  const a = s.growth.doings.aim;
  const t = stepOf(s);
  if (!a || !t || s.doing?.id === 'aim') return null;
  if (s.hours < a.touched + t.wait) return t.do === 'look' ? `I wonder how it’s doing ${my(t.where!)}. No peeping yet.` : 'Not yet. A plan needs a middle.';
  return t.who && t.do !== 'leave' ? `I must catch ${name(t.who)} later.` : `I haven’t forgotten. I’m going to ${mineOf(a.name)}.`;
}
