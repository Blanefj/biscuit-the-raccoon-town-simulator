/**
 * What he keeps for good. His ordinary memories fade after a few weeks. Every few nights he goes through them and
 * puts away one or two that mattered, each tied to the day it happened, along with a line about his life so far.
 */
import { plain } from './crafts';
import type { Mark } from './growth';
import { stageOf } from './loss';
import type { SimState } from './state';
import { villager, VILLAGERS, type VillagerId } from './villagers';

export interface Story { text: string; day: number; who: VillagerId | null; /** From 1 to 3. The threes are never let go. */ weight: number; feeling: number; /** When it last came back to him. */ mused: number }
export interface Keeps { stories: Story[]; /** His life so far, in a sentence or two. */ gist: string; /** When he last went through them, and how far back he has already been. */ last: number; upTo: number }
export const newKeeps = (hours: number): Keeps => ({ stories: [], gist: '', last: hours - 200, upTo: -1 });

const EVERY = 24 * 5 - 6;
const ROOM = 16;
const today = (s: SimState): number => Math.floor(s.hours / 24) + 1;
const dayOf = (hours: number): number => Math.floor(hours / 24) + 1;

/** Things worth going through: what has happened since last time that he felt something about, oldest first. */
export function sift(s: SimState, most = 30): { day: number; text: string; felt: number }[] {
  const seen = new Set<string>();
  return s.memories.filter((m) => m.act !== 'kept' && m.hours > s.growth.keeps.upTo && Math.abs(m.value) >= 0.15)
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value) || b.hours - a.hours).filter((m) => !seen.has(m.text) && !!seen.add(m.text))
    .slice(0, most).sort((a, b) => a.hours - b.hours).map((m) => ({ day: dayOf(m.hours), text: m.text, felt: Math.round(m.value * 100) / 100 }));
}
export const readyToKeep = (s: SimState): boolean => !s.me && s.hours - s.growth.keeps.last > EVERY && sift(s).length >= 6;

const words = (t: string): Set<string> => new Set(t.toLowerCase().match(/\p{L}{4,}/gu) ?? []);
function alike(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)];
  const both = [...x].filter((w) => y.has(w)).length;
  return both / Math.max(1, Math.min(x.size, y.size)) > 0.7;
}
export function checkStory(raw: unknown, s: SimState): Story | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const text = plain(r.text, 140);
  const day = Number(r.day);
  if (!text || text.length < 12 || text.endsWith('…') || !Number.isInteger(day) || day < 1 || day > today(s)) return null;
  const num = (v: unknown, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);
  return { text, day, who: VILLAGERS.find((v) => v.id === r.who)?.id ?? null, weight: Math.round(num(r.weight, 1, 3)), feeling: num(r.feeling, -1, 1), mused: 0 };
}

function put(s: SimState, story: Story): boolean {
  const k = s.growth.keeps;
  if (k.stories.some((x) => alike(x.text, story.text))) return false;
  k.stories.push(story);
  while (k.stories.length > ROOM) {
    // The lightest goes first, from wherever his memories are most crowded, so that they still reach back to his early
    // days. Someone he has lost is never let go.
    const room = (x: Story): number => Math.min(...k.stories.filter((y) => y !== x).map((y) => Math.abs(y.day - x.day)));
    const lost = k.stories.find((x) => x.who && x.who === s.lost?.who);
    const out = k.stories.filter((x) => x !== lost && x !== story).reduce((a, b) => (b.weight < a.weight || (b.weight === a.weight && room(b) < room(a)) ? b : a));
    k.stories.splice(k.stories.indexOf(out), 1);
  }
  return true;
}
/** How he left something that was on his mind for a long time. */
export function settleIn(s: SimState, text: string, since: number, who: VillagerId | null, feeling: number): void {
  if (text.length >= 12 && text.length <= 140) put(s, { text, day: dayOf(since), who, weight: 2, feeling, mused: s.hours });
}
/** Whatever else goes, he keeps this. */
function mourn(s: SimState): void {
  const l = s.lost;
  if (!l || stageOf(l, 'biscuit') < 4 || s.growth.keeps.stories.some((x) => x.who === l.who && x.weight === 3)) return;
  const name = villager(l.who).name;
  put(s, { text: `${name} was my friend, and he died${l.grave ? '. He’s by the river, under the good stone' : ''}. I go and tell him the news.`, day: dayOf(l.since), who: l.who, weight: 3, feeling: -0.8, mused: 0 });
}
const byHim = (t: string): string => t.replace(/\b[Hh]e has\b/g, 'I have').replace(/\b[Hh]e is\b/g, 'I am').replace(/\b[Hh]e’s\b/g, 'I’m').replace(/\b[Hh]e\b/g, 'I').replace(/\bhimself\b/g, 'myself').replace(/\bHis\b/g, 'My').replace(/\bhis\b/g, 'my').replace(/\bhim\b/g, 'me');

