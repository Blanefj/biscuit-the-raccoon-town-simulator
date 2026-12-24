import { plain } from './crafts';
import { explain, optionLabel, type Option } from './mind';
import type { SimState } from './state';
import type { VillagerId } from './villagers';

/**
 * Where his choices are made. Ordinary code works out what he could do next and how much each thing pulls at him. While
 * he stands and thinks it over, his mind (a language model, asked by the keeper) may say which he really wants. It can
 * only pick from the list, so it can't do anything that he couldn't have done anyway. With no answer, he follows the
 * strongest pull, as before.
 */
export interface Could { key: string; act: string; who: VillagerId | null; thing: number | null; label: string; why: string; reason: string; /** How strongly it pulls at him, next to whatever pulls hardest. */ pull: number }
export interface Choice { id: number; could: Could[]; /** What he will do if his mind has nothing to say. */ usual: number; /** The question that came up with it, which goes if he does something else. */ want: number | null; made: boolean }
export interface Will { next: number; choice: Choice | null; /** What he is turning over, in his own words. It carries on from one choice to the next. */ musing: string; at: number; /** What he has turned over lately, so that he moves on. */ mused: string[]; /** How many choices his mind has made, and how many went against the strongest pull. */ made: number; swayed: number; /** What he did lately. */ did: string[] }
export const newWill = (): Will => ({ next: 1, choice: null, musing: '', at: 0, mused: [], made: 0, swayed: 0, did: [] });

const MOST = 6;
/** The things that are at all likely. Someone starving or dropping with tiredness has less of a choice. */
export function open(s: SimState, options: readonly Option[], pick: Option): Option[] {
  const top = options[0]!;
  const pressed = Math.min(s.needs.hunger, s.needs.energy) < 0.22 || top.act.id === 'sleep';
  const some = options.filter((o) => o.score >= top.score * (pressed ? 0.7 : 0.25)).slice(0, MOST);
  return some.includes(pick) ? some : [...some.slice(0, MOST - 1), pick];
}
export function pose(s: SimState, options: readonly Option[], pick: Option, before: number | null): void {
  const w = s.growth.will;
  const could = open(s, options, pick);
  const want = s.growth.want && s.growth.want.id !== before ? s.growth.want.id : null;
  w.choice = { id: w.next++, usual: could.indexOf(pick), want, made: false, could: could.map((o) => ({ key: [o.act.id, o.who ?? '', o.thing ?? ''].join(':'), act: o.act.id, who: o.who, thing: o.thing ?? null, label: optionLabel(o), why: o.why[0] ?? '', reason: explain(s, o), pull: Math.round((o.score / options[0]!.score) * 100) / 100 })) };
  w.did = [...w.did, optionLabel(pick)].slice(-6);
}
/** His mind has spoken. Null if it can't be so, and otherwise what he will do, with whether that is a change. */
export function settleOn(s: SimState, id: unknown, key: unknown, thought: unknown, musing: unknown): { could: Could; changed: boolean; thought: string | null } | null {
  const w = s.growth.will;
  const c = w.choice;
  if (!c || c.made || c.id !== id || s.doing?.stage !== 'decide') return null;
  // By name and not by number, in case the days have turned out differently since.
  const n = c.could.findIndex((x) => x.key === key);
  const could = c.could[n];
  if (!could) return null;
  c.made = true;
  w.made++;
  const changed = n !== c.usual;
  if (changed) { w.swayed++; w.did[w.did.length - 1] = could.label; }
  const m = plain(musing, 140);
  if (m && !freshMusing(s) && !w.mused.some((x) => alike(x, m))) { w.musing = m; w.at = s.hours; w.mused = [...w.mused, m].slice(-8); }
  return { could, changed, thought: plain(thought, 100) };
}
const big = (t: string): string[] => t.toLowerCase().split(/[^\p{L}]+/u).filter((x) => x.length > 4);
/** Going round in circles: most of the words that matter are the same. */
export function alike(a: string, b: string): boolean {
  const [x, y] = [big(a), big(b)];
  return a === b || (y.length > 0 && y.filter((v) => x.includes(v)).length >= y.length * 0.5);
}
/** He turns something over for a few hours, and then it slips his mind and leaves room for something else. */
export const freshMusing = (s: SimState): boolean => !!s.growth.will.musing && s.hours - s.growth.will.at < 6;
export const musingNow = (s: SimState): string => (freshMusing(s) ? s.growth.will.musing : '');
