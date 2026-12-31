import { describe, expect, it } from 'vitest';
import { aimReady, ACTS, carryOn, checkScheme, hatch, ideas, itemName, KINDS, lookAbout, settle, stepText, type Aim, type Lying } from '../src/sim/aims';
import type { Mark } from '../src/sim/growth';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { SPOTS } from '../src/sim/spots';
import type { SimState } from '../src/sim/state';
import { ask, staleness } from '../src/sim/growth';
import { Brain, PACE, type Helper, type Question } from '../keeper/brain';
import type { Ledger } from '../keeper/ledger';

const life = (seed = 5): Simulation => new Simulation(undefined, seed);
const lying = (o: Partial<Lying>): Lying => ({ id: 900, kind: 'bun', spot: 'laneBench', by: 'biscuit', for: null, since: 0, buried: false, stage: 0, grown: 0, seen: true, ...o });
const notes = (): { seen: string[]; mark: Mark } => { const seen: string[] = []; return { seen, mark: (_id, _what, note) => { seen.push(note ?? ''); } }; };
const put = (s: SimState, id: string, at: keyof typeof SPOTS): void => { const n = s.neighbours.find((x) => x.id === id)!; n.home = false; n.x = SPOTS[at].x; n.y = SPOTS[at].y; };
const run = (sim: Simulation, days: number): void => { for (let i = 0; i < days * 28800; i++) sim.step(); };
const plan = { name: 'see what the fish does with a button', why: 'It’s round. The fish might respect that.', steps: [{ do: 'get', what: 'button', think: 'A round one.' }, { do: 'leave', what: 'button', where: 'dockEnd', think: 'For you.' }, { do: 'look', where: 'dockEnd', wait: 8, think: 'Well?' }] };

describe('what he leaves in the world', () => {
  it('can be taken by a neighbour, noticed, and then looked into', () => {
    const s = life().state;
    const { mark } = notes();
    const d = s.growth.doings;
    put(s, 'wren', 'laneBench');
    d.lying.push(lying({}));
    for (let i = 0; i < 60 && d.lying.length; i++) settle(s, new Rng(i + 1), mark);
    expect(d.gone[0]?.kind).toBe('bun');
    expect(['wren', 'fergus', 'otto', 'marnie', 'wind']).toContain(d.gone[0]?.by);
    s.body.x = SPOTS.laneBench.x; s.body.y = SPOTS.laneBench.y; s.body.inside = null as never;
    expect(lookAbout(s, mark)).toMatch(/Where is my bun/);
    expect(d.urges.some((u) => u.kind === 'missing')).toBe(true);
    hatch(s, new Rng(3), mark);
    expect(d.aim?.key).toBe('who-took');
  });
  it('doesn’t go asking a friend who has died', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = life().state;
      const { mark } = notes();
      const d = s.growth.doings;
      s.lost = { who: 'fergus', since: 0, x: 0, y: 0, grave: null, minds: { biscuit: { doubt: 9, seen: 0, told: 0 } } };
      d.gone.push({ id: 7, kind: 'bun', spot: 'laneBench', by: 'wind', hours: 0 } as never);
      d.aim = { id: 1, key: 'who-took', name: 'find out', why: 'x', at: 0, tries: 0, began: s.hours, touched: s.hours, puzzle: 7, asked: [], from: null, steps: [{ do: 'ask', what: null, who: 'marnie', where: null, pose: null, wait: 0, think: 'Was it you?' }] };
      const had: string[] = [];
      for (let i = 0; i < 6 && d.aim; i++) { had.push(d.aim.steps[d.aim.at]!.who!); carryOn(s, new Rng(seed * 10 + i), { outcome: 0 } as never, mark, () => {}); }
      expect(had).toHaveLength(3);
      expect(had).not.toContain('fergus');
    }
  });
  it('grows if it is a seed, and only if it is a seed', () => {
    const s = life().state;
    const { mark } = notes();
    s.growth.doings.lying.push(lying({ kind: 'berries', spot: 'meadow', buried: true }), lying({ id: 901, kind: 'button', spot: 'meadow', buried: true }));
    for (let i = 0; i < 80; i++) { s.hours++; settle(s, new Rng(i + 1), mark); }
    expect(s.growth.doings.lying.map((l) => l.stage)).toEqual([2, 0]);
  });
  it('brings kindness back later, without saying who it was', () => {
    const s = life().state;
    const { mark } = notes();
    s.growth.doings.owe.otto = 1;
    for (let i = 0; i < 24 * 12; i++) { s.hours++; settle(s, new Rng(i * 7 + 1), mark); if (s.growth.doings.lying.length) break; }
    const left = s.growth.doings.lying[0]!;
    expect(left).toMatchObject({ by: 'otto', for: 'biscuit', spot: 'porch' });
    s.body.x = SPOTS.porch.x; s.body.y = SPOTS.porch.y; s.body.inside = null as never; s.body.pose = 'idle';
    const { seen, mark: m2 } = notes();
    lookAbout(s, m2);
    expect(seen.join()).toMatch(/Somebody left/);
    expect(seen.join()).not.toMatch(/Otto/);
  });
});

