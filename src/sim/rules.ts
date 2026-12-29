import { NEEDS, type Doing, type SimState } from './state';
import type { Mark } from './growth';
import type { Rng } from './rng';
import { exp } from './exact';
import { VILLAGERS, villager } from './villagers';

/**
 * His own code: a few rules about how to live, written in a very small language that only he writes. Each says that
 * when something is so, he should lean toward or away from something. He reads them every time he chooses, keeps count
 * of how things turn out, rewrites the ones that don't help and tries new ones from what he has noticed. A rule can
 * only tip the scales. It can't run anything, and nothing here can be anything but these words.
 */
export const WHENS = ['lonely', 'hungry', 'tired', 'dull', 'raining', 'fog', 'morning', 'evening', 'low', 'happy', 'planning', 'carrying'] as const;
export type When = (typeof WHENS)[number];
const SAY_WHEN: Record<When, string> = {
  lonely: 'I’m lonely', hungry: 'I’m peckish', tired: 'I’m tired', dull: 'I’m bored', raining: 'it’s raining', fog: 'it’s foggy', morning: 'it’s morning', evening: 'it’s evening', low: 'I’m feeling low', happy: 'I’m feeling good', planning: 'I’ve got a plan', carrying: 'my paws are full',
};
/** Things he can lean toward or away from, and which activities each covers. */
const GROUPS = {
  snacking: ['bun', 'cheese', 'berries', 'toast', 'carrot', 'cocoa', 'bins', 'fish'], playing: ['own', 'dance', 'puddles', 'fireflies', 'use'], pottering: ['oak', 'sniff', 'explore', 'dig', 'watch', 'shelter', 'stars', 'ghosts', 'rainwatch'],
  making: ['gather', 'build', 'plan', 'mend', 'code'], wondering: ['study', 'read', 'ponder', 'atlas', 'browse', 'wish'], scheming: ['scheme', 'aim'], resting: ['nap', 'wash'],
} as const;
type Group = keyof typeof GROUPS;
export type To = Group | `see:${(typeof VILLAGERS)[number]['id']}`;
export const TOS: readonly To[] = [...(Object.keys(GROUPS) as Group[]), ...VILLAGERS.filter((v) => v.id !== 'tam').map((v) => `see:${v.id}` as const)];
const SAY_TO: Record<Group, string> = { snacking: 'find a snack', playing: 'play', pottering: 'potter about', making: 'make things', wondering: 'look things up', scheming: 'get on with a plan', resting: 'have a lie down' };

export interface Rule {
  id: number; when: When[]; to: To; /** Lean toward it, or away. */ more: boolean; /** How hard: 1 or 2. */ much: 1 | 2;
  /** How he fared obeying it and setting it aside, how many times each, and the difference between them. */
  with: number; without: number; obeyed: number; ignored: number; off: boolean; worth: number; tries: number; born: number; /** How many times it has been rewritten. */ v: number;
}
export interface Code {
  rules: Rule[]; next: number; /** What he has lived through lately: how it was, what he did, how much better he felt. */
  log: { c: number; to: To; g: number }[]; changes: { text: string; hours: number }[]; last: number; rev: number;
}
export const newCode = (hours: number): Code => ({ rules: [], next: 1, log: [], changes: [], last: hours - 20, rev: 0 });
const MOST = 7;
/** How many times each way before he makes up his mind. */
const TRIAL = 10;

const bit = (w: When): number => 1 << WHENS.indexOf(w);
/** Things that are never both so. */
const NEVER: readonly (readonly When[])[] = [['low', 'happy'], ['morning', 'evening'], ['raining', 'fog']];
const clash = (a: When, b: When): boolean => NEVER.some((p) => p.includes(a) && p.includes(b));
/** How things usually go when this is so, either doing that or doing something else. Null if he hasn't seen enough to say. */
function usually(k: Code, when: readonly When[], to: To, doingIt: boolean): number | null {
  const at = k.log.filter((e) => holds({ when: [...when] }, e.c) && (e.to === to) === doingIt);
  return at.length < 3 ? null : at.reduce((a, e) => a + e.g, 0) / at.length;
}
/** Which of the whens are so just now. */
export function now(s: SimState): number {
  const hour = s.hours % 24;
  const n = s.needs;
  const so: Record<When, boolean> = {
    lonely: n.social < 0.35, hungry: n.hunger < 0.4, tired: n.energy < 0.35, dull: n.fun < 0.35, raining: s.weather.kind === 'rain', fog: s.weather.kind === 'fog', morning: hour >= 5 && hour < 11, evening: hour >= 17 && hour < 22,
    low: s.spirits < -0.05 || (!s.me && s.growth.heart.tide < -0.3), happy: s.spirits > 0.3, planning: !!s.growth.doings.aim, carrying: s.growth.doings.bag.length > 0,
  };
  return WHENS.reduce((c, w) => (so[w] ? c | bit(w) : c), 0);
}
const holds = (r: Pick<Rule, 'when'>, c: number): boolean => r.when.every((w) => c & bit(w));
export const groupOf = (id: string, who: string | null): To | null => (id === 'chat' && who ? `see:${who}` as To : ((Object.keys(GROUPS) as Group[]).find((g) => (GROUPS[g] as readonly string[]).includes(id)) ?? null));

