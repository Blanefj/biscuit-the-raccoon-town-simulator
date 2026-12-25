import { describe, expect, it } from 'vitest';
import { answer, newChat } from '../src/talk';
import { walkable } from '../src/sim/path';
import { bake, canBake, canCut, handRound, makeWheel, nextWheel, newPastry, result, spotTable, TABLE, WHEEL, type Cutter } from '../src/sim/pastry';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { SPOTS } from '../src/sim/spots';

const good: Cutter = { disc: 'metal', edge: 'wavy', handle: 'short' };
const keen = (seed = 1): Simulation => {
  const sim = new Simulation(undefined, seed);
  for (let i = 0; i < 100; i++) sim.step();
  sim.state.growth.past.push('pastry wheels');
  return sim;
};
const nothing = (): void => {};

describe('pastry wheels', () => {
  it('cut according to what they are made of, and cheese helps', () => {
    expect(result(good, 0.3, 0.5, 'cheese')).toBe(5);
    expect(result({ disc: 'stone', edge: 'jagged', handle: 'long' }, 0.2, 0.5, 'cheese')).toBeLessThan(2);
    expect(result(good, 0.3, 0.1, 'nothing')).toBe(3);
  });
  it('are only his to find, by walking past the table while he cares', () => {
    expect(walkable(SPOTS.floury)).toBe(true);
    const s = keen().state;
    s.growth.stuff.wood = 5; s.growth.stuff.metal = 5;
    expect(canCut(s)).toBe(false);
    s.body.inside = null;
    Object.assign(s.body, { x: TABLE.x + 30, y: TABLE.y + 30, pose: 'walk' });
    s.growth.past = [];
    expect(spotTable(s, nothing)).toBeNull();
    s.growth.past = ['pastry wheels'];
    expect(spotTable(s, nothing)).toMatch(/Flour/);
    expect(spotTable(s, nothing)).toBeNull();
    expect(canCut(s)).toBe(true);
  });
  it('are made from his pockets, tried out, and improved one thing at a time', () => {
    const s = keen().state;
    const p = s.growth.pastry;
    const r = new Rng(2);
    p.found = true;
    Object.assign(s.growth.stuff, { wood: 9, stone: 9, metal: 9 });
    makeWheel(s, r, nothing, nothing);
    expect(s.growth.stuff.wood).toBeLessThan(9);
    expect(canBake(s)).toBe(true);
    for (let i = 0; i < 40; i++) { if (p.redo) makeWheel(s, r, nothing, nothing); bake(s, r, nothing, nothing); Object.assign(s.growth.stuff, { wood: 9, stone: 9, metal: 9 }); }
    expect(Math.max(...p.bakes.map((b) => b.q))).toBeGreaterThanOrEqual(3);
    expect(answer('how is your pastry wheel?', s, newChat())).toMatch(/wheel|found/i);
    const only = newPastry();
    only.bakes = [{ w: { ...good, edge: 'jagged' }, filling: 'nothing', q: 2, burnt: false, hours: 0 }];
    for (let i = 0; i < 20; i++) { const n = nextWheel(only, r, { wood: 9, stone: 9, metal: 9 }); expect((Object.keys(WHEEL) as (keyof Cutter)[]).filter((k) => n[k] !== only.bakes[0]!.w[k]).length).toBe(1); }
  });
  it('end up with everyone having had one', () => {
    const s = keen().state;
    const notes: string[] = [];
    for (const who of ['marnie', 'otto', 'wren', 'fergus'] as const) { s.growth.pastry.share = 'cheese twists'; handRound(s, who, (_, text) => notes.push(text), nothing); }
    expect(notes.at(-1)).toMatch(/everyone/);
  });
  it('get made and used by him, and by nobody else', () => {
    const lives = [1, 2].map((seed) => {
      const sim = keen(seed);
      for (let i = 0; i < 20 * 60 * 24 * 25; i++) sim.step();
      for (const m of Object.values(sim.state.folk!)) expect((m.timesDone.wheel ?? 0) + (m.timesDone.pastry ?? 0)).toBe(0);
      return sim.state.growth.pastry;
    });
    expect(Math.max(...lives.map((p) => p.baked))).toBeGreaterThan(2);
  }, 60_000);
});
