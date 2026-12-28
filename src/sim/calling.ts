/**
 * What Fergus kept to himself. Every night he did a small thing at the well, and it slept. Nobody does it now. This is
 * what comes of that: first things are only wrong, then it calls people, and then it takes them. What he used to do has
 * three parts, picked once for the whole life. Biscuit can work them out, from what is left of the logbook, from what
 * the neighbours half remember, and from what happens when he tries. Nobody tells him, and nothing says that he will.
 */
import { hushed, lanternLit } from './beyond';
import type { Activity } from './activities';
import { hypot } from './exact';
import type { Mark } from './growth';
import { Rng } from './rng';
import { SPOTS, type SpotId } from './spots';
import type { SimState } from './state';
import { GARDEN, WELL, type PlaceId, type Pt } from './town';
import { villager, type VillagerId } from './villagers';

export const BRINGS = ['bread', 'fish', 'stone', 'flower'] as const;
export const TIMES = ['dusk', 'midnight', 'dawn'] as const;
export const WAYS = ['hum', 'round', 'back', 'speak'] as const;
export interface Rite { bring: (typeof BRINGS)[number]; when: (typeof TIMES)[number]; way: (typeof WAYS)[number] }
export type Part = keyof Rite;
const PARTS: readonly Part[] = ['bring', 'when', 'way'];
const WORDS: Record<string, string> = {
  bread: 'a heel of bread', fish: 'a silver fish', stone: 'a river stone', flower: 'a flower from the garden',
  dusk: 'at dusk', midnight: 'at midnight', dawn: 'just before dawn',
  hum: 'hum the old ferry tune to it', round: 'walk round it three times', back: 'turn my back on it', speak: 'tell it to go to sleep',
};
export const wordsFor = (x: string): string => WORDS[x] ?? x;
/** The hours between which each will do. Past midnight counts on from 24. */
const WINDOW: Record<Rite['when'], readonly [number, number]> = { dusk: [20, 22], midnight: [23, 25], dawn: [27.4, 29.4] };
export const FETCH: Record<Rite['bring'], SpotId> = { bread: 'pantry', fish: 'dockSide', stone: 'riverbank', flower: 'flowers' };

export type Phase = 'quiet' | 'wrong' | 'calling' | 'taking';
/** How a night at the well went: all of it wrong, some of it right, or right. */
export type Went = 'worse' | 'stirred' | 'slept';
interface Clue { part: Part; what: string; /** Whether it says that this is so, or that it isn't. */ yes: boolean; from: string; text: string; hours: number }
interface Page { at: SpotId | 'grave'; clue: number; found: boolean }
export interface Calling {
  since: number;
  /** How far it has woken. At 1 it is up. */
  wake: number;
  /** What Fergus did. Only the well knows, and nothing here ever says so in words. */
  rite: Rite;
  /** Pages of his logbook that the water has given back. */
  pages: Page[];
  clues: Clue[];
  tries: (Rite & { hours: number; went: Went })[];
  /** Something in Fergus's voice told him one thing, and it was not so. */
  lure: { part: Part; what: string; heard: boolean; caught: boolean };
  /** What he means to do tonight, if he dares. */
  plan: (Rite & { night: number }) | null;
  fear: number;
  night: number;
  /** Who will walk in their sleep tonight, and whether it wakes him. */
  walkers: VillagerId[]; stirs: boolean;
  taken: { who: VillagerId; hours: number; known: boolean }[];
  /** Whose hand he caught in time. It waits a while after that. */
  held: { who: VillagerId; hours: number }[];
  patience: number;
  /** Came back out. */
  back: VillagerId[];
  /** Wet prints, from the well to somebody's door. */
  tracks: { to: VillagerId | 'biscuit'; hours: number; seen: boolean }[];
  /** Things he has said near it, and what it is saying just now. */
  overheard: string[]; voice: { text: string; at: number } | null;
  told: string[];
  last: Record<string, number>; count: Record<string, number>;
  facts: { hours: number; text: string }[];
  solved: number | null; kept: number; missed: number;
  /** When it came all the way up. */
  drowned: number | null;
}

const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const cap = (t: string): string => t[0]!.toUpperCase() + t.slice(1);
const pick = <T>(r: Rng, from: readonly T[]): T => from[Math.floor(r.next() * from.length)]!;
const NAMES = (who: VillagerId): string => villager(who).name;
const OPTIONS: Record<Part, readonly string[]> = { bring: BRINGS, when: TIMES, way: WAYS };
/** About how many of his days it takes to wake, left to itself. */
const DAYS = 105;
const CALLS = 0.26;
const TAKES = 0.52;
/** It takes somebody when it is this far awake, and never the last of them. */
const REACH = [0.55, 0.74] as const;
const PAGES: readonly (readonly [number, Page['at']])[] = [[0.2, 'riverbank'], [0.33, 'dockSide'], [0.47, 'laneBench'], [0.6, 'oakRoots'], [0.72, 'grave']];

export function newCalling(hours: number, seed: number): Calling {
  const r = new Rng(Math.imul(seed ^ 0x3c6ef372, 0x9e3779b1) ^ Math.round(hours * 1000));
  const rite: Rite = { bring: pick(r, BRINGS), when: pick(r, TIMES), way: pick(r, WAYS) };
  const part = pick(r, PARTS);
  return {
    since: hours, wake: 0.02, rite, pages: [], clues: [], tries: [],
    lure: { part, what: pick(r, OPTIONS[part].filter((x) => x !== rite[part])), heard: false, caught: false },
    plan: null, fear: 0, night: -1, walkers: [], stirs: false, taken: [], held: [], patience: 0, back: [], tracks: [], overheard: [], voice: null, told: [],
    last: {}, count: {}, facts: [], solved: null, kept: 0, missed: 0, drowned: null,
  };
}

