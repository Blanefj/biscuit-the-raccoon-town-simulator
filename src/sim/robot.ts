/**
 * His robot. Somebody has left a broken tin toy right outside his front door, and nobody mentions it. He mends it, winds
 * it up, and decides for himself what it is for: a pet, a helper, or something nobody has thought of. He writes what it
 * does a part at a time, in the words of `bot.ts`, watches what really comes of it, and changes what isn't right, or his
 * mind. It has no mind of its own. It keeps a paper tape of what it did, and that is the only way it can tell him.
 */
import type { Activity } from './activities';
import { itemName } from './aims';
import { BOT_THINGS, forgetful, isWhen, MOST_PARTS, PLACES_IT_KNOWS, newWorks, partName, readLines, step, type BotLine, type BotPlace, type BotSound, type BotThing, type Part, type When, type Works, type World } from './bot';
import { plain } from './crafts';
import { hypot } from './exact';
import type { Mark } from './growth';
import { warm } from './heart';
import type { Rng } from './rng';
import { peckish } from './sourdough';
import { DOORS, SPOTS } from './spots';
import type { SimState } from './state';
import type { Pt } from './town';
import { villager, type VillagerId } from './villagers';

/** Right outside his front door. */
export const DOORSTEP: Pt = { x: 494, y: 506 };

export interface Piece { name: string; when: When; does: string }
export type Verdict = 'happy' | 'fix' | 'change' | 'rest';
interface Purpose { is: 'purpose'; name: string; wants: string; why: string; pieces: Piece[] }
interface Written { is: 'piece'; part: Part; says: string }
interface Review { is: 'review'; verdict: Verdict; says: string; piece: Piece | null }
export type Answer = Purpose | Written | Review;
/** The same as his mind sends it, with the lines still as he would write them down. */
export type Reply = Purpose | { is: 'piece'; name: string; does: string; lines: string[]; says: string } | Review;
/** What he is making up his mind about, and what he has come up with. */
export interface Asking { id: number; is: Answer['is']; at: number; piece: Piece | null; answer: Answer | null }
export interface Did { what: string; /** The part it was in the middle of. */ part: string; hours: number; /** The last of them, if it did the same again and again. */ n: number }
export interface Robot {
  found: boolean; /** How far he has got with mending it, up to 1. */ work: number; mended: number | null;
  name: string | null; /** What it is for, and why he wanted that. */ wants: string; why: string; settled: number;
  /** Parts he has still to write. */
  todo: Piece[]; parts: Part[]; version: number; touched: number; works: Works | null;
  asking: Asking | null; count: number; /** He has gone off what it is for, and means to think again. */ rethink: boolean;
  /** What it has done since he last changed it, newest last, and how many hours it has been going for. */
  tape: Did[]; ran: number;
  /** What he thinks of it, and what it was for before. */
  says: string; bond: number; before: { wants: string; hours: number }[]; watched: number;
  /** Put away until then. */
  rest: number | null;
  /** How it has gone down with everybody else, and what they have to tell him about it. */
  liked: Partial<Record<VillagerId, number>>; news: { who: VillagerId; key: string; what: BotThing; hours: number }[]; told: string[];
  /** What it has put down about the town. */
  left: { what: BotThing; place: BotPlace; hours: number }[]; brought: number; wound: number; pats: number;
}
export const newRobot = (): Robot => ({
  found: false, work: 0, mended: null, name: null, wants: '', why: '', settled: 0, todo: [], parts: [], version: 0, touched: 0, works: null, asking: null, count: 0, rethink: false, tape: [], ran: 0, says: '', bond: 0, before: [], watched: 0, rest: null, liked: {}, news: [], told: [], left: [], brought: 0, wound: 0, pats: 0,
});
type Think = (line: string) => void;
const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const cap = (t: string): string => t && t[0]!.toUpperCase() + t.slice(1);
/** What he calls it. */
export const botName = (s: SimState): string => s.growth.robot.name ?? 'the robot';
export const botAt = (s: SimState): Pt => s.growth.robot.works ?? DOORSTEP;
export const asleep = (s: SimState): boolean => { const b = s.growth.robot; return b.rest !== null && s.hours < b.rest; };
/** When he goes to see to it, it stands still. */
export const BOT_ACTS: ReadonlySet<string> = new Set(['mendbot', 'teachbot', 'windbot', 'watchbot', 'patbot']);

