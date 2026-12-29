/**
 * The museum. Otto has an empty room at the back of the library and nobody to fill it, and Biscuit says yes. What goes in
 * is up to him: he finds things, and each time he decides whether it is for the room, for his own shelf, or for somebody.
 * Anything alive he only draws, and then lets go. He writes the labels himself.
 */
import { seasonOf } from './calendar';
import { plain } from './crafts';
import type { Mark } from './growth';
import { riftWith, soften, warm } from './heart';
import type { Rng } from './rng';
import type { SimState } from './state';
import { about, alive, bare, KIND_NAMES, KINDS, thingOf, THINGS, type Kind, type Thing } from './things';
import { villager, townsfolk, type VillagerId } from './villagers';

/** What can become of a thing he has found. */
export type Fate = 'museum' | 'home' | VillagerId;
export interface Piece { id: string; words: string; hours: number }
export interface Museum {
  /** When Otto gave him the room. */
  since: number | null;
  next: number;
  /** What he has in his pocket and hasn't decided about. */
  find: { id: string; hours: number; cm?: number } | null;
  /** He is sitting over it now, with a pencil. */
  now: { id: number; thing: string; could: Fate[]; said: { fate: Fate; words: string } | null } | null;
  pieces: Piece[];
  /** What he kept for himself. */
  home: Piece[];
  /** Something he means to give to somebody. */
  gift: { id: string; who: VillagerId; words: string } | null;
  given: { id: string; who: VillagerId; hours: number }[];
  /** How often he has come across each thing. */
  met: Record<string, number>;
  /** His longest of each fish. */
  best: Record<string, number>;
}
export const newMuseum = (): Museum => ({ since: null, next: 1, find: null, now: null, pieces: [], home: [], gift: null, given: [], met: {}, best: {} });

const KEEPS = 12;
export const shown = (s: SimState, id: string): boolean => s.growth.museum.pieces.some((p) => p.id === id);
const missing = (s: SimState, kind: Kind): number => THINGS.filter((t) => t.kind === kind && about(s, t) && !shown(s, t.id)).length;
/** Which sort of thing each outing turns up. */
export const HUNTS: Partial<Record<string, Kind>> = { fish: 'fish', bugs: 'bug', comb: 'shell', fossick: 'fossil' };
export const isOpen = (s: SimState): boolean => !s.me && s.growth.museum.since !== null;
export const canHunt = (s: SimState, act: string): boolean => isOpen(s) && !s.growth.museum.find && (act !== 'fossick' || (s.snow ?? 0) < 0.15) && THINGS.some((t) => t.kind === HUNTS[act] && about(s, t));
/** How many gaps he might fill today by going out for one of these. */
export const gaps = (s: SimState, act: string): number => (isOpen(s) && HUNTS[act] ? missing(s, HUNTS[act]!) : 0);
/** How long it is since he last went out looking for anything. */
export const sinceHunt = (s: SimState): number => s.hours - Math.max(s.growth.museum.since ?? 0, ...Object.keys(HUNTS).map((a) => (a === 'fish' ? 0 : s.lastDone[a] ?? 0)));
export const canDonate = (s: SimState): boolean => isOpen(s) && !!s.growth.museum.find;

const ottoAbout = (s: SimState): boolean => s.neighbours.some((n) => n.id === 'otto' && !n.down) && !s.calling?.taken.some((t) => t.who === 'otto') && s.lost?.who !== 'otto';
type Think = (line: string) => void;
/** He has just been reading, and Otto has something to show him. */
export function openRoom(s: SimState, mark: Mark, think: Think): boolean {
  const m = s.growth.museum;
  if (s.me || m.since !== null || !seasonOf(s) || !ottoAbout(s) || riftWith(s, 'otto')) return false;
  m.since = s.hours;
  think('A whole room. With nothing in it. For ME to put things in.');
  mark('aimed', 'Otto opened a door in the library that I’d always thought was a cupboard. There’s a room behind it, with shelves, and nothing on them at all. Otto said it was meant to be a museum, and nobody ever found the time to find the things. Then Otto looked at my pockets. I’ve said yes.',
    'Otto gave him an empty room at the back of the library, to make a museum in.', 0.9);
  return true;
}

/** What an outing turned up, or nothing. The better he is at noticing, the more there is to notice. */
export function turnUp(s: SimState, r: Rng, kind: Kind): Thing | null {
  const there = THINGS.filter((t) => t.kind === kind && about(s, t));
  const sharp = 0.8 + 0.5 * (kind === 'fish' ? s.growth.skills.fishing : kind === 'fossil' ? s.growth.skills.digging : s.growth.skills.noticing);
  // Most of the time he doesn’t catch one at all, so when he does it is more likely to be worth a look.
  const odds = sharp * (kind === 'fish' ? 2.4 : 1);
  let roll = r.next();
  for (const t of there) if ((roll -= t.luck * odds) < 0) return t;
  return null;
}
const lengthOf = (t: Thing, r: Rng): number => { const [a, b] = t.size!; const u = r.next(); return Math.round(a + (b - a) * u * (0.55 + 0.45 * r.next())); };