// ---- What anyone can see of it ------------------------------------------------------------
export const phaseOf = (c: Calling | null | undefined): Phase => (!c || c.drowned !== null || c.wake < 0.05 ? 'quiet' : c.wake < CALLS ? 'wrong' : c.wake < TAKES ? 'calling' : 'taking');
/** 0 in daylight, 1 in the dead of night. */
export const nightly = (hour: number): number => (hour > 12 ? clamp((hour - 19.5) / 2) : 1 - clamp((hour - 4.3) / 1.6));
/** How much darker the nights have got. */
export const gloom = (s: SimState): number => { const c = s.calling; return !c ? 0 : nightly(s.hours % 24) * (c.drowned !== null ? 0.35 : clamp((c.wake - 0.1) * 1.25)); };
/** How far from the well the lamps have gone out. */
export const lampsOut = (s: SimState): number => { const c = s.calling; return !c ? 0 : c.drowned !== null ? 330 : c.wake > 0.42 ? (c.wake - 0.42) * 1250 : 0; };
/** How far from the well the water stands. It goes down again by day, until the day that it doesn't. */
export const flood = (s: SimState): number => { const c = s.calling; return !c ? 0 : c.drowned !== null ? 185 : clamp((c.wake - 0.4) / 0.6) * 170 * (0.25 + 0.75 * nightly(s.hours % 24)); };
/** What is left of the fish. */
export const fishLeft = (s: SimState): number => { const c = s.calling; return !c ? 1 : clamp(1.15 - (c.wake - 0.03) * 7); };
export const goneMissing = (s: SimState, who: VillagerId): boolean => !!s.calling?.taken.some((t) => t.who === who);
const KEEPS: Partial<Record<PlaceId, VillagerId>> = { bakery: 'marnie', library: 'otto', cafe: 'wren' };
/** Nobody there to open it. */
export const shut = (s: SimState, shop: PlaceId): boolean => { const by = KEEPS[shop]; return (!!by && goneMissing(s, by)) || (shop === 'market' && !!s.calling && s.calling.drowned !== null); };
/** Walking in their sleep, or standing there. */
export const entranced = (s: SimState, who: VillagerId): boolean => { const h = s.hours % 24; return h >= 1 && h < 3.3 && !!s.calling?.walkers.includes(who); };
/** Where each of them stands. */
export const RING: Record<VillagerId, Pt> = { marnie: { x: 1072, y: 792 }, otto: { x: 1120, y: 806 }, wren: { x: 1168, y: 792 }, fergus: { x: 1120, y: 806 } };
export const DOORSTEP: Record<VillagerId | 'biscuit', Pt> = { marnie: { x: 1360, y: 520 }, otto: { x: 880, y: 500 }, wren: { x: 1570, y: 790 }, fergus: { x: 1570, y: 790 }, biscuit: { x: 460, y: 510 } };
export const speaking = (s: SimState): string | null => { const v = s.calling?.voice; return v && s.hours - v.at < 0.14 ? v.text : null; };
/** How afraid he is, for his face and his choices. */
export const dread = (s: SimState): number => (s.me ? 0 : s.calling?.fear ?? 0);

// ---- Working it out ------------------------------------------------------------------------
const matches = (a: Rite, b: Rite): number => PARTS.filter((p) => a[p] === b[p]).length;
const wentAs = (n: number): Went => (n === 3 ? 'slept' : n === 0 ? 'worse' : 'stirred');
/** Everything it could still be, going only by what he has found and what happened. */
export function possible(c: Calling): Rite[] {
  const out: Rite[] = [];
  for (const bring of BRINGS) for (const when of TIMES) for (const way of WAYS) {
    const x: Rite = { bring, when, way };
    if (c.clues.every((k) => (x[k.part] === k.what) === k.yes) && c.tries.every((t) => wentAs(matches(t, x)) === t.went)) out.push(x);
  }
  return out;
}
/** He knows that there was something to do. */
export const suspects = (c: Calling): boolean => c.pages.some((p) => p.found);
const DID: Record<Rite['way'], string> = { hum: 'hummed the old ferry tune to it', round: 'walked round it three times', back: 'turned my back on it', speak: 'told it to go to sleep' };
const didText = (x: Rite): string => `${WORDS[x.bring]} ${WORDS[x.when]} and ${DID[x.way]}`;
const his = (t: string): string => t.replace('my back', 'his back');
export const planText = (x: Rite): string => his(`take ${WORDS[x.bring]} to the well ${WORDS[x.when]} and ${WORDS[x.way]}`);

