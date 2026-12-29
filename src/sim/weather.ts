import type { Season } from './calendar';
import { sin } from './exact';
import type { Rng } from './rng';

export type WeatherKind = 'sun' | 'cloud' | 'rain' | 'fog' | 'snow';
export interface Weather { kind: WeatherKind; until: number }

/** What tends to follow what. Rain and snow always clear through cloud, and fog only gathers in cool hours. */
const NEXT: Record<WeatherKind, readonly (readonly [WeatherKind, number])[]> = {
  sun: [['cloud', 1]],
  cloud: [['sun', 5], ['rain', 3.2], ['fog', 1.4]],
  rain: [['cloud', 1]],
  fog: [['sun', 2], ['cloud', 1]],
  snow: [['cloud', 1]],
};
const WINTRY: typeof NEXT = { ...NEXT, cloud: [['sun', 4.5], ['snow', 3.6], ['fog', 1], ['rain', 0.5]] };
const HOURS: Record<WeatherKind, readonly [number, number]> = { sun: [4, 10], cloud: [1, 4], rain: [1, 3], fog: [2, 4], snow: [2, 5] };

export function nextWeather(now: WeatherKind, hours: number, rng: Rng, season: Season | null = null): Weather {
  const h = hours % 24;
  const options = (season === 'winter' ? WINTRY : NEXT)[now].filter(([k]) => k !== 'fog' || h < 7 || h > 19);
  let roll = rng.next() * options.reduce((sum, [, w]) => sum + w, 0);
  const kind = (options.find(([, w]) => (roll -= w) <= 0) ?? options[0]!)[0];
  return { kind, until: hours + rng.range(...HOURS[kind]) };
}

/** How deep the snow is after `dt` more hours of this, from 0 to 1. */
export function lie(depth: number, kind: WeatherKind, season: Season | null, dt: number): number {
  const by = kind === 'snow' ? 0.13 : -{ sun: 0.02, cloud: 0.008, fog: 0.012, rain: 0.15 }[kind] * (season === 'winter' ? 1 : 8);
  return Math.max(0, Math.min(1, depth + by * dt));
}

/** How windy it is, 0 to 1: it comes and goes over the hours, more under cloud and hardly at all in fog. */
export function windAt(s: { hours: number; weather: Weather }): number {
  const h = s.hours;
  const v = 0.45 + 0.24 * sin(h / 3.7) + 0.16 * sin(h / 1.9 + 2) + 0.08 * sin(h / 11 + 1) + { sun: -0.04, cloud: 0.12, rain: 0.1, fog: -0.35, snow: -0.2 }[s.weather.kind];
  return Math.max(0, Math.min(1, v));
}
