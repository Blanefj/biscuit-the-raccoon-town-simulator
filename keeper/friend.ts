import { knows, MOVES, ownWords, question, type Friend, type Moved } from '../src/sim/friend';
import type { Note } from '../src/sim/notes';
import { wordsOf } from '../src/sim/notes';
import { plain } from '../src/sim/crafts';
import type { SimState } from '../src/sim/state';
import { alike } from '../src/sim/will';
import { astray, mindOf, type askLocal } from './local';

export interface Met { made: string; felt: Moved; picture: string | null; ask: string | null }
const data = (x: unknown): string => `<data>${JSON.stringify(x).replaceAll('<', '\\u003c')}</data>`;
export const tidy = (x: unknown): string => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().replace(/^[“"]|[”"]$/g, '').replace(/'/g, '’').replace(/([^.!?…])$/, '$1.') : '');

/** What strikes him about it. Left to itself a small mind is only ever grateful. */
const STRIKES: readonly string[] = [
  'the part that surprised him most, and why', 'something in it he doesn’t understand, or has got a bit wrong', 'what it changes about hearing the voice, now that he knows',
  'one small thing in it that somebody else would have passed over', 'what is the same about the two of them, or very different',
];
const PICTURES: readonly string[] = ['what they might look like, or sound like', 'what the place where they are might be like', 'what they might be doing when they aren’t writing to him', 'what sort of somebody they are'];
const ASKS: readonly string[] = ['one thing they said that he wants to know more about', 'something about their ordinary day', 'something they left out', 'what they think about something that is on his own mind'];

/** What is left of a question without its little words. */
const LITTLE = new Set('a an the and or but so of to in on at for from with about what when where who whom whose why which how is are was were be been do does did done have has had can could will would should may might it its this that there their theirs they them you your yours i me my mine we our he his him ever really just today still too also then any some'.split(' '));
const words = (x: string): string[] => x.toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const weighty = (x: string): Set<string> => new Set(words(x).filter((w) => !LITTLE.has(w)));
/** Everything they have asked him. */
const questions = (x: string): string[] => (x.match(/[^.!?…]+\?/g) ?? []).map((q) => q.trim());
const theirs = (s: SimState, said: string): string[] => [...new Set([said, ...s.growth.friend.post.flatMap((p) => p.lines)].flatMap(questions))];
/** Whether he is only handing back a question they asked him, or a piece of one. */
export function handsBack(wants: string, asked: readonly string[]): boolean {
  const his = weighty(wants);
  const plainly = ` ${words(wants).join(' ')} `;
  return asked.some((q) => {
    const w = [...weighty(q)];
    if (w.length < 2) return words(q).length > 1 && plainly.includes(` ${words(q).join(' ')} `);
    return w.filter((x) => his.has(x)).length >= Math.max(2, w.length * 0.66);
  });
}

/** They have written, or said something. He takes it in, pictures them, and thinks of something to ask. */
export async function meetFriend(ask: ReturnType<typeof askLocal>, s: SimState, now: NonNullable<Friend['now']>): Promise<Met | null> {
  const f = s.growth.friend;
  const feelings = Object.keys(MOVES) as Moved[];
  const turn = now.id % feelings.length;
  const felt = [...feelings.slice(turn), ...feelings.slice(0, turn)];
  const known = knows(s);
  const asked = theirs(s, now.said);
  let first: Met | null = null;
  const q = {
    system: mindOf(s), maxTokens: 260,
    user: `${data({ [now.post === null ? 'what_they_just_said' : 'the_letter']: now.said, they_said_before: known && f.says.length ? f.says.slice(-6) : undefined, how_he_pictures_them: f.picture || undefined, he_has_asked_already: f.asked.length ? f.asked : undefined, they_asked_him: asked.length ? asked.slice(0, 4) : undefined })}
${now.post === null ? 'His friend outside Mossbell has just said this to him.' : `Biscuit is on his doorstep, and has just read this letter slowly, twice.${known ? '' : ' It is from the voice he hears now and then. Until now he never knew whose it was.'}`} He has never seen them, and can’t go where they are. He takes it as true, but he only knows what a raccoon in a small town knows.
made: what he honestly makes of it: ${STRIKES[now.id % STRIKES.length]!}. One plain sentence, first person, under 115 characters, about something that is really in it.
felt: the feeling in what he has just said.
picture: how he imagines them: ${PICTURES[now.id % PICTURES.length]!}. A guess of his own, and it may well be wrong, but it doesn’t go against what they said. It starts with “I think” or “I imagine”.${f.picture ? ' If nothing has changed his mind, he says "how_he_pictures_them" again.' : ''} Under 115 characters.
ask: a question he would like to ask them: ${ASKS[now.id % ASKS.length]!}. Under 95 characters.${asked.length ? ' It is his own, about something else, and not one from "they_asked_him". Those are for him to answer.' : ''}
In all of these they are “they”, never “he” or “she”. He doesn’t claim that anything else has happened.`,
    schema: { type: 'object', properties: { made: { type: 'string', maxLength: 135 }, felt: { type: 'string', enum: felt }, picture: { type: 'string', maxLength: 135 }, ask: { type: 'string', maxLength: 108 } }, required: ['made', 'felt', 'picture', 'ask'], additionalProperties: false },
  };
  for (let go = 0; go < 2; go++) {
    const r = (await ask(q)) as Record<string, unknown> | null;
    const made = tidy(r?.made);
    const how = felt.find((x) => x === r?.felt);
    if (!how || !ownWords(made)) continue;
    const picture = tidy(r?.picture);
    const wants = tidy(r?.ask);
    const back = handsBack(wants, asked);
    const met: Met = { made, felt: how, picture: ownWords(picture) ? picture : null, ask: question(wants) && !back && !f.asked.some((x) => alike(x, wants)) ? wants : null };
    if (!back) return met;
    // Asked once more. If that is no better, he has nothing to ask this time.
    first ??= met;
  }
  return first;
}

/** Everything they have written or said since his last note to them, oldest first. The note itself only holds one line of it. */
export function sinceLastNote(s: SimState, n: Note): { letter: string; asked: string[] } {
  const last = Math.max(-Infinity, ...s.growth.notes.filter((x) => x.friend && x.hours < n.hours).map((x) => x.hours));
  const fresh = (at: number | null): at is number => at !== null && at > last && at <= n.hours;
  const letters = s.growth.friend.post.filter((p) => fresh(p.read)).sort((a, b) => a.read! - b.read!).map((p) => p.lines.join(' '));
  const aloud = (s.growth.murks.voices ?? []).filter((v) => fresh(v.at)).map((v) => v.said);
  return { letter: letters.at(-1) ?? '', asked: [...new Set([...letters, ...aloud, n.friend?.said ?? ''].flatMap(questions))].slice(-6) };
}
/** A note back to them, in his own words. */
export async function writeBack(ask: ReturnType<typeof askLocal>, s: SimState, n: Note): Promise<string | null> {
  if (!n.friend) return null;
  const { name, said, ask: wants } = n.friend;
  const f = s.growth.friend;
  const { letter, asked: toAnswer } = sinceLastNote(s, n);
  const asked = [...new Set([...theirs(s, said), ...toAnswer])];
  const q = {
    system: mindOf(s), maxTokens: 160,
    user: `${data({ their_letter: letter || undefined, his_friend_said: letter ? undefined : said || undefined, they_asked_him: toAnswer.length ? toAnswer : undefined, he_wants_to_ask_them: wants || undefined, how_he_pictures_them: f.picture || undefined, what_has_happened_lately: toAnswer.length ? undefined : s.memories.filter((m) => m.hours <= n.hours && n.hours - m.hours < 60 && !/heard .*say:|letter/.test(m.text)).slice(-7).map((m) => m.text), earlier_notes: s.growth.notes.filter((x) => x.hours < n.hours && x.friend).slice(-2).map(wordsOf) })}
Biscuit is on top of the hill, leaving a note for his friend outside Mossbell${name === 'the voice' ? ', the one whose voice he hears' : `, who is called ${name}`}. They will be able to read it.
words: the whole note, starting “Dear ${name}”. ${toAnswer.length
    ? `The note is his answer to "they_asked_him"${letter ? `, which is in "their_letter". In the letter “I” and “me” are ${name === 'the voice' ? 'his friend' : name}, and “you” is Biscuit` : ''}. If they asked a few things, he answers the last one, and the rest only if there is room. It is a real answer: what he honestly thinks or would do, and his own reason. If it is a pretend story, he says what he would do in it. He never asks their question back.${wants ? ' He ends with what he wants to ask.' : ''}`
    : `First he answers what they really said. Then he tells them one real thing from "what_has_happened_lately"${wants ? ', and asks what he wants to ask' : ''}.`} 3 or 4 short plain sentences, first person, under 220 characters altogether, ending “From Biscuit”. He adds nothing that hasn’t happened, and doesn’t say an earlier note again.`,
    schema: { type: 'object', properties: { words: { type: 'string', maxLength: 255 } }, required: ['words'], additionalProperties: false },
  };
  for (let go = 0; go < 2; go++) {
    const r = (await ask(q)) as { words?: unknown } | null;
    const words = typeof r?.words === 'string' ? tidy(r.words) : '';
    if (questions(words).some((x) => handsBack(x, asked))) continue;
    // Signing his own name is the one time he says it.
    const body = words.replace(/\b[Ff]rom,? Biscuit\b/, '');
    return plain(words, 260) === words && body.length < words.length && body.length >= 30 && words.startsWith('Dear ') && !astray(body) ? words : null;
  }
  return null;
}
