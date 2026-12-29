/**
 * Proper talks. Most of his chats are only company. Once or twice a day there is something to say: a falling out, a
 * thing he has been wondering about somebody, whatever his life is about just now, or something left over from last
 * time. This finds what it is and what each of them really knows about it. His mind finds the words for both of them,
 * and says how it left him, out of the ways it could have gone. With nobody to ask, it is an ordinary chat.
 */
import { bookOf } from './books';
import { entranced } from './calling';
import { plain } from './crafts';
import type { Mark } from './growth';
import { mend, putOff, readyToMend, riftWith, warm } from './heart';
import { Rng } from './rng';
import type { SimState } from './state';
import { canTell, front, type Matter } from './story';
import { villager, VILLAGERS, type VillagerId } from './villagers';
import { alike } from './will';

/** How it might leave him. */
export type Left = 'closer' | 'lighter' | 'wondering' | 'awkward' | 'mended';
export type Speaker = 'biscuit' | VillagerId;
export interface Line { by: Speaker; text: string }
export interface Talk {
  id: number; who: VillagerId;
  /** What it is, so that it doesn't come up again too soon. */
  key: string;
  /** A few words for it, to follow “talked about”, and what is really so. */
  about: string; what: string;
  first: Speaker; can: Left[];
  lines: Line[]; next: number; left: Left | null;
  /** What he goes away with, in his own words. */
  kept: string;
}
export interface Past { id: number; who: VillagerId; key: string; about: string; lines: Line[]; left: Left; kept: string; hours: number }
export interface Talks { next: number; now: Talk | null; /** When one was last thought of, and last happened. */ tried: number; last: number; past: Past[] }
export const newTalks = (): Talks => ({ next: 1, now: null, tried: -99, last: -99, past: [] });

/** They are only special if there aren't many. */
const BETWEEN = 7;
const SAME = 20;
const RETRY = 4;
/** Long enough to read a line, in seconds, and how many of them there are. */
const LINE = 5.5;
export const MOST_LINES = 6;
const FEWEST = 4;
const DAY = 24;

type Subject = Pick<Talk, 'key' | 'about' | 'what' | 'can'> & { first?: Speaker; pull: number };
const ANY: Left[] = ['closer', 'lighter', 'wondering', 'awkward'];
/** Everything they could properly talk about, all of it so. */
function subjects(s: SimState, who: VillagerId, r: Rng): Subject[] {
  const { growth: g } = s;
  const n = villager(who).name;
  const rift = riftWith(s, who);
  // While it is awkward there is only one thing to talk about, whether or not they manage it.
  if (rift) return [{
    key: `rift:${who}:${rift.at}`, about: 'falling out', pull: 9, can: readyToMend(s, r, who, rift) ? ['mended', 'awkward'] : ['awkward', 'wondering'],
    what: rift.side === 'his' ? `Biscuit upset ${n}, and it was about ${rift.about}. He hasn’t said sorry yet.` : `Biscuit was hurt by ${rift.about}. ${n} doesn’t know that he minded.`,
  }];
  const out: Subject[] = [];
  for (const m of front(s)) {
    if (m.kind === 'rift' || m.kind === 'building' || m.kind === 'wish' || m.kind === 'apart') continue;
    if (m.who === who || canTell(s, m, who)) out.push({ key: `${m.key}:${who}`, about: m.about, what: told(m), can: ANY, pull: 0.5 + 0.4 * m.weight + (m.lean === 'tell' || (m.lean === 'near' && m.who === who) ? 0.35 : 0) });
  }
  const mused = unsaid(s, who);
  if (mused) out.push({ key: `mused:${mused}`, about: `something he had been wondering about ${n}`, what: `Biscuit has been thinking this, and hasn’t said it to ${n}: “${mused}”`, can: ANY, pull: 0.8 });
  const before = g.talks.past.filter((p) => p.who === who).at(-1);
  if (before && s.hours - before.hours > DAY * 2 && !before.key.startsWith('again:') && !before.key.startsWith('rift:') && !before.key.startsWith('day:')) out.push({ key: `again:${before.id}`, about: before.about, what: `They talked about ${before.about} a few days ago, and Biscuit came away thinking: “${before.kept}” It comes up again.`, can: ANY, pull: 0.65, first: r.next() < 0.5 ? who : 'biscuit' });
  // Otto has read them all, and has been waiting for somebody to talk to about them.
  const page = g.shelf.past.at(-1);
  if (page && s.hours - page.hours < DAY * 3) out.push({ key: `book:${page.id}:${who}`, about: bookOf(page.book).title, what: `Biscuit is reading ${bookOf(page.book).title}, ${bookOf(page.book).of}. ${who === 'otto' ? 'Otto lent it to him and knows it well.' : `${n} hasn’t read it.`} The part called “${page.name}” left him thinking: “${page.made}”`, can: ANY, pull: who === 'otto' ? 0.85 : 0.45 });
  const made = g.creations.at(-1);
  if (made && s.hours - made.made < DAY * 12) out.push({ key: `made:${made.id}:${who}`, about: made.design.name, what: `Biscuit thought of ${made.design.name} himself and built it. ${n} has seen it.`, can: ANY, pull: 0.5, first: who });
  // They have days of their own, and it isn't always about him.
  const theirs = (s.folk?.[who]?.memories ?? []).filter((m) => s.hours - m.hours < DAY * 2 && !/treat|sock|Biscuit/.test(m.text)).at(-1);
  if (theirs) out.push({ key: `day:${who}:${theirs.text}`, about: `${n}’s day`, what: `This happened to ${n} lately: “${theirs.text}”`, can: ['closer', 'wondering', 'awkward'], pull: 0.35, first: who });
  const kindOf = (key: string): string => key.split(':')[0]!;
  const last = g.talks.past.at(-1);
  return out.filter((x) => !g.talks.past.some((p) => p.key === x.key && s.hours - p.hours < DAY * 12)).map((x) => ({ ...x, pull: x.pull + 0.3 * r.next() - (last && kindOf(last.key) === kindOf(x.key) ? 0.35 : 0) }));
}
/** Something he has wondered about them, and not said. */
const unsaid = (s: SimState, who: VillagerId): string | undefined => s.growth.will.mused.filter((x) => x.includes(villager(who).name) && !s.growth.talks.past.some((p) => p.key === `mused:${x}`)).at(-1);
/** Whether he has it in him to go and say it. */
export const hasToSay = (s: SimState, who: VillagerId): boolean => !s.me && who !== s.lost?.who && s.hours - s.growth.talks.last >= BETWEEN && !s.growth.talks.past.some((p) => p.who === who && s.hours - p.hours < SAME) && !!unsaid(s, who);
const told = (m: Matter): string => (m.said.length ? `${m.what} How it is with him now: “${m.said.at(-1)!.text}”` : m.what);