const PAGE_NO: Record<string, string> = {
  bread: 'Tried bread again. It threw it back.', fish: 'No more fish. Fish only makes it want fish.', stone: 'A stone’s no good. It has plenty of stones.', flower: 'Flowers, no. It let them rot on the top.',
  dusk: 'Went at sundown, once. It’s hungriest at sundown.', midnight: 'Not midnight. Midnight’s when it’s looking.', dawn: 'Left it till nearly morning. Too late by then. Lost the good boat.',
  hum: 'Hummed at it. It hummed back.', round: 'Walked round it. It followed me round, from underneath.', back: 'Turned my back on it. Shan’t do that twice.', speak: 'Spoke to it. Mustn’t. That’s how it learned to talk.',
};
const PAGE_YES: Record<Part, string> = { bring: 'Took it {x}, same as ever. Good as gold.', when: 'Went {x}, same as ever. Not a sound out of it.', way: 'All you do is {x}. That’s all it wants. I’m too old to be doing it.' };
const RECALLS: Record<string, string> = {
  bread: 'Marnie says Fergus never once asked for a heel of bread, not in thirty years.', fish: 'Marnie says Fergus always ate every fish he caught. There was never one over.', stone: 'Marnie says Fergus stopped picking up stones years ago, because of his knees.', flower: 'Marnie says Fergus couldn’t be near flowers. They made him sneeze.',
  dusk: 'Otto says Fergus had supper with him at dusk every day, and never left early.', midnight: 'Otto reads till one in the morning, and says Fergus’s lamp never once went by at midnight.', dawn: 'Otto says Fergus never got up before the sun in his life.',
  hum: 'Wren says Fergus couldn’t hum. He couldn’t carry a tune in a bucket.', round: 'Wren says Fergus’s knees wouldn’t have gone round anything three times.', back: 'Wren says Fergus told them never to turn their back on the well. He wouldn’t say why.', speak: 'Wren says Fergus never spoke near the well. He used to put a finger to his lips.',
};
/** Which part of it each of them might have noticed. */
const NOTICED: Partial<Record<VillagerId, Part>> = { marnie: 'bring', otto: 'when', wren: 'way' };
const DREAMT: Partial<Record<VillagerId, string>> = {
  marnie: 'Marnie dreamed about stairs going down under the water. There was a light on at the bottom.', otto: 'Otto dreamed about stairs going down under the water. He counted them. He won’t tell me how many.', wren: 'Wren dreamed about stairs going down under the water. Someone was holding the door.',
};

export interface Ways { mark: Mark; think(line: string): void }
function record(c: Calling, s: SimState, text: string): void { c.facts = [...c.facts, { hours: s.hours, text }].slice(-24); }
/** It goes in the diary in his words, and in his memory in plain ones. */
function happened(s: SimState, w: Ways, text: string, note: string, joy: number, thought?: string): void {
  const c = s.calling!;
  record(c, s, note);
  w.mark('aimed', text, note, joy);
  s.spirits = clamp(s.spirits + joy * 0.35, -1);
  if (thought) w.think(thought);
}
/** A thing that isn't so, about one part of it, that he hasn't been told already. */
function wrongFor(c: Calling, part: Part, r: Rng): string | null {
  const left = OPTIONS[part].filter((x) => x !== c.rite[part] && !c.clues.some((k) => k.what === x));
  return left.length ? pick(r, left) : null;
}
function learn(s: SimState, clue: Omit<Clue, 'hours'>): void { s.calling!.clues.push({ ...clue, hours: s.hours }); }
/** Puts two and two together about the voice. */
function doubt(s: SimState, w: Ways): void {
  const c = s.calling!;
  const { lure } = c;
  if (!lure.heard || lure.caught || c.solved !== null || possible(c).some((x) => x[lure.part] === lure.what)) return;
  lure.caught = true;
  c.fear = clamp(c.fear + 0.35);
  happened(s, w, `Fergus told me one thing in his logbook and another thing from down the well. They can’t both be Fergus. So something down there has got his voice and is wearing it.`, 'He worked out that the voice in the well is not Fergus.', -0.6, 'That wasn’t Fergus. That was never Fergus.');
}

// ---- Once a second ------------------------------------------------------------------------
const near = (s: SimState, p: Pt, r: number): boolean => hypot(s.body.x - p.x, s.body.y - p.y) < r;
const awake = (s: SimState): boolean => s.body.pose !== 'sleep' && s.doing?.id !== 'sleep';
const left = (s: SimState): VillagerId[] => s.neighbours.filter((n) => !n.down).map((n) => n.id);
/** Not again for this many hours, and never more than so many times. */
function due(c: Calling, key: string, hours: number, now: number, most = 99): boolean {
  if (now - (c.last[key] ?? -1e6) < hours || (c.count[key] ?? 0) >= most) return false;
  c.last[key] = now;
  c.count[key] = (c.count[key] ?? 0) + 1;
  return true;
}
const say = (s: SimState, who: VillagerId, text: string): void => { const m = s.folk?.[who]; if (m) m.thought = { text, n: m.thought.n + 1 }; };

const AS_FERGUS = ['Biscuit? Is that you? It’s only me.', 'My knees don’t hurt any more.', 'Come and see the clever fish. It’s down here.', 'It isn’t cold once you’re in.', 'I’ve kept a place for you.', 'You left me under that stone, Biscuit.'];
const LURES: Record<Part, string> = { bring: 'Bring me {x}, Biscuit. That’s all I ever took.', when: 'Come {x}, Biscuit. That’s when I always came.', way: 'All I ever did was {x}. Do it for me, Biscuit.' };
const GONE: Partial<Record<VillagerId, string>> = {
  marnie: 'The bakery’s shut. It’s never shut. There’s a tray of buns in the window from yesterday, and no Marnie. There are wet footprints from the door to the well. They only go one way.',
  otto: 'The library’s dark. Otto’s glasses are on the step, folded up. The page he was on is wet. There are footprints from the door to the well, and they only go one way.',
  wren: 'Wren isn’t in the garden and isn’t at the café. The watering can is by the well, full to the top. I don’t think it was Wren who filled it.',
};
const AFTER = ['It was only a minute, wasn’t it?', 'It’s so loud up here.', 'I keep counting stairs.', 'I don’t think I’m thirsty any more.', 'Somebody was very kind to me down there.', 'Were there always this many colours?'];