// ---- What there is for him to do about it ----------------------------------------------------------
export const canMendBot = (s: SimState): boolean => { const b = s.growth.robot; return b.found && b.mended === null; };
const undecided = (b: Robot): boolean => b.mended !== null && (!b.name || b.rethink);
export const canTeach = (s: SimState): boolean => { const b = s.growth.robot; return b.mended !== null && !asleep(s) && (undecided(b) || b.todo.length > 0) && s.hours - b.touched > 0.5; };
export const isDown = (s: SimState): boolean => { const b = s.growth.robot; return !!b.works && b.parts.length > 0 && !b.todo.length && !undecided(b) && !asleep(s) && b.works.wound < 0.12; };
/** Long enough for it to have done something worth looking at, and a little longer each time that nothing was wrong. */
export const canWatchBot = (s: SimState): boolean => { const b = s.growth.robot; return b.parts.length > 0 && !b.todo.length && !undecided(b) && !asleep(s) && b.ran > 6 + Math.min(4, b.watched) * 24; };
export const canPat = (s: SimState): boolean => { const b = s.growth.robot; return b.parts.length > 0 && !undecided(b) && !b.todo.length && !asleep(s) && b.works!.wound > 0; };
export const botCan: Record<string, (s: SimState) => boolean> = { mendbot: canMendBot, teachbot: canTeach, windbot: isDown, watchbot: canWatchBot, patbot: canPat };
/** How hard each of them pulls, and why. */
export function botPull(s: SimState, id: string): { by: number; why: string } {
  const b = s.growth.robot;
  const it = botName(s);
  if (id === 'mendbot') return { by: 13, why: b.work > 0 ? 'the tin robot is in bits on his step and he wants to know if it goes' : 'there’s a broken tin robot right outside his door' };
  if (id === 'teachbot') return { by: undecided(b) ? 14 : 10, why: undecided(b) ? 'he wants to decide what his robot is for' : `he hasn’t finished telling ${it} what to do` };
  if (id === 'windbot') return { by: 6 + b.bond * 3, why: `${it} has run down and wants winding up` };
  if (id === 'watchbot') return { by: 8, why: `he wants to see whether ${it} does what he told it` };
  return { by: 1.6 + b.bond * 1.6, why: b.bond > 0.5 ? `he’s very fond of ${it}` : `he wants to say hello to ${it}` };
}
export function botAct(s: SimState, base: Activity): Activity {
  const b = s.growth.robot;
  const it = botName(s);
  const next = b.todo[0];
  const label = base.id === 'teachbot' ? (undecided(b) ? 'deciding what his robot is for' : next ? `writing ${b.parts.some((p) => p.name === next.name) ? 'a better' : 'the'} “${next.name}” part for ${it}` : base.label)
    : base.id === 'windbot' ? `winding ${it} up` : base.id === 'watchbot' ? `watching what ${it} does` : base.id === 'patbot' ? `patting ${it}` : base.label;
  return { ...base, label };
}

// ---- Finding it, and getting it going ---------------------------------------------------------------
/** Nobody tells him that it is there. */
export function spotRobot(s: SimState, mark: Mark): string | null {
  const b = s.growth.robot;
  const at = s.body;
  if (s.me || b.found || at.inside || at.pose === 'sleep' || hypot(at.x - DOORSTEP.x, at.y - DOORSTEP.y) > 130) return null;
  b.found = true;
  mark('aimed', 'There’s a tin robot right outside my door. It’s got two round eyes, a key in its back and one leg off. I’ve looked up the lane and down the lane. Nobody. It’s looking at ME.', 'He found a broken tin robot right outside his front door.', 0.55);
  return 'Hello? …You’ve only got one leg on.';
}
function ask(s: SimState, is: Asking['is'], piece: Piece | null = null): void {
  const b = s.growth.robot;
  if (b.asking) return;
  b.asking = { id: ++b.count, is, at: s.hours, piece, answer: null };
}
/** He has sat down with it, and it is time to think. */
export function sitWithBot(s: SimState, id: string): void {
  const b = s.growth.robot;
  if (s.me) return;
  // Left over from something else that he never got to the end of.
  const is = id === 'watchbot' ? 'review' : undecided(b) ? 'purpose' : 'piece';
  if (b.asking && (b.asking.is !== is || !b.asking.answer)) b.asking = null;
  if (id === 'watchbot') ask(s, 'review');
  else if (id === 'teachbot') { if (is === 'purpose') ask(s, 'purpose'); else if (b.todo[0]) ask(s, 'piece', b.todo[0]); }
}

