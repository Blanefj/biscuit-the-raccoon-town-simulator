import { CONFIG } from '../config';

export const STEP = 1 / CONFIG.time.ticksPerSecond;
/** In-game hours that pass per real second at 1x. */
export const HOURS_PER_SECOND = 24 / (CONFIG.time.realMinutesPerDay * 60);

export const hourOf = (hours: number): number => hours % 24;
export const dayOf = (hours: number): number => Math.floor(hours / 24) + 1;

export function formatHour(hour: number): string {
  const total = Math.floor(hour * 60) % 1440;
  const h = Math.floor(total / 60);
  const m = Math.floor((total % 60) / 10) * 10;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
