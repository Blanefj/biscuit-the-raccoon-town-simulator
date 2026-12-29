import { describe, expect, it } from 'vitest';
import { ACTIVITIES } from '../src/sim/activities';
import { dateAt, seasonOf, setDate, today } from '../src/sim/calendar';
import { available } from '../src/sim/mind';
import { noticeYear, rollSnowman } from '../src/sim/seasons';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { Timeline, type LifeFile } from '../src/timeline';
import { lie } from '../src/sim/weather';

const at = (iso: string): Simulation => { const sim = new Simulation(); setDate(sim.state, Date.parse(iso) - sim.state.hours * 60_000); return sim; };
const act = (id: string) => ACTIVITIES.find((a) => a.id === id)!;

describe('the calendar', () => {
  it('counts dates the way everybody else does', () => {
    for (const iso of ['1970-01-01T05:00Z', '2024-02-29T12:00Z', '2026-12-31T23:30Z', '2027-01-01T04:59Z', '2027-01-01T05:00Z', '2100-03-01T09:00Z']) {
      const d = new Date(Date.parse(iso) - 5 * 3600_000);
      expect(dateAt(Date.parse(iso))).toMatchObject({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });
    }
  });
  it('is winter in December and summer in July, and nothing at all in a life with no date', () => {
    expect(seasonOf(at('2026-12-29T16:00Z').state)).toBe('winter');
    expect(seasonOf(at('2027-07-04T16:00Z').state)).toBe('summer');
    expect(seasonOf(new Simulation().state)).toBeNull();
  });
  it('is the same on every page that has the same file, whenever it was opened', () => {
    const first = new Simulation().save();
    const file: LifeFile = { v: 3, rules: 'x', start: Date.parse('2027-04-02T10:00Z'), n: 0, state: first, gifts: [], movedIn: true };
    const early = new Timeline(file);
    for (let i = 0; i < 3000; i++) early.step();
    const late = new Timeline({ ...file, n: early.n, state: early.sim.save() });
    expect(late.sim.state.epoch).toBe(early.sim.state.epoch);
    expect(today(late.sim.state)).toMatchObject({ year: 2027, month: 4, day: 2 });
    for (let i = 0; i < 400; i++) { early.step(); late.step(); }
    expect(late.sim.save()).toEqual(early.sim.save());
  });
});

describe('the year going round', () => {
  it('snows in winter, and never in July', () => {
    const sky = (iso: string): number => { const sim = at(iso); let n = 0; for (let i = 0; i < 24 * 60 * 12; i++) { sim.step(20); if (sim.state.weather.kind === 'snow') n++; } return n; };
    expect(sky('2027-01-05T16:00Z')).toBeGreaterThan(200);
    expect(sky('2027-07-05T16:00Z')).toBe(0);
  });
  it('lets him see the first snow fall, and he only sees it for the first time once', () => {
    const sim = at('2026-12-29T16:00Z');
    const seen: number[] = [];
    sim.onEvent = (e) => { if (e.note?.startsWith('He saw snow for the first time')) seen.push(e.hours); };
    for (let i = 0; i < 24 * 60 * 6; i++) sim.step(20);
    expect(seen).toHaveLength(1);
    expect(sim.state.growth.year.seen.map((x) => x.season)).toEqual(['winter']);
  });
  it('lies deeper as it falls and goes quickly once winter is over', () => {
    expect(lie(0, 'snow', 'winter', 4)).toBeGreaterThan(0.4);
    expect(lie(0.8, 'cloud', 'winter', 10)).toBeGreaterThan(0.6);
    expect(lie(0.8, 'sun', 'spring', 6)).toBe(0);
  });
  it('keeps things to their own time of year', () => {
    const w = at('2027-01-10T16:00Z').state, y = at('2027-07-10T16:00Z').state, none = new Simulation().state;
    for (const s of [w, y, none]) { s.hours = 24 * 5 + 12; s.weather = { kind: 'sun', until: 1e9 }; }
    expect([w, y, none].map((s) => available(s, act('paddle')))).toEqual([false, true, false]);
    expect([w, y, none].map((s) => available(s, act('butterfly')))).toEqual([false, true, true]);
    expect(available(w, act('snowman'))).toBe(false);
    w.snow = 0.8;
    expect(available(w, act('snowman'))).toBe(true);
  });
  it('gives a snowman a name, and takes it away again', () => {
    const s = at('2027-01-10T16:00Z').state;
    s.snow = 0.8;
    const said: string[] = [];
    rollSnowman(s, new Rng(3), (_i, what) => said.push(what), () => {});
    const { name } = s.growth.year.snowman!;
    s.growth.year.seen = [{ season: 'winter', hours: 0 }];
    s.growth.year.snows = 1;
    expect(noticeYear(s, () => {})).toBeNull();
    s.snow = 0.05;
    expect(noticeYear(s, (_i, what) => said.push(what))).toBe(`…${name}?`);
    expect(s.growth.year).toMatchObject({ snowman: null, melted: [name] });
    expect(said).toHaveLength(2);
  });
  it('can always find something to eat in the snow', () => {
    const sim = at('2027-01-20T16:00Z');
    let starving = 0;
    for (let i = 0; i < 24 * 60 * 10; i++) { sim.step(20); if (sim.state.needs.hunger < 0.03) starving++; }
    expect(starving).toBeLessThan(24 * 60 * 0.3);
  });
});
