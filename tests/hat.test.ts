import { describe, expect, it } from 'vitest';
import { answer, newChat } from '../src/talk';
import { canHang, canSew, HAT, hang, nextHat, newHat, PEG, sew, sewn, speakOfHat, spotPeg, stepHat, type Cut } from '../src/sim/hat';
import { walkable } from '../src/sim/path';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { SPOTS } from '../src/sim/spots';
import type { SimState } from '../src/sim/state';

const nothing = (): void => {};
const good: Cut = { dye: 'moss', stitches: 'tiny', brim: 'narrow' };
/** Fergus is buried, and Biscuit knows, and is thinking about his hat. */
const after = (seed = 1): Simulation => {
  const sim = new Simulation(undefined, seed);
  for (let i = 0; i < 400; i++) sim.step();
  const s = sim.state;
  const minds = Object.fromEntries((['biscuit', 'marnie', 'otto', 'wren'] as const).map((w) => [w, { doubt: 10, seen: 0, told: 0 }]));
  s.lost = { who: 'fergus', since: 0, x: 1500, y: 862, grave: { x: 1580, y: 1150, hours: 1, by: ['wren'] }, minds } as SimState['lost'];
  Object.assign(s.neighbours.find((n) => n.id === 'fergus')!, { down: 'buried', x: 1580, y: 1150, home: false });
  s.growth.past.push('fergus’s ferry hat');
  Object.assign(s.growth.stuff, { cloth: 14, string: 14 });
  return sim;
};
const by = (s: SimState): void => { s.hours = Math.floor(s.hours / 24) * 24 + 12; Object.assign(s.body, { x: PEG.x + 20, y: PEG.y + 20, pose: 'walk', inside: null }); };

describe('the hat for Fergus', () => {
  it('starts with an empty peg, which he only notices if it means something to him', () => {
    expect(walkable(SPOTS.peg)).toBe(true);
    const s = after().state;
    by(s);
    s.growth.past = [];
    expect(spotPeg(s, nothing)).toBeNull();
    s.growth.past = ['fergus’s ferry hat'];
    const lost = s.lost;
    s.lost = null;
    expect(spotPeg(s, nothing)).toBeNull();
    s.lost = lost;
    expect(spotPeg(s, nothing)).toMatch(/peg/);
    expect(spotPeg(s, nothing)).toBeNull();
    expect(canSew(s)).toBe(true);
  });
  it('comes out according to how it is made', () => {
    expect(sewn(good, 0.1)).toBe(3);
    expect(sewn({ ...good, dye: 'ivy' }, 1)).toBe(0);
    expect(sewn({ ...good, stitches: 'big' }, 0.1)).toBe(1);
    expect(sewn({ ...good, brim: 'wide' }, 0.1)).toBe(2);
  });
  it('always gets there, changing one thing at a time', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = after().state;
      s.growth.hat.found = true;
      s.growth.skills.building = 0;
      const r = new Rng(seed);
      for (let i = 0; i < 12 && canSew(s); i++) sew(s, r, nothing, nothing);
      expect(canHang(s)).toBe(true);
    }
    const h = { ...newHat(), goes: [{ c: { ...good, stitches: 'big' as const }, q: 1, hours: 0 }] };
    for (let i = 0; i < 20; i++) { const c = nextHat(h, new Rng(i)); expect((Object.keys(HAT) as (keyof Cut)[]).filter((k) => c[k] !== h.goes[0]!.c[k])).toHaveLength(1); }
  });
  it('is seen by whoever passes, and each of them tells him something once', () => {
    const s = after().state;
    const h = s.growth.hat;
    h.found = true;
    h.ready = good;
    hang(s, nothing, nothing);
    by(s);
    s.body.x = 300;
    const r = new Rng(1);
    for (const n of s.neighbours) if (!n.down) Object.assign(n, { x: PEG.x, y: PEG.y + 60, home: false });
    stepHat(s, r, nothing, nothing);
    expect(Object.keys(h.seen).sort()).toEqual(['marnie', 'otto', 'wren']);
    s.hours += 48;
    for (let i = 0; i < 4000; i++) { h.fallen = false; stepHat(s, r, nothing, nothing); }
    expect(h.beside).toHaveLength(3);
    const said: string[] = [];
    for (const who of ['marnie', 'otto', 'wren', 'marnie', 'fergus'] as const) speakOfHat(s, who, (_, t) => { said.push(t); }, nothing);
    expect(said).toHaveLength(3);
    expect(said[2]).toMatch(/everybody/i);
    by(s);
    const found: string[] = [];
    for (let i = 0; i < 5; i++) stepHat(s, r, (_, t) => { found.push(t); }, nothing);
    expect(found).toHaveLength(3);
    expect(answer('where is the hat?', s, newChat())).toMatch(/well|talked/);
  });
  it('gets put back when the wind has had it', () => {
    const s = after().state;
    s.growth.hat.ready = good;
    hang(s, nothing, nothing);
    expect(canHang(s)).toBe(false);
    s.growth.hat.fallen = true;
    expect(canHang(s)).toBe(true);
    hang(s, nothing, nothing);
    expect(s.growth.hat).toMatchObject({ fallen: false, righted: 1 });
  });
  it('is made and hung up by him alone, in his own time', () => {
    const sim = after(2);
    for (let i = 0; i < 20 * 60 * 24 * 14; i++) sim.step();
    for (const m of Object.values(sim.state.folk!)) expect((m.timesDone.stitch ?? 0) + (m.timesDone.hang ?? 0)).toBe(0);
    expect(sim.state.growth.hat.up).not.toBeNull();
  }, 60_000);
});
