import { describe, expect, it } from 'vitest';
import { firstDay, plan } from '../keeper/plan';
import { attempt, BRINGS, entranced, flood, goneMissing, lampsOut, planText, possible, shut, TIMES, WAYS, wellFacts, type Calling, type Rite } from '../src/sim/calling';
import { pulse } from '../src/sim/heart';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import type { SimState } from '../src/sim/state';
import { newBelow } from '../src/sim/well';
import type { LifeFile } from '../src/timeline';

const DAY = 20 * 60 * 24;
/** A town where Fergus is buried and the well has something in it. */
function town(seed = 4): Simulation {
  const sim = new Simulation(undefined, seed);
  for (let i = 0; i < DAY * 2; i++) sim.step();
  expect(sim.offerCalling()).toBe(false);
  expect(sim.offerDeath('fergus')).toBe(true);
  for (let i = 0; i < DAY * 12 && !sim.state.lost?.grave; i++) sim.step();
  sim.state.below ??= newBelow(sim.state.hours);
  expect(sim.offerCalling()).toBe(true);
  return sim;
}
const base = JSON.stringify(town().save());
const fresh = (rng = 0): Simulation => { const s = JSON.parse(base) as SimState; s.rng = (s.rng + rng) >>> 0; return new Simulation(s); };
const others = (x: Rite): Rite => ({ bring: BRINGS.find((b) => b !== x.bring)!, when: TIMES.find((b) => b !== x.when)!, way: WAYS.find((b) => b !== x.way)! });
const well = (sim: Simulation): Calling => sim.state.calling!;
const ways = { mark: () => undefined, think: () => undefined } as never;
const answered = (c: Calling): boolean => possible(c).some((x) => x.bring === c.rite.bring && x.when === c.rite.when && x.way === c.rite.way);

