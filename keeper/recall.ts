import { FOODS_LIKED, PLACES_LIKED } from './likes';
import { lastNight } from '../src/sim/murk';
import { VILLAGERS, townsfolk } from '../src/sim/villagers';
import type { Memory, SimState } from '../src/sim/state';
import type { Could } from '../src/sim/will';

/**
 * What comes back to him while he makes up his mind. All of it is his already: his memories, what he has kept, what he
 * has read. This only picks the few that have to do with the moment, because a small mind is muddled by too much.
 */
const COMMON = new Set(['about', 'after', 'again', 'because', 'before', 'biscuit', 'could', 'everyone', 'first', 'friend', 'going', 'having', 'invented', 'little', 'mossbell', 'really', 'something', 'somebody', 'their', 'there', 'thing', 'things', 'think', 'today', 'wonder', 'worked', 'would', 'wrote', 'program', 'called', 'managed', 'playing', 'looking', 'trying']);
const big = (t: string): string[] => [...new Set(t.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 3 && !COMMON.has(w)).map((w) => w.replace(/ies$/, 'y').replace(/s$/, '')))];
/** How many of the words that matter turn up in both. */
const shared = (words: ReadonlySet<string>, t: string): number => big(t).filter((w) => words.has(w)).length;
const dayOf = (s: SimState, hours: number): string => { const d = Math.floor(s.hours / 24) - Math.floor(hours / 24); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };

/** Strong memories that have to do with what is on his mind, but not the ones he is told anyway. */
export function recalls(s: SimState, about: string, most = 3): string[] {
  const words = new Set(big(about));
  const recent = new Set(s.memories.slice(-5));
  const old = s.memories.filter((m) => !recent.has(m) && Math.abs(m.value) >= 0.3).map((m) => ({ text: `${dayOf(s, m.hours)}: ${m.text}`, bare: m.text, score: shared(words, m.text) * (0.5 + Math.abs(m.value)), at: m.hours }));
  const best = old.filter((m) => m.score > 0).sort((a, b) => b.score - a.score || b.at - a.at);
  return best.filter((m, i) => best.findIndex((x) => x.bare === m.bare) === i).slice(0, most).map((m) => m.text);
}
/** His own words about a friend who has died, when that friend is on his mind. */
export function missing(s: SimState, about: string): string | undefined {
  const who = s.lost?.who;
  const v = VILLAGERS.find((x) => x.id === who);
  if (!v || !about.toLowerCase().includes(v.name.toLowerCase())) return undefined;
  return s.growth.keeps.stories.find((k) => k.who === who)?.text ?? `${v.name} died, and I miss them.`;
}
/** How it went the last time he did this very thing. */
export function lastTime(s: SimState, o: Pick<Could, 'act' | 'who' | 'thing' | 'label'>): string {
  const name = o.who ? VILLAGERS.find((v) => v.id === o.who)!.name : null;
  const words = new Set(big(o.label));
  const same = (m: Memory): boolean => m.act === o.act && (name ? m.text.includes(name) : o.thing === null || shared(words, m.text) > 0);
  const m = [...s.memories].reverse().find(same);
  return m && Math.abs(m.value) >= 0.1 ? `${dayOf(s, m.hours)} it went ${m.value > 0 ? 'well' : 'badly'}: ${m.text}` : '';
}
/** The same subject, even if only part of its name is used: a worry about pastry is a worry about pastry wheels. */
export const touches = (text: string, subject: string): boolean => shared(new Set(big(text)), subject) > 0 || text.toLowerCase().includes(subject.toLowerCase());
/** One thing he has read about whatever he is wondering about. Nothing if it isn't one of his subjects, or he has had enough of it. */
export function learned(s: SimState, about: string, turn: number): string | undefined {
  const i = s.growth.interests.find((x) => x.facts.length && touches(about, x.name) && !enough(s).includes(x.name));
  return i && i.facts[turn % i.facts.length]!.text;
}
/** What he has gone on about lately: at least two of the last five things he turned over. */
export const enough = (s: SimState): string[] => s.growth.interests.map((i) => i.name).filter((n) => s.growth.will.mused.slice(-5).filter((m) => touches(m, n)).length >= 2);
/** Friends he hasn't had a word with for a day or more. */
export function notSeen(s: SimState): string[] {
  return townsfolk(s).filter((v) => v.id !== s.lost?.who && s.hours - (s.lastGreeted[v.id] ?? -Infinity) > 24 && s.lastGreeted[v.id] !== undefined).map((v) => `${v.name}, last seen ${dayOf(s, s.lastGreeted[v.id]!)}`);
}
/** The two places and foods he likes best, and the one of each he likes least. */
export function tastes(s: SimState): string {
  const rank = (of: Record<string, number | undefined>, names: Record<string, string>): string => {
    const all = Object.keys(names).filter((k) => of[k] !== undefined).sort((a, b) => of[b]! - of[a]!);
    return all.length < 4 ? '' : `loves ${names[all[0]!]} and ${names[all[1]!]}, not so keen on ${names[all.at(-1)!]}`;
  };
  return [rank(s.placeLove, PLACES_LIKED), rank(s.foodLove, FOODS_LIKED)].filter(Boolean).join('; ');
}
/** The end of yesterday's page, so that one day leads into the next. */
export function yesterday(s: SimState): string | undefined {
  const p = s.diary.at(-1);
  if (!p || p.day < Math.floor(s.hours / 24)) return undefined;
  const lines = p.told ?? p.text;
  return lines.slice(0, 2).join(' ').slice(0, 220) || undefined;
}
export const dreamed = (s: SimState): string | undefined => lastNight(s)?.said;