/** How much his rules tip the scales for this, and the rule that matters most, to explain it. */
export function lean(s: SimState, id: string, who: string | null): { by: number; rule: Rule | null } {
  const to = groupOf(id, who);
  const rules = to ? s.growth.code.rules.filter((r) => r.to === to) : [];
  if (!rules.length) return { by: 1, rule: null };
  const c = now(s);
  let by = 1;
  let top: Rule | null = null;
  for (const r of rules) if (!r.off && holds(r, c)) { by *= r.more ? 1 + 0.35 * r.much : 1 / (1 + 0.45 * r.much); if (!top || r.much > top.much) top = r; }
  return { by: Math.max(0.3, Math.min(2.4, by)), rule: top };
}

/** How well off he is, all in all. */
export const wellbeing = (s: SimState): number => NEEDS.reduce((a, n) => a + s.needs[n], 0) / NEEDS.length + 0.25 * s.spirits;

const toWords = (to: To): string => (to.startsWith('see:') ? `go and see ${villager(to.slice(4) as never).name}` : SAY_TO[to as Group]);
export function ruleText(r: Pick<Rule, 'when' | 'to' | 'more' | 'much'>): string {
  const when = r.when.map((w) => SAY_WHEN[w]).join(' and ');
  const what = toWords(r.to);
  return `When ${when}, ${r.more ? (r.much === 2 ? `definitely ${what}` : what) : r.much === 2 ? `never mind trying to ${what}` : `don’t be so quick to ${what}`}.`;
}
/** The same rule as it looks written down. */
export const ruleSource = (r: Rule): string => `when ${r.when.join(' + ')} → ${r.to.replace(':', ' ')} ${r.more ? '↑' : '↓'}${r.much === 2 ? (r.more ? '↑' : '↓') : ''}`;

/** A new rule is on trial: each time he chooses, a coin says whether he obeys it. */
export const onTrial = (r: Rule): boolean => r.obeyed < TRIAL || r.ignored < TRIAL;
export function toss(s: SimState, r: Rng): void {
  for (const rule of s.growth.code.rules) rule.off = onTrial(rule) && r.next() < 0.5;
}

/** After anything he finishes: how did he do with each rule obeyed, and with it set aside? Only chance differs between the two. */
export function learned(s: SimState, d: Doing): void {
  const k = s.growth.code;
  if (d.was === undefined || d.so === undefined) return;
  const g = wellbeing(s) - d.was;
  for (const r of k.rules) {
    if (!holds(r, d.so) || !onTrial(r)) continue;
    if (r.off) r.without += (g - r.without) / ++r.ignored;
    else r.with += (g - r.with) / ++r.obeyed;
    r.tries = r.obeyed + r.ignored;
    r.worth = r.obeyed >= 3 && r.ignored >= 3 ? r.with - r.without : 0;
  }
  const to = groupOf(d.id, d.who);
  if (!to) return;
  k.log.push({ c: d.so, to, g });
  if (k.log.length > 240) k.log.shift();
}

const fresh = (): Pick<Rule, 'with' | 'without' | 'obeyed' | 'ignored' | 'off' | 'worth' | 'tries'> => ({ with: 0, without: 0, obeyed: 0, ignored: 0, off: false, worth: 0, tries: 0 });
const said = (s: SimState, mark: Mark, note: string, what: string): void => {
  const k = s.growth.code;
  k.rev++;
  k.changes.push({ text: note, hours: s.hours });
  if (k.changes.length > 12) k.changes.shift();
  mark('rewrote', what, note, 0.3);
};
const same = (a: Pick<Rule, 'when' | 'to'>, b: Pick<Rule, 'when' | 'to'>): boolean => a.to === b.to && a.when.length === b.when.length && a.when.every((w) => b.when.includes(w));
/** Is there any point in looking at his rules? */
export const readyToTinker = (s: SimState): boolean => s.hours - s.growth.code.last > 20 && s.growth.code.log.length >= 25;

