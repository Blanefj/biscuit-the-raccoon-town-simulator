/**
 * The language of his robot, and the works that follow it. A program is a few named parts. Each says when it is for, and
 * then what to do, in the words below and no others. `step` goes through them a town minute at a time. Nothing he writes
 * is ever run as code by the page or the keeper: a word that isn't here is turned away before the robot sees it.
 */
import { atan2, cos, hypot, sin } from './exact';
import { findPath, straight, walkable, type Thing } from './path';
import { Rng } from './rng';
import { SPOTS, type SpotId } from './spots';
import type { Pt } from './town';

export const PLACES_IT_KNOWS = { home: 'porch', bench: 'laneBench', library: 'libraryPapers', bakery: 'bakeryAwning', plaza: 'plaza', well: 'well', garden: 'flowers', oak: 'oakShade', dock: 'dockSide', bridge: 'bridge', river: 'riverbank', hill: 'hilltop', meadow: 'meadow', woods: 'woodsWest' } as const satisfies Record<string, SpotId>;
export type BotPlace = keyof typeof PLACES_IT_KNOWS;
export const BOT_PLACES = Object.keys(PLACES_IT_KNOWS) as BotPlace[];
/** What it can pick up, and where that is. */
export const THINGS = { acorn: 'oakRoots', stone: 'riverbank', feather: 'woodsWest', flower: 'flowers', berries: 'woodsSouth', carrot: 'carrots', button: 'cafeBins' } as const satisfies Record<string, SpotId>;
export type BotThing = keyof typeof THINGS;
export const BOT_THINGS = Object.keys(THINGS) as BotThing[];
export const WHOM = ['biscuit', 'marnie', 'otto', 'wren', 'tam', 'anyone'] as const;
export type Whom = (typeof WHOM)[number];
export const SOUNDS = ['hello', 'beep', 'tune', 'alarm', 'sad'] as const;
export type BotSound = (typeof SOUNDS)[number];
export const BOXES = ['red', 'blue', 'green'] as const;
export type Box = (typeof BOXES)[number];
/** Things that are so, or aren't. */
export const SO = ['holding', 'empty', 'night', 'day', 'rain', 'dry', 'running down', 'home', 'maybe', 'hungry jar'] as const;
/** When a part is for. `asked` is only when another part does it by name. */
export const WHENS = ['always', 'wound', 'petted', 'bumped', 'morning', 'evening', 'rain', 'running down', 'asked'] as const;
export type When = (typeof WHENS)[number] | `sees ${Whom}`;
export const ALL_WHENS: readonly When[] = [...WHENS, ...WHOM.map((w) => `sees ${w}` as const)];

export type Cond = { so: (typeof SO)[number] } | { near: Whom } | { box: Box; is: '>' | '<' | '='; n: number };
export type BotLine =
  | { do: 'go' | 'leave'; place: BotPlace } | { do: 'follow'; who: Whom; n: number } | { do: 'walk' | 'turn' | 'wait' | 'dance' | 'repeat'; n: number }
  | { do: 'find'; what: BotThing } | { do: 'give'; who: Whom } | { do: 'feed' | 'else' | 'end' } | { do: 'say'; sound: BotSound } | { do: 'light'; on: boolean }
  | { do: 'set' | 'add'; box: Box; n: number } | { do: 'if'; cond: Cond } | { do: 'do'; part: string };
export interface Part { name: string; when: When; /** What he wanted it to do, in his own words. */ does: string; lines: BotLine[] }

export const MOST_LINES = 14;
export const MOST_PARTS = 6;
const DEEPEST = 4;

// ---- Reading and writing it --------------------------------------------------------------------
const PART_NAME = /^[a-z]{2,12}$/;
export const partName = (raw: unknown): string | null => (typeof raw === 'string' && PART_NAME.test(raw) && ![...BOT_PLACES, ...WHOM, ...BOXES].includes(raw as never) ? raw : null);
export const isWhen = (raw: unknown): raw is When => ALL_WHENS.includes(raw as When);
const whole = (raw: string | undefined, lo: number, hi: number): number | null => { if (!raw || !/^-?\d{1,4}$/.test(raw)) return null; return Math.max(lo, Math.min(hi, Number(raw))); };
const among = <T extends string>(raw: string | undefined, all: readonly T[]): T | null => (all.includes(raw as T) ? (raw as T) : null);

