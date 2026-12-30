/**
 * The root bridge, which he wished for. There is an old willow where Fergus's ferry used to cross, and one of its roots
 * has got out over the water. Nobody mentions it. If he is thinking about root bridges he may see what it could be. He
 * ties it to something and finds out what a living root will put up with. Then nothing will do but waiting.
 */
import { hypot } from './exact';
import { seasonOf } from './calendar';
import type { Mark } from './growth';
import { warm } from './heart';
import { settleIn } from './keeps';
import type { Rng } from './rng';
import type { SimState } from './state';
import { isWater, riverX, WILLOW, type Pt } from './town';
import { townsfolk, villager, type VillagerId } from './villagers';

/** Fergus's old mooring post, with a loop of his rope still on it. */
export const MOORING: Pt = { x: 1634, y: 1208 };
/** How far down the bank it crosses, and the middle of it. */
export const ACROSS = 1236;
export const MIDDLE: Pt = { x: riverX(ACROSS), y: ACROSS };

export const TIE = { knot: ['bow', 'granny', 'ferry'], pull: ['tight', 'loose'], along: ['reed', 'pole'] } as const;
type Key = keyof typeof TIE;
export type Tie = { [K in Key]: (typeof TIE)[K][number] };
const KEYS = Object.keys(TIE) as Key[];

export interface Go { c: Tie; q: number; hours: number }
export interface Roots {
  /** Whether he has noticed the root. */
  found: boolean;
  /** How many times it has been tied on, a bit further out each time. */
  tied: number;
  /** How far over it has got, and then how stout it is, from 0 to 1. */
  reach: number; girth: number;
  goes: Go[]; known: { key: string; text: string }[]; made: number;
  /** He has seen that it is over, and he has tried it too soon. */
  over: boolean; wet: boolean;
  /** When he first slept on it, and how often he has. */
  slept: number | null; naps: number;
  told: VillagerId[];
}
export const newRoots = (): Roots => ({ found: false, tied: 0, reach: 0, girth: 0, goes: [], known: [], made: 0, over: false, wet: false, slept: null, naps: 0, told: [] });

/** Each time he ties it on, it can get this much further. */
export const TIES = 4;
const DAY = 24;
/** Hours from one tie to the next, and from getting over to being strong enough. */
const CREEP = DAY * 2.5;
const THICKEN = DAY * 8;

/** What becomes of it: 0 the knot slips, 1 the root snaps, 2 it sags into the water, 3 it holds. */
export const holds = (c: Tie): number => (c.knot !== 'ferry' ? 0 : c.pull === 'tight' ? 1 : c.along === 'reed' ? 2 : 3);
export const CAME = ['the knot slipped', 'the root snapped', 'it sagged into the river', 'it held'] as const;
const KNOT = { bow: 'a bow', granny: 'the knot he does his scarf with', ferry: 'Fergus’s knot' } as const;
export const tieText = (c: Tie): string => `${KNOT[c.knot]}, ${c.pull === 'tight' ? 'pulled tight' : 'left loose'}, along ${c.along === 'reed' ? 'a reed' : 'a hazel pole'}`;

const keen = (s: SimState): boolean => [...s.growth.interests.map((i) => i.name), ...s.growth.past, ...s.growth.wishes.past.map((w) => w.about), s.growth.wishes.open?.about ?? ''].some((n) => /\b(roots?|bridges?)\b/i.test(n));
const dry = (s: SimState): boolean => !s.me && (s.calling?.drowned ?? null) === null;
/** It has grown as far as he last tied it. */
const ready = (b: Roots): boolean => b.tied < TIES && b.reach >= b.tied / TIES - 0.001;
export const canTie = (s: SimState): boolean => dry(s) && s.growth.roots.found && ready(s.growth.roots) && s.growth.stuff.string >= 1;
export const canTry = (s: SimState): boolean => { const b = s.growth.roots; return dry(s) && b.over && !b.wet && b.girth > 0.3 && b.girth < 0.9; };
export const canLie = (s: SimState): boolean => dry(s) && s.growth.roots.girth >= 1 && s.weather.kind !== 'rain' && s.weather.kind !== 'snow';