/** He has sat down with somebody. Is there something to say? */
export function begin(s: SimState, who: VillagerId): void {
  if (s.me) return;
  const t = s.growth.talks;
  t.now = null;
  const n = s.neighbours.find((x) => x.id === who);
  if (!n || n.home || n.down || who === s.lost?.who || entranced(s, who) || s.friends[who] < 0.3 || s.folk?.[who]?.doing?.id === 'chat') return;
  if (s.hours - t.last < BETWEEN || s.hours - t.tried < RETRY || t.past.some((p) => p.who === who && s.hours - p.hours < SAME && !riftWith(s, who))) return;
  // Dice of its own, so that a chat with nothing in it goes exactly as it would have.
  const all = subjects(s, who, new Rng(Math.imul(t.next + 7, 2654435761) ^ Math.floor(s.hours * 50)));
  if (!all.length) return;
  const best = all.reduce((a, b) => (b.pull > a.pull ? b : a));
  t.tried = s.hours;
  t.now = { id: t.next++, who, key: best.key, about: best.about, what: best.what, first: best.first ?? 'biscuit', can: best.can, lines: [], next: 0, left: null, kept: '' };
}

/** Everybody here is a name or “they”, and nobody is talked about from outside. */
const UNFIT = /[@/]|\b(he|she|him|her|his|hers|himself|herself)\b/i;
export const speakable = (raw: unknown): raw is string => typeof raw === 'string' && plain(raw, 110) === raw && raw.length >= 3 && /[.!?…]”?$/.test(raw) && !UNFIT.test(raw);
/** What they say to each other, a line each in turn. Returns how many seconds it will take, or nothing if it won't do. */
export function sayIt(s: SimState, id: unknown, key: unknown, lines: unknown, left: unknown, kept: unknown): number | null {
  const t = s.growth.talks.now;
  if (!t || t.id !== id || t.key !== key || t.lines.length || s.doing?.id !== 'chat' || s.doing.who !== t.who || s.doing.stage !== 'perform') return null;
  if (!Array.isArray(lines) || lines.length < FEWEST || lines.length > MOST_LINES || !lines.every(speakable) || lines.some((x, i) => lines.indexOf(x) !== i)) return null;
  const how = t.can.find((x) => x === left);
  if (!how || !speakable(kept)) return null;
  const second: Speaker = t.first === 'biscuit' ? t.who : 'biscuit';
  t.lines = lines.map((text: string, i) => ({ by: i % 2 ? second : t.first, text }));
  t.left = how;
  t.kept = kept;
  const secs = lines.length * LINE + 1;
  const n = s.neighbours.find((x) => x.id === t.who)!;
  n.talking = secs + 4;
  s.growth.talks.last = s.hours;
  return secs;
}
/** True for as long as they are talking, and hands over each line when its turn comes. */
export function speak(s: SimState, gone: number, say: (line: string) => void): boolean {
  const t = s.growth.talks.now;
  if (s.me || !t?.lines.length || s.doing?.id !== 'chat' || s.doing.who !== t.who) return false;
  if (t.next < t.lines.length && gone >= t.next * LINE) {
    const { by, text } = t.lines[t.next++]!;
    const mind = by === 'biscuit' ? null : s.folk?.[by];
    if (by === 'biscuit') say(text);
    else if (mind) mind.thought = { text, n: mind.thought.n + 1 };
  }
  return true;
}

