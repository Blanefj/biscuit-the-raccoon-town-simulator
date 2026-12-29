import type { Activity, Step } from './activities';
import { plain } from './crafts';
import { THEMES, type Growth, type Skill, type Theme } from './growth';
import type { Pose } from './poses';
import type { Rng } from './rng';
import { SPOTS, type SpotId } from './spots';
import type { Need, SimState } from './state';
import { villager, VILLAGERS, townsfolk, type VillagerId } from './villagers';

/**
 * Things to do that nobody thought of when Mossbell was made. One is only ever a list of places to go and ways to
 * move, with a few words. What it does for him is worked out here from the steps, never taken on anyone's word, and
 * whether he does it a second time is up to him.
 */
export const MOVES = ['sit', 'peer', 'dig', 'dance', 'toss', 'stargaze', 'sniff', 'cheer', 'wave', 'read', 'fish', 'chat'] as const satisfies readonly Pose[];
export type Move = (typeof MOVES)[number];
export const WHERES = [
  'homeWindow', 'porch', 'armchair', 'cafeTable', 'cafeStool', 'laneBench', 'parkBench', 'oakShade', 'oakRoots', 'stallCheese', 'stallFruit', 'plaza', 'well',
  'flowers', 'cabbages', 'dockEnd', 'dockSide', 'bridge', 'riverbank', 'hilltop', 'telescope', 'meadow', 'woods', 'near', 'here', 'who', 'thing',
] as const satisfies readonly Step['at'][];
export type Where = (typeof WHERES)[number];
export const WHENS = { any: [6.5, 22.5], day: [7, 18], evening: [17, 22.5], night: [20.5, 2] } as const;
export type When = keyof typeof WHENS;
export const SKIES = ['any', 'sun', 'rain', 'fog'] as const;
export type Sky = (typeof SKIES)[number];

export interface Turn { at: Where; pose: Move; secs: number; run: boolean; think: string }
export interface Notion {
  name: string;
  /** Reads after "Biscuit is". */
  doing: string;
  idea: string;
  turns: Turn[];
  when: When;
  sky: Sky;
  theme: Theme;
  friend: VillagerId | null;
  /** The thing he made that it is played on or around. */
  using: number | null;
  well: string;
  badly: string;
}
export interface Pastime extends Notion { id: number; made: number; times: number }

const WATER: readonly Where[] = ['dockEnd', 'dockSide', 'riverbank', 'bridge'];
const INDOORS: readonly Where[] = ['homeWindow', 'armchair', 'cafeTable'];
const SHOP: Partial<Record<Where, 'library' | 'cafe' | 'market'>> = { armchair: 'library', cafeTable: 'cafe', stallCheese: 'market', stallFruit: 'market' };
const NEEDS_FRIEND = (t: Turn): boolean => t.at === 'who' || t.pose === 'chat';
const shops = (turns: readonly Turn[]): ('library' | 'cafe' | 'market')[] => [...new Set(turns.flatMap((t) => SHOP[t.at] ?? []))];
const same = (a: readonly Turn[], b: readonly Turn[]): boolean => a.map((t) => t.at + t.pose).join() === b.map((t) => t.at + t.pose).join();
const own = <T extends string>(list: readonly T[], v: unknown): T | null => (list.includes(v as T) ? (v as T) : null);
const last = (v: string): string => (/[.!?…]$/.test(v) ? v : `${v}.`);