// ---- What he comes up with --------------------------------------------------------------------------
const HE_OR_SHE = /\b(he|she|him|her|his|hers|himself|herself)\b/i;
/** Words of his own: short, plain and about the thing in front of him. */
const words = (raw: unknown, max: number, min = 6): string | null => (typeof raw === 'string' && raw.length >= min && plain(raw, max) === raw && !/[@/]/.test(raw) && !HE_OR_SHE.test(raw) && !/\bBiscuit\b/.test(raw) ? raw : null);
const TAKEN = new Set(['Biscuit', 'Marnie', 'Otto', 'Wren', 'Fergus', 'Tam', 'Juniper', 'Pim', 'Blane']);
const goodName = (raw: unknown): string | null => { const n = typeof raw === 'string' && /^\p{Lu}[\p{L}’-]{1,11}(?: \p{Lu}[\p{L}’-]{1,11})?$/u.test(raw) ? words(raw, 24, 2) : null; return n && !TAKEN.has(n) ? n : null; };
export function checkPiece(raw: unknown): Piece | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const name = partName(r.name);
  const does = words(r.does, 150);
  return name && does && isWhen(r.when) ? { name, when: r.when, does } : null;
}
/** What he has answered, if it is one, and what is wrong with it if it isn't. */
export function checkAnswer(raw: unknown, b: Robot): Answer | string {
  if (typeof raw !== 'object' || raw === null) return 'it isn’t an answer';
  const r = raw as Record<string, unknown>;
  const a = b.asking;
  if (!a || r.is !== a.is) return 'it isn’t what he was thinking about';
  if (a.is === 'purpose') {
    const name = goodName(r.name);
    const [wants, why] = [words(r.wants, 165), words(r.why, 165)];
    if (!name) return 'the name won’t do';
    if (!wants || !why) return 'he hasn’t said what it is for and why in plain words of his own';
    if (!Array.isArray(r.pieces) || r.pieces.length < 2 || r.pieces.length > MOST_PARTS) return `it needs 2 to ${MOST_PARTS} parts`;
    const pieces = r.pieces.map(checkPiece);
    if (pieces.some((p) => !p)) return 'one of the parts has a name, a when or a does that won’t do';
    const all = pieces as Piece[];
    if (new Set(all.map((p) => p.name)).size < all.length) return 'two parts have the same name';
    const whens = all.map((p) => p.when).filter((w) => w !== 'asked');
    if (!whens.length) return 'nothing would ever start it';
    return { is: 'purpose', name, wants, why, pieces: all };
  }
  const says = words(r.says, 165);
  if (!says) return 'he hasn’t said anything about it in plain words of his own';
  if (a.is === 'piece') {
    if (r.name !== a.piece?.name || r.does !== a.piece?.does) return 'it isn’t the part he was thinking about';
    const lines = readLines(r.lines);
    if (typeof lines === 'string') return lines;
    const { name, when, does } = a.piece!;
    const names = new Set([...b.parts, ...b.todo].map((p) => p.name));
    const lost = lines.find((l) => l.do === 'do' && (!names.has(l.part) || l.part === name));
    if (lost) return `there is no other part called “${(lost as Extract<BotLine, { do: 'do' }>).part}”`;
    const slip = forgetful(lines, when);
    if (slip) return slip;
    return { is: 'piece', part: { name, when, does, lines }, says };
  }
  if (r.verdict !== 'happy' && r.verdict !== 'fix' && r.verdict !== 'change' && r.verdict !== 'rest') return 'he hasn’t made up his mind';
  const piece = r.verdict === 'fix' ? checkPiece(r.piece) : null;
  if (r.verdict === 'fix') {
    if (!piece) return 'he hasn’t said which part to change, and what it should do';
    const old = b.parts.find((p) => p.name === piece.name);
    if (!old && b.parts.length >= MOST_PARTS) return 'there is no room for another part';
  }
  return { is: 'review', verdict: r.verdict, says, piece };
}
/** His mind has settled it. What he does with it waits until he has finished sitting there. */
export function settleBot(s: SimState, id: unknown, raw: unknown): boolean {
  const b = s.growth.robot;
  if (!b.asking || b.asking.id !== id || b.asking.answer) return false;
  const a = checkAnswer(raw, b);
  if (typeof a === 'string') return false;
  b.asking.answer = a;
  return true;
}
/** With nobody to ask, he falls back on what most people would do with a robot. */
const PLAIN: Omit<Purpose, 'is' | 'name'> & { lines: Record<string, string[]> } = {
  wants: 'It walks about with me, so that there’s two of us.', why: 'I’ve never had anybody shorter than me to look after.',
  pieces: [{ name: 'along', when: 'always', does: 'It comes along with me for a while, and then has a rest.' }, { name: 'hello', when: 'petted', does: 'It says hello and does a dance when I pat it.' }, { name: 'homeward', when: 'running down', does: 'It goes home before it runs down.' }],
  lines: { along: ['follow biscuit 40', 'wait 10'], hello: ['say hello', 'dance 3'], homeward: ['say sad', 'go home', 'wait 20'] },
};
const NAMES = ['Sprocket', 'Clank', 'Tin Tin', 'Rivet', 'Bolt'] as const;
/** Simple things that any part could do, by when it is for. */
const SIMPLY = (when: When): string[] => (when === 'always' ? ['follow biscuit 30', 'wait 15'] : when === 'running down' ? ['go home', 'wait 20'] : when === 'evening' ? ['light on', 'go home'] : when === 'morning' ? ['light off', 'say hello'] : when.startsWith('sees') ? ['say hello', 'wait 2'] : ['say beep', 'dance 2']);