const AGAIN: Record<Kind, readonly string[]> = {
  fish: ['Hello again, {it}.', 'Another {it}. Mind how you go.'], bug: ['Oh, a {it}. We’ve met.', 'Morning, {it}. Carry on.'],
  shell: ['Another {it}. I’ll leave it for somebody else.', 'I’ve got a {it}. This one can stay.'], fossil: ['Another {it}. The hill is full of them.', 'Hello, {it}. Back in you go.'],
};
const NOTHING: Record<Kind, readonly string[]> = {
  fish: ['Not today, then.'], bug: ['They’ve all gone in.', 'Something flew off before I’d said hello.'], shell: ['Mostly stones. Good ones.', 'Mud. Very fine mud.'], fossil: ['Stone. Stone. Stone that looks like a bun.', 'I’ve moved a lot of hill about.'],
};
/** He has been out looking. Returns whether it was one to talk about. */
export function look(s: SimState, r: Rng, act: string, mark: Mark, think: Think): boolean {
  const kind = HUNTS[act];
  const m = s.growth.museum;
  if (!kind || !isOpen(s) || m.find) return false;
  const pick = (list: readonly string[], t?: Thing): string => list[Math.floor(r.next() * list.length)]!.replaceAll('{it}', t ? bare(t) : '');
  const t = turnUp(s, r, kind);
  if (!t) { if (kind !== 'fish') think(pick(NOTHING[kind])); return false; }
  const before = m.met[t.id] ?? 0;
  m.met[t.id] = before + 1;
  const cm = t.size ? lengthOf(t, r) : undefined;
  const best = m.best[t.id];
  const record = cm !== undefined && best !== undefined && cm > best;
  if (cm !== undefined && (best === undefined || cm > best)) m.best[t.id] = cm;
  if (shown(s, t.id) || m.home.some((p) => p.id === t.id && s.hours - p.hours < 400) || m.gift?.id === t.id) {
    if (record && cm! > best! * 1.12) { think(`${cm} centimetres! That’s my best ${bare(t)}.`); mark('aimed', `I met a ${cm} centimetre ${bare(t)} today. My best before that was ${best}. I put it back and told it that it had won.`, `He caught his biggest ${bare(t)} so far, ${cm} centimetres long.`, 0.35); return true; }
    think(pick(AGAIN[kind], t));
    return false;
  }
  m.find = { id: t.id, hours: s.hours, ...(cm === undefined ? {} : { cm }) };
  s.spirits = Math.min(1, s.spirits + (t.luck < 0.01 ? 0.5 : 0.25));
  think(t.luck < 0.01 ? `Is that… is that ${t.name}?!` : `${t.name[0]!.toUpperCase()}${t.name.slice(1)}! Stay there.`);
  const how = alive(t) ? 'I’ve drawn it from both sides and said thank you, and it’s gone home.' : 'It’s in my pocket. I keep checking.';
  mark('aimed', before ? `I found ${t.name} again. ${how}` : `I’ve found ${t.name}${cm ? `, ${cm} centimetres long` : ''}. ${how}`, alive(t) ? `He found ${t.name}, drew it, and let it go.` : `He found ${t.name}.`, t.luck < 0.01 ? 0.8 : 0.4);
  return true;
}

/** Whoever he could give something to: somebody he likes, who is here. */
const friends = (s: SimState): VillagerId[] => townsfolk(s).map((v) => v.id).filter((id) => s.lost?.who !== id && s.friends[id] > 0.3 && !s.calling?.taken.some((t) => t.who === id));
/** He has sat down in the back room with it. */
export function sitOver(s: SimState): void {
  const m = s.growth.museum;
  m.now = null;
  if (!canDonate(s)) return;
  const id = m.next++;
  const near = friends(s);
  const could: Fate[] = ['museum', 'home', ...(m.gift || !near.length ? [] : [near[id % near.length]!])];
  m.now = { id, thing: m.find!.id, could, said: null };
}

/** A label is one or two short plain sentences that he could have written. */
export const labelWords = (raw: unknown): raw is string => typeof raw === 'string' && plain(raw, 130) === raw && raw.length >= 10 && /[.!?…]$/.test(raw) && !/[@/]/.test(raw) && !/\b(he|she|him|her|his|hers|himself|herself)\b/i.test(raw);
/** What he has decided, and what he has written. Returns whether it will do. */
export function decideOn(s: SimState, id: unknown, thing: unknown, fate: unknown, words: unknown): boolean {
  const n = s.growth.museum.now;
  if (!n || n.said || n.id !== id || n.thing !== thing || s.doing?.id !== 'donate' || s.doing.stage !== 'perform') return false;
  const f = n.could.find((x) => x === fate);
  if (!f || !labelWords(words)) return false;
  n.said = { fate: f, words };
  return true;
}
/** Left to himself, most things go in the museum, and now and then something is too good to give away. */
function own(s: SimState, r: Rng, could: readonly Fate[]): Fate {
  const m = s.growth.museum;
  const who = could.find((f) => f !== 'museum' && f !== 'home');
  const roll = r.next();
  if (m.pieces.length < 3) return 'museum';
  if (who && roll < (riftWith(s, who as VillagerId) ? 0.5 : 0.1)) return who;
  return roll > 0.92 ? 'home' : 'museum';
}

