/**
 * The year going round, and what he makes of it. Nobody tells him that there are seasons. The first time the leaves go,
 * or the sky comes down in pieces, he has no idea that it has happened before or that it will ever stop.
 */
import { seasonOf, type Season } from './calendar';
import type { Mark } from './growth';
import type { Rng } from './rng';
import type { SimState } from './state';
import type { Pt } from './town';
import { lie } from './weather';

export interface Snowman { name: string; since: number }
export interface Year {
  /** Every season he has lived through, with the hour he noticed it. */
  seen: { season: Season; hours: number }[];
  /** How many times he has seen it snow on bare ground. */
  snows: number;
  snowman: Snowman | null;
  /** The names of those that have gone. */
  melted: string[];
}
export const newYear = (): Year => ({ seen: [], snows: 0, snowman: null, melted: [] });

export const SNOWMAN: Pt = { x: 1046, y: 726 };
const DEEP = 0.4;
/** Making one is an occasion, so he leaves a good while between them. */
export const canRoll = (s: SimState): boolean => (s.snow ?? 0) > DEEP && !s.growth.year.snowman && s.hours - (s.lastDone.snowman ?? -999) > 240;
export const canTrack = (s: SimState): boolean => (s.snow ?? 0) > 0.25;

/** Once a second: snow lies and melts. The first winter that the town has a date for begins with the snow still to come. */
export function settleSnow(s: SimState, dt: number): void {
  const season = seasonOf(s);
  if (s.snow === undefined) {
    if (season === 'winter') s.weather = { kind: 'cloud', until: s.hours + 1.5 };
    s.snow = 0;
  }
  s.snow = lie(s.snow, s.weather.kind, season, dt);
}
/** The first flakes he ever sees arrive when he is up and about to see them. */
export const firstFlakes = (s: SimState): boolean => seasonOf(s) === 'winter' && s.growth.year.snows === 0 && s.weather.kind === 'cloud' && s.hours % 24 > 7 && s.hours % 24 < 16;

const NEW: Record<Season, { think: string; says: string; note: string }> = {
  spring: { think: 'The trees have gone PINK.', says: 'Everything has started again. There’s green on the twigs and pink on the green, and nobody made an announcement.', note: 'He noticed that it was spring.' },
  summer: { think: 'It’s warm right down to the ground.', says: 'The evenings have got longer. I didn’t do anything to deserve it. I’m going to use them all.', note: 'He noticed that it was summer.' },
  autumn: { think: 'The trees are turning orange. Are they all right?', says: 'The leaves have gone red and orange and they’re letting go, one at a time. I watched one make up its mind.', note: 'He noticed that it was autumn.' },
  winter: { think: 'Where have all the leaves gone?', says: 'The trees have put their leaves down and stood there with nothing on. I can see right through them. I can see my breath as well. I’ve been following it about.', note: 'He noticed that it was winter.' },
};
const AGAIN: Record<Season, string> = {
  spring: 'It’s the pink time again. I remembered it, and it was still better than I remembered.',
  summer: 'The long evenings are back. I waved at one.',
  autumn: 'The leaves are going again. I know now that they aren’t ill. They’re only finished.',
  winter: 'The cold is back, and I can see my breath again. Hello, breath.',
};

/** What there is to notice about the time of year, when he is out in it. */
export function noticeYear(s: SimState, mark: Mark): string | null {
  const y = s.growth.year;
  const now = seasonOf(s);
  if (!now || s.body.inside || s.body.pose === 'sleep') return null;
  const deep = s.snow ?? 0;
  if (s.weather.kind === 'snow' && deep > 0.02 && y.snows === 0) {
    y.snows = 1;
    mark('aimed', 'The sky came DOWN today. In bits. Small cold white bits, and each one stopped being there as soon as I’d caught it. Then they stopped stopping, and now the whole town’s been covered over, like something somebody is saving for later.', 'He saw snow for the first time in his life.', 0.75);
    return 'The sky is coming down. In BITS.';
  }
  if (y.seen.at(-1)?.season !== now) {
    const first = !y.seen.some((x) => x.season === now);
    y.seen = [...y.seen, { season: now, hours: s.hours }].slice(-12);
    mark('aimed', first ? NEW[now].says : AGAIN[now], NEW[now].note, 0.35);
    return first ? NEW[now].think : 'Oh, it’s you again.';
  }
  if (y.snowman && deep < 0.1) {
    const { name, since } = y.snowman;
    y.snowman = null;
    y.melted = [...y.melted, name].slice(-12);
    const days = Math.max(1, Math.round((s.hours - since) / 24));
    mark('aimed', `${name} has gone. There’s a carrot and two buttons and a wet patch. ${days === 1 ? 'It was only a day' : `We had ${days} days`}. I don’t think ${name} minded. I think it’s what snow is for, and I still said goodbye to the carrot.`, `His snowman, ${name}, melted.`, -0.2);
    return `…${name}?`;
  }
  return null;
}

const NAMES = ['Sir Drip', 'Cold Gerald', 'Mister Shovel', 'Auntie Frost', 'The Mayor', 'Big Quiet', 'Lumpy', 'Captain Carrot'] as const;
export function rollSnowman(s: SimState, r: Rng, mark: Mark, think: (line: string) => void): void {
  const y = s.growth.year;
  if (!canRoll(s)) return;
  const free = NAMES.filter((n) => !y.melted.slice(-6).includes(n));
  const name = free[Math.floor(r.next() * free.length)]!;
  y.snowman = { name, since: s.hours };
  think(`You’re ${name}. Stay there. Good.`);
  mark('aimed', y.melted.length === 0
    ? `I made a person out of snow. I didn’t plan to. I rolled a big one and it wanted a smaller one on top, and then it looked at me, so I gave it a nose. It’s called ${name}, and it doesn’t blink.`
    : `I made another snow person. This one is called ${name}. I told it about the last one, but kindly.`, `He built a snowman and called it ${name}.`, 0.5);
}