function begin(s: SimState, a: Purpose, mark: Mark, think: Think): void {
  const b = s.growth.robot;
  const again = b.name !== null;
  if (again) b.before = [...b.before, { wants: b.wants, hours: b.settled }].slice(-6);
  const name = b.name ?? a.name;
  Object.assign(b, { name, wants: a.wants, why: a.why, settled: s.hours, todo: a.pieces.map((p) => ({ ...p })), parts: [], tape: [], ran: 0, watched: 0, touched: s.hours, says: a.why, rethink: false });
  // Whatever it was in the middle of doesn't matter any more.
  Object.assign(b.works!, { frames: [], task: null, route: [], dancing: false, events: [], boxes: { red: 0, blue: 0, green: 0 } });
  think(a.wants);
  if (again) mark('aimed', `I’ve changed my mind about what ${name} is for. ${a.wants} ${a.why}`, `He changed his mind about what ${name}, his robot, is for.`, 0.4);
  else mark('aimed', `I’ve decided about the robot. It’s called ${name}. ${a.wants} ${a.why}`, `He called his robot ${name} and decided what it is for.`, 0.7);
}
/** He gets up again, with whatever he has come up with. */
export function taughtBot(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const b = s.growth.robot;
  const now = b.asking;
  b.asking = null;
  if (!b.works || !now) return;
  s.growth.skills.coding = clamp(s.growth.skills.coding + 0.03 * (1 - s.growth.skills.coding));
  if (now.is === 'purpose') { const { lines: _, ...rest } = PLAIN; return begin(s, now.answer?.is === 'purpose' ? now.answer : { is: 'purpose', name: NAMES[Math.floor(r.next() * NAMES.length)]!, ...rest }, mark, think); }
  const want = now.piece;
  if (now.is !== 'piece' || !want) return;
  const a = now.answer?.is === 'piece' ? now.answer : null;
  const lines = a?.part.lines ?? (readLines(b.wants === PLAIN.wants ? PLAIN.lines[want.name] ?? SIMPLY(want.when) : SIMPLY(want.when)) as BotLine[]);
  const old = b.parts.findIndex((p) => p.name === want.name);
  const part: Part = { ...want, lines };
  if (old >= 0) b.parts[old] = part; else b.parts.push(part);
  b.todo = b.todo.filter((p) => p.name !== want.name);
  b.version++;
  b.touched = s.hours;
  b.tape = [];
  b.ran = 0;
  Object.assign(b.works, { frames: [], task: null, route: [], dancing: false });
  b.says = a?.says ?? 'I’ve kept it simple. It’s only got little legs.';
  think(b.says);
  const it = botName(s);
  if (old >= 0) mark('aimed', `I’ve changed the “${want.name}” part of ${it}. ${b.says}`, `He rewrote the “${want.name}” part of ${it}, his robot. ${want.does}`, 0.35);
  else if (b.todo.length) mark('aimed', `I’ve written another bit of ${it}, called “${want.name}”. ${b.says}`, `He wrote the “${want.name}” part of ${it}, his robot. ${want.does}`, 0.25);
  if (b.todo.length) return;
  // All there. Off it goes.
  turnKey(b);
  if (old < 0) mark('aimed', `${it} is finished! I turned the key, and stood back, and it WENT. ${b.wants}`, `He finished writing ${it}, his robot, wound it up, and it set off.`, 0.8);
}
function turnKey(b: Robot): void {
  b.works!.wound = 1;
  b.works!.events.push('wound');
  b.wound++;
}
export function mendBot(s: SimState, mark: Mark, think: Think): void {
  const b = s.growth.robot;
  if (!canMendBot(s)) return;
  const { skills } = s.growth;
  b.work = Math.min(1, b.work + 0.28 + skills.building * 0.2);
  skills.building = clamp(skills.building + 0.02 * (1 - skills.building));
  if (b.work < 1) { think(b.work < 0.6 ? 'That’s the leg on. It’s on backwards. That’s still on.' : 'It ticked! It ticked ONCE!'); return; }
  b.mended = s.hours;
  b.works = newWorks(DOORSTEP, s.rng ^ 0x5bd1e995);
  b.touched = s.hours - 1;
  think('It stood UP. By itself. …It’s waiting for something.');
  mark('aimed', 'I’ve mended the robot. It stood up and its eyes came on, and then it didn’t do anything. There’s a paper roll in its chest for writing on. I think it does what you write. I have to think about what I want.', 'He mended the tin robot, and found out that it does what you write on a roll of paper in its chest.', 0.65);
}
export function windBot(s: SimState, mark: Mark, think: Think): void {
  const b = s.growth.robot;
  if (!b.works || !b.parts.length) return;
  turnKey(b);
  b.bond = clamp(b.bond + 0.02);
  think('Click click click click. There you are.');
  const away = hypot(b.works.x - DOORSTEP.x, b.works.y - DOORSTEP.y) > 500;
  if (away && b.wound % 4 === 1) mark('aimed', `${botName(s)} had run down, a long way from home, all by itself. I went and found it.`, `He went and found ${botName(s)}, his robot, which had run down a long way from home.`, 0.2);
}
export function patBot(s: SimState, mark: Mark, think: Think): void {
  const b = s.growth.robot;
  if (!b.works) return;
  b.pats++;
  b.bond = clamp(b.bond + 0.03 * (1 - b.bond));
  b.works.events.push('petted');
  think(b.bond > 0.5 ? `Hello, ${botName(s)}. It’s only me.` : 'It’s cold. It’s a good sort of cold.');
  if (b.pats === 1) mark('aimed', `I patted ${botName(s)}. It’s made of tin, so it can’t have felt it. I did, though.`, `He patted ${botName(s)}, his robot, for the first time.`, 0.3);
}
/** He has watched it, and read its tape. */
export function watchedBot(s: SimState, mark: Mark, think: Think): void {
  const b = s.growth.robot;
  const now = b.asking;
  b.asking = null;
  if (!b.works) return;
  const it = botName(s);
  const a: Review = now?.answer?.is === 'review' ? now.answer : { is: 'review', verdict: 'happy', says: 'It does what it does. I like it.', piece: null };
  b.says = a.says;
  b.ran = 0;
  think(a.says);
  if (a.verdict === 'happy') {
    b.watched++;
    b.bond = clamp(b.bond + 0.05);
    if (b.watched === 1) mark('aimed', `I watched ${it} for ages, and read its tape. ${a.says}`, `He watched ${it}, his robot, and was happy with what he saw.`, 0.45);
  } else if (a.verdict === 'fix') {
    b.todo = [a.piece!];
    b.watched = 0;
    mark('aimed', `I watched ${it}, and read its tape. ${a.says}`, `He watched ${it}, his robot, and saw something to put right: “${a.says}”`, 0.05);
  } else if (a.verdict === 'change') {
    b.rethink = true;
    b.touched = s.hours;
    mark('aimed', `I’ve been watching ${it}, and I don’t think it’s doing the right job. ${a.says}`, `He began to wonder whether ${it}, his robot, should be for something else: “${a.says}”`, 0.1);
  } else {
    b.rest = s.hours + 24 * 5;
    Object.assign(b.works, { ...newWorks(DOORSTEP, b.works.rng), boxes: b.works.boxes });
    mark('aimed', `I’ve sat ${it} by my door for a rest. ${a.says}`, `He put ${it}, his robot, away for a few days: “${a.says}”`, 0);
  }
}

