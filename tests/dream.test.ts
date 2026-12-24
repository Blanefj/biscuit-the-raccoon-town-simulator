import { describe, expect, it } from 'vitest';
import { bestOf, indexes, outcome, recipeOf, start, taste, type Recipe } from '../src/sim/dairy';
import { dream, winner } from '../src/sim/dream';
import { hunchText, nightly, satisfied, visions } from '../src/sim/nights';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import type { SimState } from '../src/sim/state';

const quiet = (): void => {};
const recipe = (r: Partial<Recipe> = {}): Recipe => ({ warmth: 'warm', add: 'berries', press: 'pressed', salt: 'salted', wait: 'overnight', where: 'shade', ...r });
const TRIED: Partial<Recipe>[] = [{}, { salt: 'unsalted' }, { press: 'loose' }, { add: 'nothing' }, { warmth: 'cold' }, { wait: 'a little while' }, { add: 'a button' }];
/** Asleep, with some cheese behind him. */
function asleep(tried: Partial<Recipe>[] = TRIED): SimState {
  const s = new Simulation(undefined, 3).state;
  s.hours = 24 * 9 + 22;
  s.growth.dairy.tries = tried.map((o, i) => ({ r: recipe(o), ...outcome(recipe(o)), hours: 100 + i }));
  s.doing = { id: 'sleep' } as SimState['doing'];
  s.body.pose = 'sleep';
  return s;
}
/** A night, a second at a time, and then up. */
function night(s: SimState, mark = quiet as Parameters<typeof nightly>[1]): string | null {
  for (let i = 0; i < 480; i++) { s.hours += 1 / 60; nightly(s, mark); }
  s.doing = null;
  s.body.pose = 'idle';
  return nightly(s, mark);
}

describe('his dreams', () => {
  it('find the way that fits what he has seen, without being told the rules', () => {
    // Only the second thing matters, and he has never tried the third way of doing it.
    const seen = [0, 1, 0, 1, 0, 1].map((b, i) => ({ x: [i % 3, b], y: b ? 5 : 0 }));
    const ways = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]];
    const won = ways.map(() => 0);
    dream({ sizes: [3, 2], seen }, ways, new Rng(1), 1000, won);
    expect(ways[winner(won)!]![1]).toBe(1);
    expect(winner([0, 0])).toBeNull();
  });
  it('take a whole night, and leave him with a hunch he has not tried', () => {
    const s = asleep();
    const said: string[] = [];
    for (let i = 0; i < 60; i++) { s.hours += 1 / 60; nightly(s, quiet); }
    expect(s.growth.nights.tonight!.n).toBeLessThan(1000);
    expect(visions(s).length).toBeGreaterThan(0);
    expect(night(s, (_k, text) => said.push(text))).toMatch(/hunch/);
    const h = s.growth.nights.hunch!;
    expect(h.of).toBe(1000);
    expect(said[0]).toContain(hunchText(h));
    expect(s.growth.dairy.tries.some((t) => String(indexes(t.r)) === String(h.x))).toBe(false);
  });
  it('need something to go on, and a proper sleep', () => {
    const few = asleep(TRIED.slice(0, 3));
    night(few);
    expect(few.growth.nights.hunch).toBeNull();
    const short = asleep();
    for (let i = 0; i < 10; i++) nightly(short, quiet);
    short.hours = 24 * 10 + 6;
    short.doing = null;
    expect(nightly(short, quiet)).toBeNull();
    expect(short.growth.nights.hunch).toBeNull();
  });
  it('are tried out, and he says plainly if there was nothing in it', () => {
    for (const [wait, right] of [['for days', true], ['overnight', false]] as const) {
      const s = asleep([{}, { add: 'nothing' }]);
      s.growth.nights.hunch = { x: indexes(recipe({ warmth: 'hot', wait })), won: 40, of: 1000, at: s.hours, right: null, got: '' };
      const said: string[] = [];
      start(s, new Rng(1), quiet, quiet);
      expect(s.growth.dairy.batch!.r).toEqual(recipe({ warmth: 'hot', wait }));
      taste(s, (_k, text) => said.push(text), quiet);
      expect(s.growth.nights.hunch).toBeNull();
      expect(s.growth.nights.past[0]).toMatchObject({ right });
      expect(said[0]).toMatch(right ? /dream was RIGHT/ : /better in the dream/);
    }
  });
  it('stop once nothing he dreams beats the one he is proud of, and he makes that instead', () => {
    const s = asleep([...TRIED, { wait: 'for days' }]);
    const x = indexes(recipe({ add: 'nettles' }));
    s.growth.nights.past = Array.from({ length: 10 }, () => ({ x, won: 1, of: 1000, at: 200, right: false, got: 'milk' }));
    expect(satisfied(s)).toBe(true);
    // Making it again doesn't set him off again.
    s.growth.dairy.tries.push({ ...bestOf(s.growth.dairy)!, hours: 300 });
    expect(satisfied(s)).toBe(true);
    night(s);
    expect(s.growth.nights.hunch).toBeNull();
    const made = Array.from({ length: 40 }, (_, i) => { s.growth.dairy.batch = null; start(s, new Rng(i), quiet, quiet); return outcome(s.growth.dairy.batch!.r).q; });
    expect(made.filter((q) => q === 6).length).toBeGreaterThan(20);
  });
  it('come out the same for anybody who picks him up in the middle of the night', () => {
    const a = asleep();
    for (let i = 0; i < 90; i++) { a.hours += 1 / 60; nightly(a, quiet); }
    const b = JSON.parse(JSON.stringify(a)) as SimState;
    night(a);
    night(b);
    expect(b.growth.nights).toEqual(a.growth.nights);
    expect(recipeOf(a.growth.nights.hunch!.x)).toBeTruthy();
  });
});