function readCond(w: string[]): Cond | null {
  const all = w.join(' ');
  const so = among(all, SO);
  if (so) return { so };
  if (w[0] === 'near' && w.length === 2) { const near = among(w[1], WHOM); return near && { near }; }
  const box = among(w[0], BOXES);
  const is = among(w[1], ['>', '<', '='] as const);
  const n = whole(w[2], -99, 99);
  return box && is && n !== null && w.length === 3 ? { box, is, n } : null;
}
/** One line of it, as he would write it down. Null if it isn't one. */
export function readLine(raw: unknown): BotLine | null {
  if (typeof raw !== 'string' || raw.length > 40) return null;
  const [word, ...w] = raw.trim().toLowerCase().split(/\s+/);
  const some = <T,>(v: T | null, many = 1): T | null => (w.length === many ? v : null);
  const num = (lo: number, hi: number, at = 0): number | null => whole(w[at], lo, hi);
  switch (word) {
    case 'else': case 'end': return w.length ? null : { do: word };
    case 'feed': return w.join(' ') === 'jar' ? { do: 'feed' } : null;
    case 'go': case 'leave': { const place = some(among(w[0], BOT_PLACES)); return place && { do: word, place }; }
    case 'find': { const what = some(among(w[0], BOT_THINGS)); return what && { do: word, what }; }
    case 'give': { const who = some(among(w[0], WHOM)); return who && { do: word, who }; }
    case 'follow': { const who = some(among(w[0], WHOM), 2); const n = num(1, 60, 1); return who && n !== null ? { do: word, who, n } : null; }
    case 'say': { const sound = some(among(w[0], SOUNDS)); return sound && { do: word, sound }; }
    case 'light': { const on = some(among(w[0], ['on', 'off'] as const)); return on && { do: word, on: on === 'on' }; }
    case 'walk': { const n = some(num(1, 20)); return n ? { do: word, n } : null; }
    case 'turn': { const n = some(num(-360, 360)); return n !== null ? { do: word, n } : null; }
    case 'wait': case 'dance': { const n = some(num(1, 60)); return n ? { do: word, n } : null; }
    case 'repeat': { const n = some(num(1, 20)); return n ? { do: word, n } : null; }
    case 'set': case 'add': { const box = some(among(w[0], BOXES), 2); const n = num(-99, 99, 1); return box && n !== null ? { do: word, box, n } : null; }
    case 'if': { const cond = readCond(w); return cond && { do: word, cond }; }
    case 'do': { const part = some(partName(w[0])); return part ? { do: word, part } : null; }
    default: return null;
  }
}
const condText = (c: Cond): string => ('so' in c ? c.so : 'near' in c ? `near ${c.near}` : `${c.box} ${c.is} ${c.n}`);
export function lineText(l: BotLine): string {
  switch (l.do) {
    case 'go': case 'leave': return `${l.do} ${l.place}`;
    case 'find': return `find ${l.what}`;
    case 'give': return `give ${l.who}`;
    case 'follow': return `follow ${l.who} ${l.n}`;
    case 'say': return `say ${l.sound}`;
    case 'light': return `light ${l.on ? 'on' : 'off'}`;
    case 'feed': return 'feed jar';
    case 'set': case 'add': return `${l.do} ${l.box} ${l.n}`;
    case 'if': return `if ${condText(l.cond)}`;
    case 'do': return `do ${l.part}`;
    case 'else': case 'end': return l.do;
    default: return `${l.do} ${l.n}`;
  }
}
const opens = (l: BotLine): boolean => l.do === 'if' || l.do === 'repeat';
/** The whole of a part, set in so that it can be read. */
export function partText(p: Pick<Part, 'lines'>): string[] {
  let deep = 0;
  return p.lines.map((l) => {
    if (l.do === 'end' || l.do === 'else') deep = Math.max(0, deep - 1);
    const row = `${'  '.repeat(deep)}${lineText(l)}`;
    if (opens(l) || l.do === 'else') deep++;
    return row;
  });
}
/** Whether it takes any time to do. A part that is always going has to have something in it that does. */
const SLOW: ReadonlySet<string> = new Set(['go', 'leave', 'find', 'give', 'follow', 'feed', 'walk', 'wait', 'dance', 'say', 'light']);
/** What is wrong with it, or the lines themselves. */
export function readLines(raw: unknown): BotLine[] | string {
  if (!Array.isArray(raw) || !raw.length) return 'there are no lines';
  if (raw.length > MOST_LINES) return `it has more than ${MOST_LINES} lines`;
  const lines: BotLine[] = [];
  const open: ('if' | 'else' | 'repeat')[] = [];
  for (const x of raw as unknown[]) {
    const l = readLine(x);
    if (!l) return `“${String(x).slice(0, 40)}” isn’t a line it knows`;
    if (l.do === 'if' || l.do === 'repeat') { open.push(l.do); if (open.length > DEEPEST) return 'it goes too deep'; }
    if (l.do === 'else') { if (open.at(-1) !== 'if') return 'there is an else without an if'; open[open.length - 1] = 'else'; }
    if (l.do === 'end' && !open.pop()) return 'there is an end with nothing to end';
    lines.push(l);
  }
  if (open.length) return `there is no end for a ${open.at(-1) === 'repeat' ? 'repeat' : 'if'}`;
  if (!lines.some((l) => !['else', 'end', 'if', 'repeat'].includes(l.do))) return 'it doesn’t do anything';
  return lines;
}

