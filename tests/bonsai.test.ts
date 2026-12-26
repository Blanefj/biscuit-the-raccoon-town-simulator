import { describe, expect, it } from 'vitest';
import { canPot, canTend, DISH, droops, grow, HOME, newBonsai, potUp, spotDish, tend, treeText, type Tree } from '../src/sim/bonsai';
import { walkable } from '../src/sim/path';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { SPOTS } from '../src/sim/spots';
import type { SimState } from '../src/sim/state';
import { stuckOn } from '../src/sim/wishes';
import { answer, newChat } from '../src/talk';

const nothing = (): void => {};
const keen = (seed = 1): Simulation => {
  const sim = new Simulation(undefined, seed);
  for (let i = 0; i < 100; i++) sim.step();
  sim.state.growth.past.push('bonsai');
  return sim;
};
const withTree = (over: Partial<Tree> = {}): SimState => {
  const s = keen().state;
  s.growth.bonsai.found = true;
  potUp(s, new Rng(1), nothing, nothing);
  Object.assign(s.growth.bonsai.tree!, over);
  s.weather = { kind: 'sun', until: 1e9 };
  return s;
};
const hours = (s: SimState, n: number): void => { for (let i = 0; i < n; i++) { s.hours++; grow(s); } };

describe('his bonsai', () => {
  it('is only his to find, by walking past while he cares', () => {
    for (const p of [SPOTS.dish, SPOTS.bonsai]) expect(walkable(p)).toBe(true);
    const s = keen().state;
    s.growth.past = [];
    Object.assign(s.body, { x: DISH.x - 40, y: DISH.y + 10, pose: 'walk', inside: null });
    expect(spotDish(s, nothing)).toBeNull();
    s.growth.past = ['bonsai'];
    expect(spotDish(s, nothing)).toMatch(/tree/i);
    expect(spotDish(s, nothing)).toBeNull();
    expect(canPot(s)).toBe(true);
    expect(canTend(s)).toBe(false);
    potUp(s, new Rng(1), nothing, nothing);
    expect(canPot(s)).toBe(false);
    expect(canTend(s)).toBe(true);
  });
  it('dries out in the sun, drinks the rain, and minds having wet feet', () => {
    const s = withTree();
    const t = s.growth.bonsai.tree!;
    hours(s, 72);
    expect(droops(s)).toBe(true);
    const thin = t.leaves;
    s.weather.kind = 'rain';
    hours(s, 6);
    expect(t.water).toBe(1);
    s.weather.kind = 'cloud';
    hours(s, 48);
    expect(t.leaves).toBeGreaterThan(thin);
    const wet = withTree({ water: 1.4, leaves: 0.8 });
    hours(wet, 12);
    expect(wet.growth.bonsai.tree!.leaves).toBeLessThan(0.8);
  });
  it('comes back even after losing every leaf, if he keeps at it', () => {
    const s = withTree({ water: 0, leaves: 0 });
    const notes: string[] = [];
    const r = new Rng(4);
    for (let i = 0; i < 40; i++) { tend(s, r, (_k, text) => notes.push(text), nothing); hours(s, 18); }
    expect(notes.some((n) => /stick in a dish/.test(n))).toBe(true);
    expect(notes.some((n) => /LEAVES again/.test(n))).toBe(true);
    expect(s.growth.bonsai.tree!.leaves).toBeGreaterThan(0.3);
  });
  it('teaches him what it needs, and takes shape over weeks and not days', () => {
    const shapes = [1, 2, 3, 4].map((seed) => {
      const s = withTree();
      const r = new Rng(seed);
      for (let i = 0; i < 6; i++) { tend(s, r, nothing, nothing); hours(s, 18); }
      expect(s.growth.bonsai.proud).toBeLessThan(0.6);
      for (let i = 0; i < 80; i++) { tend(s, r, nothing, nothing); hours(s, 18); }
      const b = s.growth.bonsai;
      expect(new Set(b.known.map((k) => k.key)).size).toBe(b.known.length);
      expect(b.known.length).toBeGreaterThanOrEqual(2);
      return b.proud;
    });
    expect(Math.max(...shapes)).toBeGreaterThan(0.8);
  });
  it('can be asked about, and is not wished for again', () => {
    const s = withTree();
    expect(answer('how is your bonsai?', s, newChat())).toMatch(/front door|found this out/);
    expect(treeText({ ...s.growth.bonsai.tree!, leaves: 0 })).toMatch(/sticks/);
    expect(stuckOn(s, { name: 'bonsai', heat: 0.9, since: s.hours - 100 } as never)).toBe(false);
    expect(HOME.x).not.toBe(DISH.x);
  });
  it('reaches a life from before there was one', () => {
    const old = new Simulation(undefined, 1).save();
    delete (old.growth as Partial<typeof old.growth>).bonsai;
    expect(new Simulation(old).state.growth.bonsai).toEqual(newBonsai());
  });
  it('gets found and looked after by him, and by nobody else', () => {
    const lives = [1, 2].map((seed) => {
      const sim = keen(seed);
      for (let i = 0; i < 20 * 60 * 24 * 25; i++) sim.step();
      for (const m of Object.values(sim.state.folk!)) expect((m.timesDone.pot ?? 0) + (m.timesDone.tend ?? 0)).toBe(0);
      return sim.state.growth.bonsai;
    });
    expect(Math.max(...lives.map((b) => b.tended))).toBeGreaterThan(2);
  }, 90_000);
});
