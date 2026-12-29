/**
 * Somebody new. One day there is a tent by the river with an otter in it, and nobody has decided what happens next.
 * Tam lives by the same brain as the others and has their own friendships to make. Later on they stay or go, and it
 * depends on whether Biscuit and the town have come to like them.
 */
import type { Mark } from './growth';
import { hypot } from './exact';
import type { SimState } from './state';
import type { Pt } from './town';
import { townsfolk, villager, type VillagerId } from './villagers';

export const WHO = 'tam' as const satisfies VillagerId;
export const TENT: Pt = { x: 1652, y: 1010 };
export const FIRE: Pt = { x: 1656, y: 1054 };
/** Tied up at the bank, once they have decided to stop. */
export const BOAT: Pt = { x: 1742, y: 1012 };
const DAY = 24;
/** Time in the town before anybody turns up, and how long before they try again if it came to nothing. */
const FIRST = DAY * 50;
const AGAIN = DAY * 60 * 20;
/** Days in the tent before they make up their mind, and when they stop waiting. */
const SOONEST = 36;
const LATEST = 80;

export interface Camp { stage: 'tent' | 'home' | 'gone'; since: number; /** Whether Biscuit has met them. */ met: boolean; /** Evenings he has sat by the fire. */ told: number; /** They have been before. */ back?: boolean }

const tam = (s: SimState) => s.neighbours.find((n) => n.id === WHO);
/** Whether there is a fire to go and sit by. */
export const canVisit = (s: SimState): boolean => { const c = s.camp; const n = tam(s); return !s.me && !!c && c.stage !== 'gone' && !!n && !n.down && (!c.met || (s.hours % DAY > 17.5 && c.told < STORIES.length)); };
export const unmet = (s: SimState): boolean => !!s.camp && !s.camp.met && s.camp.stage === 'tent';

/** How much the others have taken to them, from 0 to 1. */
export function welcome(s: SimState): number {
  const them = townsfolk(s).filter((v) => v.id !== WHO && v.id !== s.lost?.who);
  return them.length ? them.reduce((n, v) => n + (s.folk?.[v.id]?.friends[WHO] ?? 0), 0) / them.length : 0;
}

type Think = (line: string) => void;
/** Once a second. True when somebody has come or gone, and the neighbours have to be counted again. */
export function stepCamp(s: SimState, mark: Mark, think: Think): boolean {
  const from = s.growth.year.seen[0]?.hours;
  if (s.epoch === undefined || from === undefined) return false;
  const c = s.camp;
  const hour = s.hours % DAY;
  if (!c || c.stage === 'gone') {
    const due = c ? s.hours - c.since > AGAIN : s.hours - from > FIRST;
    // Not in the wet, and not into the middle of something bad.
    if (!due || hour < 7 || hour > 9 || s.weather.kind === 'rain' || s.calling?.taken.length || s.calling?.walkers.length) return false;
    arrive(s);
    return true;
  }
  const n = tam(s);
  if (!n || n.down) return false;
  if (!c.met && s.body.pose !== 'sleep' && !s.body.inside && (hypot(s.body.x - FIRE.x, s.body.y - FIRE.y) < 170 || (!n.home && hypot(s.body.x - n.x, s.body.y - n.y) < 90))) {
    c.met = true;
    s.friends[WHO] = Math.max(s.friends[WHO], 0.1);
    think('Hello. You’re new. I’m not.');
    mark('aimed', c.back ? 'Tam’s come back! The tent is up by the river again, just as if it had only been out for a walk. I pretended I hadn’t been looking at that bit of grass every day.'
      : `There’s a tent by the river, and it’s got an otter in it. The otter’s called Tam, and Tam mends boats, and is only stopping for a bit. I said a bit of what. Tam laughed.${s.lost?.grave ? ' Tam asked whose the good stone was, so I told them about Fergus. I told them all of it.' : ''}`, 'He met Tam, who is camping by the river.', 0.6);
  }
  if (c.stage !== 'tent' || hour < 9 || hour > 9.5 || s.weather.kind === 'rain') return false;
  const days = (s.hours - c.since) / DAY;
  if (days < SOONEST || !c.met || s.body.pose === 'sleep') { if (days < LATEST) return false; }
  const liked = welcome(s);
  if (s.friends[WHO] > 0.34 && liked > 0.2) {
    c.stage = 'home';
    c.since = s.hours;
    s.friends[WHO] = Math.min(1, s.friends[WHO] + 0.08);
    think('Tam’s STAYING.');
    mark('aimed', 'Tam isn’t going. I went to ask about the bit, and whether it was nearly over, and there was a boat at the bank with a chimney on it, and Tam was painting a door. Tam said that it had turned out to be a long bit. So now there’s one more of us. I’m going to have to learn to count again.', 'Tam decided to stay in Mossbell.', 0.95);
    for (const v of townsfolk(s)) { const m = s.folk?.[v.id]; if (m && v.id !== WHO) m.thought = { text: 'Tam’s stopping, then. Good.', n: m.thought.n + 1 }; }
    return false;
  }
  if (days < LATEST || s.doing?.who === WHO || s.body.pose === 'chat') return false;
  c.stage = 'gone';
  c.since = s.hours;
  Object.assign(n, { down: 'gone', home: true, walking: false, talking: 0, visit: null });
  think('The tent’s not there.');
  mark('aimed', s.friends[WHO] > 0.34 ? 'The tent has gone. There’s a square of flat yellow grass where it was, and a note under a stone. It said that Tam liked me very much, and that the town was kind, but it hadn’t quite had room in it. I’ve been standing in the square. It’s still a bit warm. I think that’s the sun.'
    : 'The tent has gone. There’s a square of flat yellow grass. I kept meaning to go over more, and I kept meaning to, and that was the whole bit used up.', 'Tam packed up the tent and went.', -0.5);
  return false;
}