/** Each evening, what sort of night it is going to be. */
function evening(s: SimState, c: Calling, r: Rng, w: Ways): void {
  const phase = hushed(s) ? 'quiet' : phaseOf(c);
  const here = left(s);
  // Rolled whatever happens, so that one thing doesn't upset another.
  const [a, b, d, e] = [r.next(), r.next(), r.next(), r.next()];
  c.walkers = [];
  if (phase === 'calling' || phase === 'taking') {
    if (a < 0.25 + c.wake * 0.7) c.walkers = here.filter(() => r.next() < 0.45 + c.wake * 0.5);
    c.stirs = c.walkers.length > 0 && s.hours - (c.last.outing ?? -99) > 40 && b < (c.taken.some((t) => t.known) ? 0.5 : 0.3) * (1.2 - c.fear * 0.5);
  } else c.stirs = false;
  if (phase !== 'quiet' && c.wake > 0.14 && d < 0.3 + c.wake * 0.5) {
    const to = pick(r, c.wake > 0.36 ? ([...here, 'biscuit', 'biscuit'] as const) : here);
    c.tracks = [...c.tracks, { to, hours: Math.floor(s.hours / 24) * 24 + 25.5, seen: false }].slice(-3);
  }
  // A night he should have gone and didn't. It knows.
  if (c.plan && c.solved !== null && !hushed(s)) {
    c.missed++;
    c.wake = Math.min(1, c.wake + 0.02);
    if (c.wake > 0.1 && due(c, 'missed', 24 * 8, s.hours)) happened(s, w, 'I didn’t go to the well last night. This morning there was water on the step. Only a little. Only enough to say that it had noticed.', 'He missed a night at the well, and it noticed.', -0.2, 'I’ll go tonight. I’ll definitely go tonight.');
  }
  c.plan = null;
  if (c.drowned !== null) return;
  const night = c.night;
  if (c.solved !== null) {
    // It is his job now. He isn't always good at jobs.
    c.plan = { ...c.rite, night };
    return;
  }
  if (!suspects(c)) return;
  const all = possible(c);
  if (!all.length) return;
  // Losing somebody makes him braver. So does knowing more.
  const missing = c.taken.filter((t) => t.known).length;
  const dare = (missing ? 0.03 : -0.05) + missing * 0.12 + c.clues.length * 0.02 + (all.length < 5 ? 0.06 : 0) - c.fear * 0.3 + (s.needs.energy - 0.5) * 0.1;
  // After a bad night it is a while before he can look at it.
  const last = c.tries.at(-1);
  if (last && s.hours - last.hours < (last.went === 'worse' ? 100 : 50)) return;
  if (e >= clamp(dare, 0.02, 0.6)) return;
  const trusted = c.lure.heard && !c.lure.caught ? all.filter((x) => x[c.lure.part] === c.lure.what) : [];
  c.plan = { ...pick(r, trusted.length ? trusted : all), night };
  if (c.tries.length < 1) happened(s, w, `I’m going to try it. Fergus did something at the well every night and now nobody does. I’m going to take ${WORDS[c.plan.bring]} ${WORDS[c.plan.when]} and ${WORDS[c.plan.way]}. If this is the last page, it was a good diary.`, 'He decided to try doing what Fergus did at the well.', 0.1, 'Somebody has to. I’m somebody.');
}

