import { describe, expect, it } from 'vitest';
import { ACTIVITIES } from '../src/sim/activities';
import { setDate } from '../src/sim/calendar';
import { canGo, celebrate, dayNumber, enter, GOES, listen, mind, onNow, onToday, standFor, trade, visiting, went } from '../src/sim/fair';
import { MATERIALS } from '../src/sim/crafts';
import { walkable } from '../src/sim/path';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { SPOTS } from '../src/sim/spots';
import { VILLAGERS } from '../src/sim/villagers';

/** A town where it is this hour of the first day whose number fits. */
const on = (fits: (n: number) => boolean, hour: number, iso = '2027-05-10T12:00Z'): Simulation => {
  const sim = new Simulation();
  let n = 300;
  while (!fits(n)) n++;
  sim.state.hours = (n - 1) * 24 + hour;
  setDate(sim.state, Date.parse(iso) - sim.state.hours * 60_000);
  sim.state.weather = { kind: 'sun', until: 1e9 };
  return sim;
};
const quiet = (): void => {};

describe('days when something is on', () => {
  it('takes turns between a trader, a musician and a contest', () => {
    const kinds = Array.from({ length: 140 }, (_, i) => onToday(on((n) => n === 300 + i, 12).state)?.kind ?? null);
    for (const k of ['trader', 'music', 'contest']) expect(kinds.filter((x) => x === k).length).toBeGreaterThan(7);
    expect(kinds.filter((x) => x === null).length).toBeGreaterThan(90);
  });
  it('has nothing on in a town without a date', () => {
    const s = new Simulation().state;
    s.hours = 24 * 13 + 20;
    expect(onToday(s)).toBeNull();
    expect(canGo(s, 'listen')).toBe(false);
  });
  it('keeps each of the big days once', () => {
    for (const [iso, feast] of [['2027-12-31T20:00Z', 'newyear'], ['2027-10-31T20:00Z', 'pumpkins'], ['2027-06-21T20:00Z', 'midsummer'], ['2027-03-14T20:00Z', 'birthday']] as const) {
      const found = Array.from({ length: 24 }, (_, i) => onToday(on((n) => n === 310 + i, 12, new Date(Date.parse(iso) + i * 24 * 60_000).toISOString()).state)).filter((e) => e?.feast === feast);
      expect(found.length, feast).toBe(1);
    }
  });
  it('sends each of them to somewhere they can stand', () => {
    for (const spot of ['music', 'cart', 'feast'] as const) expect(walkable(SPOTS[spot]), spot).toBe(true);
    for (const v of VILLAGERS) for (const act of Object.keys(GOES)) {
      expect(ACTIVITIES.some((a) => a.id === act)).toBe(true);
      expect(walkable(standFor(v.id, act)!), `${v.id} ${act}`).toBe(true);
    }
  });
  it('brings the visitor over the bridge and home again', () => {
    const { state: s } = on((n) => n % 10 === 4 && n % 14 !== 0 && n % 14 !== 7, 8.6);
    const from = visiting(s)!;
    expect(from.walking).toBe(true);
    s.hours += 2;
    expect(visiting(s)).toMatchObject({ busy: true, walking: false, x: from.guest.at.x });
    s.hours += 6.5;
    expect(visiting(s)).toBeNull();
  });
  it('is something he goes to once', () => {
    const { state: s } = on((n) => n % 14 === 0, 19);
    expect(onNow(s)?.kind).toBe('music');
    expect(canGo(s, 'listen')).toBe(true);
    went(s);
    expect(canGo(s, 'listen')).toBe(false);
  });
  it('teaches him a tune he didn’t know', () => {
    const { state: s } = on((n) => n % 14 === 0, 19);
    const r = new Rng(2);
    for (let i = 0; i < 12; i++) listen(s, r, quiet, quiet);
    expect(new Set(s.growth.fair.tunes).size).toBe(s.growth.fair.tunes.length);
    expect(s.growth.fair.tunes).toHaveLength(8);
  });
  it('trades fairly, and never takes what he hasn’t got', () => {
    const { state: s } = on((n) => n % 10 === 4, 11);
    const r = new Rng(4);
    const had = s.growth.home.own.length;
    for (const m of MATERIALS) s.growth.stuff[m] = 2;
    for (let i = 0; i < 20; i++) trade(s, r, quiet, quiet);
    expect(s.growth.home.own.length).toBeGreaterThan(had);
    for (const m of MATERIALS) expect(s.growth.stuff[m]).toBeGreaterThanOrEqual(0);
  });
  it('measures up at the end, once', () => {
    const sim = on((n) => n % 14 === 7 && n % 10 !== 4, 14);
    const { state: s } = sim;
    const r = new Rng(7);
    enter(s, r, quiet, quiet);
    const { cm } = s.growth.fair.cast!;
    expect(cm).toBeGreaterThan(1);
    for (const v of VILLAGERS) if (s.folk?.[v.id]) s.folk[v.id]!.lastDone.contest = s.hours;
    const said: string[] = [];
    s.hours += 4.5;
    mind(s, r, (_i, what) => said.push(what), quiet);
    mind(s, r, (_i, what) => said.push(what), quiet);
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(/longest fish/);
    expect(s.growth.fair.last!.cm).toBeGreaterThanOrEqual(cm);
  });
  it('gives the first proper snow a day of its own', () => {
    const { state: s } = on((n) => n % 14 === 2 && n % 10 === 2, 9, '2027-01-12T12:00Z');
    s.snow = 0.6;
    s.growth.year.snows = 1;
    mind(s, new Rng(1), quiet, quiet);
    expect(s.snowDay).toBe(dayNumber(s));
    expect(onToday(s)?.feast).toBe('snowday');
    const said: string[] = [];
    celebrate(s, (_i, what) => said.push(what), quiet);
    expect(said[0]).toMatch(/snow/);
  });
});
