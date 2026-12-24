import { describe, expect, it } from 'vitest';
import { drop, FIRST, flow, habit, HIGH, light, MOUTH, quicken, still, under, water, WIDE, type Deep } from '../src/sim/deep';
import { mull, askLocal, type LocalSend } from '../keeper/local';
import { Simulation } from '../src/sim/simulation';
import { alike, below, goesDown, leaning, newBelow, shapeOf, strange } from '../src/sim/well';

const DAY = 20 * 60 * 24;
const pool = (seed = 4): Deep => { const d = still(seed); quicken(d); return d; };
const run = (d: Deep, ticks: number): Deep => { for (let i = 0; i < ticks; i++) { if (i % 400 === 0) drop(d, 20); flow(d, { shake: i % 400 < 30 ? 8 : 0, light: i % 1440 < 900 ? 12 : 0 }); } return d; };

describe('the water under the well', () => {
  it('has nothing in it until something goes down', () => {
    const d = still(1);
    run(d, 500);
    expect([d.all.length, d.born]).toEqual([0, 0]);
  });
  it('goes the same way every time, and carries on from where it was saved', () => {
    const a = run(pool(), 3000);
    expect(JSON.stringify(run(pool(), 3000))).toBe(JSON.stringify(a));
    const saved = JSON.parse(JSON.stringify(a)) as Deep;
    expect(JSON.stringify(run(saved, 800))).toBe(JSON.stringify(run(a, 800)));
  });
  it('fills with copies of copies, none on top of another or in the rock, and never too many', () => {
    const d = run(pool(), 12_000);
    expect(d.all.length).toBeGreaterThan(20);
    expect(d.all.length).toBeLessThanOrEqual(150);
    expect(Math.max(...d.all.map((c) => c.gen))).toBeGreaterThan(8);
    expect(d.all.every((c) => water(c.x, c.y) && c.code.length > 0 && c.code.length <= 10)).toBe(true);
    expect(new Set(d.all.map((c) => c.y * WIDE + c.x)).size).toBe(d.all.length);
    expect(d.all.some((c) => JSON.stringify(c.code) !== JSON.stringify(FIRST))).toBe(true);
    expect(water(-1, 0) || water(0, HIGH)).toBe(false);
  });
  it('can feel him and shine, if that is what they have become', () => {
    const d = still(2);
    quicken(d, [habit('shaking', 3, 'shine')]);
    flow(d, { shake: 0, light: 0 });
    expect(light(d)).toBe(0);
    flow(d, { shake: 9, light: 0 });
    expect(light(d)).toBeGreaterThan(5);
    expect(under(d)).toBeGreaterThan(5);
  });
});

describe('Biscuit and the well', () => {
  const at = (hours = 21.5): Simulation => {
    const sim = new Simulation(undefined, 5);
    const s = sim.state;
    s.hours = 240 + hours; s.weather.kind = 'sun';
    Object.assign(s.body, { x: 1120, y: 787, inside: null, pose: 'idle' });
    return sim;
  };
  it('changes nothing at all until it is opened', () => {
    const s = at().state;
    goesDown(s, 'coin', false);
    expect(below(s, () => {})).toBe(null);
    expect([s.below ?? null, strange(s), leaning(s, { x: 1120, y: 787 })]).toEqual([null, [], 1]);
  });
  it('opens once, and begins with something of his', () => {
    const sim = at();
    expect([sim.offerWell(), sim.offerWell()]).toEqual([true, false]);
    expect(sim.state.below!.deep).toBe(null);
    goesDown(sim.state, 'coin', false);
    expect(sim.state.below!.deep!.all.length).toBe(8);
    expect(sim.state.below!.deep!.lumps).toMatchObject([{ what: 'coin', ...MOUTH }]);
  });
  it('tells him only what is there, and it strikes him according to how he is', () => {
    const met = (change: (s: Simulation['state']) => void) => {
      const sim = at();
      const s = sim.state;
      s.below = newBelow(s.hours);
      goesDown(s, 'coin', false);
      s.below.deep!.all.forEach((c) => { c.code = [habit('always', 0, 'shine')]; });
      flow(s.below.deep!, { shake: 0, light: 0 });
      s.neighbours.forEach((n) => { n.home = true; });
      change(s);
      const seen: string[] = [];
      below(s, (_, what) => { seen.push(what!); });
      return { b: s.below, seen };
    };
    const low = met((s) => { s.needs.comfort = s.needs.energy = s.needs.social = 0.1; s.spirits = -0.6; });
    const well = met((s) => { s.needs.comfort = s.needs.energy = s.needs.social = 0.95; s.spirits = 0.6; });
    expect(low.seen[0]).toMatch(/^There was a light down the well\./);
    expect(low.seen.concat(well.seen).join(' ')).not.toMatch(/scar|afraid|monster|alive|creature|evil|strange/i);
    expect(low.b.wary).toBeGreaterThan(low.b.drawn);
    expect(well.b.drawn).toBeGreaterThan(well.b.wary);
  });
  it('knows the same marks when he sees them again', () => {
    const d = pool();
    expect(alike(shapeOf(d), shapeOf(d) ^ 1)).toBe(true);
    expect(alike(0b1111111, 0b1111111 << 9)).toBe(false);
  });
  it('gives his mind the facts and no more', async () => {
    const sim = new Simulation(undefined, 3);
    while (sim.state.doing?.stage !== 'decide' || (sim.state.growth.will.choice?.could.length ?? 0) < 2) sim.step();
    const heard: string[] = [];
    const send: LocalSend = async (b) => { heard.push(JSON.stringify(b)); return { choices: [{ finish_reason: 'stop', message: { content: '{"choice":1,"thought":"Off I go."}' } }] }; };
    await mull(askLocal(send), sim.state, sim.state.growth.will.choice!);
    sim.state.below = { ...newBelow(sim.state.hours), facts: [{ hours: sim.state.hours, kind: 'light', text: 'There was a light down the well.' }] };
    await mull(askLocal(send), sim.state, sim.state.growth.will.choice!);
    // Two questions for each choice: which, and then what he thinks of it.
    expect(heard.slice(0, 2).join()).not.toMatch(/at_the_well/);
    expect(heard[2]).toMatch(/There was a light down the well/);
    expect(heard.slice(2).join()).not.toMatch(/creature|something lives|alive|evol/i);
    sim.state.below.facts[0]!.hours -= 80;
    expect(strange(sim.state)).toEqual([]);
  });
  it('stays small enough to save, over many days', () => {
    const sim = new Simulation(undefined, 9);
    sim.offerWell();
    goesDown(sim.state, 'coin', false);
    for (let i = 0; i < DAY * 12; i++) sim.step();
    expect(JSON.stringify(sim.state.below).length).toBeLessThan(45_000);
    expect(sim.state.below!.deep!.all.length).toBeGreaterThan(10);
  });
});