/** The water, once a second. Says nothing: it is Biscuit who has to notice. */
export function stir(s: SimState, r: Rng, w: Ways): void {
  const c = s.calling;
  if (!c) return;
  const hour = s.hours % 24;
  const dark = nightly(hour);
  const night = Math.floor((s.hours - 19) / 24);
  if (night !== c.night) { c.night = night; evening(s, c, r, w); }
  if (c.drowned !== null) { c.fear *= 0.9995; return; }
  const phase = phaseOf(c);

  // The more there is alive down there, the sooner it wakes.
  const alive = Math.min(1, (s.below?.deep?.all.length ?? 60) / 150);
  if (c.solved === null && !hushed(s)) c.wake = Math.min(1, c.wake + (0.8 + alive * 0.4) / (DAYS * 24 * 60));
  const next = PAGES[c.pages.length];
  if (next && c.wake >= next[0] && c.solved === null) c.pages.push({ at: next[1], clue: c.pages.length, found: false });

  // Fear comes with the dark and the place, and goes with company and morning.
  const company = s.neighbours.some((n) => !n.home && !n.down && !entranced(s, n.id) && near(s, n, 200));
  const close = near(s, WELL, 260) && !lanternLit(s) ? 0.25 : 0;
  const base = c.solved !== null ? 0.05 : clamp(dark * (c.wake * 0.75 + close) + (1 - dark) * c.wake * 0.18 - (company ? 0.25 : 0) - (s.body.inside === 'house' ? 0.12 : 0));
  c.fear = clamp(c.fear + (base - c.fear) * (base > c.fear ? 0.012 : 0.006));
  // Whatever it was going to do tonight, it sleeps through instead.
  if (hushed(s)) { c.walkers = []; return; }
  if (phase === 'quiet') return;

  // It listens by day.
  if (dark === 0 && near(s, WELL, 230) && awake(s) && s.thought.text.length < 80 && s.thought.text !== c.overheard.at(-1) && !c.overheard.includes(s.thought.text)) c.overheard = [...c.overheard, s.thought.text].slice(-10);
  if (dark > 0.9 && c.wake > CALLS && r.next() < 1 / 260) speak(s, c, r, w);

  if (awake(s)) lookRound(s, c, w, dark, r);
  if (hour >= 1 && hour < 3.3 && c.walkers.length) vigilance(s, c, w, hour);
  else if (hour >= 5 && hour < 6 && c.walkers.length) {
    for (const who of c.walkers) if (!goneMissing(s, who)) say(s, who, pick(r, ['Why are my feet wet?', 'I had that dream again. The stairs.', 'I don’t feel as if I’ve slept.']));
    c.walkers = [];
  }
  if (hour >= 12 && r.next() < 1 / 400 && c.back.length) say(s, pick(r, c.back), pick(r, AFTER));
  for (const t of c.taken) if (!t.known && s.hours - t.hours > 5 && awake(s) && hour > 7 && hour < 20 && (near(s, DOORSTEP[t.who], 240) || s.hours - t.hours > 34)) miss(s, c, t, w);
  if (c.wake >= 1) rise(s, c, w);
}
function speak(s: SimState, c: Calling, r: Rng, w: Ways): void {
  const heard = awake(s) && near(s, WELL, 330) && !s.body.inside;
  const { lure } = c;
  const lie = c.wake > 0.34 && heard && !lure.heard && suspects(c);
  const old = c.wake > 0.36 && r.next() < 0.6;
  const text = lie ? LURES[lure.part].replace('{x}', WORDS[lure.what]!.replace('my back', 'your back')) : old || !c.overheard.length ? (c.wake > 0.36 ? pick(r, AS_FERGUS) : null) : pick(r, c.overheard);
  if (!text) return;
  c.voice = { text, at: s.hours };
  if (!heard) return;
  c.fear = clamp(c.fear + 0.2);
  if (lie) {
    lure.heard = true;
    happened(s, w, `Fergus talked to me from down the well. It was his voice. He said, “${text}” I was so pleased that I forgot he was dead.`, `A voice like Fergus’s spoke to him from the well and said: “${text}”`, -0.3, '…Fergus?');
    return doubt(s, w);
  }
  if (old && due(c, 'voice', 90, s.hours, 4)) happened(s, w, `Something down the well said, “${text}” It said it exactly like Fergus. ${lure.caught ? 'It isn’t Fergus. I didn’t answer.' : 'Fergus is by the river. I’ve sat with him. He can’t be in two places.'}`, 'He heard Fergus’s voice coming from the well.', -0.5, 'Don’t answer it. Don’t answer it.');
  else if (!old && due(c, 'echo', 90, s.hours, 3)) happened(s, w, `The well said “${text}” in the night. I said that. I said it days ago, standing just there. It’s been keeping it.`, `The well repeated his own words back to him: “${text}”`, -0.45, 'I said that. That’s MINE.');
}
/** What there is to notice, for whoever happens to be passing. */
function lookRound(s: SimState, c: Calling, w: Ways, dark: number, r: Rng): void {
  const now = s.hours;
  const page = c.pages.find((p) => !p.found);
  const at = page && (page.at === 'grave' ? s.lost?.grave : SPOTS[page.at]);
  if (page && at && near(s, at, 130)) { page.found = true; return read(s, c, page, r, w); }
  const track = c.tracks.find((t) => !t.seen && now >= t.hours && now - t.hours < 12);
  if (track && dark < 0.5 && near(s, DOORSTEP[track.to], 130) && !s.body.inside) {
    track.seen = true;
    if (track.to === 'biscuit') { c.fear = clamp(c.fear + 0.3); if (due(c, 'mine', 70, now, 3)) return happened(s, w, ['There are wet footprints from the well to MY door. There’s a puddle where they stopped. It’s a big puddle. Whatever it was, it stood there a long time.', 'The wet footprints came to my door again. This time there’s a handprint on it. It’s higher up than I can reach.', 'Wet footprints again, right up to my door. There aren’t any on the way back. I looked behind the door. I looked twice.'][c.count.mine! - 1]!, 'He found wet webbed footprints leading from the well to his own front door.', -0.5, 'It stood here. It stood right here.'); }
    else if (due(c, 'tracks', 60, now, 3)) return happened(s, w, [`There are wet footprints from the well to ${NAMES(track.to)}’s door. They’ve got webbed toes. I only ever knew one person with webbed toes.`, `More wet footprints, to ${NAMES(track.to)}’s door this time. I put my foot in one. It was still cold.`, `Footprints to ${NAMES(track.to)}’s door again. They’re closer together than last time. It isn’t in a hurry any more.`][c.count.tracks! - 1]!, `He found wet webbed footprints leading from the well to ${NAMES(track.to)}’s door.`, -0.3, 'They go to the door. They don’t come back.');
  }
  if (dark < 0.3 && c.wake > 0.1 && near(s, { x: GARDEN.x + GARDEN.w / 2, y: GARDEN.y + GARDEN.h / 2 }, 190) && due(c, 'garden', 150, now, 2)) return happened(s, w, c.count.garden === 1 ? 'Something’s funny about Wren’s vegetables. They’ve gone tall and pale, and they’ve all turned round. They’re facing the well.' : 'The pumpkins have got bigger again. I put my ear on one. It sounded like the inside of a shell.', 'He saw that the plants in Wren’s garden had grown pale and were all leaning toward the well.', -0.15, 'They’re all looking the same way.');
  if (dark > 0.7 && c.wake > 0.46 && near(s, WELL, 360) && !s.body.inside && due(c, 'lamps', 120, now, 2)) return happened(s, w, 'The lamps have gone out round the well. Nobody put them out. They went one at a time, going away from it.', 'He saw that the lamps near the well had gone out by themselves.', -0.3, 'That lamp was on. That lamp was ON.');
  const grave = s.lost?.grave;
  if (grave && c.wake > 0.6 && near(s, grave, 130) && due(c, 'stone', 1e5, now, 1)) return happened(s, w, 'Fergus’s good stone has fallen over. I put it back up. The ground’s wet, and it hasn’t rained. It’s wet from underneath.', 'He found the stone on Fergus’s grave pushed over, and the ground wet from below.', -0.55, 'Who pushed it? …From which side?');
}
function read(s: SimState, c: Calling, page: Page, r: Rng, w: Ways): void {
  if (page.clue === 0) return happened(s, w, 'I found a page of Fergus’s old logbook, all wet. It says, “Did the usual at the well. Quiet tonight. If I miss a night it’ll know.” Fergus never said he did anything at the well.', 'He found a page of Fergus’s logbook. Fergus did something at the well every night to keep it quiet.', -0.2, 'If he misses a night. He’s missed… all of them.');
  const last = page.clue === PAGES.length - 1;
  const part = last ? pick(r, PARTS.filter((p) => !c.clues.some((k) => k.part === p && k.yes))) : PARTS[(page.clue - 1) % 3]!;
  const what = last ? c.rite[part] : wrongFor(c, part, r);
  if (!what) return;
  const text = last ? PAGE_YES[part].replace('{x}', WORDS[what]!.replace('my back', 'your back')) : PAGE_NO[what]!;
  learn(s, { part, what, yes: last, from: 'Fergus’s logbook', text });
  happened(s, w, `Another page of Fergus’s logbook. ${last ? 'It was tucked under his own stone. ' : ''}It says, “${text}”`, `He found a page of Fergus’s logbook that said: “${text}”`, last ? 0.2 : -0.1, last ? 'So THAT’S it. That’s part of it.' : 'Oh, Fergus. What were you doing down here?');
  doubt(s, w);
}
/** The small hours, with somebody standing there. */
function vigilance(s: SimState, c: Calling, w: Ways, hour: number): void {
  const there = s.neighbours.filter((n) => c.walkers.includes(n.id) && !n.down && hypot(n.x - WELL.x, n.y - WELL.y) < 90);
  if (!there.length) return;
  const watching = awake(s) && !s.body.inside && near(s, WELL, 230);
  const names = there.map((n) => NAMES(n.id)).join(' and ');
  if (watching && due(c, 'walkers', 20, s.hours)) {
    c.fear = clamp(c.fear + 0.3);
    if (c.count.walkers! <= 4) happened(s, w, c.count.walkers === 1 ? `I saw ${names} at the well in the middle of the night, in the dark, not talking. I said hello. ${there.length > 1 ? 'They were' : `${names} was`} fast asleep, standing up, with wet feet.` : [`${names} ${there.length > 1 ? 'were' : 'was'} standing at the well again. I waved my paw about in front of ${NAMES(there[0]!.id)}. Nothing. The water was making a noise like breathing.`, `They’re at the well again: ${names}. Still asleep. This time ${NAMES(there[0]!.id)} was smiling.`, `${names} again, at the well, in the dark. I counted the breathing. There was one more breathing than there were people.`][c.count.walkers! - 2]!, `In the night he found ${names} sleepwalking, standing silently at the well.`, -0.5, `${NAMES(there[0]!.id)}? …${NAMES(there[0]!.id)}, wake up.`);
  }
  const reach = REACH[c.taken.length];
  if (hour < 2.9 || reach === undefined || c.wake < reach || c.wake < c.patience || left(s).length < 2) return;
  const who = there[Math.floor(c.night) % there.length]!;
  c.walkers = [];
  if (watching) {
    c.patience = c.wake + 0.06;
    c.held.push({ who: who.id, hours: s.hours });
    say(s, who.id, 'Biscuit? Why am I outside?');
    s.friends[who.id] = clamp(s.friends[who.id] + 0.2);
    return happened(s, w, `The water came right up over the side and ${NAMES(who.id)} stepped into it. I ran. I got hold of a sleeve and I didn’t let go, and something else didn’t let go either. Then it did. ${NAMES(who.id)} doesn’t remember any of it.`, `The water tried to take ${NAMES(who.id)}, and he held on and pulled ${NAMES(who.id)} back.`, 0.35, 'GOT you. I’ve got you. I’ve GOT you.');
  }
  c.tracks = [...c.tracks, { to: who.id, hours: s.hours, seen: true }].slice(-3);
  who.down = 'taken'; who.home = true; who.walking = false; who.talking = 0; who.visit = null;
  c.taken.push({ who: who.id, hours: s.hours, known: false });
}
function miss(s: SimState, c: Calling, t: Calling['taken'][number], w: Ways): void {
  t.known = true;
  c.fear = clamp(c.fear + 0.25);
  happened(s, w, GONE[t.who] ?? `${NAMES(t.who)} has gone.`, `${NAMES(t.who)} has disappeared. The well took ${NAMES(t.who)} in the night.`, -0.9, `${NAMES(t.who)}? …${NAMES(t.who)}!`);
  for (const who of left(s)) say(s, who, `Has anybody seen ${NAMES(t.who)}?`);
}
function rise(s: SimState, c: Calling, w: Ways): void {
  c.drowned = s.hours;
  c.plan = null; c.walkers = []; c.voice = null; c.tracks = [];
  c.wake = 0.15;
  const names = c.taken.map((t) => NAMES(t.who)).join(' and ');
  happened(s, w, `It came up. It came up over the stones and across the market and it stopped there, as if that was how much it had wanted. ${names ? `${names} won’t be coming home. ` : ''}${c.solved === null ? 'I never worked out what Fergus did. I was close, I think.' : 'I knew what to do and I didn’t do it enough.'} I’m sorry.`, `The well rose and drowned the market for good.${names ? ` ${names} will not come back.` : ''}${c.solved === null ? ' He never worked out how Fergus kept it asleep.' : ' He had missed too many nights.'}`, -1, 'It’s so quiet now. It’s got what it wanted.');
}

