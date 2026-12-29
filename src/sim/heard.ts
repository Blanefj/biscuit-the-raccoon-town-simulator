import { CONFIG } from '../config';
import { plain } from './crafts';
import { asTheme, SUBJECTS, take, themeOf, THEMES, tidyName, type Mark, type Theme } from './growth';
import { called, hearFriend, knows } from './friend';
import { keepVoice } from './murk';
import type { Rng } from './rng';
import { believe, checkNotice, WEIGHT, wonder, type Notice } from './self';
import type { FoodId, SimState } from './state';
import { PLACES, type PlaceId } from './town';
import { VILLAGERS, type VillagerId } from './villagers';

/**
 * Something the owner of the town said to him, and what he makes of it. It gives him a thought and leans on what he
 * feels like doing for a while. It is never an order: he still weighs everything up for himself.
 */
export interface Word {
  said: string;
  /** What goes through his head when he hears it. */
  thought: string;
  /** From -1, which hurts, to 1, which makes his day. */
  feeling: number;
  topic: { name: string; theme: Theme; questions: string[] } | null;
  friend: VillagerId | null;
  place: PlaceId | null;
  food: FoodId | null;
  /** What it makes him think he is, or his world is, if it goes that deep. */
  belief: Notice | null;
}
/** A word that is still going round in his head. */
export interface Told extends Omit<Word, 'topic' | 'belief'> { at: number; until: number; theme: Theme | null }

/** In-game hours that something he was told stays on his mind. */
const LINGERS = 36;
export const FOODS: readonly FoodId[] = ['bun', 'cheese', 'berries', 'fish', 'cocoa', 'carrot', 'toast', 'scraps'];
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const oneOf = <T extends string>(v: unknown, all: readonly T[]): T | null => (all.includes(v as T) ? (v as T) : null);

/** Whoever worked out what the words mean, only this much of it can reach him. */
export function checkWord(raw: unknown): Word | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const said = plain(r.said, 200);
  const thought = plain(r.thought, 110);
  if (!said || !thought) return null;
  const t = (typeof r.topic === 'object' && r.topic !== null ? r.topic : {}) as Record<string, unknown>;
  const name = tidyName(t.name);
  const theme = asTheme(t.theme);
  const questions = Array.isArray(t.questions) ? t.questions.map((q) => plain(q, 90)).filter((q) => q !== null).slice(0, 4) : [];
  return {
    said, thought, feeling: typeof r.feeling === 'number' && Number.isFinite(r.feeling) ? clamp(r.feeling, -1, 1) : 0,
    topic: name && theme ? { name, theme, questions } : null,
    friend: oneOf(r.friend, VILLAGERS.map((v) => v.id)), place: oneOf(r.place, PLACES.map((p) => p.id)), food: oneOf(r.food, FOODS), belief: checkNotice(r.belief),
  };
}

const FOOD: Record<FoodId, RegExp> = { bun: /\bbuns?\b/, cheese: /\bcheese\b/, berries: /\bberr(y|ies)\b/, fish: /\bfish\b/, cocoa: /\bcocoa\b/, carrot: /\bcarrots?\b/, toast: /\btoast\b/, scraps: /\b(scraps|bins?)\b/ };
const PLACE: Record<PlaceId, RegExp> = { house: /\b(home|house)\b/, library: /\blibrary\b/, bakery: /\bbakery\b/, cafe: /\bcaf[eé]/, market: /\bmarket\b/, garden: /\bgarden\b/, park: /\b(park|oak)\b/, pond: /\bpond\b/, hill: /\bhill\b/ };
const THEME: Record<Theme, RegExp> = {
  water: /\b(water|rivers?|sea|ocean|boats?|swim\w*|fishing|ships?|lakes?)\b/, sky: /\b(sky|stars?|moon|space|planets?|sun)\b/, plants: /\b(plants?|flowers?|trees?|leaf|leaves|garden\w*|seeds?)\b/,
  creatures: /\b(animals?|birds?|bugs?|insects?|cats?|dogs?|creatures?|bees?|dinosaurs?)\b/, food: /\b(food|eat\w*|cook\w*|bak(e|ing)|cakes?|snacks?)\b/, stories: /\b(stor(y|ies)|books?|read\w*|pirates?|dragons?|magic)\b/,
  places: /\b(maps?|travel\w*|countr(y|ies)|mountains?|castles?|city|cities|explor\w*)\b/, digging: /\b(dig\w*|treasure|rocks?|fossils?|gold|crystals?)\b/, music: /\b(music|songs?|sing\w*|danc\w*|drums?|piano|guitars?)\b/,
  weather: /\b(weather|rain\w*|snow\w*|clouds?|wind|storms?|fog)\b/, people: /\b(friends?|people|party|parties|family|visit\w*)\b/, making: /\b(build\w*|mak(e|ing)|invent\w*|machines?|paint\w*|draw\w*|robots?|wheels?)\b/,
};
const KIND = /\b(love|like|proud|great|good|best|well done|happy|brave|clever|beautiful|wonderful|thank|thanks|miss you|cute|sweet)\b/;
const UNKIND = /\b(hate|bad|stupid|ugly|awful|boring|worst|horrible|silly|sad|sorry)\b/;

/** The neighbour somebody means, if any. Whole words only: there is an Otto in “bottom” and a Wren in “wrench”. */
const named = (q: string): VillagerId | null => VILLAGERS.find((v) => new RegExp(`\\b${v.id}\\b`).test(q))?.id ?? null;