// ---- What it does in the town --------------------------------------------------------------------------
const EDIBLE: ReadonlySet<BotThing> = new Set(['berries', 'carrot']);
/** What each neighbour makes of being handed one by a robot. */
const WELCOME: Record<VillagerId, Record<BotThing, number>> = {
  marnie: { acorn: -0.2, stone: -0.1, feather: 0.3, flower: 0.9, berries: 0.7, carrot: 0.3, button: 0.5 }, otto: { acorn: 0.3, stone: 0.4, feather: 0.8, flower: -0.2, berries: 0.3, carrot: 0, button: 0.2 },
  wren: { acorn: 0.8, stone: -0.2, feather: 0.4, flower: -0.4, berries: 0.6, carrot: -0.6, button: 0.1 }, tam: { acorn: 0.2, stone: 0.5, feather: 0.3, flower: 0.1, berries: 0.4, carrot: 0.1, button: 0.9 }, fergus: { acorn: 0, stone: 0, feather: 0, flower: 0, berries: 0, carrot: 0, button: 0 },
};
const CHANCE: Record<BotThing, number> = { acorn: 0.7, stone: 0.85, feather: 0.45, flower: 0.9, berries: 0.7, carrot: 0.75, button: 0.4 };
function feelAbout(s: SimState, who: VillagerId, by: number, key: string, what: BotThing): void {
  const b = s.growth.robot;
  b.liked[who] = clamp((b.liked[who] ?? 0) + by, -1);
  // The next time they see him they will have something to say, and only about the newest thing.
  if (!b.told.includes(`${who}:${key}`)) b.news = [...b.news.filter((n) => n.who !== who), { who, key, what, hours: s.hours }].slice(-5);
}
function worldOf(s: SimState): World {
  const b = s.growth.robot;
  const { body } = s;
  const hour = s.hours % 24;
  const jar = s.growth.sourdough.jar;
  return {
    hours: s.hours, night: hour < 6 || hour >= 20, rain: s.weather.kind === 'rain', jar: jar ? (peckish(s) ? 'hungry' : 'fed') : null, things: s.growth.creations,
    // It can't do doors, so it waits outside for him.
    where: (who) => { if (who === 'biscuit') return body.inside ? DOORS[body.inside] : body; const n = s.neighbours.find((x) => x.id === who); return !n || n.home || n.down ? null : n; },
    take: (what, r) => {
      if (r.next() >= CHANCE[what]) return false;
      if (what !== 'carrot') return true;
      // They were Wren's. A robot doesn't know that.
      const wren = s.neighbours.find((n) => n.id === 'wren');
      if (wren && !wren.home && hypot(wren.x - SPOTS.carrots.x, wren.y - SPOTS.carrots.y) < 420) { s.growth.doings.cross.wren = clamp((s.growth.doings.cross.wren ?? 0) + 0.12); feelAbout(s, 'wren', -0.2, 'stole', what); }
      return true;
    },
    hand: (who, what) => {
      if (who === 'biscuit') return fromBot(s, what);
      const like = WELCOME[who][what];
      feelAbout(s, who, like * 0.25, like > 0.15 ? 'gift' : 'odd', what);
      if (like > 0) warm(s, who, like * 0.015);
    },
    leave: (place, what) => { b.left = [...b.left, { what, place, hours: s.hours }].slice(-8); },
    feed: () => {
      const j = s.growth.sourdough.jar;
      if (!j) return note(b, s, 'there was no jar to feed');
      if (j.food >= 1.2) return note(b, s, `found ${j.name}, his jar, full to the brim`);
      const over = j.food > 0.55;
      // More breakfast than anybody wants does it no good, and the robot can't tell unless it is told to look.
      if (over) j.life = Math.max(0.03, j.life - 0.08);
      j.food = Math.min(1.3, j.food + 0.7);
      note(b, s, over ? `fed ${j.name}, his jar, when it wasn’t hungry` : `fed ${j.name}, his jar`);
    },
    // A little company. A robot is not a neighbour, and he still wants his neighbours.
    along: (who) => { if (who === 'biscuit' && s.body.pose !== 'sleep') { s.needs.social = clamp(s.needs.social + 0.00012); b.bond = clamp(b.bond + 0.0001); } },
    sound: (what) => heardBot(s, what),
    tape: (what) => note(b, s, what),
  };
}
function note(b: Robot, s: SimState, what: string): void {
  const part = b.works?.frames.at(-1)?.part ?? '';
  const last = b.tape.find((d) => d.what === what && d.part === part);
  if (last) { last.n++; last.hours = s.hours; } else b.tape = [...b.tape, { what, part, hours: s.hours, n: 1 }].slice(-18);
}
function fromBot(s: SimState, what: BotThing): void {
  const b = s.growth.robot;
  const { bag } = s.growth.doings;
  b.brought++;
  b.bond = clamp(b.bond + 0.02);
  if (EDIBLE.has(what) && s.needs.hunger < 0.8) s.needs.hunger = clamp(s.needs.hunger + 0.08);
  else if (bag.length < 4) bag.push(what);
}
function heardBot(s: SimState, what: BotSound): void {
  const b = s.growth.robot;
  const at = b.works!;
  if (s.body.inside || s.body.pose === 'sleep' || hypot(at.x - s.body.x, at.y - s.body.y) > 160) return;
  if (what === 'tune') s.needs.fun = clamp(s.needs.fun + 0.002);
  if (what === 'alarm') s.needs.comfort = clamp(s.needs.comfort - 0.002);
}
/** Once a second, whether he is there or not. */
export function runBot(s: SimState, mark: Mark, think: Think): void {
  const b = s.growth.robot;
  if (s.me || !b.works) return;
  const d = s.doing;
  if (b.rest !== null && s.hours >= b.rest) { b.rest = null; b.works.wound = 0; b.ran = 7; b.watched = 0; }
  // He has come to see to it.
  const held = !!d && BOT_ACTS.has(d.id) && (d.stage === 'perform' || (d.stage !== 'decide' && hypot(s.body.x - b.works.x, s.body.y - b.works.y) < 220));
  if (!held && !undecided(b) && !b.todo.length && !asleep(s) && b.works.wound > 0) {
    const had = b.brought;
    b.ran += 1 / 60;
    step(b.works, b.parts, worldOf(s));
    if (had === 0 && b.brought === 1) {
      const what = b.tape.find((x) => /^gave .* to biscuit$/.test(x.what))?.what.split(' ')[1] as BotThing;
      think('For ME? You went and GOT it?');
      mark('aimed', `${botName(s)} brought me ${itemName(what)}. I told it to, on paper, and it went out into the town and DID it. I had to sit down.`, `${botName(s)}, his robot, brought him ${itemName(what)} for the first time.`, 0.6);
    }
  }
  // Things it has put down don't lie there for ever, and he picks up what he comes across.
  for (const x of [...b.left]) {
    const at = leftAt(x);
    if (s.hours - x.hours > 40) b.left.splice(b.left.indexOf(x), 1);
    else if (!s.body.inside && s.body.pose !== 'sleep' && hypot(s.body.x - at.x, s.body.y - at.y) < 60 && (s.growth.doings.bag.length < 4 || EDIBLE.has(x.what))) {
      b.left.splice(b.left.indexOf(x), 1);
      fromBot(s, x.what);
      think(`${cap(itemName(x.what))}! That’ll be ${botName(s)}.`);
    }
  }
}
export const leftAt = (x: Robot['left'][number]): Pt => { const at = SPOTS[PLACES_IT_KNOWS[x.place]]; return { x: at.x + 14 + (BOT_THINGS.indexOf(x.what) % 4) * 11, y: at.y + 7 }; };