/** The numbers worth stopping at. */
const MARKS: Record<number, string> = {
  5: 'There are five things in the museum. It’s stopped looking like an empty room and started looking like a room with gaps.',
  12: 'Twelve things. Otto has put a rope up. It’s to stop people touching, and also me.',
  24: 'Twenty-four things. I walked round the museum slowly with my arms behind me, like somebody who knows about it.',
};
export function putAway(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const m = s.growth.museum;
  const { find, now } = m;
  m.now = null;
  if (!find || !now || now.thing !== find.id) return;
  const t = thingOf(find.id);
  const fate = now.said?.fate ?? own(s, r, now.could);
  const words = now.said?.words ?? t.label;
  const it = alive(t) ? `my drawing of ${t.name}` : t.name;
  m.find = null;
  if (fate === 'home') {
    m.home = [...m.home, { id: t.id, words, hours: s.hours }].slice(-KEEPS);
    think('This one’s coming home with me.');
    mark('aimed', `I was going to put ${it} in the museum, and then I didn’t. I’ve kept it. ${words}`, `He kept ${alive(t) ? 'his drawing of ' : ''}${t.name} for himself instead of putting it in the museum.`, 0.3);
    return;
  }
  if (fate !== 'museum') {
    m.gift = { id: t.id, who: fate, words };
    const { name } = villager(fate);
    think(`${name} should have this.`);
    mark('aimed', `There’s a gap in the museum for ${it}, and I’ve left it a gap. I want ${name} to have it.`, `He decided to give ${alive(t) ? 'his drawing of ' : ''}${t.name} to ${name} instead of the museum.`, 0.2);
    return;
  }
  m.pieces.push({ id: t.id, words, hours: s.hours });
  s.needs.curiosity = Math.min(1, s.needs.curiosity + 0.15);
  const n = m.pieces.length;
  const whole = THINGS.filter((x) => x.kind === t.kind).every((x) => shown(s, x.id));
  think(n === 1 ? 'It’s a museum now. It’s got a thing in it.' : whole ? 'That’s the last gap. There isn’t a gap.' : 'There. A bit to the left. There.');
  if (n === 1) mark('aimed', `The museum has something in it. It’s ${it}. I wrote the label myself: “${words}” Otto read it twice and went to find a better pin.`, `He put the first thing in the museum: ${t.name}.`, 0.8);
  else if (n === THINGS.length) mark('aimed', 'It’s FULL. Every shelf. Every season is in there, all at once, which they never are outside. I sat in the middle of the floor and turned round slowly.', 'He filled the whole museum.', 1);
  else if (whole) mark('aimed', `I’ve put ${it} on the shelf, and that’s every one of them. ${KIND_NAMES[t.kind]}: finished. I didn’t know you could finish.`, `He finished the ${KIND_NAMES[t.kind].toLowerCase()} in the museum.`, 0.95);
  else mark('aimed', MARKS[n] ?? `I put ${it} in the museum. The label says: “${words}”`, `He put ${alive(t) ? 'a drawing of ' : ''}${t.name} in the museum.`, MARKS[n] ? 0.5 : 0.3);
}

export const hasGiftFor = (s: SimState, who: VillagerId): boolean => s.growth.museum.gift?.who === who && s.lost?.who !== who;
/** He has stopped to see them, and he has it with him. */
export function handOver(s: SimState, who: VillagerId, mark: Mark, think: Think): void {
  const m = s.growth.museum;
  if (!m.gift || !hasGiftFor(s, who)) return;
  const { id } = m.gift;
  const t = thingOf(id);
  const { name } = villager(who);
  const rift = riftWith(s, who);
  m.gift = null;
  m.given = [...m.given, { id, who, hours: s.hours }].slice(-KEEPS);
  const it = alive(t) ? `my drawing of ${t.name}` : t.name;
  const folk = s.folk?.[who];
  if (folk) folk.thought = { text: `He found ${alive(t) ? 'this' : 'it'} for ME?`, n: folk.thought.n + 1 };
  s.needs.social = Math.min(1, s.needs.social + 0.2);
  warm(s, who, 0.06);
  if (rift) soften(s, who);
  think('It’s for you. You don’t have to put it anywhere.');
  mark('aimed', rift ? `I gave ${name} ${it}. We’d been awkward, after ${rift.about}. ${name} turned it over for a long time, and then said thank you, and it was easier to look at each other.` : `I gave ${name} ${it}. ${name} didn’t say anything for a bit. Then ${name} asked where I’d found it, and I got to tell all of it.`, `He gave ${name} ${alive(t) ? 'his drawing of ' : ''}${t.name}.`, 0.5);
}
export const count = (s: SimState, kind?: Kind): number => s.growth.museum.pieces.filter((p) => !kind || thingOf(p.id).kind === kind).length;
export const of = (kind: Kind): number => THINGS.filter((t) => t.kind === kind).length;
export { KINDS };
