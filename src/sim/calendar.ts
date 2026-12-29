/**
 * What time of year it is. The town follows the real calendar, so that it snows in Mossbell when it is winter outside.
 * Nothing in here asks a clock: the file of his life says when his first hour was, and the rest is counting.
 */
import type { SimState } from './state';

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
export interface Day { year: number; month: number; day: number; /** Hours into that day, by the clock on the wall. */ hour: number }

const HOUR = 3600_000;
const DAY = 24 * HOUR;
/** A town hour is a real minute. */
const TOWN_HOUR = 60_000;
/** Everyone has to agree what day it is, so the town keeps one time zone: American Eastern, winter time, all year round. */
const ZONE = -5 * HOUR;

/** The date of a moment. Days are counted in years that begin in March, which puts the odd day in February at the end. */
export function dateAt(ms: number): Day {
  const local = ms + ZONE;
  const days = Math.floor(local / DAY);
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day: doy - Math.floor((153 * mp + 2) / 5) + 1, hour: (local - days * DAY) / HOUR };
}

type Dated = Pick<SimState, 'hours'> & { epoch?: number };
/** Today, in the real world, or null for a life that nobody has put a date to. */
export const today = (s: Dated): Day | null => (s.epoch === undefined ? null : dateAt(s.epoch + s.hours * TOWN_HOUR));
export const seasonIn = (month: number): Season => (month === 12 || month < 3 ? 'winter' : month < 6 ? 'spring' : month < 9 ? 'summer' : 'autumn');
export const seasonOf = (s: Dated): Season | null => { const t = today(s); return t && seasonIn(t.month); };

/**
 * Tie his hours to the clock on the wall. He can fall behind when the town stops for a while, and then it is put right.
 * Small differences are left alone, so that every page works it out to be the same.
 */
export function setDate(s: SimState, epoch: number): void {
  const at = Math.round(epoch / TOWN_HOUR) * TOWN_HOUR;
  if (s.epoch === undefined || Math.abs(s.epoch - at) > HOUR) s.epoch = at;
}
