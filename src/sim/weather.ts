import type { Rng } from './rng';

export type WeatherKind = 'sun' | 'cloud' | 'rain' | 'fog';
export interface Weather { kind: WeatherKind; until: number }

/** What tends to follow what. Rain always clears through cloud, and fog only gathers in cool hours. */
const NEXT: Record<WeatherKind, readonly (readonly [WeatherKind, number])[]> = {
  sun: [['cloud', 1]],
  cloud: [['sun', 5], ['rain', 3.2], ['fog', 1.4]],
  rain: [['cloud', 1]],
  fog: [['sun', 2], ['cloud', 1]],
};
const HOURS: Record<WeatherKind, readonly [number, number]> = { sun: [4, 10], cloud: [1, 4], rain: [1, 3], fog: [2, 4] };

export function nextWeather(now: WeatherKind, hours: number, rng: Rng): Weather {
  const h = hours % 24;
  const options = NEXT[now].filter(([k]) => k !== 'fog' || h < 7 || h > 19);
  let roll = rng.next() * options.reduce((sum, [, w]) => sum + w, 0);
  const kind = (options.find(([, w]) => (roll -= w) <= 0) ?? options[0]!)[0];
  return { kind, until: hours + rng.range(...HOURS[kind]) };
}