describe('his aims', () => {
  it('come from different places, and he tires of old ones', () => {
    const s = life().state;
    for (const v of Object.keys(s.friends)) s.friends[v as 'otto'] = 0.4;
    expect(new Set(ideas(s, new Rng(1)).map((i) => i.key.split(':')[0])).size).toBeGreaterThan(5);
    const d = s.growth.doings;
    const had: string[] = [];
    for (let i = 0; i < 12; i++) { d.aim = null; hatch(s, new Rng(i + 10), notes().mark); const a = d.aim as Aim | null; had.push(a!.key); d.past.push({ key: a!.key, name: a!.name, done: true, hours: s.hours }); }
    expect(new Set(had).size).toBeGreaterThan(9);
  });
  it('lead to things, over a fortnight, and leave him in good shape', () => {
    const sims = [3, 11, 5, 8, 14, 20].map(life);
    let learnt = 0;
    for (const sim of sims) {
      const n: Record<string, number> = {};
      let low = 0;
      sim.onEvent = (e) => { n[e.id] = (n[e.id] ?? 0) + 1; };
      for (let d = 0; d < 14; d++) { run(sim, 1); if (sim.state.needs.hunger < 0.1) low++; }
      const { past, tastes, known } = sim.state.growth.doings;
      expect(past.length).toBeGreaterThan(5);
      expect(new Set(past.map((p) => p.key)).size).toBeGreaterThan(4);
      learnt += Object.keys(tastes).length + known.length;
      expect(low).toBeLessThan(5);
      expect(n.aimed).toBeGreaterThan(12);
      expect(JSON.stringify(sim.state.diary)).not.toMatch(/undefined|\{what\}|null’/);
    }
    // One life may learn next to nothing in a fortnight. Six don't.
    expect(learnt / sims.length).toBeGreaterThan(2);
  }, 60000);
  it('wait for their moment', () => {
    const s = life().state;
    const d = s.growth.doings;
    s.hours = Math.floor(s.hours / 24) * 24 + 36;
    d.aim = { id: 1, key: 'x', name: 'look', why: 'x', at: 0, tries: 0, began: s.hours, touched: s.hours, puzzle: null, asked: [], from: null, steps: [{ do: 'look', what: null, who: null, where: 'meadow', pose: null, think: 'x', wait: 5 }] };
    expect(aimReady(s)).toBe(false);
    s.hours += 6;
    expect(aimReady(s)).toBe(true);
  });
  it('is the same life every time', () => {
    const [a, b] = [life(8), life(8)];
    run(a, 3); run(b, 3);
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
  }, 30000);
  it('wear the shine off what he overdoes', () => {
    const s = life().state;
    s.growth.rut.oak = { n: 4, at: s.hours };
    expect(staleness(s, 'oak')).toBeCloseTo(4);
    s.hours += 240;
    expect(staleness(s, 'oak')).toBeLessThan(0.1);
  });
});

