import { describe, expect, it } from 'vitest';
import { answer, newChat } from '../src/talk';
import { canFly, canMake, flight, flyKite, KITE, leaveKite, makeKite, newKites, nextKite, PAPERS, spotPapers, windFor, type KiteShape } from '../src/sim/kite';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { SPOTS } from '../src/sim/spots';
import { walkable } from '../src/sim/path';
import { windAt } from '../src/sim/weather';

const good: KiteShape = { shape: 'diamond', tail: 'short', size: 'middling' };
const keen = (seed = 1): Simulation => {
  const sim = new Simulation(undefined, seed);
  for (let i = 0; i < 100; i++) sim.step();
  sim.state.growth.past.push('paper kites');
  return sim;
};

describe('kites', () => {
  it('fly on wind, need a tail to be steady, and can be too big for the day', () => {
    expect(flight(good, 0.3, 0.1).q).toBe(0);
    expect(flight(good, 0.3, 0.55).q).toBeGreaterThanOrEqual(3);
    expect(flight({ ...good, shape: 'square', tail: 'none' }, 0.3, 0.6).q).toBe(2);
    expect(flight({ ...good, shape: 'square', tail: 'long' }, 0.3, 0.6).q).toBeGreaterThan(2);
    expect(flight({ ...good, size: 'big', tail: 'long' }, 0.3, 0.98).torn).toBe(true);
    // Every shape can be made to work on some day, so nothing he likes the look of is hopeless.
    for (const shape of KITE.shape) expect(Math.max(...KITE.tail.flatMap((tail) => KITE.size.map((size) => flight({ shape, tail, size }, 0.4, 0.75).q)))).toBeGreaterThanOrEqual(4);
  });
  it('have some wind about half the time, and hardly any in fog', () => {
    const w = Array.from({ length: 2000 }, (_, i) => windAt({ hours: i / 2, weather: { kind: 'sun', until: 0 } }));
    const windy = w.filter((x) => x > 0.45).length / w.length;
    expect(windy).toBeGreaterThan(0.3);
    expect(windy).toBeLessThan(0.7);
    expect(Math.max(...w)).toBeLessThanOrEqual(1);
    expect(windAt({ hours: 6, weather: { kind: 'fog', until: 0 } })).toBeLessThan(windAt({ hours: 6, weather: { kind: 'cloud', until: 0 } }));
  });
  it('are his own discovery: only if he cares about them, and only by walking past the papers', () => {
    expect(walkable(SPOTS.libraryPapers)).toBe(true);
    const sim = keen();
    const s = sim.state;
    const notes: string[] = [];
    const mark = (_: string, what: string): void => { notes.push(what); };
    s.body.inside = null;
    s.growth.stuff.wood = 9; s.growth.stuff.string = 9;
    expect(canMake(s)).toBe(false);
    Object.assign(s.body, { x: PAPERS.x + 400, y: PAPERS.y, pose: 'walk' });
    expect(spotPapers(s, mark)).toBeNull();
    Object.assign(s.body, { x: PAPERS.x + 40, y: PAPERS.y + 30 });
    s.growth.past = [];
    expect(spotPapers(s, mark)).toBeNull();
    s.growth.past = ['paper kites'];
    expect(spotPapers(s, mark)).toMatch(/Paper/);
    expect(spotPapers(s, mark)).toBeNull();
    expect(notes).toHaveLength(1);
    expect(canMake(s)).toBe(true);
  });
  it('change by one thing at a time, and never back to what he knows is wrong', () => {
    const k = newKites();
    k.goes = [{ r: { ...good, tail: 'none' }, care: 0.3, where: 'meadow', wind: 0.6, hours: 0, q: 2, torn: false }];
    const r = new Rng(3);
    for (let i = 0; i < 40; i++) { const n = nextKite(k, r); expect((Object.keys(KITE) as (keyof KiteShape)[]).filter((x) => n[x] !== k.goes[0]!.r[x]).length).toBe(1); }
    k.known.push({ key: 'tail', text: '' });
    for (let i = 0; i < 40; i++) expect(nextKite(k, r).tail).not.toBe('none');
  });
  it('teach him to wait for the wind, get eaten by the oak, and come back', () => {
    const sim = keen();
    const s = sim.state;
    const k = s.growth.kites;
    const r = new Rng(1);
    const say = (): void => {};
    k.found = true;
    s.growth.stuff.wood = s.growth.stuff.string = 14;
    makeKite(s, r, say, say);
    expect(s.growth.stuff.wood).toBe(12);
    k.kite!.r = good;
    const at = (test: (w: number) => boolean): void => { s.weather.kind = 'sun'; while (!test(windFor(s, k.where))) s.hours += 0.5; };
    at((w) => w < 0.2);
    expect(canFly(s)).toBe(true);
    flyKite(s, r, say, say);
    expect(k.known.map((x) => x.key)).toContain('wind');
    expect(k.redo).toBe(false);
    k.where = 'meadow';
    at((w) => w < 0.3);
    expect(canFly(s)).toBe(false);
    for (let i = 0; i < 40 && !k.oak; i++) { k.kite = { r: good, care: 0.4 }; k.redo = false; k.where = 'oakShade'; at((w) => w > 0.6); flyKite(s, r, say, say); s.hours += 1; }
    expect(k.oak).not.toBeNull();
    expect(k.kite).toBeNull();
    k.where = 'hilltop';
    for (let i = 0; i < 30; i++) { k.kite = { r: good, care: 0.4 }; k.redo = false; flyKite(s, r, say, say); expect(k.where).not.toBe('oakShade'); }
    k.kite = null;
    k.oak!.down = true;
    Object.assign(s.body, { ...SPOTS.oakRoots, inside: null, pose: 'walk' });
    expect(spotPapers(s, say)).toMatch(/gave it back/);
    expect(k.kite).not.toBeNull();
    expect(answer('how is your kite?', s, newChat())).toMatch(/diamond|found|kite/i);
  });
  it('one that has flown may be left for Fergus, once he understands, and only once', () => {
    const sim = keen();
    const s = sim.state;
    const k = s.growth.kites;
    const say = (): void => {};
    const best = (): void => { k.kite = { r: good, care: 0.4 }; k.goes = [{ r: good, care: 0.4, where: 'hilltop', wind: 0.7, hours: 1, q: 4, torn: false }]; };
    const go = (): void => { const r = new Rng(5); for (let i = 0; i < 30; i++) leaveKite(s, r, say, say); };
    best(); go();
    expect(k.left).toBeNull();
    s.lost = { who: 'fergus', since: 0, x: 0, y: 0, grave: { x: 1580, y: 1150, hours: 1, by: [] }, minds: { biscuit: { doubt: 4, seen: 0, told: 0 } } };
    go();
    expect(k.left).toBeNull();
    s.lost.minds.biscuit!.doubt = 9;
    go();
    expect(k.left).not.toBeNull();
    expect(k.kite).toBeNull();
    best(); go();
    expect(k.kite).not.toBeNull();
  });
  it('get flown by somebody who cares about them, and by nobody else in town', () => {
    const flown = [1, 2].map((seed) => {
      const sim = keen(seed);
      for (let i = 0; i < 20 * 60 * 24 * 25; i++) sim.step();
      for (const m of Object.values(sim.state.folk!)) expect((m.timesDone.kite ?? 0) + (m.timesDone.fly ?? 0)).toBe(0);
      expect(sim.state.growth.kites.made).toBeGreaterThan(0);
      return sim.state.growth.kites.flown;
    });
    expect(Math.max(...flown)).toBeGreaterThan(2);
  }, 60_000);
});
