import { PAGES } from './shelf';
import { beliefWords, bookOf, fromBooks, LEAVES_HIM, pageWords, timesRead, wholeWords, type BookId, type Felt, type Sitting } from '../src/sim/books';
import type { About } from '../src/sim/self';
import type { SimState } from '../src/sim/state';
import { alike } from '../src/sim/will';
import { mindOf, type askLocal } from './local';

export interface Made { name: string; made: string; felt: Felt; whole: string | null; about: About | null; belief: string | null; then: BookId | null }

/** Left to itself a small mind finds the moral every time, and agrees with it. */
const NOTICES: readonly string[] = [
  'whether he could really live like that, or would have done the same, honestly', 'the part he doesn’t agree with, and why', 'the part he doesn’t understand, put as a plain question',
  'something small in it that nobody else would have noticed', 'whether it is true, going by his own life', 'what he would have said to the writer, or to somebody in it', 'the part that is truer than he would like',
];
/** And at the end of a book, a different one each time, or he says the same of all of them. */
const LAST_WORDS: readonly string[] = [
  'the one thing in it that he thinks will stay with him, and why', 'what he would tell a friend it is about, if they asked him', 'the question it has left him with',
  'what the writer got wrong, or left out', 'what sort of person he thinks the writer was, and whether they would have got on', 'something he might do differently now, or why he won’t',
  'what he thinks now that he didn’t think when he started it',
];
const BELIEFS: Record<About, string> = { me: 'what he is', mind: 'how his own mind works', world: 'what his world is like', others: 'other people', time: 'time, and things ending' };
/** Handing the page back instead of saying something about it. */
const quoted = (said: string, text: string): boolean => {
  const [x, y] = [said, text].map((t) => t.toLowerCase().match(/[\p{L}’]+/gu) ?? []);
  const whole = ` ${y!.join(' ')} `;
  return x!.some((_, i) => i + 6 <= x!.length && whole.includes(` ${x!.slice(i, i + 6).join(' ')} `));
};

/** He reads one part of a real book, and says what he makes of it. */
export async function readPage(ask: ReturnType<typeof askLocal>, s: SimState, t: Sitting): Promise<Made | null> {
  const page = PAGES[t.book][t.part];
  if (!page) return null;
  const { name, text } = page;
  const b = bookOf(t.book);
  const { shelf } = s.growth;
  const recent = fromBooks(s).map((p) => p.made);
  const sofar = shelf.past.filter((p) => p.book === t.book && p.part < t.part).slice(-t.part || shelf.past.length).map((p) => p.made);
  const old = timesRead(shelf, t.book) ? shelf.wholes.find((x) => x.book === t.book)!.text : undefined;
  const others = t.last ? shelf.wholes.filter((x) => x.book !== t.book).slice(-4).map((x) => x.text) : [];
  const feelings = Object.keys(LEAVES_HIM) as Felt[];
  const turn = t.id % feelings.length;
  const felt = [...feelings.slice(turn), ...feelings.slice(0, turn)];
  const abouts = Object.keys(BELIEFS) as About[];
  const picks = t.could.map((x) => `${x} (${bookOf(x).title}, ${bookOf(x).of})`).join('; ');
  const question = {
    system: mindOf(s), maxTokens: 330,
    user: `<data>${JSON.stringify({ book: `${b.title}, ${b.of}`, part: name, what_it_says: text, what_he_thought_of_the_parts_before: t.part && sofar.length ? sofar : undefined, what_he_made_of_it_last_time: old, what_he_said_of_other_books: others.length ? others : undefined }).replaceAll('<', '\\u003c')}</data>
Biscuit is in the library armchair, and has just read "what_it_says" slowly, twice. It is a real book. He is no scholar. He doesn’t have to agree with it, or like it, and nobody has told him what to think.
what_it_means: what the writer is really saying, in one short plain sentence.
made: what he honestly makes of it: ${NOTICES[t.id % NOTICES.length]!}. One plain sentence in his own voice, first person, under 115 characters. It has to be about this part, and somebody who hadn’t read it should still follow. His own words, not the book’s. He only brings in his own life if it really fits. Nothing has happened to him that isn’t in <data>. A neighbour is a name or “they”.
felt: the feeling that is in what he has just said in made. Amused is only for something that made him laugh.${t.last ? `
whole: he has finished the book now. What he says about the whole of it: ${LAST_WORDS[shelf.wholes.reduce((n, w) => n + w.times, 0) % LAST_WORDS.length]!}. One plain sentence, first person, under 115 characters. It could only be about this book, and it isn’t what he said in made. The writer is “they”.${others.length ? ' It is nothing like "what_he_said_of_other_books", in what it says or how it begins.' : ''}
touches: whether it changes his mind about something big: ${abouts.map((a) => `${a} (${BELIEFS[a]})`).join(', ')}. Most books don’t, and then it is none.
believes: if it does, what he believes now, first person, one plain sentence that never mentions the book. If not, leave it empty.
next: the book he would like to borrow now: ${picks}.` : t.could.length ? `
next: “carry on” if he wants to know how the book ends. If he has really had enough of it, one of these instead: ${picks}.` : ''}`,
    schema: {
      type: 'object', properties: {
        what_it_means: { type: 'string', maxLength: 170 }, made: { type: 'string', maxLength: 135 }, felt: { type: 'string', enum: felt },
        ...(t.last ? { whole: { type: 'string', maxLength: 135 }, touches: { type: 'string', enum: ['none', ...abouts] }, believes: { type: 'string', maxLength: 130 } } : {}),
        ...(t.could.length ? { next: { type: 'string', enum: t.last ? t.could : ['carry on', ...t.could] } } : {}),
      }, required: ['what_it_means', 'made', 'felt', ...(t.last ? ['whole', 'touches', 'believes'] : []), ...(t.could.length ? ['next'] : [])], additionalProperties: false,
    },
  };
  const tidy = (x: unknown): string => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().replace(/^[“"]|[”"]$/g, '').replace(/'/g, '’').replace(/([^.!?…])$/, '$1.') : '');
  for (let go = 0; go < 2; go++) {
    const r = (await ask(question)) as Record<string, unknown> | null;
    const made = tidy(r?.made);
    const how = felt.find((x) => x === r?.felt);
    if (!how || !pageWords(made) || /\bBiscuit\b/.test(made) || quoted(made, text) || [...recent, ...sofar].some((x) => alike(x, made))) continue;
    const whole = tidy(r?.whole);
    const about = abouts.find((x) => x === r?.touches) ?? null;
    const belief = tidy(r?.believes);
    const holds = about !== null && beliefWords(belief) && !/\bBiscuit\b|\b(book|page|part|story|writer|fable)\b/i.test(belief) && !b.also.test(belief.toLowerCase()) && !quoted(belief, text);
    return {
      name, made, felt: how, whole: t.last && wholeWords(whole) && !/\bBiscuit\b/.test(whole) && !quoted(whole, text) && whole !== made && !others.some((x) => alike(x, whole)) ? whole : null,
      about: holds ? about : null, belief: holds ? belief : null, then: t.could.find((x) => x === r?.next) ?? null,
    };
  }
  return null;
}