const any = <T,>(r: Rng, from: readonly T[]): T => from[Math.floor(r.next() * from.length)]!;
const same = (a: Tie, b: Tie): boolean => KEYS.every((k) => a[k] === b[k]);
/** The first is whatever occurs to him. After that it is his best so far with one thing changed. */
export function nextTie(b: Roots, r: Rng): Tie {
  const best = b.goes.reduce<Go | null>((m, t) => (!m || t.q >= m.q ? t : m), null);
  if (!best) return { knot: any(r, ['bow', 'granny'] as const), pull: any(r, TIE.pull), along: any(r, TIE.along) };
  if (best.q === 3) return best.c;
  // Once he has had a proper look at Fergus's rope, that is the knot he wants to try.
  if (best.c.knot !== 'ferry') return { ...best.c, knot: 'ferry' };
  const could = (['pull', 'along'] as const).flatMap((k) => TIE[k].filter((v) => v !== best.c[k]).map((v) => ({ ...best.c, [k]: v }) as Tie)).filter((n) => !b.goes.some((t) => same(t.c, n)));
  return could.length ? any(r, could) : best.c;
}
const LESSON = [
  { key: 'knot', text: 'A bow is no good for a root, and neither is a scarf knot. Fergus’s knot holds.' },
  { key: 'pull', text: 'A root snaps if you pull it. It has to be left loose, so that it can go by itself.' },
  { key: 'along', text: 'A reed bends into the water. A root wants a pole to lean on.' },
] as const;
/** He only knows which thing it was when it was the only thing he changed, and it came out better. */
function learn(b: Roots, t: Go): string | null {
  const o = b.goes.at(-1);
  if (!o || t.q <= o.q) return null;
  const diff = KEYS.filter((k) => o.c[k] !== t.c[k]);
  const l = diff.length === 1 ? LESSON.find((x) => x.key === diff[0]) : undefined;
  if (!l || b.known.some((x) => x.key === l.key)) return null;
  b.known.push({ ...l });
  return l.text;
}

type Think = (line: string) => void;
/** Nobody tells him that it is there. */
export function spotRoot(s: SimState, mark: Mark): string | null {
  const b = s.growth.roots;
  const { body } = s;
  const hour = s.hours % DAY;
  if (b.found || body.inside || body.pose === 'sleep' || hour < 7 || hour > 20 || !dry(s) || !keen(s) || hypot(body.x - WILLOW.x, body.y - WILLOW.y) > 190) return null;
  b.found = true;
  mark('aimed', 'The old willow by the river has got a root that goes out over the water, right where the ferry used to cross. It isn’t holding on to anything. It’s just going. I lay down and looked along it with one eye, and if you kept going you’d get to the other side.', 'He noticed a willow root reaching out over the river, where Fergus’s ferry used to cross.', 0.4);
  return 'That root’s going somewhere. …It’s going ACROSS.';
}

export function tieOn(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const b = s.growth.roots;
  if (!canTie(s)) return;
  const t: Go = { c: nextTie(b, r), q: 0, hours: s.hours };
  t.q = holds(t.c);
  s.growth.stuff.string--;
  b.made++;
  const lesson = learn(b, t);
  b.goes = [...b.goes, t].slice(-12);
  if (t.q === 3) {
    b.tied++;
    think(b.tied === 1 ? 'It’s holding. Nobody breathe.' : b.tied === TIES ? 'That’s the last one. The rest is up to it.' : 'A bit further. Well done. Both of us.');
    if (b.tied === 1) mark('aimed', `It held! ${lesson ?? 'I used Fergus’s knot.'} Now it has to grow, and I can’t help with that. I told it to take its time. I didn’t mean it.`, 'He tied a willow root to a pole with Fergus’s knot, and it held.', 0.55);
    else mark('aimed', b.tied === TIES ? 'I’ve tied the root on for the last time. The end of it is nearly at the other bank. I can’t do any more now except not poke it.' : 'The root had got to the end of its pole, so I moved the pole out and tied it on again. It’s growing about as fast as I get up in the morning.', b.tied === TIES ? 'He tied the root on for the last time, nearly at the far bank.' : 'He tied the willow root on a bit further out over the river.', 0.3);
    return;
  }
  think(['It’s come undone. It was a good bow, too.', 'Snap. …Sorry. Sorry, root.', 'It’s gone for a swim.'][t.q]!);
  if (b.made === 1) mark('aimed', `I tried to tie the willow root to something, so that it would grow across. ${t.c.knot === 'bow' ? 'I did a bow' : 'I did the knot I do my scarf with'}, and it slipped. Then I saw Fergus’s old post. His rope is still on it, and it’s still tied, and it’s been out in everything. I looked at that knot for a long time. I went round it with one claw.`, 'His knot slipped off the root. Then he found one of Fergus’s, still tied to the old mooring post.', 0.2);
  else mark('aimed', `Root news. ${t.q === 1 ? 'I pulled it tight, and the end snapped off. It’s got others, but I said sorry to that one.' : 'I tied it along a reed, and they both fell in the river.'}${lesson ? ` ${lesson}` : ''}`, `He tried to tie the willow root out over the river, and ${CAME[t.q]}.`, -0.05);
}

