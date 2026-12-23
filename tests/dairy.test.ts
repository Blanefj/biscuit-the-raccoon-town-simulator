import { describe, expect, it } from 'vitest';
import { answer, newChat } from '../src/talk';
import { CHOICES, newDairy, next, outcome, share, type Recipe } from '../src/sim/dairy';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';

const good: Recipe = { warmth: 'warm', add: 'nettles', press: 'pressed', salt: 'salted', wait: 'for days', where: 'shade' };

describe('cheesemaking', () => {
  it('needs the milk curdled before anything else counts', () => {
    expect(outcome(good).q).toBe(6);
    expect(outcome({ ...good, warmth: 'hot' }).q).toBeLessThan(3);
    expect(outcome({ ...good, warmth: 'hot', add: 'berries' }).q).toBe(6);
    expect(outcome({ ...good, warmth: 'cold', add: 'berries' }).q).toBeLessThan(3);
    expect(outcome({ ...good, add: 'a button' }).q).toBeLessThan(3);
    expect(outcome({ ...good, where: 'sun' }).got).toContain('green');
  });
  it('changes one thing at a time from his best, once he has something worth keeping', () => {
    const d = { ...newDairy(), tries: [{ r: good, q: 6, got: '', hours: 0 }] };
    const r = new Rng(3);
    for (let i = 0; i < 40; i++) {
      const n = next(d, r);
      expect((Object.keys(CHOICES) as (keyof Recipe)[]).filter((k) => n[k] !== good[k]).length).toBe(1);
    }
  });
  it('is something he takes up and gets better at, only if he ever cared about cheese', () => {
    const lives = [1, 2, 3, 4].map((seed) => {
      const sim = new Simulation(undefined, seed);
      for (let i = 0; i < 2000; i++) sim.step();
      if (seed !== 4) sim.state.growth.past.push('cheesemaking');
      for (let i = 0; i < 20 * 60 * 24 * 25; i++) sim.step();
      return sim;
    });
    const tries = lives.slice(0, 3).map((l) => l.state.growth.dairy.tries);
    for (const t of tries) expect(t.length).toBeGreaterThan(5);
    expect(Math.max(...tries.flat().map((t) => t.q))).toBeGreaterThanOrEqual(3);
    expect(answer('How is your cheese making going?', lives[0]!.state, newChat())).toMatch(/milk|found/i);
    const never = lives[3]!.state.growth;
    if (![...never.past, ...never.interests.map((i) => i.name)].some((n) => /chees/i.test(n))) expect(never.dairy.count).toBe(0);
  }, 120_000);
  it('gives the next neighbour he stops with a taste, once, and it does them both good', () => {
    const sim = new Simulation(undefined, 1);
    for (let i = 0; i < 100; i++) sim.step();
    const s = sim.state;
    s.growth.dairy.share = 'a fresh cheese';
    s.needs.social = s.needs.comfort = 0.2;
    const notes: string[] = [];
    share(s, 'marnie', (_, text) => notes.push(text), () => {});
    share(s, 'otto', (_, text) => notes.push(text), () => {});
    expect(notes).toHaveLength(1);
    expect(s.needs.social).toBeGreaterThan(0.4);
    expect(s.needs.comfort).toBeGreaterThan(0.35);
  });
});
