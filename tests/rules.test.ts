import { describe, expect, it } from 'vitest';
import { lean, learned, now, onTrial, ruleText, tinker, toss, TOS, wellbeing, WHENS, type Rule } from '../src/sim/rules';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { NEEDS, type Doing, type SimState } from '../src/sim/state';

const life = (seed = 5): Simulation => new Simulation(undefined, seed);
const rule = (o: Partial<Rule>): Rule => ({ id: 1, when: ['lonely'], to: 'see:otto', more: true, much: 1, worth: 0, tries: 0, born: 0, v: 0, with: 0, without: 0, obeyed: 0, ignored: 0, off: false, ...o });
const lonely = (): SimState => { const s = life().state; s.needs.social = 0.1; return s; };
const none = (): void => {};

describe('his own rules', () => {
  it('tip the scales only when they apply, and only so far', () => {
    const s = lonely();
    s.growth.code.rules = [rule({})];
    expect(lean(s, 'chat', 'otto').by).toBeGreaterThan(1.2);
    expect(lean(s, 'chat', 'wren').by).toBe(1);
    s.needs.social = 0.9;
    expect(lean(s, 'chat', 'otto').by).toBe(1);
    s.needs.social = 0.1;
    s.growth.code.rules = Array.from({ length: 9 }, () => rule({ much: 2 }));
    expect(lean(s, 'chat', 'otto').by).toBeLessThanOrEqual(2.4);
    s.growth.code.rules = Array.from({ length: 9 }, () => rule({ more: false, much: 2 }));
    expect(lean(s, 'chat', 'otto').by).toBeGreaterThanOrEqual(0.3);
    expect(lean(s, 'sleep', null).by).toBe(1);
  });
  it('are tested by obeying them only on the toss of a coin', () => {
    const s = lonely();
    const c = now(s);
    const k = s.growth.code;
    k.rules = [rule({})];
    const r = new Rng(3);
    for (let i = 0; i < 60; i++) {
      toss(s, r);
      const off = k.rules[0]!.off;
      expect(lean(s, 'chat', 'otto').by > 1).toBe(!off);
      // Make him fare better whenever he obeyed it.
      learned(s, { id: 'chat', who: 'otto', was: wellbeing(s) - (off ? 0.01 : 0.2), so: c } as Doing);
    }
    expect(onTrial(k.rules[0]!)).toBe(false);
    expect(k.rules[0]!.worth).toBeCloseTo(0.19, 6);
    toss(s, r);
    expect(k.rules[0]!.off).toBe(false);
  });
  it('get crossed out or rewritten when they do not help', () => {
    let gone = 0;
    let changed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = lonely();
      s.growth.code.rules = [rule({ obeyed: 10, ignored: 10, tries: 20, worth: -0.2 })];
      tinker(s, new Rng(seed), none);
      const after = s.growth.code.rules[0];
      if (!after) gone++;
      else if (after.when.length === 2) changed++;
    }
    expect(gone).toBeGreaterThan(0);
    expect(changed).toBeGreaterThan(0);
    expect(gone + changed).toBe(20);
  });
  it('can always be read aloud', () => {
    for (const w of WHENS) for (const to of TOS) for (const more of [true, false]) expect(ruleText({ when: [w], to, more, much: 2 })).not.toMatch(/undefined/);
  });
  it('are written by him, over three weeks, and leave him well', () => {
    for (const seed of [3, 11]) {
      const sim = life(seed);
      let low = 0;
      for (let d = 0; d < 21; d++) { for (let i = 0; i < 28800; i++) sim.step(); if (sim.state.needs.hunger < 0.1) low++; }
      const k = sim.state.growth.code;
      expect(k.next - 1).toBeGreaterThan(2);
      expect(k.rules.length).toBeGreaterThan(0);
      expect(k.rules.length).toBeLessThanOrEqual(7);
      for (const r of k.rules) {
        expect(!(r.when.includes('low') && r.when.includes('happy'))).toBe(true);
        expect(!(r.when.includes('morning') && r.when.includes('evening'))).toBe(true);
      }
      expect(low).toBeLessThan(7);
      for (const n of NEEDS) expect(sim.state.needs[n]).toBeGreaterThanOrEqual(0);
    }
  }, 60_000);
  it('are the same every time', () => {
    const [a, b] = [life(8), life(8)];
    for (let i = 0; i < 28800 * 4; i++) { a.step(); b.step(); }
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
  }, 30_000);
});
