/**
 * Things from the wild country beyond the town. Only the owner can send one, by carrying it home in the game, and only
 * these four, one a day at most. Each really turns up in the town. Nobody tells him about it: he has to come across it,
 * and nobody says where it came from.
 */
import { hypot } from './exact';
import { take, type Mark } from './growth';
import type { Rng } from './rng';
import type { SimState } from './state';
import type { Pt } from './town';

export const FINDS = ['honey', 'stone', 'lantern', 'hush'] as const;
export type FindKind = (typeof FINDS)[number];
export interface Find { id: number; kind: FindKind; landed: number; found: number | null; /** When it is used up or burnt out. */ until: number }
export interface Beyond { /** On their way, oldest first. */ queue: { id: number; kind: FindKind }[]; things: Find[]; last: number }
export const newBeyond = (): Beyond => ({ queue: [], things: [], last: -999 });

const DAY = 24;
const NEAR = 130;
export const FIND_NAMES: Record<FindKind, string> = { honey: 'wild honey', stone: 'a humming stone', lantern: 'a lantern', hush: 'a hush bell' };
export const FIND_AT: Record<FindKind, Pt> = { honey: { x: 545, y: 520 }, stone: { x: 2092, y: 628 }, lantern: { x: 1066, y: 748 }, hush: { x: 1160, y: 772 } };
const LASTS: Record<FindKind, number> = { honey: 4 * DAY, stone: 60 * DAY, lantern: 5 * DAY, hush: DAY };
const isKind = (v: unknown): v is FindKind => FINDS.includes(v as FindKind);

/** What the letter from the game says. Anything else in it is just words. */
export function asFind(said: string): FindKind | null {
  const kind = /^\s*from beyond mossbell: (\w+)\.?\s*$/i.exec(said)?.[1]?.toLowerCase();
  return isKind(kind) ? kind : null;
}
export const findLetter = (kind: FindKind): string => `From beyond Mossbell: ${kind}`;

/** Sends one on its way. It counts as a letter, so none can arrive twice. */
export function sendFind(s: SimState, letter: unknown, kind: unknown): boolean {
  if (!Number.isInteger(letter) || (letter as number) <= s.growth.letter || !isKind(kind)) return false;
  s.growth.letter = letter as number;
  const { queue } = s.growth.beyond;
  if (queue.length < 5) queue.push({ id: letter as number, kind });
  return true;
}
/** Still there to be seen. Honey is gone once he has found it. */
export const outThere = (s: SimState): Find[] => s.growth.beyond.things.filter((f) => s.hours < f.until && !(f.kind === 'honey' && f.found !== null));
const active = (s: SimState, kind: FindKind): boolean => outThere(s).some((f) => f.kind === kind);
export const hushed = (s: SimState): boolean => active(s, 'hush');
export const lanternLit = (s: SimState): boolean => active(s, 'lantern');

/** Once a second. Puts down whatever is due, and sees whether he has come across anything. */
export function comeAcross(s: SimState, r: Rng, mark: Mark): string | null {
  const b = s.growth.beyond;
  if (b.queue[0] && s.hours - b.last >= DAY) {
    const { id, kind } = b.queue.shift()!;
    b.last = s.hours;
    b.things = [...b.things, { id, kind, landed: s.hours, found: null, until: s.hours + LASTS[kind] }].slice(-8);
  }
  if (!b.things.length || s.body.inside || s.body.pose === 'sleep') return null;
  const f = outThere(s).find((x) => x.found === null && hypot(s.body.x - FIND_AT[x.kind].x, s.body.y - FIND_AT[x.kind].y) < NEAR);
  if (!f) return null;
  f.found = s.hours;
  const before = b.things.some((x) => x !== f && x.kind === f.kind && x.found !== null);
  const say = (text: string, note: string, joy: number, thought: string): string => {
    mark('aimed', text, note, joy);
    s.spirits = Math.min(1, s.spirits + joy * 0.35);
    return thought;
  };
  switch (f.kind) {
    case 'honey':
      s.needs.hunger = Math.min(1, s.needs.hunger + 0.4);
      return before ? say('There was more of the dark honey by my door. Somebody out there likes me, or doesn’t like honey.', 'He found another pot of wild honey by his front door.', 0.35, 'AGAIN? I didn’t even have to be good.')
        : say('There was a pot of honey by my front door. It wasn’t from Marnie. It tasted of pine trees, and a bit of smoke. There isn’t a pine tree in Mossbell that tastes like that. I ate it all, to be sure.', 'He found a pot of wild honey by his front door, and doesn’t know who left it.', 0.5, 'That’s not Mossbell honey. That’s honey from AWAY.');
    case 'stone':
      if (!before) take(s, r, 'digging', { name: 'carved stones', questions: ['Who carves stones?', 'Can a stone hum?', 'What did people carve on old stones?'] }, mark);
      return before ? say('There’s another stone on the hill. It hums a different note. I sat in the middle.', 'He found a second humming stone on the hill.', 0.35, 'Two. There are TWO.')
        : say('There’s a stone on the hill that wasn’t there before. It’s got marks cut in it, all round, and if I put my ear on it, it hums. Stones don’t walk. So somebody carried it up here, and it wasn’t anybody I know.', 'He found a carved stone on the hill that hums. It was not there before.', 0.45, 'It’s humming. It’s HUMMING.');
    case 'lantern':
      return before ? say('The green lantern’s back by the well. I said hello to it.', 'He found a green lantern burning by the well again.', 0.3, 'Oh, good. You’re back.')
        : say('Somebody has hung a lantern by the well. It’s green, and it doesn’t go out when the wind blows. I don’t mind walking past there so much now. I looked for who did it. There weren’t any footprints at all.', 'He found a green lantern burning by the well. It never blows out, and nobody knows who hung it.', 0.4, 'Who hung that? …Thank you, whoever.');
    case 'hush':
      return before ? say('The little bell was on the well again, and it was quiet all round it.', 'He found the little bell on the well again.', 0.3, 'Shh. It’s the bell.')
        : say('There’s a little bell on the edge of the well. It hasn’t got a middle, so it can’t ring. But it was quiet all round it. The water was flat as a plate. It was like something asleep that means to stay asleep.', 'He found a small bell with no clapper on the edge of the well, and the well was perfectly still.', 0.4, 'It doesn’t ring. It does the opposite.');
  }
}