// ---- What he does about it -----------------------------------------------------------------
const later = (hour: number): number => (hour < 12 ? hour + 24 : hour);
/** Time to get up and go, if he is going. */
export function ready(s: SimState): 'vigil' | 'watchwell' | null {
  const c = s.calling;
  if (!c || c.drowned !== null || s.me) return null;
  const h = later(s.hours % 24);
  if (c.plan) { const [from, to] = WINDOW[c.plan.when]; if (h >= from - 0.3 && h < to - 0.6) return 'vigil'; }
  return c.stirs && c.walkers.length > 0 && h >= 25.2 && h < 26.4 ? 'watchwell' : null;
}
/** Woken by his own nerve, or by something else. */
export const rouses = (s: SimState): boolean => { const it = ready(s); return it === 'vigil' ? s.needs.energy > 0.2 : it === 'watchwell' && Math.min(s.needs.energy, s.needs.hunger) > 0.3; };
/** He has gone, and stood there, and done it. */
export function attempt(s: SimState, r: Rng, w: Ways): void {
  const c = s.calling;
  if (!c?.plan) return;
  const { night: _, ...did } = c.plan;
  c.plan = null;
  homeward(s);
  if (c.solved !== null) {
    c.kept++;
    c.wake = Math.max(0.01, c.wake - 0.03);
    if (c.taken.length) {
      const home = bringBack(s, c);
      return happened(s, w, `I went back to the well and did it properly, and it let ${home} go. I’m not going to miss any more nights. I’ve said that before. I mean it this time.`, `He did Fergus’s job at the well again, and ${home} came back.`, 0.8, 'You’re back. You’re BACK. I’m sorry. You’re back.');
    }
    if (due(c, 'kept', 24 * 9, s.hours)) happened(s, w, pick(r, ['I did the well tonight. I do it every night now. It’s a bit like locking a door, except that the door listens.', 'Did the usual at the well. Quiet tonight. I think I’m starting to write like Fergus.', 'I took it what it likes and it went to sleep. I said goodnight to Fergus on the way home, since it’s his job really.']), 'He did Fergus’s job at the well, and it slept.', 0.2, 'Goodnight, whatever you are.');
    return;
  }
  const went = wentAs(matches(did, c.rite));
  c.tries.push({ ...did, hours: s.hours, went });
  if (went === 'slept') return settle(s, c, w);
  const what = didText(did);
  if (went === 'worse') {
    c.wake = Math.min(1, c.wake + 0.022);
    c.fear = clamp(c.fear + 0.4);
    happened(s, w, `I tried the well. I took ${what}. That was wrong. That was ALL wrong. The water came up two stones while I stood there, and it was pleased.`, `He took ${his(what)}, and the well got worse. None of it was right.`, -0.5, 'Wrong. Wrong wrong wrong. RUN.');
  } else {
    c.wake = Math.min(1, c.wake + 0.008);
    c.fear = clamp(c.fear + 0.15);
    happened(s, w, `I tried the well. I took ${what}. It stopped to listen. For a moment it was nearly asleep, and then it wasn’t. Some of that was right. I don’t know which some.`, `He took ${his(what)}. The well went quiet for a moment and then woke again, so part of it was right.`, -0.1, 'It listened. Something I did was right. WHICH?');
  }
  doubt(s, w);
}
function settle(s: SimState, c: Calling, w: Ways): void {
  c.solved = s.hours;
  c.kept = 1;
  c.wake = 0.16;
  c.fear *= 0.3;
  c.walkers = []; c.tracks = []; c.voice = null; c.stirs = false;
  const many = c.taken.length;
  const names = bringBack(s, c);
  happened(s, w, `It’s asleep. I took ${didText(c.rite)}, and it sighed, and it went down, and down, and it’s ASLEEP.${many ? ` And ${names} ${many > 1 ? 'were' : 'was'} standing there, dripping, asking what time it was.` : ''} That’s what Fergus did, every night, and he never told anybody. So it’s my job now.`, `He worked out what Fergus used to do, and put the well to sleep.${many ? ` ${names} came back out of the water.` : ''} He will have to do it every night from now on.`, 1, 'It’s asleep. Shh. SHH. It’s asleep.');
}
/** Everyone it has, standing round it in the dark, wet through. */
function bringBack(s: SimState, c: Calling): string {
  const home = c.taken.map((t) => t.who);
  for (const who of home) {
    const n = s.neighbours.find((x) => x.id === who)!;
    const p = RING[who];
    delete n.down;
    Object.assign(n, { x: p.x, y: p.y, home: false, walking: false, heading: Math.PI / 2 });
    const m = s.folk?.[who];
    if (m) { Object.assign(m, { doing: null, aside: null, route: [], butterfly: null }); Object.assign(m.body, { x: p.x, y: p.y, inside: null, pose: 'idle' }); m.needs.energy = Math.max(m.needs.energy, 0.5); m.needs.hunger = Math.max(m.needs.hunger, 0.4); }
    say(s, who, 'It was only a minute, wasn’t it?');
  }
  c.back = [...new Set([...c.back, ...home])];
  c.taken = [];
  return home.map(NAMES).join(' and ');
}
/** He went to look, and came home. */
export function watched(s: SimState): void { homeward(s); s.calling!.stirs = false; }
/** Back to bed after this, however little of the night is left. */
function homeward(s: SimState): void { delete s.lastDone.sleep; s.calling!.last.outing = s.hours; }
export const wantsBed = (s: SimState): boolean => { const h = s.hours % 24; return !s.me && s.hours - (s.calling?.last.outing ?? -99) < 3 && (h > 22 || h < 6); };
/** Too frightened to be hungry. */
export const onEdge = (s: SimState): boolean => !!s.calling && (s.doing?.id === 'vigil' || s.doing?.id === 'watchwell');

