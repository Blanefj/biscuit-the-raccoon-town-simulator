/**
 * Real books. Otto lends them to him, and he reads each one in three sittings in the library armchair: the main idea,
 * the hard part, and what people have argued about ever since. What they say is kept outside the town
 * (`keeper/shelf.ts`), where his own mind reads it and says what he makes of it. At the end he says what he makes of the
 * whole book, and keeps that. The town only knows what is on the shelf, where he has got to, and what he thought. With
 * nobody to ask, he reads about the duke.
 */
import { plain } from './crafts';
import type { Mark } from './growth';
import { settleIn } from './keeps';
import { ABOUTS, believe, WEIGHT, type About } from './self';
import type { SimState } from './state';
import { VILLAGERS } from './villagers';
import { alike } from './will';

export interface Book { id: string; title: string; /** A few words on what sort of book it is. */ of: string; /** What people call it when they ask. */ also: RegExp; /** The one that has to come first. */ after?: string }
export const BOOKS = [
  { id: 'aesop', title: 'Aesop’s Fables', of: 'very old, very short stories, mostly about animals', also: /\b(aesop\w*|fables?)\b/ },
  { id: 'epictetus', title: 'Epictetus’s Handbook', of: 'about what is up to you and what isn’t, by somebody who had been a slave', also: /\b(epictetus\w*|enchiridion|handbook|stoic\w*)\b/ },
  { id: 'marcus', title: 'Marcus Aurelius’s Meditations', of: 'the notes an emperor wrote to himself at night', also: /\b(marcus|aurelius\w*|meditations?)\b/ },
  { id: 'tao', title: 'The Tao Te Ching', of: 'a tiny old book from China about not pushing', also: /\b(tao|dao|lao tzu|taoism)\b/ },
  { id: 'plato', title: 'Plato’s book about Socrates', of: 'about a cave, and somebody who asked too many questions', also: /\b(plato\w*|socrates\w*|cave)\b/ },
  { id: 'epicurus', title: 'Epicurus’s Letters', of: 'about simple pleasures, friends, and not being afraid', also: /\bepicur\w*\b/ },
  { id: 'montaigne', title: 'Montaigne’s Essays', of: 'by somebody who wrote about himself, his cat and his friend', also: /\b(montaigne\w*|essays?)\b/ },
  { id: 'descartes', title: 'Descartes’s Meditations', of: 'about what you can really be sure of', also: /\bdescartes\w*\b/ },
  { id: 'thoreau', title: 'Walden', of: 'by somebody who went to live in a hut by a pond', also: /\b(walden|thoreau\w*)\b/ },
  { id: 'camus', title: 'The Myth of Sisyphus', of: 'about somebody who has to push a stone up a hill for ever', also: /\b(camus|sisyphus)\b/ },
  { id: 'bible1', title: 'The Bible, Part One', of: 'about how everything began, a flood, and a long walk to a new home', also: /\b(bible|genesis|exodus|noah\w*|moses|abraham|old testament)\b/ },
  { id: 'bible2', title: 'The Bible, Part Two', of: 'about a shepherd who became king, sad songs, and somebody who asked why', also: /\b(bible|psalms?|book of job|king david|ecclesiastes|jonah)\b/, after: 'bible1' },
  { id: 'bible3', title: 'The Bible, Part Three', of: 'about Jesus, the stories he told, and what his friends did next', also: /\b(bible|jesus|gospels?|new testament|good samaritan)\b/, after: 'bible2' },
] as const satisfies readonly Book[];
export type BookId = (typeof BOOKS)[number]['id'];
export const bookOf = (id: BookId): (typeof BOOKS)[number] => BOOKS.find((b) => b.id === id)!;
/** Three sittings to a book. */
export const SITTINGS = 3;