function done(s: SimState, fresh: readonly Story[], mark: Mark): void {
  s.growth.keeps.last = s.hours;
  const top = [...fresh].sort((a, b) => b.weight - a.weight)[0];
  if (top) mark('kept', top.text, `He decided never to forget this: “${top.text}”`, 0.2);
}
/** With help. Null means nothing in it was usable, and he does it by himself. */
export function keep(s: SimState, raw: unknown, gist: unknown, mark: Mark): boolean {
  const fresh = (Array.isArray(raw) ? raw : []).slice(0, 3).map((x) => checkStory(x, s)).filter((x) => x !== null);
  if (!fresh.length) return false;
  const kept = fresh.filter((x) => put(s, x));
  mourn(s);
  const line = plain(gist, 240);
  if (line && line.length > 20 && !line.endsWith('…')) s.growth.keeps.gist = line;
  done(s, kept, mark);
  s.growth.keeps.upTo = s.hours;
  return true;
}
/** By himself: the one thing he felt most about, just as it happened. The rest waits, in case there is help next time. */
export function keepAlone(s: SimState, mark: Mark): void {
  const kept: Story[] = [];
  for (const m of sift(s).sort((a, b) => Math.abs(b.felt) - Math.abs(a.felt))) {
    const story: Story = { text: byHim(m.text), day: m.day, who: VILLAGERS.find((v) => m.text.includes(v.name))?.id ?? null, weight: Math.abs(m.felt) >= 0.6 ? 2 : 1, feeling: m.felt, mused: 0 };
    // Everyday work, however pleasing, is not what a life is made of.
    const usual = /on version \d/.test(m.text) || (/invented something/.test(m.text) && s.growth.keeps.stories.filter((x) => /invented something/.test(x.text)).length >= 2);
    if (usual || story.who === s.lost?.who || story.text.length > 140 || !put(s, story)) continue;
    kept.push(story);
    break;
  }
  mourn(s);
  done(s, kept, mark);
}

/** The one he has gone longest without thinking about. */
export function recall(s: SimState, who?: VillagerId): string | null {
  const from = s.growth.keeps.stories.filter((x) => !who || x.who === who);
  const x = from.reduce<Story | null>((a, b) => (!a || b.mused < a.mused ? b : a), null);
  if (!x) return null;
  x.mused = s.hours;
  return x.text;
}
/** Good times with somebody make him a little likelier to look for more of them. */
export const fondness = (s: SimState, who: VillagerId): number => Math.max(0.9, Math.min(1.2, 1 + 0.05 * s.growth.keeps.stories.filter((x) => x.who === who).reduce((n, x) => n + x.feeling * x.weight, 0)));
/** For whoever is helping him think. */
export const remembers = (s: SimState): { life: string; stories: string[] } => ({ life: s.growth.keeps.gist, stories: s.growth.keeps.stories.map((x) => `Day ${x.day}: ${x.text}`) });