/** What his own experience most suggests: a case where something went unusually well, or badly. */
function hunch(s: SimState, r: Rng): Pick<Rule, 'when' | 'to' | 'more' | 'much'> | null {
  const k = s.growth.code;
  const found: { when: When; to: To; edge: number; n: number }[] = [];
  for (const when of WHENS) for (const to of TOS) {
    const at = k.log.filter((e) => e.to === to && e.c & bit(when));
    const other = usually(k, [when], to, false);
    if (at.length < 3 || other === null) continue;
    // Few goes prove little, so they count for less.
    found.push({ when, to, n: at.length, edge: (at.reduce((a, e) => a + e.g, 0) / at.length - other) * (1 - exp(-at.length / 6)) });
  }
  const open = found.filter((f) => Math.abs(f.edge) > 0.03 && !k.rules.some((x) => same(x, { when: [f.when], to: f.to })) && k.rules.filter((x) => x.to === f.to).length < 2).sort((a, b) => Math.abs(b.edge) - Math.abs(a.edge)).slice(0, 4);
  const f = open[Math.floor(r.next() * open.length)];
  if (!f) return null;
  return { when: [f.when], to: f.to, more: f.edge > 0, much: Math.abs(f.edge) > 0.08 ? 2 : 1 };
}

/** He sits down with his rules and changes one thing. */
export function tinker(s: SimState, r: Rng, mark: Mark): void {
  const k = s.growth.code;
  k.last = s.hours;
  const tried = k.rules.filter((x) => !onTrial(x)).sort((a, b) => a.worth - b.worth);
  const bad = tried.find((x) => x.worth < 0);
  if (bad) {
    // Mend it if it is new enough to be worth mending: make it fussier, or gentler. Otherwise cross it out.
    const spare = WHENS.filter((w) => !bad.when.includes(w) && !bad.when.some((x) => clash(x, w)) && (now(s) & bit(w)) === 0);
    if (spare.length && bad.v < 2 && bad.when.length < 2 && r.next() < 0.6) {
      const before = ruleText(bad);
      bad.when.push(spare[Math.floor(r.next() * spare.length)]!);
      Object.assign(bad, { v: bad.v + 1, ...fresh() });
      said(s, mark, `He rewrote one of his rules: “${before}” is now “${ruleText(bad)}”`, `I changed one of my own rules. It wasn’t working. Now it says: “${ruleText(bad)}”`);
    } else {
      k.rules.splice(k.rules.indexOf(bad), 1);
      said(s, mark, `He crossed out a rule that wasn’t helping: “${ruleText(bad)}”`, `I crossed out one of my rules. “${ruleText(bad)}” Turns out it was nonsense. MY nonsense.`);
    }
    return;
  }
  const good = tried.at(-1);
  if (good && good.worth > 0.03 && good.much === 1 && r.next() < 0.5) {
    good.much = 2;
    said(s, mark, `He underlined a rule that works: “${ruleText(good)}”`, `One of my rules is WORKING. I’ve underlined it: “${ruleText(good)}”`);
    return;
  }
  // Something new: from what he has noticed, or now and then from nowhere at all.
  let idea = r.next() < 0.8 ? hunch(s, r) : null;
  idea ??= { when: [WHENS[Math.floor(r.next() * WHENS.length)]!], to: TOS[Math.floor(r.next() * TOS.length)]!, more: true, much: 1 };
  if (k.rules.some((x) => same(x, idea!))) return;
  if (k.rules.length >= MOST) {
    // Room is made by dropping the least useful of those he has finished testing, or else the oldest.
    const weakest = tried[0] ?? [...k.rules].sort((a, b) => a.born - b.born)[0]!;
    k.rules.splice(k.rules.indexOf(weakest), 1);
  }
  const rule: Rule = { id: k.next++, ...idea, ...fresh(), born: s.hours, v: 0 };
  k.rules.push(rule);
  said(s, mark, `He wrote himself a new rule: “${ruleText(rule)}”`, `I wrote a new rule for myself: “${ruleText(rule)}” We’ll see.`);
}
