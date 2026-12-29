/**
 * Bonsai, which he wished for. Wren has put a cracked dish out by the garden gate with a very small tree in it, and
 * nobody mentions it. If he cares about bonsai he may see what it is for. It lives by his front door after that. The
 * town knows what a tree in a dish needs; he doesn't. He finds out from its leaves, which take days to say anything.
 */
import { hypot } from './exact';
import type { Mark } from './growth';
import type { Rng } from './rng';
import type { SimState } from './state';
import type { Pt } from './town';
import { villager } from './villagers';

/** Where the dish was left, and where it lives once it is his. */
export const DISH: Pt = { x: 690, y: 984 };
export const HOME: Pt = { x: 398, y: 540 };
export const STYLES = ['leaning', 'round', 'clouds'] as const;
export type Style = (typeof STYLES)[number];
const LIKE: Record<Style, string> = { leaning: 'leaning over, like the oak in a wind', round: 'round, like a bun', clouds: 'two clouds, one on top of the other' };

export interface Tree {
  since: number; style: Style;
  /** How wet the soil is. Over 1 its feet are standing in water. */
  water: number;
  /** How many leaves it has, how tall it has got, and how much it looks like what he has in mind. All 0 to 1. */
  leaves: number; height: number; shape: number;
  /** It dropped every leaf it had, and he has seen it. */
  bare: boolean;
}
export type Did = 'watered' | 'snipped' | 'chopped' | 'looked';
export interface Bonsai {
  /** Whether he has noticed the dish. */
  found: boolean;
  tree: Tree | null;
  /** What he did last time, and how it looked then, so that he can tell what came of it. */
  last: { did: Did; leaves: number; hours: number } | null;
  known: { key: string; text: string }[]; tended: number; snips: number;
  /** The best it has ever looked. */
  proud: number;
}
export const newBonsai = (): Bonsai => ({ found: false, tree: null, last: null, known: [], tended: 0, snips: 0, proud: 0 });

const DRY = 0.12;
const unit = (v: number): number => Math.max(0, Math.min(1, v));
const NAMED = /\bbonsai\b/i;
const keen = (s: SimState): boolean => [...s.growth.interests.map((i) => i.name), ...s.growth.past].some((n) => NAMED.test(n));
const knows = (b: Bonsai, key: string): boolean => b.known.some((k) => k.key === key);
export const canPot = (s: SimState): boolean => { const b = s.growth.bonsai; return b.found && !b.tree; };
export const canTend = (s: SimState): boolean => !!s.growth.bonsai.tree;
/** Drooping can be seen from the lane. */
export const droops = (s: SimState): boolean => { const t = s.growth.bonsai.tree; return !!t && (t.water < DRY || t.leaves < 0.3); };

/** Once an hour, whether he is there or not. Nothing here is luck, so that he can learn from it. */
export function grow(s: SimState): void {
  const t = s.growth.bonsai.tree;
  if (!t) return;
  const hour = s.hours % 24;
  const day = hour > 6 && hour < 20;
  const sky = s.weather.kind;
  if (sky === 'rain') t.water = Math.max(t.water, Math.min(1, t.water + 0.2));
  else t.water = Math.max(0, t.water - { sun: 0.02, cloud: 0.012, fog: 0.006, snow: 0.002 }[sky] * (day ? 1 : 0.4));
  if (t.water < DRY) t.leaves = unit(t.leaves - 0.02);
  else if (t.water > 1) t.leaves = unit(t.leaves - 0.012);
  else if (day) {
    t.leaves = unit(t.leaves + 0.009);
    t.height = unit(t.height + 0.0006 * t.leaves);
    // Left to itself it goes back to being any old tree.
    t.shape = unit(t.shape - 0.0007 * t.leaves);
  }
}

const TALL = ['a carrot', 'a jug', 'a teapot on another teapot', 'Biscuit when he’s sitting down'] as const;
export function treeText(t: Tree): string {
  const how = t.leaves < 0.08 ? 'only sticks at the moment' : t.leaves < 0.35 ? 'a bit thin' : t.shape > 0.8 ? 'like a big tree a long way off' : t.shape > 0.45 ? 'starting to look like something' : 'very bushy';
  return `about as tall as ${TALL[Math.min(3, Math.floor(t.height * 4))]!}, and ${how}`;
}
export const styleText = (t: Tree): string => LIKE[t.style];

type Think = (line: string) => void;
/** Nobody tells him that it is there. */
export function spotDish(s: SimState, mark: Mark): string | null {
  const b = s.growth.bonsai;
  const at = s.body;
  if (b.found || at.inside || at.pose === 'sleep' || !keen(s) || hypot(at.x - DISH.x, at.y - DISH.y) > 130) return null;
  b.found = true;
  mark('aimed', 'There’s a cracked dish by Wren’s garden gate with a tree in it. A whole tree, as big as a carrot. I looked round the back for the rest of it. That’s all there is. It’s a bonsai that nobody has started yet.', 'He found a tiny tree in a cracked dish by the garden gate.', 0.5);
  return 'A tree. In a dish. …It’s SMALL. It’s small on PURPOSE.';
}
export function potUp(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const b = s.growth.bonsai;
  if (!canPot(s)) return;
  const style = STYLES[Math.floor(r.next() * STYLES.length)]!;
  b.tree = { since: s.hours, style, water: 0.6, leaves: 0.55, height: 0.05, shape: 0.05, bare: false };
  think('You live here now. That’s my door. This is you.');
  mark('aimed', `I carried the little tree home and put it by my front door. It’s going to be ${LIKE[style]}. It doesn’t know yet. I’ve told it there’s no hurry.`, 'He brought a tiny tree home and put it by his front door.', 0.6);
}

