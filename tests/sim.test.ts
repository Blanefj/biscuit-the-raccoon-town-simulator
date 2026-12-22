import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatHour } from '../src/sim/clock';
import { findPath, walkable } from '../src/sim/path';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { PLACES } from '../src/sim/town';

describe('foundation', () => {
  it('gives the same random sequence for the same seed', () => {
    const draw = (seed: number) => { const r = new Rng(seed); return Array.from({ length: 50 }, () => r.next()); };
    expect(draw(7)).toEqual(draw(7));
    expect(draw(7)).not.toEqual(draw(8));
  });

  it('passes one in-game day in 24 real minutes', () => {
    const sim = new Simulation();
    const start = sim.state.hours;
    for (let i = 0; i < 24 * 60 * 20; i++) sim.step();
    expect(sim.state.hours - start).toBeCloseTo(24, 5);
  });

  it('formats the hour', () => {
    expect(formatHour(0)).toBe('12:00 am');
    expect(formatHour(13.55)).toBe('1:30 pm');
  });

  it('keeps rendering out of the simulation', () => {
    for (const file of readdirSync('src/sim')) {
      const source = readFileSync(`src/sim/${file}`, 'utf8');
      expect(source, file).not.toMatch(/pixi|\.\.\/render|\.\.\/ui|document\.|window\.|Math\.random|Date\.now/);
    }
  });
});

describe('getting around', () => {
  it('connects every place to every other place without crossing anything solid', () => {
    for (const a of PLACES)
      for (const b of PLACES) {
        if (a === b) continue;
        const route = findPath(a.spot, b.spot);
        expect(route.length, `${a.id} to ${b.id}`).toBeGreaterThan(0);
        expect(route.at(-1), `${a.id} to ${b.id}`).toEqual({ x: b.spot.x, y: b.spot.y });
        let prev: { x: number; y: number } = a.spot;
        for (const p of route) {
          const n = Math.ceil(Math.hypot(p.x - prev.x, p.y - prev.y) / 6);
          for (let i = 1; i <= n; i++) {
            const q = { x: prev.x + ((p.x - prev.x) * i) / n, y: prev.y + ((p.y - prev.y) * i) / n };
            expect(walkable(q), `${a.id} to ${b.id} at ${q.x | 0},${q.y | 0}`).toBe(true);
          }
          prev = p;
        }
      }
  });
});