describe('the thing in the well', () => {
  it('starts once, and not before Fergus is in the ground', () => {
    const sim = fresh();
    expect(sim.offerCalling()).toBe(false);
    expect(new Simulation(undefined, 4).state.calling).toBeUndefined();
  });
  it('goes the same way every time, and carries on from where it was saved', () => {
    const [a, b] = [fresh(), fresh()];
    for (const x of [a, b]) well(x).wake = 0.5;
    for (let i = 0; i < DAY * 2; i++) a.step();
    let c = b;
    for (let i = 0; i < DAY * 2; i++) { if (i === DAY + 77) c = new Simulation(JSON.parse(JSON.stringify(c.save())) as SimState); c.step(); }
    expect(JSON.stringify(c.save())).toBe(JSON.stringify(a.save()));
  });
  it('gives him clues that are true, never tells him the answer, and always leaves it possible', () => {
    for (const seed of [1, 2]) {
      const sim = fresh(seed * 7919);
      const c = well(sim);
      c.wake = 0.3;
      let leaked = false;
      for (let i = 0; i < DAY * 24; i++) {
        sim.step();
        if (i % 1200) continue;
        for (const k of c.clues) expect(c.rite[k.part] === k.what).toBe(k.yes);
        expect(answered(c)).toBe(true);
        if (c.solved === null && wellFacts(sim.state).some((f) => f.includes(planText(c.rite)))) leaked = true;
      }
      expect(leaked).toBe(false);
      expect(c.pages.length).toBeGreaterThan(1);
      expect(c.facts.length).toBeGreaterThan(4);
      expect(c.lure.what).not.toBe(c.rite[c.lure.part]);
    }
  });
  it('walks them out of their houses at night, and sends them home again', () => {
    const sim = fresh();
    well(sim).wake = 0.45;
    let walked = 0;
    for (let i = 0; i < DAY * 8; i++) { sim.step(); if (i % 100 === 0) walked += sim.state.neighbours.filter((n) => entranced(sim.state, n.id) && !n.home).length; }
    expect(walked).toBeGreaterThan(10);
    expect(sim.state.neighbours.every((n) => !entranced({ ...sim.state, hours: 12 }, n.id))).toBe(true);
  });
  it('takes people, shuts their shops, and never takes the last of them', () => {
    const sim = fresh();
    const c = well(sim);
    // It tries again however often he pulls somebody back.
    for (let i = 0; i < DAY * 30 && c.taken.length < 2; i++) { if (i % DAY === 0) { c.wake = Math.min(0.9, Math.max(c.wake, 0.8)); c.plan = null; c.solved = null; c.patience = 0; } sim.step(); if (c.solved !== null) break; }
    if (c.solved === null) expect(c.taken.length).toBe(2);
    for (const t of c.taken) {
      expect(goneMissing(sim.state, t.who)).toBe(true);
      expect(sim.state.neighbours.find((n) => n.id === t.who)!.home).toBe(true);
    }
    expect(shut(sim.state, 'bakery')).toBe(goneMissing(sim.state, 'marnie'));
    expect(lampsOut(sim.state)).toBeGreaterThan(100);
  });
  it('gets worse if he is wrong, and gives everyone back if he is right', () => {
    const sim = fresh();
    const s = sim.state;
    const c = well(sim);
    Object.assign(c, { wake: 0.7, taken: [{ who: 'marnie', hours: s.hours - 30, known: true }] });
    const marnie = s.neighbours.find((n) => n.id === 'marnie')!;
    Object.assign(marnie, { home: true, down: 'taken' });
    // Nobody falls out with someone who isn't there.
    s.growth.heart.seen.marnie = s.hours - 24 * 12;
    s.growth.heart.rifts.marnie = { at: s.hours - 24 * 20, side: 'his', about: 'buns', shy: 0, tries: 0 };
    pulse(s, new Rng(1), (() => { throw new Error('said something'); }) as never);
    expect([s.growth.heart.rifts.marnie, s.growth.heart.seen.marnie]).toEqual([undefined, s.hours]);
    c.plan = { ...others(c.rite), night: 0 };
    attempt(s, new Rng(1), ways);
    expect(c.tries.at(-1)!.went).toBe('worse');
    expect(c.wake).toBeGreaterThan(0.7);
    c.plan = { ...others(c.rite), bring: c.rite.bring, night: 0 };
    attempt(s, new Rng(1), ways);
    expect(c.tries.at(-1)!.went).toBe('stirred');
    expect(answered(c)).toBe(true);
    c.plan = { ...c.rite, night: 0 };
    attempt(s, new Rng(1), ways);
    expect([c.solved, c.taken.length, c.back]).toEqual([s.hours, 0, ['marnie']]);
    expect([marnie.home, marnie.down]).toEqual([false, undefined]);
    expect(c.wake).toBeLessThan(0.2);
    expect(wellFacts(s).join()).toContain(planText(c.rite));
    for (let i = 0; i < DAY * 6; i++) sim.step();
    expect(c.kept).toBeGreaterThan(2);
    expect(c.wake).toBeLessThan(0.2);
  });
  it('comes up for good if nobody stops it, and he lives on', () => {
    const sim = fresh();
    const c = well(sim);
    c.wake = 0.9995;
    for (let i = 0; i < DAY * 3 && c.drowned === null; i++) { c.plan = null; sim.step(); }
    expect(c.drowned).not.toBeNull();
    const water = flood(sim.state);
    for (let i = 0; i < DAY * 4; i++) sim.step();
    expect(flood(sim.state)).toBe(water);
    expect(shut(sim.state, 'market')).toBe(true);
    expect(sim.state.needs.energy).toBeGreaterThan(0);
    expect(well(sim).walkers).toEqual([]);
  });
  it('is started by the keeper once, a good while after the funeral', async () => {
    const now = 1_800_000_000_000;
    const make = (ago: number): LifeFile => {
      const file = firstDay(now);
      const s = JSON.parse(base) as SimState;
      delete s.calling;
      s.lost!.grave!.hours = s.hours - 24 * ago;
      file.state = s;
      return file;
    };
    const run = (file: LifeFile): Promise<LifeFile> => plan(file, { rules: 'x', now, help: () => null, settled: 0 });
    const [soon, late] = await Promise.all([run(make(2)), run(make(30))]);
    expect(soon.gifts.filter((g) => g.kind === 'calling')).toHaveLength(0);
    expect(late.gifts.filter((g) => g.kind === 'calling')).toHaveLength(1);
    const again = await run(structuredClone(late));
    expect(again.gifts.filter((g) => g.kind === 'calling')).toHaveLength(1);
  });
});