function arrive(s: SimState): void {
  const v = villager(WHO);
  const [, at] = v.day[0]!;
  const known = s.camp;
  s.camp = { stage: 'tent', since: s.hours, met: false, told: known?.told ?? 0, ...(known?.met ? { back: true } : {}) };
  const n = tam(s);
  if (n) { delete n.down; Object.assign(n, { x: at.x, y: at.y, home: false }); }
  else s.neighbours.push({ id: WHO, x: at.x, y: at.y, heading: at.face, travelled: 0, walking: false, home: false, slot: 0, talking: 0, route: [] });
  s.friends[WHO] ??= 0;
  // Told about it soon enough by whoever they talk to. They never knew Fergus, so there is nothing to find out.
  if (s.lost) s.lost.minds[WHO] = { doubt: 10, seen: s.hours, told: s.hours };
  for (const [id, m] of Object.entries(s.folk ?? {})) if (id !== WHO) m!.friends[WHO] ??= 0.05;
  const m = s.folk?.[WHO];
  if (m) { Object.assign(m, { doing: null, aside: null, route: [] }); Object.assign(m.body, { x: at.x, y: at.y, inside: null, pose: 'idle' }); }
}

/** What Tam tells him, one an evening, in this order. */
export const STORIES = [
  'Tam grew up on a boat, with four brothers and one bed. That’s why Tam sleeps like a plank.',
  'Tam once mended a boat for somebody who turned out to be running away in it. Tam didn’t charge.',
  'Tam’s tent has been to the sea. There’s still some in the pockets.',
  'Tam had a town before. It was a good one, but everybody there was finished. Nobody had a gap for a new person in.',
  'Tam can hold their breath for four minutes, and mostly uses it for finding spoons.',
  'Tam doesn’t like the sound the well makes, and sleeps with one ear in the water so that the river’s louder.',
  'Tam asked what I’d do if I could go anywhere. I said here, but with more buns. Tam was quiet for a long time after that.',
  'Tam’s been carrying a door handle about for six years, for when there’s a door.',
] as const;
export function byTheFire(s: SimState, mark: Mark, think: Think): void {
  const c = s.camp;
  if (!c || !tam(s) || !c.met) return;
  const line = STORIES[c.told];
  if (!line || s.hours % DAY < 12) return;
  s.friends[WHO] = Math.min(1, s.friends[WHO] + 0.05);
  s.growth.heart.seen[WHO] = s.hours;
  const m = s.folk?.[WHO];
  if (m) m.needs.social = Math.min(1, m.needs.social + 0.2);
  c.told++;
  think('One more. Then I’ll go. One more.');
  mark('aimed', `${c.told === 1 ? 'I sat by Tam’s fire until it went orange and then until it went out. ' : 'I went and sat with Tam again. '}${line}`, 'He sat by the fire with Tam.', 0.3);
}