/** What he can say for certain, from how it looked last time and how it looks now. */
function learn(b: Bonsai, t: Tree, rained: boolean): string | null {
  const found = (key: string, text: string): string | null => { if (knows(b, key)) return null; b.known.push({ key, text }); return text; };
  const l = b.last;
  if (!l) return null;
  const lost = l.leaves - t.leaves;
  if (t.water < DRY && lost > 0.04) return found('dry', 'When the soil goes pale and dusty, the leaves come off. It can’t go and get its own drink.');
  if (t.water > 1 && lost > 0.02) return found('wet', 'It doesn’t want a drink every time I want to give it one. Wet feet make it drop its leaves.');
  if (l.did === 'chopped' && t.leaves < 0.5) return found('much', 'If I cut a lot off, there’s nothing to do for days but say sorry. One snip, and then wait.');
  if (l.did === 'snipped' && t.leaves > l.leaves + 0.08) return found('snip', 'Where I snip it, it grows back thicker. I don’t know how it knows.');
  if (rained && t.water > 0.8 && l.did !== 'watered') return found('rain', 'Rain counts. The soil was wet and it wasn’t me.');
  return null;
}
/** Someone who stops to look at it. */
function looking(s: SimState): string | null {
  const n = s.neighbours.find((x) => !x.home && !x.down && hypot(x.x - HOME.x, x.y - HOME.y) < 260);
  if (!n) return null;
  const m = s.folk?.[n.id];
  if (m) m.thought = { text: n.id === 'wren' ? 'So that’s where it went. Good.' : 'What a small tree.', n: m.thought.n + 1 };
  return villager(n.id).name;
}

export function tend(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const b = s.growth.bonsai;
  const t = b.tree;
  if (!t) return;
  const { skills } = s.growth;
  const lesson = learn(b, t, s.sky.rain > 0);
  b.tended++;
  skills.noticing = Math.min(1, skills.noticing + 0.006);
  for (const i of s.growth.interests) if (NAMED.test(i.name)) i.heat = Math.min(1, i.heat + 0.06);

  // Until he knows better, he gives it a drink because giving things drinks is nice, and snips because snipping is fun.
  const pale = t.water < 0.35;
  const drink = pale ? r.next() < (knows(b, 'dry') ? 1 : 0.6) : !knows(b, 'wet') && !(knows(b, 'rain') && t.water > 0.8) && r.next() < 0.35;
  let did: Did = 'looked';
  if (drink) { did = 'watered'; t.water = Math.min(1.4, t.water + 0.55); }
  else if (t.leaves > 0.5 && !pale) {
    did = !knows(b, 'much') && r.next() < 0.3 ? 'chopped' : 'snipped';
    b.snips++;
    // Cutting a lot off doesn't get him there any sooner.
    t.shape = unit(t.shape + (did === 'chopped' ? 0.02 : 0.05 + skills.noticing * 0.04));
    t.leaves = unit(t.leaves - (did === 'chopped' ? 0.42 : 0.1));
  }
  const was = b.proud;
  b.proud = Math.max(b.proud, t.leaves > 0.35 ? t.shape : 0);
  const sticks = t.leaves < 0.08 && !t.bare;
  const back = t.bare && t.leaves > 0.25;
  if (sticks) t.bare = true;
  if (back) t.bare = false;
  b.last = { did, leaves: t.leaves, hours: s.hours };
  s.spirits = Math.max(-1, Math.min(1, s.spirits + (sticks ? -0.15 : back ? 0.2 : 0.04)));

  const seen = b.proud > 0.45 ? looking(s) : null;
  think(sticks ? 'Oh. …Are you still in there?' : back ? 'LEAVES. Tiny ones. You were only thinking!' : did === 'watered' ? 'There. Not all at once. …That was all at once.' : did === 'chopped' ? 'Snip. Snip snip snip. Oh. That was a lot of snips.' : did === 'snipped' ? 'One snip. Now nobody move for a week.' : 'You’ve grown. Don’t look so pleased. All right, look pleased.');
  if (sticks) mark('aimed', `My little tree has no leaves left. None. It’s a stick in a dish. I’m going to go on looking after it in case it’s only resting.${lesson ? ` ${lesson}` : ''}`, 'His little tree lost all its leaves.', -0.35);
  else if (back) mark('aimed', 'My tree has got LEAVES again. Three, and one that might be. I didn’t do anything clever. I just kept coming back.', 'His little tree came back into leaf.', 0.7);
  else if (b.proud >= 0.8 && was < 0.8) mark('aimed', `I looked at my tree with one eye shut and it wasn’t a small tree any more. It was a big one, a long way off. It’s ${LIKE[t.style]}, just as I said. I sat with it for ages.`, 'His bonsai looks like a real one at last.', 0.9);
  else if (b.proud >= 0.45 && was < 0.45) mark('aimed', `My tree is starting to look as if somebody meant it. That was me. I meant it. It’s going to be ${LIKE[t.style]}.`, 'His bonsai is starting to take shape.', 0.5);
  else if (lesson) mark('aimed', `Tree news. ${lesson}`, `He learned something about his little tree: ${lesson[0]!.toLowerCase()}${lesson.slice(1)}`, 0.25);
  else if (did === 'chopped') mark('aimed', 'I was only going to do one snip. There’s more tree on the ground than on the tree.', 'He cut too much off his little tree.', -0.15);
  else if (b.snips === 1 && did === 'snipped') mark('aimed', 'I snipped my tree for the first time. One snip. I kept the bit.', 'He pruned his bonsai for the first time.', 0.35);
  else if (seen && r.next() < 0.3) mark('aimed', `${seen} stopped to look at my tree. I said it was nothing. It isn’t nothing.`, `${seen} stopped to admire his bonsai.`, 0.4);
}
