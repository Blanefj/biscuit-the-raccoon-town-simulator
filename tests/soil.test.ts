import { describe, expect, it } from 'vitest';
import { offPaving, patches, paving, speckle } from '../src/render/soil';
import { PATHS, PATH_WIDTH, PLAZA } from '../src/sim/town';

describe('the ground in the trial look', () => {
  it('comes out the same every time, and within bounds', () => {
    for (let i = 0; i < 2000; i++) {
      const [x, y] = [i * 7 - 900, i * 13 - 400];
      for (const v of [speckle(x, y, 3), patches(x, y, 30, 1)]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
      expect(Math.abs(paving(x, y))).toBeLessThanOrEqual(1);
      expect(paving(x, y)).toBe(paving(x, y));
    }
  });
  it('keeps the paving to the lanes and the plaza', () => {
    for (const p of PATHS.flat()) expect(offPaving(p.x, p.y)).toBeLessThanOrEqual(-PATH_WIDTH / 2);
    expect(offPaving(PLAZA.x - PLAZA.rx + 4, PLAZA.y)).toBeLessThan(0);
    expect(offPaving(PLAZA.x - PLAZA.rx - 10, PLAZA.y)).toBeGreaterThan(0);
  });
});
