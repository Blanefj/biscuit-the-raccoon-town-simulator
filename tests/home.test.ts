import { describe, expect, it } from 'vitest';
import { LOOKS } from '../src/render/furnish';
import { setDate } from '../src/sim/calendar';
import { arrange, bought, bringHome, canArrange, canFurnish, furnish, furniture, FURNITURE, present, roomText, SLOTS } from '../src/sim/home';
import { MATERIALS } from '../src/sim/crafts';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';

const at = (iso: string): Simulation => { const sim = new Simulation(); sim.state.hours = 24 * 40 + 12; setDate(sim.state, Date.parse(iso) - sim.state.hours * 60_000); return sim; };
const rich = (sim: Simulation): void => { for (const m of MATERIALS) sim.state.growth.stuff[m] = 9; };
const quiet = (): void => {};

describe('his house', () => {
  it('has something for every place, and a drawing of each', () => {
    expect(new Set(FURNITURE.map((x) => x.id)).size).toBe(FURNITURE.length);
    for (const slot of SLOTS) expect(FURNITURE.some((x) => x.slot === slot && x.from === 'made')).toBe(true);
    for (const x of FURNITURE) { expect(LOOKS[x.id], x.id).toBeTypeOf('function'); expect(!!x.needs, x.id).toBe(x.from === 'made'); }
    expect(Object.keys(LOOKS).length).toBe(FURNITURE.length);
  });
  it('makes a thing out of what he has, then waits before the next', () => {
    const sim = at('2027-05-10T16:00Z');
    const s = sim.state;
    for (const m of MATERIALS) s.growth.stuff[m] = 0;
    s.growth.home.made = 0;
    expect(canFurnish(s)).toBe(false);
    rich(sim);
    s.growth.home.made = 0;
    expect(canFurnish(s)).toBe(true);
    const said: string[] = [];
    furnish(s, (_i, what) => said.push(what), quiet);
    const made = s.growth.home.own.at(-1)!;
    expect(furniture(made.id).from).toBe('made');
    expect(said[0]).toMatch(/^I’ve made/);
    expect(MATERIALS.reduce((n, m) => n + s.growth.stuff[m], 0)).toBeLessThan(9 * MATERIALS.length);
    expect(canFurnish(s)).toBe(false);
  });
  it('puts the new thing up, and keeps the old one', () => {
    const { state: s } = at('2027-05-10T16:00Z');
    s.growth.home.own.push({ id: 'moonrug', hours: s.hours });
    s.growth.home.moved = 0;
    s.growth.home.set.rug!.since = 0;
    expect(canArrange(s)).toBe(true);
    const said: string[] = [];
    arrange(s, (_i, what) => said.push(what), quiet);
    expect(s.growth.home.set.rug!.id).toBe('moonrug');
    expect(s.growth.home.own.some((o) => o.id === 'roundrug')).toBe(true);
    expect(said[0]).toMatch(/moon.*under the bed/);
    expect(canArrange(s)).toBe(false);
    expect(roomText(s).map((x) => x.id)).toContain('moonrug');
  });
  it('is given things by good friends, one at a time', () => {
    const { state: s } = at('2027-05-10T16:00Z');
    s.growth.home.gift = 0;
    s.friends.wren = 0.4;
    const r = new Rng(3);
    const often = (): boolean => Array.from({ length: 80 }, () => present(s, r, 'wren', quiet, quiet)).some(Boolean);
    expect(often()).toBe(false);
    s.friends.wren = 0.9;
    expect(often()).toBe(true);
    expect(often()).toBe(false);
    expect(s.growth.home.own.filter((o) => furniture(o.id).from === 'wren')).toHaveLength(1);
  });
  it('knows what a trader has that he hasn’t', () => {
    const { state: s } = at('2027-05-10T16:00Z');
    const x = bought(s)!;
    bringHome(s, x.id);
    expect(bought(s)!.id).not.toBe(x.id);
  });
  it('leaves an undated town as it was', () => {
    const sim = new Simulation();
    rich(sim);
    sim.state.growth.home.made = -999;
    expect(canFurnish(sim.state)).toBe(false);
  });
});
