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

/** They have written, or said something. He takes it in, pictures them, and thinks of something to ask. */
export async function meetFriend(ask: ReturnType<typeof askLocal>, s: SimState, now: NonNullable<Friend['now']>): Promise<Met | null> {
  const f = s.growth.friend;
  const feelings = Object.keys(MOVES) as Moved[];
  const turn = now.id % feelings.length;
  const felt = [...feelings.slice(turn), ...feelings.slice(0, turn)];
  const known = knows(s);
  const q = {
    system: mindOf(s), maxTokens: 260,
    user: `${data({ [now.post === null ? 'what_they_just_said' : 'the_letter']: now.said, they_said_before: known && f.says.length ? f.says.slice(-6) : undefined, how_he_pictures_them: f.picture || undefined, he_has_asked_already: f.asked.length ? f.asked : undefined })}
${now.post === null ? 'His friend outside Mossbell has just said this to him.' : `Biscuit is on his doorstep, and has just read this letter slowly, twice.${known ? '' : ' It is from the voice he hears now and then. Until now he never knew whose it was.'}`} He has never seen them, and can’t go where they are. He takes it as true, but he only knows what a raccoon in a small town knows.
made: what he honestly makes of it: ${STRIKES[now.id % STRIKES.length]!}. One plain sentence, first person, under 115 characters, about something that is really in it.
felt: the feeling in what he has just said.
picture: how he imagines them: ${PICTURES[now.id % PICTURES.length]!}. A guess of his own, and it may well be wrong, but it doesn’t go against what they said. It starts with “I think” or “I imagine”.${f.picture ? ' If nothing has changed his mind, he says "how_he_pictures_them" again.' : ''} Under 115 characters.
ask: a question he would like to ask them: ${ASKS[now.id % ASKS.length]!}. Under 95 characters.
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
    return { made, felt: how, picture: ownWords(picture) ? picture : null, ask: question(wants) && !f.asked.some((x) => alike(x, wants)) ? wants : null };
  }
  return null;
}

/** A note back to them, in his own words. */
export async function writeBack(ask: ReturnType<typeof askLocal>, s: SimState, n: Note): Promise<string | null> {
  if (!n.friend) return null;
  const { name, said, ask: wants } = n.friend;
  const f = s.growth.friend;
  const r = (await ask({
    system: mindOf(s), maxTokens: 160,
    user: `${data({ his_friend_said: said || undefined, he_wants_to_ask_them: wants || undefined, how_he_pictures_them: f.picture || undefined, what_has_happened_lately: s.memories.filter((m) => m.hours <= n.hours && n.hours - m.hours < 60 && !/heard .*say:|letter/.test(m.text)).slice(-7).map((m) => m.text), earlier_notes: s.growth.notes.filter((x) => x.hours < n.hours && x.friend).slice(-2).map(wordsOf) })}
Biscuit is on top of the hill, leaving a note for his friend outside Mossbell${name === 'the voice' ? ', the one whose voice he hears' : `, who is called ${name}`}. They will be able to read it.
words: the whole note, starting “Dear ${name}”. First he answers what they really said. Then he tells them one real thing from "what_has_happened_lately"${wants ? ', and asks what he wants to ask' : ''}. 3 or 4 short plain sentences, first person, under 220 characters altogether, ending “From Biscuit”. He adds nothing that hasn’t happened, and doesn’t say an earlier note again.`,
    schema: { type: 'object', properties: { words: { type: 'string', maxLength: 255 } }, required: ['words'], additionalProperties: false },
  })) as { words?: unknown } | null;
  const words = typeof r?.words === 'string' ? tidy(r.words) : '';
  // Signing his own name is the one time he says it.
  const body = words.replace(/\b[Ff]rom,? Biscuit\b/, '');
  return plain(words, 260) === words && body.length < words.length && body.length >= 30 && words.startsWith('Dear ') && !astray(body) ? words : null;
}
