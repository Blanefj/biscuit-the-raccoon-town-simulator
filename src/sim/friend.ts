/**
 * Somebody outside. Whoever writes to him is the voice he hears, and now and then they write a real letter. It turns up
 * on his doorstep, and he sits down and reads it. What they say about themselves he keeps, word for word, for good. What
 * they are like he has to imagine, so he pictures them, gets some of it wrong, and thinks again when he hears more. He
 * has questions, and he writes back. If they go quiet he notices, and he gets on with his day.
 */
import { plain } from './crafts';
import type { Mark } from './growth';
import { settleIn } from './keeps';
import { keepVoice } from './murk';
import { believe } from './self';
import type { SimState } from './state';
import type { Pt } from './town';
import { VILLAGERS } from './villagers';
import { alike } from './will';
import { hypot } from './exact';

/** Where the post is left. */
export const STEP: Pt = { x: 462, y: 512 };

export interface Post { id: number; lines: string[]; at: number; /** He has seen it on the step. */ found: boolean; /** When he first read it, how often he has, and when he last did. */ read: number | null; times: number; last: number }
/** How something they wrote leaves him. */
export const MOVES = { moved: 0.7, glad: 0.6, amazed: 0.6, puzzled: 0.3, uneasy: -0.1 } as const;
export type Moved = keyof typeof MOVES;
interface Answer { made: string; felt: Moved; picture: string | null; ask: string | null }
export interface Friend {
  /** What they are called, if they have said. */
  name: string | null;
  post: Post[];
  /** What they have said about themselves, in their own words. */
  says: string[];
  /** What he imagines they are like, and what he used to think. */
  picture: string; before: { text: string; hours: number }[];
  /** The next thing he wants to ask them, and what he has asked already. */
  ask: string; asked: string[];
  /** Something they have just said, that he is taking in. `post` is the letter it was in, if it was a real one. */
  now: { /** The letter it came in. */ id: number; post: number | null; said: string; at: number; answer: Answer | null } | null;
  /** When he last heard from them, and when he last noticed that he hadn't. */
  heard: number; quiet: number;
}
export const newFriend = (): Friend => ({ name: null, post: [], says: [], picture: '', before: [], ask: '', asked: [], now: null, heard: -9999, quiet: -9999 });

/** Longer than this and it is a letter, and not just a word in his ear. */
export const SHORT = 200;
/** As much as he can manage at one sitting. */
export const LONGEST = 1600;
const LEAF = 400;
const LEAVES = 24;
const KEEPS = 4;
const SAYS = 12;
const DAY = 24;
/** How long he goes on taking something in before the moment has passed. */
const WAITS = 30;