const GIFT = ['{who} told me that {it} turned up with {what}. {who} has put it on the windowsill.', '{it} took {who} {what}, and {who} said thank you to it. Out loud. To a robot.'] as const;
/** Somebody has something to say to him about it. It is the only way he hears what it gets up to when he isn't there. */
export function speakOfBot(s: SimState, who: VillagerId, mark: Mark, think: Think): void {
  const b = s.growth.robot;
  const x = b.news.find((n) => n.who === who);
  if (s.me || !x || who === s.lost?.who) return;
  b.news = b.news.filter((n) => n !== x);
  b.told = [...b.told, `${who}:${x.key}`].slice(-20);
  const [it, name, what] = [botName(s), villager(who).name, itemName(x.what)];
  const fill = (t: string): string => t.replaceAll('{who}', name).replaceAll('{it}', it).replaceAll('{what}', what);
  if (x.key === 'stole') { think('It did WHAT?'); mark('aimed', `${name} saw ${it} walk off with ${what}. It was one of ${name}’s. I never told it whose they were.`, `${name} told him that ${it}, his robot, had taken ${what} from the garden.`, -0.2); }
  else if (x.key === 'odd') { think('It meant well. It’s made of tin.'); mark('aimed', `${it} gave ${name} ${what}. ${name} didn’t know what to do with it, and was very polite.`, `${name} told him that ${it}, his robot, had handed over ${what}, and wasn’t sure why.`, 0.05); }
  else { think('It went all that way?'); mark('aimed', fill(GIFT[b.count % GIFT.length]!), `${name} told him that ${it}, his robot, had brought ${what}.`, 0.45); }
}
/** How it is getting on, for anybody who asks. */
export const botDoing = (s: SimState): string => {
  const b = s.growth.robot;
  if (b.mended === null) return 'in bits on his doorstep';
  if (asleep(s)) return 'having a rest by his front door';
  if (!b.name) return 'standing on his step, waiting to be told what to do';
  if (b.todo.length || undecided(b)) return 'waiting for him to finish writing it';
  if (b.works!.wound <= 0) return 'run down, and waiting to be wound up';
  return b.works!.holding ? `carrying ${itemName(b.works!.holding)}` : b.works!.dancing ? 'dancing' : 'out and about';
};
/** What it did, as he would read it off the tape. */
export const tapeText = (d: Pick<Did, 'what' | 'n'>): string => {
  const what = d.what.replace(/\bbiscuit\b/g, 'him').replace(/\b(marnie|otto|wren|tam)\b/g, cap).replace(/^(found|gave|left|had) (acorn|stone|feather|flower|berries|carrot|button)\b/, (_, did: string, x: BotThing) => `${did} ${itemName(x)}`);
  return d.n > 1 ? `${what}, ${d.n === 2 ? 'twice' : `${d.n} times`}` : what;
};
