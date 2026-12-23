import { describe, expect, it } from 'vitest';
import { CELL, findPath, taken, walkable, type Thing } from '../src/sim/path';
import { Simulation } from '../src/sim/simulation';
import { DOORS, SPOTS } from '../src/sim/spots';
import { BEDS, BENCHES, BUCKET, LAMPS, OAK, SCARECROW, STALLS, TABLES, TELESCOPE, WELL, WORLD, type Pt } from '../src/sim/town';

const outdoors = Object.values(SPOTS).filter((s) => !('in' in s));

describe('solid things', () => {
  it('cannot be stood in', () => {
    for (const p of [WELL, TELESCOPE, SCARECROW, BUCKET, OAK, ...LAMPS, ...TABLES, ...BENCHES, ...STALLS, ...BEDS.map((b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 }))])
      expect(walkable({ x: p.x, y: p.y - 4 }), `${p.x},${p.y}`).toBe(false);
  });
  it('leave nowhere on the map to be stuck in', () => {
    const [cols, rows] = [Math.ceil(WORLD.w / CELL), Math.ceil(WORLD.h / CELL)];
    const open = (c: number, r: number): boolean => walkable({ x: (c + 0.5) * CELL, y: (r + 0.5) * CELL });
    const start = Math.floor(SPOTS.plaza.y / CELL) * cols + Math.floor(SPOTS.plaza.x / CELL);
    const seen = new Set([start]);
    for (const i of seen) for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [c, r] = [(i % cols) + dc, Math.floor(i / cols) + dr];
      if (open(c, r)) seen.add(r * cols + c);
    }
    let all = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (open(c, r)) all++;
    expect(seen.size).toBe(all);
  });
  it('never wall him in, however much he builds round himself', () => {
    const ring: Thing[] = Array.from({ length: 14 }, (_, i) => ({ x: 1000 + Math.cos((i / 14) * Math.PI * 2) * 110, y: 720 + Math.sin((i / 14) * Math.PI * 2) * 90 }));
    for (const to of [...outdoors, ...Object.values(DOORS)]) if (to !== SPOTS.meadow) {
      expect(findPath(SPOTS.meadow, to, ring).at(-1)).toEqual({ x: to.x, y: to.y });
      expect(findPath(to, SPOTS.meadow, ring).at(-1)).toEqual({ x: 1000, y: 720 });
    }
  });
  it('are walked round even when the way through is much shorter', () => {
    const row: Thing[] = [800, 890, 980, 1070, 1160].map((x) => ({ x, y: 710 }));
    const route = [{ x: 980, y: 670 }, ...findPath({ x: 980, y: 670 }, { x: 980, y: 760 }, row)];
    expect(route.at(-1)).toEqual({ x: 980, y: 760 });
    for (let i = 1; i < route.length; i++) for (let k = 0; k <= 1; k += 0.01) {
      const p = { x: route[i - 1]!.x + (route[i]!.x - route[i - 1]!.x) * k, y: route[i - 1]!.y + (route[i]!.y - route[i - 1]!.y) * k };
      expect(row.some((r) => Math.abs(p.x - r.x) < 40 && Math.abs(p.y - r.y + 4) < 3), `${p.x | 0},${p.y | 0}`).toBe(false);
    }
  });
  it('are walked round by everyone, all day long', () => {
    const sim = new Simulation(undefined, 6);
    const thing = { id: 900, x: 1000, y: 690, wear: 0, love: 0.5, uses: 1, stock: 0, quality: 0.8, made: 9, fans: [], powers: ['show' as const], design: { name: 'the Big Box', purpose: 'being in the way', parts: [{ shape: 'box' as const, x: 0, y: 0, w: 80, h: 30, colour: 'red' as const, moves: false }] } };
    sim.state.growth.creations.push(thing);
    let still = 0;
    let longest = 0;
    let was: Pt = { x: 0, y: 0 };
    let walked = 0;
    for (let i = 0; i < 24 * 1200 * 3; i++) {
      sim.step();
      const s = sim.state;
      const walking = s.doing?.stage === 'walk' && !s.aside;
      still = walking && s.body.x === was.x && s.body.y === was.y ? still + 1 : 0;
      longest = Math.max(longest, still);
      was = { x: s.body.x, y: s.body.y };
      if (walking && !s.body.inside) {
        walked++;
        // Cutting a corner by a pixel is fine. Being inside something isn't.
        if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => walkable({ x: s.body.x + x!, y: s.body.y + y! }))) throw new Error(`in something solid at ${s.body.x | 0},${s.body.y | 0}`);
        if (s.doing!.thing !== 900 && Math.abs(s.body.x - thing.x) < 40 && s.body.y > thing.y - 6 && s.body.y < thing.y) throw new Error('walked through what he made');
      }
    }
    expect(walked).toBeGreaterThan(1000);
    expect(longest).toBeLessThan(20);
    expect(taken({ x: thing.x, y: thing.y }, sim.state.growth.creations)).toBe(true);
  });
});