/** How a page can leave him, and how much he enjoys that. A sad story is still a story. */
export const LEAVES_HIM = { amused: 0.35, glad: 0.35, puzzled: 0.2, cross: 0.05, sad: 0, unmoved: 0.05 } as const;
export type Felt = keyof typeof LEAVES_HIM;
export interface Page { id: number; book: BookId; part: number; /** What that part is called, and what he made of it. */ name: string; made: string; felt: Felt; hours: number }
/** What he makes of a whole book, once he has read it all. */
export interface Whole { book: BookId; text: string; hours: number; times: number }
export interface Sitting {
  id: number; book: BookId; part: number;
  /** The end of a book is where he says what he makes of it, and where it can change what he believes. */
  last: boolean;
  /** The books he could pick up after this one. Before the end, taking one means giving up on this. */
  could: BookId[];
  read: Omit<Page, 'id' | 'book' | 'part' | 'hours'> & { whole: string | null; belief: { about: About; text: string } | null; then: BookId | null } | null;
}
export interface Shelf {
  next: number; now: Sitting | null;
  /** The one he has on the go. Nothing until Otto lends him one. */
  book: BookId | null;
  /** Which sitting comes next in each book he has begun. */
  at: Partial<Record<BookId, number>>;
  /** When he last opened one. */
  last: number;
  past: Page[]; wholes: Whole[];
}
export const newShelf = (): Shelf => ({ next: 1, now: null, book: null, at: {}, last: -99, past: [], wholes: [] });
export const timesRead = (l: Shelf, b: BookId): number => l.wholes.find((w) => w.book === b)?.times ?? 0;

/** Less than one sitting a day, or it stops being something to think about. */
const BETWEEN = 20;
const DAY = 24;
const ROOM = 14;
/** How many books Otto holds up for him to choose from. */
const OFFERS = 3;

/** The ones he has read least, a few at a time, and not always the same few. */
function offers(l: Shelf, now: BookId, turn: number): BookId[] {
  const rest = BOOKS.filter((b: Book) => b.id !== now && (!b.after || l.wholes.some((w) => w.book === b.after) || b.after === now)).map((b) => b.id);
  const least = Math.min(...rest.map((b) => timesRead(l, b)));
  const all = rest.filter((b) => timesRead(l, b) === least);
  return all.map((_, i) => all[(i + turn) % all.length]!).slice(0, OFFERS);
}

const otto = (s: SimState): boolean => s.neighbours.some((n) => n.id === 'otto' && !n.down) && !s.calling?.taken.some((t) => t.who === 'otto') && s.lost?.who !== 'otto';
/** There is a page waiting for him. */
export const pageDue = (s: SimState): boolean => !s.me && s.hours - s.growth.shelf.last >= BETWEEN && (s.growth.shelf.book !== null || otto(s));

/** And how many hours it has been waiting. */
export const pageWaits = (s: SimState): number => s.hours - s.growth.shelf.last - BETWEEN;

/** He has sat down in the armchair. Is it the old book today? */
export function openBook(s: SimState): void {
  if (s.me) return;
  const l = s.growth.shelf;
  l.now = null;
  if (!pageDue(s)) return;
  const book = l.book ?? 'aesop';
  l.last = s.hours;
  const part = l.at[book] ?? 0;
  const id = l.next++;
  // He gives a book one fair go before he is allowed to be bored with it.
  l.now = { id, book, part, last: part === SITTINGS - 1, could: part ? offers(l, book, id) : [], read: null };
}