const JOY: Record<Left, number> = { mended: 0.7, closer: 0.5, lighter: 0.5, wondering: 0.25, awkward: -0.28 };
/** It is over, and it has changed something. Returns whether there was one. */
export function partWays(s: SimState, who: VillagerId, mark: Mark, think: (line: string) => void): boolean {
  const all = s.growth.talks;
  const t = all.now;
  all.now = null;
  if (s.me || !t?.lines.length || !t.left || t.who !== who) return false;
  const { heart: h, will: w } = s.growth;
  const n = villager(who).name;
  h.seen[who] = s.hours;
  if (t.left === 'mended') mend(s, who);
  else if (t.key.startsWith('rift:')) putOff(s, who);
  const near = { mended: 0, closer: 0.08, lighter: 0.05, wondering: 0.02, awkward: -0.05 }[t.left];
  warm(s, who, near);
  const them = s.folk?.[who];
  if (them) them.spirits = Math.max(-1, Math.min(1, them.spirits + near * 2));
  if (t.left === 'lighter' && h.tide < 0) h.tide *= 0.55;
  if (t.left === 'wondering') { w.musing = t.kept; w.at = s.hours; if (!w.mused.some((x) => alike(x, t.kept))) w.mused = [...w.mused, t.kept].slice(-8); }
  // It has been said now, so there is something new to make of it.
  const m = s.growth.story.on.find((x) => `${x.key}:${who}` === t.key);
  if (m) { m.stirred = true; m.lean = null; if (m.who !== who && !m.told.includes(who)) m.told.push(who); }
  all.past = [...all.past, { id: t.id, who, key: t.key, about: t.about, lines: t.lines, left: t.left, kept: t.kept, hours: s.hours }].slice(-12);
  const mine = t.about.replace(/\bhe had\b/g, 'I’d').replace(/^falling out$/, 'our falling out');
  const opening = [`I had a proper talk with ${n} about ${mine}.`, `${n} and I talked about ${mine}. Really talked.`, `We got on to ${mine}, ${n} and me.`][t.id % 3]!;
  mark('aimed', `${opening} ${t.kept}`, `He and ${n} talked about ${t.about}${t.left === 'mended' ? ', and they made it up' : t.left === 'awkward' ? ', and it didn’t go well' : ''}.`, JOY[t.left]);
  think(t.kept);
  return true;
}
/** What he took away from each of them lately, newest last. */
export const takenAway = (s: SimState): Past[] => s.growth.talks.past.filter((p) => s.hours - p.hours < DAY * 8 && !s.growth.talks.past.some((q) => q.who === p.who && q.hours > p.hours));

// ---- The other side of it -------------------------------------------------------------------
const MANNER: Record<VillagerId, string> = {
  marnie: 'warm, busy and direct. Marnie says what they think, asks if people have eaten, and doesn’t like a fuss',
  otto: 'dry, careful and a bit formal. Otto takes a while to say what they mean, and is kinder than they sound',
  wren: 'quiet and practical. Wren notices things, doesn’t say much, and is blunt when it matters',
  fergus: 'slow and easy-going',
  tam: 'cheerful and a bit restless. Tam has seen a lot of places, says less about them than you’d think, and is new here and knows it',
};
export const manner = (who: VillagerId): string => MANNER[who];
/** What they really know and have been through. Nothing about what is down the well, because nobody does. Fergus and the nights only come into it if that is what it is about, or they come into everything. */
export function theirSide(s: SimState, who: VillagerId, what: string): string[] {
  const n = villager(who).name;
  const out: string[] = [];
  const c = s.calling;
  if (c?.back.includes(who)) out.push(`The well took ${n} one night, and Biscuit got ${n} back. ${n} remembers hardly any of it: it was quiet, and it felt like a minute.`);
  if (c?.held.some((x) => x.who === who)) out.push(`The water nearly took ${n} one night, and Biscuit pulled ${n} out. ${n} doesn’t remember it, and only knows what Biscuit has said.`);
  if (c?.solved != null && /\bwell\b/.test(what)) out.push(s.growth.story.on.some((m) => m.kind === 'keeping' && m.told.includes(who)) ? `${n} knows that Biscuit goes to the well every night now, because Biscuit said so.` : `${n} has seen Biscuit going out before dawn, and doesn’t know why.`);
  if (s.lost && /Fergus/.test(what)) out.push(who === 'tam' ? `${n} never met Fergus, and only knows what the others have said.` : `${n} misses Fergus too.`);
  if (who === 'tam') out.push(s.camp?.stage === 'home' ? 'Tam came with a tent, and stayed, and lives on a boat now.' : 'Tam is camping by the river and hasn’t decided whether to stay.');
  for (const x of VILLAGERS) if (x.id !== who && c?.taken.some((y) => y.who === x.id)) out.push(`${n} is worried about ${x.name}, who is missing.`);
  return out;
}
