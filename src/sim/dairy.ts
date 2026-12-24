/**
 * Cheesemaking. The town knows what really happens to milk; he doesn't. He gets a jug, does something to it, leaves
 * it, and tries what comes out. From then on he changes one thing at a time and notices what it does.
 */
import type { Rng } from './rng';
import type { Mark } from './growth';
import { cameOf, satisfied } from './nights';
import type { SimState } from './state';
import { villager, type VillagerId } from './villagers';

export const CHOICES = {
  warmth: ['cold', 'warm', 'hot'], add: ['nothing', 'berries', 'nettles', 'a button'], press: ['loose', 'pressed'],
  salt: ['unsalted', 'salted'], wait: ['a little while', 'overnight', 'for days'], where: ['shade', 'sun'],
} as const;
type Key = keyof typeof CHOICES;
export type Recipe = { [K in Key]: (typeof CHOICES)[K][number] };
const KEYS = Object.keys(CHOICES) as Key[];
const HOURS: Record<Recipe['wait'], number> = { 'a little while': 3, overnight: 14, 'for days': 70 };

export interface Try { r: Recipe; q: number; got: string; hours: number }
export interface Dairy { batch: { r: Recipe; ready: number } | null; tries: Try[]; known: string[]; count: number; /** Something good enough that somebody else should try it. */ share: string | null }
export const newDairy = (): Dairy => ({ batch: null, tries: [], known: [], count: 0, share: null });

/** What really happens. Sour things curdle warm or hot milk; nettles need it warm, since heat spoils what does the work. */
export function outcome(r: Recipe): { q: number; got: string } {
  const curds = (r.add === 'berries' && r.warmth !== 'cold') || (r.add === 'nettles' && r.warmth === 'warm');
  const long = r.wait === 'for days';
  const sun = r.where === 'sun';
  if (!curds) {
    if (long || (sun && r.wait === 'overnight')) return { q: 1, got: 'sour milk' };
    return { q: 0, got: r.add === 'a button' ? 'milk with a button in it' : 'milk, the same as before' };
  }
  if (r.press === 'loose') return long ? { q: 1, got: 'something that had clearly given up' } : sun && r.wait === 'overnight' ? { q: 2, got: 'sour wobbly lumps' } : { q: 3, got: 'soft curds, very wobbly' };
  if (!long) return r.salt === 'salted' ? { q: 5, got: 'a proper fresh cheese' } : { q: 4, got: 'a fresh cheese' };
  if (sun) return { q: 1, got: 'a cheese with a green coat' };
  return r.salt === 'salted' ? { q: 6, got: 'a real aged cheese, with a rind' } : { q: 2, got: 'a furry cheese' };
}

/** Recipes as plain numbers, for dreaming about. */
export const SIZES = KEYS.map((k) => CHOICES[k].length);
export const indexes = (r: Recipe): number[] => KEYS.map((k) => (CHOICES[k] as readonly string[]).indexOf(r[k]));
export const recipeOf = (x: readonly number[]): Recipe => Object.fromEntries(KEYS.map((k, i) => [k, CHOICES[k][x[i]!]])) as Recipe;
export const recipes = (): number[][] => SIZES.reduce<number[][]>((all, n) => all.flatMap((a) => Array.from({ length: n }, (_, i) => [...a, i])), [[]]);

const same = (a: Recipe, b: Recipe): boolean => KEYS.every((k) => a[k] === b[k]);
const any = <T,>(r: Rng, from: readonly T[]): T => from[Math.floor(r.next() * from.length)]!;
const wild = (r: Rng): Recipe => Object.fromEntries(KEYS.map((k) => [k, any(r, CHOICES[k])])) as Recipe;
export const bestOf = (d: Dairy): Try | null => d.tries.reduce<Try | null>((b, t) => (!b || t.q >= b.q ? t : b), null);

/** Usually his best so far with one thing changed, so that he can tell what did it. Now and then, anything at all. */
export function next(d: Dairy, r: Rng): Recipe {
  const b = bestOf(d);
  if (!b || (b.q < 3 && r.next() < 0.4)) return wild(r);
  for (let i = 0; i < 24; i++) {
    const k = any(r, KEYS);
    const changed = { ...b.r, [k]: any(r, CHOICES[k]) } as Recipe;
    if (!d.tries.some((t) => same(t.r, changed))) return changed;
  }
  return wild(r);
}

const SAY: Record<string, string> = {
  cold: 'cold milk', warm: 'warm milk', hot: 'hot milk', nothing: 'adding nothing', berries: 'berries in it', nettles: 'nettles in it', 'a button': 'a button in it', loose: 'leaving it loose', pressed: 'squashing it with a stone',
  unsalted: 'no salt', salted: 'salt', 'a little while': 'waiting a little while', overnight: 'waiting overnight', 'for days': 'waiting for days', shade: 'leaving it in the shade', sun: 'leaving it in the sun',
};
export const recipeText = (r: Recipe): string => `${r.warmth} milk, ${r.add === 'nothing' ? 'nothing in it' : r.add}, ${r.press}, ${r.salt}, ${r.wait} in the ${r.where}`;
/** Only when two goes differ in exactly one thing can he say what that thing did. */
function learn(d: Dairy, t: Try): string | null {
  for (let i = d.tries.length - 1; i >= 0; i--) {
    const o = d.tries[i]!;
    const diff = KEYS.filter((k) => o.r[k] !== t.r[k]);
    if (diff.length !== 1 || o.q === t.q) continue;
    const [good, bad] = t.q > o.q ? [t, o] : [o, t];
    const [x, y] = [SAY[good.r[diff[0]!]]!, SAY[bad.r[diff[0]!]]!];
    const cap = (line: string): string => `${line[0]!.toUpperCase()}${line.slice(1)}.`;
    // It has gone both ways, so something else matters too. That is worth knowing, and worth saying once.
    const either = [cap(`${x} or ${y}: it depends on the rest`), cap(`${y} or ${x}: it depends on the rest`)];
    let text = cap(`${x} did better than ${y}`);
    if (d.known.includes(text) || either.some((e) => d.known.includes(e))) continue;
    const other = d.known.indexOf(cap(`${y} did better than ${x}`));
    if (other >= 0) { d.known.splice(other, 1); text = either[0]!; }
    d.known.push(text);
    if (d.known.length > 12) d.known.shift();
    return text;
  }
  return null;
}