const HE_OR_SHE = /\b(he|she|him|her|his|hers|himself|herself)\b/i;
const NAMES = new RegExp(`\\b(${VILLAGERS.map((v) => v.name).join('|')})\\b`);
/** One plain sentence. A neighbour is always a name or “they”. Somebody in a book can be “he” or “she”, if it is plainly Biscuit who is talking. */
export const pageWords = (raw: unknown): raw is string => typeof raw === 'string' && plain(raw, 130) === raw && raw.length >= 12 && /[.!?…]”?$/.test(raw) && !/[@/]/.test(raw) && (!HE_OR_SHE.test(raw) || (/\b(I|me|my)\b/.test(raw) && !NAMES.test(raw)));
/** What he believes has nobody from a book in it. */
export const beliefWords = (raw: unknown): raw is string => pageWords(raw) && !HE_OR_SHE.test(raw);
/** What he makes of a whole book. Returns nothing if it won't do. */
export const wholeWords = (raw: unknown): raw is string => pageWords(raw) && !HE_OR_SHE.test(raw);
/** What he made of the part in front of him. Returns whether it will do. */
export function readIt(s: SimState, id: unknown, book: unknown, part: unknown, name: unknown, made: unknown, felt: unknown, whole: unknown, about: unknown, belief: unknown, then: unknown): boolean {
  const t = s.growth.shelf.now;
  if (!t || t.read || t.id !== id || t.book !== book || t.part !== part || s.doing?.id !== 'read' || s.doing.stage !== 'perform') return false;
  if (typeof name !== 'string' || plain(name, 60) !== name || !pageWords(made) || typeof felt !== 'string' || !Object.hasOwn(LEAVES_HIM, felt)) return false;
  const on = ABOUTS.find((a) => a === about);
  t.read = {
    name, made, felt: felt as Felt, whole: t.last && wholeWords(whole) ? whole : null,
    belief: t.last && on && beliefWords(belief) ? { about: on, text: belief } : null, then: t.could.find((b) => b === then) ?? null,
  };
  return true;
}

/** He shuts it again, and something of it goes with him. */
export function shutBook(s: SimState, mark: Mark, think: (line: string) => void): void {
  const l = s.growth.shelf;
  const t = l.now;
  l.now = null;
  if (s.me || !t?.read) return;
  const { name, made, felt, belief, then } = t.read;
  const b = bookOf(t.book);
  const w = s.growth.will;
  const lent = l.book === null;
  const fresh = t.part === 0;
  const again = timesRead(l, t.book) > 0;
  l.book = t.book;
  l.at[t.book] = t.part + 1;
  l.past = [...l.past, { id: t.id, book: t.book, part: t.part, name, made, felt, hours: s.hours }].slice(-ROOM);
  // A page he likes is a good time, and not only good for him.
  s.needs.fun = Math.min(1, s.needs.fun + LEAVES_HIM[felt] * 0.7);
  w.musing = made;
  w.at = s.hours;
  if (!w.mused.some((x) => alike(x, made))) w.mused = [...w.mused, made].slice(-8);
  const opening = lent ? `Otto lent me a real book. It’s ${b.title}, and it’s very old.` : fresh ? (again ? `I’ve started ${b.title} again, to see if it’s changed.` : `I’ve started ${b.title}.`) : t.last ? `I finished ${b.title}.` : `I read some more of ${b.title}.`;
  mark('aimed', `${opening} ${made}`, lent ? `Otto lent him a real book, ${b.title}, and he made a start on it.` : fresh ? `He started reading ${b.title}${again ? ' again' : ''}.` : t.last ? `He finished ${b.title}.` : `He read some more of ${b.title}.`, LEAVES_HIM[felt] + (t.last ? 0.2 : 0));
  if (t.last) {
    const text = t.read.whole ?? made;
    const old = l.wholes.find((x) => x.book === t.book);
    if (!l.wholes.length) settleIn(s, `I read a whole book, ${b.title}, right to the very end.`, s.hours, 'otto', 0.6);
    l.wholes = [...l.wholes.filter((x) => x !== old), { book: t.book, text, hours: s.hours, times: (old?.times ?? 0) + 1 }];
    delete l.at[t.book];
    if (belief) believe(s, belief, WEIGHT.thought, mark);
    l.book = then ?? t.could[0]!;
    think(text);
    return;
  }
  if (then) {
    l.book = then;
    mark('aimed', `I’ve put ${b.title} down. I might go back to it.`, `He gave up on ${b.title} for now, and borrowed ${bookOf(then).title}.`, 0.05);
  }
  think(made);
}

/** What his book has left him with lately, newest last. */
export const fromBooks = (s: SimState): Page[] => s.growth.shelf.past.filter((p) => s.hours - p.hours < DAY * 8).slice(-3);