/** Turn anything at all into something he could really do, or null. The only way in for outside ideas. */
export function checkNotion(raw: unknown, s: SimState): Notion | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const name = plain(r.name, 30)?.replace(/["“”.…]/g, '').trim();
  const doing = plain(r.doing, 64)?.replace(/[.!…]+$/, '');
  const idea = plain(r.idea, 80);
  // It has to follow "Biscuit is".
  if (!name || name.length < 3 || !doing || !/^[a-z]+ing\b/.test(doing) || !idea || !Array.isArray(r.turns)) return null;
  const friend = own(VILLAGERS.map((v) => v.id), r.friend);
  const using = typeof r.using === 'string' && r.using ? s.growth.creations.find((c) => c.design.name === r.using)?.id ?? null : null;
  const turns: Turn[] = [];
  for (const item of r.turns.slice(0, 5) as unknown[]) {
    if (typeof item !== 'object' || item === null) return null;
    const t = item as Record<string, unknown>;
    const at = own(WHERES, t.at);
    const pose = own(MOVES, t.pose);
    const think = plain(t.think, 80);
    const secs = Number(t.secs);
    if (!at || !pose || !think || !Number.isFinite(secs)) return null;
    const turn: Turn = { at, pose, think, secs: Math.round(Math.max(5, Math.min(35, secs))), run: at === 'near' && t.run === true };
    // Nobody can fish in a cabbage patch, talk to a friend who isn't there, or sit on something that was never built.
    if ((pose === 'fish' && !WATER.includes(at)) || (NEEDS_FRIEND(turn) && !(friend && at === 'who')) || (at === 'thing' && using === null)) return null;
    turns.push(turn);
  }
  if (turns.length < 2 || new Set(turns.map((t) => t.at + t.pose)).size < 2 || shops(turns).length > 1) return null;
  if (s.growth.pastimes.some((p) => p.name.toLowerCase() === name.toLowerCase() || same(p.turns, turns))) return null;
  const joined = turns.some((t) => t.at === 'who') ? friend : null;
  const told = (v: unknown, or: string): string => { const t = plain(v, 120); return t && /^He\b/.test(t) && !t.endsWith('…') ? last(t) : or; };
  return {
    name, doing, idea, turns, friend: joined, using: turns.some((t) => t.at === 'thing') ? using : null,
    when: own(Object.keys(WHENS) as When[], r.when) ?? 'any', sky: own(SKIES, r.sky) ?? 'any', theme: own(THEMES, r.theme) ?? 'making',
    well: told(r.well, `He had a very good go at ${name}.`), badly: told(r.badly, `He got ${name} all wrong, and he invented it.`),
  };
}

// ---- What it is worth, from what he actually does ----------------------------------------------
/** For about twenty seconds of it. */
const GIVES: Record<Move, Partial<Record<Need, number>>> = {
  sit: { comfort: 0.16, energy: 0.02 }, peer: { curiosity: 0.2 }, dig: { fun: 0.14, curiosity: 0.1 }, dance: { fun: 0.28, energy: -0.03 }, toss: { fun: 0.24 }, stargaze: { curiosity: 0.13, comfort: 0.12 },
  sniff: { curiosity: 0.15, comfort: 0.04 }, cheer: { fun: 0.24 }, wave: { social: 0.08, fun: 0.08 }, read: { curiosity: 0.2, comfort: 0.04 }, fish: { fun: 0.18, comfort: 0.06 }, chat: { social: 0.3, fun: 0.04 },
};
const PRACTISE: Partial<Record<Move, Skill>> = { dance: 'dancing', cheer: 'dancing', toss: 'throwing', dig: 'digging', read: 'reading', fish: 'fishing', chat: 'talking' };
const LIVELY: readonly Move[] = ['dance', 'toss', 'cheer'];

export function gains(n: Notion): Partial<Record<Need, number>> {
  const sum: Partial<Record<Need, number>> = {};
  // Doing several different things is more of a game than doing one thing for longer.
  const variety = 0.7 + 0.1 * Math.min(5, new Set(n.turns.flatMap((t) => [t.at, t.pose])).size);
  for (const t of n.turns) for (const [k, v] of Object.entries(GIVES[t.pose]) as [Need, number][]) sum[k] = (sum[k] ?? 0) + (v * t.secs * variety) / 20;
  if (n.friend) sum.social = (sum.social ?? 0) + 0.12;
  for (const k of Object.keys(sum) as Need[]) sum[k] = Math.max(-0.1, Math.min(0.5, sum[k]!));
  return sum;
}
const main = (n: Notion): Move => [...n.turns].sort((a, b) => b.secs - a.secs)[0]!.pose;
export const skillFor = (n: Notion): Skill => PRACTISE[main(n)] ?? 'noticing';

export const pastime = (g: Growth, id: number | null | undefined): Pastime | null => g.pastimes.find((p) => p.id === id) ?? null;
/** The same shape as everything he was born knowing how to do, so he weighs it up in just the same way. */
export function asActivity(base: Activity, n: Notion): Activity {
  const shop = shops(n.turns)[0];
  const indoors = n.turns.every((t) => INDOORS.includes(t.at) || t.at === 'here');
  return {
    id: base.id, label: n.doing, idea: [n.idea], rest: 24, gain: gains(n), hours: WHENS[n.when],
    steps: n.turns.map((t) => ({ at: t.at, pose: t.pose, secs: [t.secs * 0.85, t.secs * 1.15] as const, think: [t.think], ...(t.run ? { run: true as const } : {}) })),
    outcomes: [{ ...base.outcomes[0]!, note: n.well }, { ...base.outcomes[1]!, note: n.badly }],
    traits: { curious: 0.5, ...(n.friend ? { social: 0.7 } : {}) },
    ...(shop ? { shop } : {}), ...(LIVELY.includes(main(n)) ? { lively: true as const } : {}),
    ...(indoors ? { rainproof: true as const } : n.sky === 'any' ? { weather: ['sun', 'cloud', 'fog', 'snow'] as const } : { weather: [n.sky] as const }),
    // A game for the rain is no good if the rain stops it.
    ...(n.sky === 'rain' ? { rainproof: true as const } : {}),
  };
}
/** Is everything it needs still there? */
export const possible = (s: SimState, p: Pastime): boolean =>
  (p.using === null || s.growth.creations.some((c) => c.id === p.using && c.wear < 0.9))
  && (!p.friend || s.neighbours.some((n) => n.id === p.friend && !n.home && !n.walking && !n.down));

// ---- His own ideas, without any help -------------------------------------------------------------
const one = <T,>(r: Rng, list: readonly T[]): T => list[Math.floor(r.next() * list.length)]!;
const GROUND: readonly (readonly [Where, string])[] = [
  ['bridge', 'Bridge'], ['dockSide', 'Dock'], ['oakShade', 'Oak'], ['plaza', 'Plaza'], ['hilltop', 'Hill'], ['well', 'Well'], ['meadow', 'Meadow'], ['flowers', 'Flower'], ['riverbank', 'River'], ['laneBench', 'Lane'], ['cabbages', 'Cabbage'], ['woods', 'Woods'],
];
const PLAY: Record<Exclude<Move, 'chat' | 'fish'>, readonly [string, string, string]> = {
  dance: ['Shuffle', 'Left paw. Other left paw.', 'Now with more tail.'], toss: ['Toss', 'If it lands flat, I win.', 'Best of nine. Best of eleven.'], dig: ['Dig-and-Guess', 'I guess: worm.', 'It was not what I guessed.'],
  peer: ['Spotting', 'One point for anything stripy.', 'I spotted myself. Two points.'], sniff: ['Sniff-Off', 'Eyes shut. No peeping.', 'That one is… Tuesday again.'], stargaze: ['Cloud-Naming', 'That one is called Gerald.', 'Gerald has become two Geralds.'],
  sit: ['Sitting Contest', 'I am winning.', 'Still winning. My foot is asleep.'], cheer: ['Bounce', 'Higher than last time!', 'That one had style.'], wave: ['Parade', 'Thank you, thank you all for coming.', 'It is a small parade.'], read: ['Read-Aloud', 'Ahem. Chapter one.', 'I did the voices.'],
};
/** Put together from places and habits he already has. Where he likes to be and what he's good at both show. */
export function dream(s: SimState, r: Rng): Notion | null {
  const moves = Object.keys(PLAY) as (keyof typeof PLAY)[];
  const keen = [...s.growth.interests].sort((a, b) => b.heat - a.heat)[0];
  for (let i = 0; i < 12; i++) {
    const ground = [...GROUND].map((g) => ({ g, v: r.next() + (s.placeLove[(SPOTS[g[0] as SpotId] as { place?: null | keyof typeof s.placeLove } | undefined)?.place ?? 'house'] ?? 0) * 0.5 })).sort((a, b) => b.v - a.v);
    const [first, second] = [ground[0]!.g, ground[1]!.g];
    const a = one(r, moves);
    const b = one(r, moves.filter((m) => m !== a));
    const thing = r.next() < 0.4 ? one(r, s.growth.creations) : undefined;
    const pal = r.next() < 0.35 ? townsfolk(s).sort((p, q) => s.friends[q.id] - s.friends[p.id])[0]! : null;
    const name = `${thing ? thing.design.name.replace(/^The /, '').split(' ')[0]! : first[1]} ${PLAY[a][0]}`;
    const found = checkNotion({
      name, doing: `playing ${name}`, idea: one(r, [`I have invented a game. It is called ${name}.`, `Rule one of ${name}: there are no other rules yet.`]),
      turns: [
        { at: thing ? 'thing' : first[0], pose: a, secs: r.range(14, 26), think: PLAY[a][1] }, { at: r.next() < 0.5 ? 'near' : second[0], pose: b, secs: r.range(8, 16), think: PLAY[b][1], run: r.next() < 0.5 },
        ...(pal ? [{ at: 'who', pose: 'chat', secs: r.range(10, 16), think: `And THAT, ${villager(pal.id).name}, is how you play.` }] : [{ at: 'here', pose: a, secs: r.range(8, 14), think: PLAY[a][2] }]),
      ],
      friend: pal?.id ?? null, using: thing?.design.name ?? '', when: a === 'stargaze' ? 'day' : 'any', sky: 'any', theme: keen?.theme ?? 'making',
      well: one(r, [`He won at ${name}, against himself.`, `He played ${name} and set a new record.`]), badly: one(r, [`He lost at ${name}, although he makes the rules.`, `He forgot the rules of ${name} halfway through.`]),
    }, s);
    if (found) return found;
  }
  return null;
}