/** What he makes of it by himself: a few words he knows, and whatever comes after “about”. */
export function makeOfIt(said: string): Word {
  const q = said.toLowerCase();
  const friend = named(q);
  const food = FOODS.find((f) => FOOD[f].test(q)) ?? null;
  const place = PLACES.find((p) => PLACE[p.id].test(q))?.id ?? null;
  let theme = THEMES.find((t) => THEME[t].test(q)) ?? null;
  let name: string | null = null;
  for (const t of THEMES) for (const n of SUBJECTS[t]) if (!name && ` ${q.replace(/[^a-z ]/g, ' ')} `.includes(` ${n} `)) { name = n; theme = t; }
  if (!name) {
    const after = /\b(?:about|look(?:ing)? up|look(?:ing)? into|interested in)\s+(?:the |a |an |some |how |your |my )?([\p{L}' -]+)/u.exec(q)?.[1]?.split(/\b(?:and|because|so|when|if|that|is|are|was|were|for|today|please|but|with)\b/)[0]?.trim();
    const words = after ? after.split(/\s+/) : [];
    if (words.length > 0 && words.length <= 3 && !/\b(it|you|me|him|her|them|this|us|what|i)\b/.test(after!)) name = tidyName(after);
    if (name && (named(name) || FOODS.some((f) => FOOD[f].test(name!)) || PLACES.some((p) => PLACE[p.id].test(name!)))) name = null;
  }
  // Being sorry about something can come with a thank you.
  const thanks = /\b(thanks?|thank you|appreciate)\b/.test(q) && !/\b(no thanks?|hate)\b/.test(q);
  const feeling = thanks ? 0.7 : UNKIND.test(q) || /\b(don['’]?t|not) (love|like|good|happy)\b/.test(q) ? -0.4 : KIND.test(q) ? 0.7 : 0.15;
  const who = VILLAGERS.find((v) => v.id === friend)?.name;
  const thought = /\b(your|the|a) (note|letter)\b/.test(q) && !name ? 'Somebody READ it. My note. They really read it.' : name ? `A voice said “${name}”. Now it’s all I can think about.`
    : who ? `Somebody said something about ${who}. I should go and see.`
      : food ? 'A voice mentioned FOOD. I heard it quite clearly.'
        : place ? 'Somebody reminded me of a place. My feet are thinking about it.'
          : feeling < 0 ? 'Somebody said something, and it stung a bit.' : feeling > 0.5 ? 'Somebody said something nice to me. I’m keeping it.' : 'Somebody told me something. I’m turning it over.';
  return { said, thought, feeling, topic: name ? { name, theme: theme ?? 'stories', questions: [] } : null, friend, place, food, belief: wonder(said) };
}

/** He hears it. */
export function hear(s: SimState, r: Rng, w: Word, mark: Mark): void {
  const g = s.growth;
  const theme = w.topic?.theme ?? null;
  keepVoice(s, { said: w.said, feeling: w.feeling, at: s.hours });
  g.told = { said: w.said, thought: w.thought, feeling: w.feeling, friend: w.friend, place: w.place, food: w.food, theme, at: s.hours, until: s.hours + LINGERS };
  s.spirits = clamp(s.spirits + w.feeling * 0.35, -1, 1);
  s.needs.social = clamp(s.needs.social + 0.08, 0, 1);
  s.thought = { text: w.thought, n: s.thought.n + 1 };
  hearFriend(s, w.said);
  const who = knows(s) && g.friend.name ? called(s) : 'a voice';
  const note = `${s.body.pose === 'sleep' ? 'In his sleep, he' : 'He'} heard ${who} say: “${w.said}”`;
  if (who === 'a voice') mark('heard', w.said, note, w.feeling * 0.4);
  else mark('word', `${who} talked to me today, and said “${w.said}”`, note, w.feeling * 0.4);
  if (w.belief) believe(s, w.belief, WEIGHT.told, mark);
  if (!w.topic) return;
  const { name, questions } = w.topic;
  const known = g.interests.find((i) => i.name === name);
  if (known) {
    known.heat = clamp(known.heat + 0.35, 0, 1);
    known.questions = [...new Set([...questions, ...known.questions])].slice(0, 4);
    return;
  }
  // There is only so much room in his head, so the thing he cares about least makes way.
  if (g.interests.length >= CONFIG.growth.maxInterests) {
    const least = g.interests.reduce((a, b) => (b.heat < a.heat ? b : a));
    g.interests.splice(g.interests.indexOf(least), 1);
    mark('bored', least.name, `He has moved on from ${least.name}.`, 0.05);
  }
  g.past = g.past.filter((p) => p !== name);
  take(s, r, w.topic.theme, { name, questions }, mark);
  g.interests.at(-1)!.heat = 0.8;
}

export const onHisMind = (s: SimState): Told | null => (s.growth.told && s.hours < s.growth.told.until ? s.growth.told : null);
/** Does this have anything to do with what he was told? */
export function touches(s: SimState, t: Told, id: string, thing: number | null, who: VillagerId | null, at: PlaceId | null, food: FoodId | undefined): boolean {
  return (!!t.friend && t.friend === who) || (!!t.place && t.place === at) || (!!t.food && t.food === food) || (!!t.theme && t.theme === themeOf(s, id, thing));
}