/** A long letter, a paragraph at a time. Null if any of it won't do, so that nobody thinks he has read what he hasn't. */
export function leaves(raw: unknown): string[] | null {
  if (typeof raw !== 'string') return null;
  const out: string[] = [];
  for (const p of raw.split(/\s*\n\s*/)) {
    if (!/[\p{L}\p{N}]/u.test(p)) continue;
    const clean = plain(p.replace(/'/g, '’'), LONGEST * 2);
    if (!clean) return null;
    // A very long paragraph is folded at the end of a sentence.
    let leaf = '';
    for (const x of clean.split(/(?<=[.!?…])\s+/)) {
      if (x.length > LEAF) return null;
      if (leaf && leaf.length + 1 + x.length > LEAF) { out.push(leaf); leaf = ''; }
      leaf = leaf ? `${leaf} ${x}` : x;
    }
    if (leaf) out.push(leaf);
  }
  return out.length && out.length <= LEAVES && out.join(' ').length <= LONGEST ? out : null;
}

const CALLED = /\b[Mm]y name(?:[’']s| is) (\p{Lu}[\p{L}’'-]{1,19})/u;
const SIGNED = /(?:^|[.!?,] ?)(?:[Yy]our friend|[Ll]ots of love|[Ll]ove|[Ff]rom|[Yy]ours),? (\p{Lu}[\p{L}’'-]{1,19})[.!]?$/u;
/** What they call themselves. Nobody he knows already, or he would think it was them. */
export function nameIn(lines: readonly string[]): string | null {
  const n = CALLED.exec(lines.join(' '))?.[1] ?? SIGNED.exec(lines.at(-1) ?? '')?.[1];
  return n && n !== 'Biscuit' && !VILLAGERS.some((v) => v.name === n) ? n.replace(/[’']s$/, '') : null;
}
const ABOUT_SELF = /^(?:And |But |Also,? )?(?:I[’']m|I am|I was|I live|I love|I like|I work|I have|I[’']ve|I had|I can|I can[’']t|I cannot|I hate|I don[’']t|I never|I always|I grew|I read|I write|I make|I look after|My)\b/;
const PASSING = /^(?:And |But )?I(?:[’']m| am) (?:so |very |really )?(?:glad|sorry|happy to|happy you|proud|sure|writing)\b|\b[Mm]y name\b/;
/** What they have said about themselves, sentence by sentence. The code picks these out, so that it can't be misremembered. */
export const factsIn = (lines: readonly string[]): string[] => lines.flatMap((l) => l.split(/(?<=[.!?…])\s+/)).map((x) => x.trim()).filter((x) => x.length >= 8 && x.length <= 130 && !x.endsWith('?') && ABOUT_SELF.test(x) && !PASSING.test(x));
function learnt(f: Friend, lines: readonly string[]): void {
  f.name = nameIn(lines) ?? f.name;
  const all = [...f.says, ...factsIn(lines).filter((x) => !f.says.includes(x))];
  // The first things they ever told him stay.
  f.says = all.length > SAYS ? [...all.slice(0, SAYS - 4), ...all.slice(-4)] : all;
}

/** Whether he knows that the voice is somebody. */
export const knows = (s: SimState): boolean => !s.me && s.growth.friend.post.some((p) => p.read !== null);
/** What he calls them. */
export const called = (s: SimState): string => (knows(s) ? s.growth.friend.name : null) ?? 'the voice';
const Called = (s: SimState): string => called(s).replace(/^t/, 'T');
const waiting = (s: SimState): Post | undefined => s.growth.friend.post.find((p) => p.read === null);
/** For whoever draws the doorstep. */
export const onStep = (s: SimState): boolean => { const p = waiting(s); return !!p && s.growth.friend.now?.id !== p.id; };
export const canOpen = (s: SimState): boolean => !s.me && !!waiting(s)?.found;
const AGAIN = DAY * 6;
/** He keeps them in the tin with the good buttons, and gets them out now and then. */
export const canReread = (s: SimState): boolean => !s.me && !waiting(s) && !s.growth.friend.now && s.growth.friend.post.length > 0 && s.growth.friend.post.every((p) => s.hours - p.last > AGAIN);

/** It has come. Nobody tells him that it is there. */
export function deliver(s: SimState, id: number, lines: unknown): boolean {
  if (!Array.isArray(lines) || !lines.length || lines.length > LEAVES || !lines.every((l) => typeof l === 'string' && plain(l, LEAF) === l) || lines.join(' ').length > LONGEST) return false;
  const f = s.growth.friend;
  f.post.push({ id, lines: [...lines] as string[], at: s.hours, found: false, read: null, times: 0, last: -9999 });
  // The very first one he never parts with.
  if (f.post.length > KEEPS) f.post.splice(f.post.findIndex((p, i) => i > 0 && p.read !== null), 1);
  return true;
}
type Think = (line: string) => void;
export function spotPost(s: SimState, mark: Mark): string | null {
  const p = waiting(s);
  const b = s.body;
  if (s.me || !p || p.found || b.inside || b.pose === 'sleep' || hypot(b.x - STEP.x, b.y - STEP.y) > 150) return null;
  p.found = true;
  mark('aimed', knows(s) ? `There’s another letter on my step. I know the writing now.` : 'There’s a letter on my step. A real one, in an envelope. It’s got MY name on it. I’ve checked all the other Biscuits, and there’s only me.', 'He found a letter on his doorstep, with his name on it.', 0.45);
  return 'Post? For ME? …It’s quite thick.';
}

/** He has sat down with it. */
export function openPost(s: SimState): void {
  const p = waiting(s);
  const f = s.growth.friend;
  if (s.me || !p) return;
  // If something called him away halfway, he goes on from where he was.
  f.now = { id: p.id, post: p.id, said: p.lines.join(' '), at: s.hours, answer: f.now?.id === p.id ? f.now.answer : null };
}
const HE_OR_SHE = /\b(he|she|him|her|his|hers|himself|herself)\b/i;
/** One plain sentence or two of his own. They are a name or “they”, since he has never seen them. */
export const ownWords = (raw: unknown, max = 140): raw is string => typeof raw === 'string' && raw.length >= 10 && plain(raw, max) === raw && /[.!?…]$/.test(raw) && !/[@/]/.test(raw) && !HE_OR_SHE.test(raw) && !/\bBiscuit\b/.test(raw);
export const question = (raw: unknown): raw is string => ownWords(raw, 110) && raw.endsWith('?');

/** His mind has said what he makes of it. */
export function meet(s: SimState, id: unknown, made: unknown, felt: unknown, picture: unknown, ask: unknown, mark: Mark, think: Think): boolean {
  const n = s.growth.friend.now;
  if (!n || n.id !== id || n.answer || !ownWords(made) || typeof felt !== 'string' || !Object.hasOwn(MOVES, felt)) return false;
  n.answer = { made, felt: felt as Moved, picture: ownWords(picture) ? picture : null, ask: question(ask) ? ask : null };
  // He finishes reading before he makes up his mind.
  if (n.post !== null && s.growth.friend.post.find((p) => p.id === n.post)?.read === null) think('Dear Biscuit. That’s me. They mean me.');
  else takeIn(s, mark, think);
  return true;
}
/** Every guess starts the same way, so what counts is the rest of it. */
const guessed = (t: string): string => t.replace(/^I (?:think|imagine|bet|picture|expect)(?: that)? (?:they(?:’re| are)?|them)?\s*/, '');
function takeIn(s: SimState, mark: Mark, think: Think): void {
  const f = s.growth.friend;
  const { answer: a, post } = f.now!;
  f.now = null;
  if (!a) return;
  const w = s.growth.will;
  if (a.ask && !f.asked.some((x) => alike(x, a.ask!))) f.ask = a.ask;
  const fresh = !!a.picture && a.picture !== f.picture && !(f.picture && alike(guessed(f.picture), guessed(a.picture)));
  if (post !== null) {
    w.musing = a.made;
    w.at = s.hours;
    if (!w.mused.some((x) => alike(x, a.made))) w.mused = [...w.mused, a.made].slice(-8);
    think(a.made);
    mark('aimed', `I keep going back to the letter. ${a.made}`, `He thought about ${called(s)}’s letter: “${a.made}”`, MOVES[a.felt]);
  }
  if (!fresh) return;
  const old = f.picture;
  if (old) f.before = [...f.before, { text: old, hours: s.hours }].slice(-4);
  f.picture = a.picture!;
  if (old) mark('aimed', `I’ve had to think again about what ${called(s)} is like. ${f.picture}`, `He changed his mind about what ${called(s)} is like: “${f.picture}”`, 0.2);
  else mark('aimed', `I’ve been trying to picture ${called(s)}. ${f.picture}`, `He tried to picture ${called(s)}: “${f.picture}”`, 0.2);
}

/** He folds it up again. */
export function foldPost(s: SimState, mark: Mark, think: Think): void {
  const f = s.growth.friend;
  if (s.me) return;
  const p = f.now?.post != null ? f.post.find((x) => x.id === f.now!.post) : undefined;
  if (!p || p.read !== null) {
    // One he has had before. A different bit of it stands out each time.
    const old = [...f.post].sort((a, b) => a.last - b.last)[0];
    if (!old || old.read === null) return;
    old.times++;
    old.last = s.hours;
    const bits = factsIn(old.lines);
    const bit = bits[(old.times - 2 + bits.length) % (bits.length || 1)];
    s.needs.social = Math.min(1, s.needs.social + 0.12);
    think(bit ? `“${bit}” I like that bit.` : 'It still says the same. Good.');
    mark('aimed', `I got ${called(s)}’s letter out and read it again. ${bit ? `This time I noticed the part that says “${bit}”` : 'It still says the same, and I still like it.'}`, `He read ${called(s)}’s letter again.`, 0.2);
    return;
  }
  const first = !knows(s);
  p.read = p.last = s.hours;
  p.times = 1;
  f.heard = Math.max(f.heard, p.at);
  f.quiet = s.hours;
  learnt(f, p.lines);
  keepVoice(s, { said: plain(f.says.at(-1) ?? p.lines[0], SHORT) ?? 'Dear Biscuit.', feeling: 0.7, at: s.hours });
  s.needs.social = Math.min(1, s.needs.social + 0.3);
  s.spirits = Math.min(1, s.spirits + 0.25);
  think(first && f.name ? `${f.name}. The voice has got a NAME.` : 'I’m going to keep this in the tin with the good buttons.');
  mark('aimed', first ? `The letter was from the voice. The one that talks to me. ${f.name ? `They’re called ${f.name}, and` : 'They’re somebody, and'} they wrote it all down so that I’d know who they are. I read it twice, and then I read the envelope.` : `I read the new letter from ${called(s)}. I read it slowly, so that there’d be more of it.`,
    first ? `He read a long letter from the voice he hears${f.name ? `, and found out that it belongs to somebody called ${f.name}` : ''}.` : `He read a new letter from ${called(s)}.`, 0.8);
  if (first) {
    settleIn(s, `The voice wrote me a real letter. ${f.name ? `It’s somebody called ${f.name}.` : 'It’s somebody, and they know my name.'}`, s.hours, null, 0.9);
    believe(s, { about: 'others', text: `The voice is somebody. ${f.name ? `${f.name} is` : 'They’re'} really out there, and they know who I am.` }, 0.9, mark);
  }
  // Without anybody to ask yet, he goes on taking it in until there is.
  if (f.now?.answer) takeIn(s, mark, think);
}

/** They have said something short, out loud. */
export function hearFriend(s: SimState, said: string): void {
  const f = s.growth.friend;
  if (s.me) return;
  f.heard = f.quiet = s.hours;
  if (!knows(s)) return;
  learnt(f, [said.replace(/'/g, '’')]);
  // A letter he is still taking in comes first.
  if (!f.now) f.now = { id: s.growth.letter, post: null, said, at: s.hours, answer: null };
}

const QUIET = DAY * 20;
/** Once an hour. Being a friend's friend isn't a job, so nobody is to blame if it has gone quiet. */
export function thinkOfFriend(s: SimState, mark: Mark): void {
  const f = s.growth.friend;
  if (s.me) return;
  if (f.now && s.hours - f.now.at > WAITS) f.now = null;
  if (!knows(s) || s.body.pose === 'sleep' || waiting(s) || s.hours - f.heard < QUIET || s.hours - f.quiet < QUIET) return;
  f.quiet = s.hours;
  mark('aimed', `${Called(s)} has been quiet for a while. I expect there’s a lot to do, out there. I’ve still got the letter, and it doesn’t run out.`, `He noticed that he hadn’t heard from ${called(s)} for a while, and didn’t mind.`, 0.05);
}

/** Something new from them that he hasn't written back about. */
export const owesNote = (s: SimState): boolean => knows(s) && !s.growth.notes.some((n) => n.friend && n.hours > s.growth.friend.heard);
/** What a note to them starts from. He has asked it now. */
export function askInNote(s: SimState, look = false): { name: string; said: string; ask: string } | undefined {
  if (!knows(s)) return undefined;
  const f = s.growth.friend;
  const { ask } = f;
  if (ask && !look) { f.asked = [...f.asked, ask].slice(-6); f.ask = ''; }
  return { name: called(s), said: s.growth.murks.voices?.at(-1)?.said ?? '', ask };
}