/** He has taken it up, or once did. */
export const cheesy = (s: SimState): boolean => s.growth.dairy.tries.length > 0 || [...s.growth.interests.map((i) => i.name), ...s.growth.past].some((n) => /chees/i.test(n));
export const canStart = (s: SimState): boolean => !s.growth.dairy.batch && cheesy(s);
export const ripe = (s: SimState): boolean => { const b = s.growth.dairy.batch; return !!b && s.hours >= b.ready; };

export function start(s: SimState, r: Rng, mark: Mark, think: (line: string) => void): void {
  const d = s.growth.dairy;
  const { hunch } = s.growth.nights;
  // What he dreamed comes first. Once he has stopped dreaming of better, he mostly makes the one he is proud of.
  const recipe = hunch ? recipeOf(hunch.x) : satisfied(s) && r.next() < 0.75 ? bestOf(d)!.r : next(d, r);
  d.batch = { r: recipe, ready: s.hours + HOURS[recipe.wait] };
  d.count++;
  think(`${recipe.warmth[0]!.toUpperCase()}${recipe.warmth.slice(1)} milk. ${recipe.add === 'nothing' ? 'Nothing else.' : `In go ${recipe.add}.`} Now we wait.`);
  if (d.count === 1) mark('aimed', `I’ve started making cheese. I don’t know how you make cheese. That hasn’t stopped me. I did this: ${recipeText(recipe)}.`, 'He started trying to make cheese.', 0.2);
}

export function taste(s: SimState, mark: Mark, think: (line: string) => void): void {
  const d = s.growth.dairy;
  if (!d.batch) return;
  const t: Try = { r: d.batch.r, ...outcome(d.batch.r), hours: s.hours };
  const before = bestOf(d)?.q ?? -1;
  const found = learn(d, t);
  d.batch = null;
  if (t.q >= 3) d.share = t.got;
  d.tries.push(t);
  if (d.tries.length > 30) d.tries.splice(d.tries.findIndex((x) => x !== bestOf(d)), 1);
  s.spirits = Math.max(-1, Math.min(1, s.spirits + (t.q - 2) * 0.06));
  s.needs.hunger = Math.min(1, s.needs.hunger + (t.q >= 3 ? 0.25 : 0));
  const { hunch } = s.growth.nights;
  const dreamt = !!hunch && same(recipeOf(hunch.x), t.r);
  if (dreamt) cameOf(s, t.q > before, t.got);
  think(t.q >= 4 ? 'CHEESE! I made CHEESE!' : t.q === 3 ? 'Wobbly. But promising.' : t.q === 0 ? 'That’s just milk.' : 'Oh. Oh no. No.');
  if (t.q >= 4 && !s.growth.doings.bag.includes('cheese')) { if (s.growth.doings.bag.length >= 4) s.growth.doings.bag.shift(); s.growth.doings.bag.push('cheese'); }
  if (dreamt && t.q > before) mark('aimed', `My dream was RIGHT. I did just what I dreamed, and it came out as ${t.got}. Here is how, so I never lose it: ${recipeText(t.r)}.`, `He tried what he had dreamed, and it was right: he made ${t.got}.`, 0.8);
  else if (dreamt) mark('aimed', `I made the cheese I dreamed of. It came out as ${t.got}. It was better in the dream.`, `He tried what he had dreamed, but it only came out as ${t.got}.`, (t.q - 2) * 0.1);
  else if (t.q > before && t.q >= 3) mark('aimed', `I made ${t.got}! Me! Here is how, so I never lose it: ${recipeText(t.r)}.`, `He made ${t.got}.`, 0.7);
  else if (found) mark('aimed', `Cheese news. ${found} I checked by changing only that.`, `He worked out that ${found[0]!.toLowerCase()}${found.slice(1, -1)}.`, 0.2);
  else mark('aimed', `Cheese attempt number ${d.count}: ${t.got}. I tasted it so that nobody else has to.`, `His cheese came out as ${t.got}.`, (t.q - 2) * 0.1);
}

/** The next neighbour he stops to talk to gets some. */
export function share(s: SimState, who: VillagerId, mark: Mark, think: (line: string) => void): void {
  const got = s.growth.dairy.share;
  if (!got) return;
  s.growth.dairy.share = null;
  const name = villager(who).name;
  const m = s.folk?.[who];
  if (m) m.thought = { text: 'Is that… cheese? Go on, then.', n: m.thought.n + 1 };
  s.needs.social = Math.min(1, s.needs.social + 0.25);
  s.needs.comfort = Math.min(1, s.needs.comfort + 0.2);
  s.friends[who] = Math.min(1, s.friends[who] + 0.03);
  think('Try it. Tell me it’s cheese.');
  mark('aimed', `${name} tried my cheese. It was ${got}, and they ate all of it, or most. I watched their whole face.`, `${name} tried his cheese.`, 0.3);
}