/** Once an hour. Roots are slow, and slower when it is cold. */
export function growRoots(s: SimState): void {
  const b = s.growth.roots;
  if (!b.tied) return;
  const pace = seasonOf(s) === 'winter' ? 0.7 : 1;
  if (b.reach < b.tied / TIES) b.reach = Math.min(b.tied / TIES, b.reach + pace / (CREEP * TIES));
  else if (b.reach >= 1) b.girth = Math.min(1, b.girth + pace / THICKEN);
}
/** Once a second. He finds out by being there. */
export function seeRoots(s: SimState, mark: Mark, think: Think): void {
  const b = s.growth.roots;
  const { body } = s;
  if (b.over || b.reach < 1 || !dry(s) || body.inside || body.pose === 'sleep' || hypot(body.x - WILLOW.x, body.y - WILLOW.y) > 190) return;
  b.over = true;
  think('It’s OVER. It’s touching the other side!');
  mark('aimed', 'The root has got to the other side of the river. It’s only as thick as my tail, and the thin end of my tail at that, but it’s holding on over there. It did it when I wasn’t looking. Now it has to get fat. I know how to do that, but I don’t know how to explain it to a root.', 'The willow root reached the other side of the river.', 0.7);
}

/** He couldn't wait. */
export function tryRoots(s: SimState, mark: Mark, think: Think): void {
  const b = s.growth.roots;
  if (!canTry(s)) return;
  b.wet = true;
  s.needs.comfort = Math.max(0, s.needs.comfort - 0.25);
  think('It’s not ready. I’m not dry.');
  mark('aimed', 'I tried the root bridge. I only used one foot, and then I used the others, and then I was in the river. It isn’t ready. The bridge is fine. It came straight back up and dripped at me.', 'He tried the root bridge too soon and got a wet bottom.', -0.1);
}

/** Whether he is out on it, over the water. He goes back the way he came, not across the river. */
export const outOnIt = (at: Pt): boolean => Math.abs(at.y - ACROSS) < 6 && at.x <= MIDDLE.x + 2 && isWater(at.x, at.y);
/** Out along it to the middle, and down for a sleep. */
export function lieOut(s: SimState, dt: number): void {
  const { body } = s;
  const d = hypot(MIDDLE.x - body.x, MIDDLE.y - body.y);
  if (d < 1) { body.pose = 'sleep'; return; }
  const go = Math.min(d, 42 * dt);
  body.heading = 0;
  body.x += ((MIDDLE.x - body.x) / d) * go;
  body.y += ((MIDDLE.y - body.y) / d) * go;
  body.travelled += go;
  body.pose = go === d ? 'sleep' : 'walk';
}
export function sleptOut(s: SimState, mark: Mark, think: Think): void {
  const b = s.growth.roots;
  if (b.girth < 1) return;
  b.naps++;
  if (b.slept !== null) { if (b.naps % 5 === 0) mark('aimed', `I’ve slept on the root bridge ${b.naps} times now. It’s got a dip in it, and the dip is me.`, 'He had another sleep on his root bridge.', 0.25); return; }
  b.slept = s.hours;
  s.spirits = Math.min(1, s.spirits + 0.3);
  for (const i of s.growth.interests) if (/\b(roots?|bridges?)\b/i.test(i.name)) i.heat = Math.min(1, i.heat + 0.2);
  think('I was asleep. On a bridge. That I GREW.');
  mark('aimed', 'I slept on the root bridge. The river went by underneath and I watched it until I wasn’t watching it. It creaked once, and I think it was only getting comfortable. You can cross the river there again now. I thought somebody ought to be able to.', 'He slept on his own root bridge, over the river, where the ferry used to cross.', 0.95);
  settleIn(s, 'I grew a bridge out of a willow root, with Fergus’s knot, and slept on it with the river underneath.', s.hours, null, 0.95);
}

/** What each of them has to say about it, once. */
const TELLS: Record<VillagerId, string> = {
  marnie: 'Marnie has been over the root bridge. Marnie said it’s the first time in years that anybody has crossed just there, and stood in the middle for longer than you’d need to.',
  otto: 'Otto has looked up root bridges. Otto says that some of them are five hundred years old, and that nobody who starts one ever sees it at its best. Then Otto asked how mine was getting on, as if it was a person.',
  wren: 'Wren has had a look at my root bridge. Wren pressed it with one foot and said “That’s happy, that is.” I think it’s the best thing Wren can say about something that grows.',
  fergus: '',
  tam: 'Tam asked who’d taught me the knot on the root bridge. I said Fergus, but that he hadn’t been there at the time. Tam looked at it for a while, and said that it was a proper one.',
};
export function speakOfRoots(s: SimState, who: VillagerId, mark: Mark, think: Think): void {
  const b = s.growth.roots;
  if (b.slept === null || s.hours - b.slept < 12 || b.told.includes(who) || !TELLS[who] || !dry(s)) return;
  b.told.push(who);
  warm(s, who, 0.04);
  think('You’ve been on it? Did it creak?');
  const all = townsfolk(s).filter((v) => v.id !== 'fergus' && !s.neighbours.find((n) => n.id === v.id)?.down).every((v) => b.told.includes(v.id));
  mark('aimed', `${TELLS[who]}${all ? ' That’s everybody. It’s on the way to somewhere now.' : ''}`, `${villager(who).name} talked to him about the root bridge.`, all ? 0.6 : 0.35);
}
