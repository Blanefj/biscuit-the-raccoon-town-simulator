import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { atan2, cos, exp, hypot, pow, sin } from '../src/sim/exact';
import { Simulation } from '../src/sim/simulation';

const LOOSE = ['hypot', 'sin', 'cos', 'tan', 'atan', 'atan2', 'asin', 'acos', 'exp', 'expm1', 'log', 'log2', 'log10', 'log1p', 'pow', 'cbrt', 'sinh', 'cosh', 'tanh'] as const;
const real = Object.fromEntries(LOOSE.map((k) => [k, Math[k]]));
afterEach(() => { Object.assign(Math, real); });

describe('sums that come out the same in every browser', () => {
  it('agree with the usual ones', () => {
    for (let i = -400; i <= 400; i++) {
      const x = i / 17;
      expect(sin(x)).toBeCloseTo(Math.sin(x), 12);
      expect(cos(x)).toBeCloseTo(Math.cos(x), 12);
      if (x >= 0) expect(pow(x, 2.2)).toBeCloseTo(Math.pow(x, 2.2), 8);
      expect(exp(x) / Math.exp(x)).toBeCloseTo(1, 12);
      for (const y of [-9.1, -0.2, 0, 0.4, 33]) { expect(atan2(y, x)).toBeCloseTo(Math.atan2(y, x), 12); expect(hypot(x, y)).toBeCloseTo(Math.hypot(x, y), 12); }
    }
  });
  it('are the only kind his life depends on', () => {
    for (const f of readdirSync('src/sim')) {
      const code = readFileSync(`src/sim/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
      expect(code, f).not.toMatch(new RegExp(`Math\\.(${LOOSE.join('|')})\\b|\\*\\*|localeCompare|toLocale|\\bIntl\\b`));
    }
    const live = (): string => { const s = new Simulation(undefined, 5); for (let i = 0; i < 40_000; i++) s.step(); return JSON.stringify(s.save()); };
    const usual = live();
    for (const k of LOOSE) Math[k] = (() => { throw new Error(`Math.${k}`); }) as never;
    expect(live()).toBe(usual);
  });
});