/** What a neighbour lets slip. */
export function letSlip(s: SimState, who: VillagerId, r: Rng, w: Ways): void {
  const c = s.calling;
  if (!c || c.drowned !== null || c.solved !== null || c.wake < CALLS || !NOTICED[who]) return;
  const roll = r.next();
  if (!c.told.includes(`dream:${who}`) && DREAMT[who]) {
    if (roll > 0.6) return;
    c.told.push(`dream:${who}`);
    const before = c.told.filter((t) => t.startsWith('dream:')).length > 1;
    return happened(s, w, `${DREAMT[who]}${before ? ' That’s the same stairs. They’re all having the SAME dream.' : ''}`, `${NAMES(who)} told him about a dream of stairs going down under the water${before ? ', the same dream the others have had' : ''}.`, -0.15, 'I don’t like that dream. It isn’t even mine.');
  }
  if (!suspects(c) || c.told.includes(`recall:${who}`) || roll > 0.1) return;
  const part = NOTICED[who]!;
  const what = wrongFor(c, part, r);
  c.told.push(`recall:${who}`);
  if (!what) return;
  const text = RECALLS[what]!;
  learn(s, { part, what, yes: false, from: NAMES(who), text });
  happened(s, w, `I asked about Fergus and the well. ${text} So it isn’t that.`, `He asked ${NAMES(who)} about Fergus. ${text}`, 0.1, 'That’s a clue. That’s an actual CLUE.');
  doubt(s, w);
}
/** An empty line, and an empty river. */
export function emptyRiver(s: SimState, w: Ways): void {
  const c = s.calling;
  if (c && c.drowned === null && c.solved === null && fishLeft(s) < 0.6 && due(c, 'fish', 110, s.hours, 2)) happened(s, w, c.count.fish === 1 ? 'There aren’t any fish. Not one. I can see right to the bottom, and nothing’s moving. Even the clever one has gone. I wonder what it knew.' : 'Still no fish. The river’s so quiet. I think everything that could leave has left.', 'He saw that the fish had all left the water.', -0.25, 'Where IS everybody?');
}