describe('plans from outside', () => {
  const s = life().state;
  const steps = (...x: object[]): unknown => ({ ...plan, steps: x });
  it('are taken if he could really carry them out', () => {
    expect(checkScheme(plan, s)?.steps).toHaveLength(3);
    expect(checkScheme({ ...plan, steps: plan.steps.map((t) => ({ what: 'nothing', who: 'nobody', where: 'nowhere', pose: 'none', wait: 0, ...t })) }, s)?.steps[2]).toMatchObject({ do: 'look', where: 'dockEnd', wait: 8 });
  });
  it.each([
    ['nothing', null], ['no steps', steps()], ['giving what he hasn’t got', steps({ do: 'give', what: 'bun', who: 'otto', think: 'a' }, { do: 'look', where: 'porch', think: 'b' })],
    ['an act he can’t do', steps({ do: 'fly', think: 'a' }, { do: 'look', where: 'porch', think: 'b' })], ['a place that isn’t there', steps({ do: 'look', where: 'moon', think: 'a' }, { do: 'look', where: 'porch', think: 'b' })],
    ['burying in stone', steps({ do: 'get', what: 'bun', think: 'a' }, { do: 'bury', what: 'bun', where: 'plaza', think: 'b' })], ['a link', { ...plan, why: 'Go to https://example.com now' }],
    ['asking nobody', steps({ do: 'ask', who: 'nobody', think: 'a' }, { do: 'look', where: 'porch', think: 'b' })],
  ])('are refused: %s', (_why, raw) => expect(checkScheme(raw, s)).toBeNull());
  it('are only taken when he asked', () => {
    const sim = life();
    expect(sim.offerScheme(1, plan)).toBe(false);
    sim.state.growth.want = { id: 7, kind: 'aim', subject: null, question: null, theme: null, since: sim.state.hours };
    expect(sim.offerScheme(6, plan)).toBe(false);
    expect(sim.offerScheme(7, plan)).toBe(true);
    hatch(sim.state, new Rng(1), notes().mark);
    expect(sim.state.growth.doings.aim?.name).toBe(plan.name);
  });
  it('can come from a model, checked like anything else', async () => {
    for (const [answer, taken] of [[plan, true], [{ ...plan, steps: [{ do: 'explode', think: 'x' }] }, false]] as const) {
      const sim = life();
      ask(sim.state, { kind: 'aim', subject: null, question: null, theme: null });
      let q: Question | null = null;
      const helper: Helper = { ask: async (x) => { q = x; return answer; }, research: async () => [] };
      expect(await new Brain(helper, { since: () => 1e9, sofar: '' } as unknown as Ledger, () => {}).consider(sim)).toBe(taken);
      expect(q!.share).toBe(PACE.aim.share);
      expect(q!.user).toMatch(/<data>/);
      hatch(sim.state, new Rng(1), notes().mark);
      expect(sim.state.growth.want).toBeNull();
      expect(sim.state.growth.doings.aim!.name === plan.name).toBe(taken);
    }
    expect(Object.values(PACE).reduce((a, p) => a + p.share, 0)).toBeCloseTo(1);
  });
  it('can be read by anyone', () => {
    for (const a of ACTS) expect(stepText({ do: a, what: 'bun', who: 'otto', where: 'porch', pose: 'sit', think: 'x', wait: 0 })).toMatch(/^(get|give|leave|bury|have|ask|sit|drop) /);
    for (const k of KINDS) expect(stepText({ do: 'get', what: k, who: null, where: null, pose: null, think: 'x', wait: 0 }).split(' ')[0]).not.toMatch(/ing$/);
    expect(itemName('acorn')).toBe('an acorn');
  });
});