// ---- The works -----------------------------------------------------------------------------------
interface Frame { part: string; at: number; loops: { at: number; left: number }[] }
/** Where it has got to. */
export interface Works {
  x: number; y: number; heading: number; travelled: number;
  holding: BotThing | null; boxes: Record<Box, number>; light: boolean; wound: number;
  /** The part it is in the middle of, and any that asked for that one. */
  frames: Frame[];
  /** What it is busy with, and when it gives up. */
  task: { until: number; begun: number; to: Pt | null } | null;
  route: Pt[]; dancing: boolean;
  said: { sound: BotSound; at: number } | null;
  /** Something that has just happened to it. */
  events: When[];
  /** When it last took notice of each. */
  noticed: Partial<Record<Whom, number>>;
  was: { night: boolean; rain: boolean; low: boolean };
  rng: number;
}
export const newWorks = (at: Pt, rng: number): Works => ({
  x: at.x, y: at.y, heading: Math.PI / 2, travelled: 0, holding: null, boxes: { red: 0, blue: 0, green: 0 }, light: false, wound: 0, frames: [], task: null, route: [], dancing: false, said: null, events: [], noticed: {}, was: { night: false, rain: false, low: false }, rng,
});
/** What it can tell about the town, and what it can do to it. Everything it does goes through here. */
export interface World {
  hours: number; night: boolean; rain: boolean; jar: 'hungry' | 'fed' | null; things: readonly Thing[];
  /** Where somebody is, if they are out and about. */
  where: (who: Exclude<Whom, 'anyone'>) => Pt | null;
  take: (what: BotThing, r: Rng) => boolean;
  hand: (who: Exclude<Whom, 'anyone'>, what: BotThing) => void;
  leave: (place: BotPlace, what: BotThing) => void;
  feed: () => void;
  /** Once a minute that it goes along with somebody. */
  along: (who: Exclude<Whom, 'anyone'>) => void;
  sound: (what: BotSound) => void;
  /** For the paper tape it keeps of what it did. */
  tape: (what: string) => void;
}
/** How far it gets in a minute of town time, which is a second. */
export const PACE = 34;
/** How many hours it goes for on one winding. */
export const WINDING = 40;
const STRIDE = 20;
const SEES = 120;
const NEAR = 60;
const LOW = 0.2;
/** Most lines in one minute, so that it always gets to the end of one. */
const BUSY = 40;
const PATIENCE = 3;
const EACH = WHOM.filter((w) => w !== 'anyone') as Exclude<Whom, 'anyone'>[];
const far = (a: Pt, b: Pt): number => hypot(a.x - b.x, a.y - b.y);
const nearest = (b: Works, w: World, who: Whom): { who: Exclude<Whom, 'anyone'>; at: Pt } | null => {
  const all = (who === 'anyone' ? EACH : [who]).flatMap((id) => { const at = w.where(id); return at ? [{ who: id, at }] : []; });
  return all.reduce<(typeof all)[number] | null>((m, x) => (!m || far(b, x.at) < far(b, m.at) ? x : m), null);
};
function holds(c: Cond, b: Works, w: World, r: Rng): boolean {
  if ('near' in c) { const n = nearest(b, w, c.near); return !!n && far(b, n.at) < SEES; }
  if ('box' in c) { const v = b.boxes[c.box]; return c.is === '>' ? v > c.n : c.is === '<' ? v < c.n : v === c.n; }
  switch (c.so) {
    case 'holding': return b.holding !== null;
    case 'empty': return b.holding === null;
    case 'night': return w.night;
    case 'day': return !w.night;
    case 'rain': return w.rain;
    case 'dry': return !w.rain;
    case 'running down': return b.wound < LOW;
    case 'home': return far(b, SPOTS.porch) < NEAR;
    case 'maybe': return r.next() < 0.5;
    case 'hungry jar': return w.jar === 'hungry';
  }
}
/** The line after the end that belongs to this one, or after its else. */
function past(lines: readonly BotLine[], i: number, orElse: boolean): number {
  for (let k = i + 1, deep = 1; k < lines.length; k++) {
    const l = lines[k]!;
    if (opens(l)) deep++;
    else if (l.do === 'end' && --deep === 0) return k + 1;
    else if (l.do === 'else' && deep === 1 && orElse) return k + 1;
  }
  return lines.length;
}
/** Where it sets off from, near enough: a place it knows, or the nearest paving slab. Ways round are kept by where they start and end, so this lets it use the same ones again. */
const KNOWS: readonly Pt[] = [...new Set([...Object.values(PLACES_IT_KNOWS), ...Object.values(THINGS), 'jar' as const])].map((x) => SPOTS[x]);
const slab = (p: Pt): Pt => KNOWS.find((k) => far(k, p) < 26) ?? ({ x: Math.round(p.x / 16) * 16, y: Math.round(p.y / 16) * 16 });
/** Off somewhere. True once it is there, or as near as it can get. */
function toward(b: Works, at: Pt, w: World, near: number): boolean {
  // A copy, or it would be holding on to somebody who is still walking about.
  const to = { x: at.x, y: at.y };
  if (far(b, to) <= near) { b.route = []; return true; }
  const { task } = b;
  // Somebody who has moved on is worth a new way round, but not every minute. A long way off, the old way is still about right.
  if (!b.route.length || (task?.to && far(task.to, to) > Math.max(70, far(b, to) * 0.6))) { b.route = straight(b, to, w.things) ? [to] : findPath(slab(b), KNOWS.includes(at) ? to : slab(to), w.things); if (task) task.to = to; }
  if (!b.route.length) return true;
  for (let left = PACE; left > 0 && b.route.length;) {
    const next = b.route[0]!;
    const d = far(b, next);
    if (d > 0.01) b.heading = atan2(next.y - b.y, next.x - b.x);
    const go = Math.min(d, left);
    if (d > 0.01) { b.x += ((next.x - b.x) / d) * go; b.y += ((next.y - b.y) / d) * go; b.travelled += go; }
    left -= go;
    if (go >= d) b.route.shift();
    if (far(b, to) <= near) { b.route = []; return true; }
  }
  return far(b, to) <= near || !b.route.length;
}
const NOISES: Record<BotSound, string> = { hello: 'said hello', beep: 'beeped', tune: 'played a tune', alarm: 'sounded its alarm', sad: 'made a sad noise' };
/** One line. True if it is finished with, and false if it goes on into the next minute. */
function work(l: BotLine, b: Works, w: World, r: Rng): boolean {
  const fresh = !b.task;
  const t = (b.task ??= { until: w.hours + PATIENCE, begun: w.hours, to: null });
  const passed = (w.hours - t.begun) * 60;
  const giveUp = w.hours > t.until;
  switch (l.do) {
    case 'wait': return passed >= l.n - 0.5;
    case 'say': b.said = { sound: l.sound, at: w.hours }; w.sound(l.sound); w.tape(NOISES[l.sound]); return true;
    case 'light': if (l.on && !b.light) w.tape('turned its light on'); b.light = l.on; return true;
    case 'dance': b.dancing = passed < l.n - 0.5; if (fresh) w.tape('danced'); return !b.dancing;
    case 'go': {
      const there = toward(b, SPOTS[PLACES_IT_KNOWS[l.place]], w, 22);
      // Only if it had to go anywhere to be there.
      if (there && !fresh) w.tape(l.place === 'home' ? 'went home' : `went to the ${l.place}`);
      return there || giveUp;
    }
    case 'walk': {
      const steps = Math.min(l.n, Math.round((passed + 1) * (PACE / STRIDE)));
      for (let i = Math.round(passed * (PACE / STRIDE)); i < steps; i++) {
        const to = { x: b.x + cos(b.heading) * STRIDE, y: b.y + sin(b.heading) * STRIDE };
        if (!walkable(to)) { b.events.push('bumped'); w.tape('bumped into something'); return true; }
        Object.assign(b, to);
        b.travelled += STRIDE;
      }
      return steps >= l.n;
    }
    case 'follow': {
      const n = nearest(b, w, l.who);
      if (!n) { if (fresh) w.tape(`couldn’t find ${l.who === 'anyone' ? 'anybody' : l.who} to follow`); return true; }
      if (toward(b, n.at, w, 46)) { b.heading = atan2(n.at.y - b.y, n.at.x - b.x); }
      if (far(b, n.at) < SEES) { w.along(n.who); if (passed >= l.n - 0.5) w.tape(`followed ${n.who}`); }
      return passed >= l.n - 0.5;
    }
    case 'find': {
      if (b.holding) { w.tape(`couldn’t pick up a ${l.what} because its claw was full`); return true; }
      if (!toward(b, SPOTS[THINGS[l.what]], w, 24)) return giveUp;
      if (w.take(l.what, r)) { b.holding = l.what; w.tape(`found ${l.what}`); } else w.tape(`looked for ${l.what} and found none`);
      return true;
    }
    case 'give': {
      if (!b.holding) { w.tape('had nothing to give'); return true; }
      const n = nearest(b, w, l.who);
      if (!n) { w.tape(`had ${b.holding} for ${l.who}, who was indoors`); return true; }
      if (!toward(b, n.at, w, 46)) { if (giveUp) w.tape(`couldn’t catch up with ${n.who}`); return giveUp; }
      w.hand(n.who, b.holding);
      w.tape(`gave ${b.holding} to ${n.who}`);
      b.holding = null;
      return true;
    }
    case 'leave': {
      if (!b.holding) { w.tape('had nothing to leave'); return true; }
      if (!toward(b, SPOTS[PLACES_IT_KNOWS[l.place]], w, 22) && !giveUp) return false;
      w.leave(l.place, b.holding);
      w.tape(`left ${b.holding} at ${l.place}`);
      b.holding = null;
      return true;
    }
    case 'feed': if (!toward(b, SPOTS.jar, w, 24) && !giveUp) return false; w.feed(); return true;
    default: return true;
  }
}
/** The parts this is a job for. If there are a few, it does one after another, in the order he wrote them. */
const forWhen = (parts: readonly Part[], when: When): Frame[] | null => { const some = parts.filter((p) => p.when === when); return some.length ? some.map((p) => ({ part: p.name, at: 0, loops: [] })).reverse() : null; };