// ---- For telling anybody --------------------------------------------------------------------
export const TRIED: Record<Went, string> = { worse: 'All of it was wrong', stirred: 'Some of it was right', slept: 'It slept' };
export const tryText = (t: Rite): string => cap(his(didText(t)));
/** What he has to go on, plainly. Never the answer, unless he has it. */
export function wellFacts(s: SimState): string[] {
  const c = s.calling;
  if (!c) return [];
  const out: string[] = [];
  if (c.solved !== null) out.push(`To keep the well asleep, he has to ${planText(c.rite)}, every night, as Fergus did.`);
  else if (c.drowned !== null) out.push('The well rose and drowned the market. It can’t be undone.');
  else if (suspects(c)) {
    out.push('Fergus did something at the well every night that kept it asleep. Nobody knows what. Biscuit is trying to work it out: what to bring, when to come and what to do.');
    out.push(...c.clues.slice(-6).map((k) => `${k.from}: ${k.text}`), ...c.tries.slice(-4).map((t) => `He took ${his(didText(t))}. ${TRIED[t.went]}.`));
    if (c.lure.caught) out.push('The voice in the well sounds like Fergus, but it is not Fergus, and it lies.');
  }
  out.push(...c.taken.filter((t) => t.known).map((t) => `${NAMES(t.who)} is missing, ${c.drowned === null ? 'taken by the well. Nobody can visit or talk to' : 'gone for good. Nobody can visit or talk to'} ${NAMES(t.who)}.`));
  return out;
}
/** What he has seen lately, with the day. */
export const lately = (s: SimState): { hours: number; text: string }[] => (s.calling?.facts ?? []).filter((f) => s.hours - f.hours < 72);

const POSES = { hum: 'sit', round: 'dance', back: 'shelter', speak: 'chat' } as const;
/** What going there tonight comes to. */
export function vigilAct(s: SimState, base: Activity): Activity {
  const plan = s.calling?.plan;
  if (!plan) return base;
  const [first, then] = base.steps;
  return { ...base, label: `going to the well ${WORDS[plan.when]} with ${WORDS[plan.bring]}`, steps: [{ ...first!, at: FETCH[plan.bring] }, { ...then!, pose: POSES[plan.way] }] };
}