/** A minute of its life. */
export function step(b: Works, parts: readonly Part[], w: World): void {
  if (b.wound <= 0 || !parts.length) return;
  const r = new Rng(b.rng);
  b.wound = Math.max(0, b.wound - 1 / (WINDING * 60));
  if (b.wound === 0) { Object.assign(b, { frames: [], task: null, route: [], dancing: false, light: false }); w.tape('ran down'); b.rng = r.state; return; }
  // What has just begun to be so.
  const low = b.wound < LOW;
  if (w.night !== b.was.night) b.events.push(w.night ? 'evening' : 'morning');
  if (w.rain && !b.was.rain) b.events.push('rain');
  if (low && !b.was.low) b.events.push('running down');
  b.was = { night: w.night, rain: w.rain, low };
  for (const who of EACH) {
    const at = w.where(who);
    if (!at || far(b, at) > SEES) continue;
    if (w.hours - (b.noticed[who] ?? -99) > 1) b.events.push(forWhen(parts, `sees ${who}`) ? `sees ${who}` : 'sees anyone');
    b.noticed[who] = w.hours;
  }
  // Only what it does all the time can be put off for something else.
  const now = b.frames[0] && parts.find((p) => p.name === b.frames[0]!.part);
  if (!now || now.when === 'always') {
    const next = b.events.map((e) => forWhen(parts, e)).find((f) => f);
    if (next) Object.assign(b, { frames: next, task: null, route: [], dancing: false });
    b.events = [];
  } else b.events = b.events.slice(-4);
  if (!b.frames.length) b.frames = forWhen(parts, 'always') ?? [];

  for (let i = 0; i < BUSY && b.frames.length; i++) {
    const f = b.frames.at(-1)!;
    const lines = parts.find((p) => p.name === f.part)?.lines;
    const l = lines?.[f.at];
    // The end of a part. Doing it all again waits for the next minute.
    if (!lines || !l) { b.frames.pop(); if (!b.frames.length) break; continue; }
    if (SLOW.has(l.do)) { if (!work(l, b, w, r)) break; b.task = null; b.route = []; f.at++; // Hunting about, handing something over, a beep or a flash of its light uses up the minute, or nobody would notice.
      if (l.do !== 'go' && l.do !== 'follow' && l.do !== 'wait') break; continue; }
    f.at++;
    if (l.do === 'turn') b.heading += (l.n * Math.PI) / 180;
    else if (l.do === 'set') b.boxes[l.box] = l.n;
    else if (l.do === 'add') b.boxes[l.box] = Math.max(-999, Math.min(999, b.boxes[l.box] + l.n));
    else if (l.do === 'do') { if (b.frames.length < DEEPEST + MOST_PARTS && parts.some((p) => p.name === l.part)) b.frames.push({ part: l.part, at: 0, loops: [] }); }
    else if (l.do === 'repeat') f.loops.push({ at: f.at, left: l.n });
    else if (l.do === 'if') { if (!holds(l.cond, b, w, r)) f.at = past(lines, f.at - 1, true); }
    // It got here by doing the first half, so the other half is not for now.
    else if (l.do === 'else') f.at = past(lines, f.at - 1, false);
    else if (l.do === 'end') {
      const loop = f.loops.at(-1);
      // Whether this is the end of a repeat, and not of an if inside it.
      if (loop && past(lines, loop.at - 1, false) === f.at) { if (--loop.left > 0) f.at = loop.at; else f.loops.pop(); }
    }
  }
  b.rng = r.state;
}
/** Something that can't be what he meant, going by when the part is for. */
export function forgetful(lines: readonly BotLine[], when: When): string | null {
  if (when === 'always' && !lines.some((l) => SLOW.has(l.do) || l.do === 'do')) return 'nothing in it takes any time, and it is always going';
  return null;
}
