import { describe, expect, it } from 'vitest';
import { answer, newChat } from '../src/talk';
import { walkable } from '../src/sim/path';
import { Rng } from '../src/sim/rng';
import { canLie, canTie, canTry, growRoots, holds, lieOut, ACROSS, MIDDLE, newRoots, nextTie, outOnIt, seeRoots, sleptOut, speakOfRoots, spotRoot, TIES, tieOn, tryRoots, type Tie } from '../src/sim/roots';
import { Simulation } from '../src/sim/simulation';
import { SPOTS } from '../src/sim/spots';
import type { SimState } from '../src/sim/state';
import { isSolid, isWater, WILLOW } from '../src/sim/town';

const nothing = (): void => {};
const right: Tie = { knot: 'ferry', pull: 'loose', along: 'pole' };
/** He is thinking about root bridges, and has some string. */
const keen = (seed = 1): Simulation => {
  const sim = new Simulation(undefined, seed);
  for (let i = 0; i < 400; i++) sim.step();
  sim.state.growth.past.push('root bridges');
  sim.state.growth.stuff.string = 14;
  return sim;
};
const by = (s: SimState): void => { s.hours = Math.floor(s.hours / 24) * 24 + 12; Object.assign(s.body, { x: SPOTS.willow.x, y: SPOTS.willow.y, pose: 'idle', inside: null }); };
const grow = (s: SimState, days: number): void => { for (let i = 0; i < days * 24; i++) growRoots(s); };

describe('the root bridge', () => {
  it('starts with a root that he only notices if it means something to him', () => {
    expect(walkable(SPOTS.willow)).toBe(true);
    expect(isSolid(WILLOW.x, WILLOW.y)).toBe(true);
    expect(isWater(MIDDLE.x, MIDDLE.y)).toBe(true);
    const s = keen().state;
    by(s);
    s.growth.past = [];
    expect(spotRoot(s, nothing)).toBeNull();
    expect(canTie(s)).toBe(false);
    s.growth.past = ['root bridges'];
    s.body.x -= 400;
    expect(spotRoot(s, nothing)).toBeNull();
    by(s);
    expect(spotRoot(s, nothing)).toMatch(/ACROSS/);
    expect(spotRoot(s, nothing)).toBeNull();
    expect(canTie(s)).toBe(true);
  });
  it('comes out according to how it is tied', () => {
    expect(holds(right)).toBe(3);
    expect(holds({ ...right, along: 'reed' })).toBe(2);
    expect(holds({ ...right, pull: 'tight' })).toBe(1);
    expect(holds({ ...right, knot: 'bow' })).toBe(0);
  });
  it('goes wrong first, and always holds before long, whatever he tries', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = keen().state;
      s.growth.roots.found = true;
      const r = new Rng(seed);
      const said: string[] = [];
      for (let i = 0; i < 6 && !s.growth.roots.tied; i++) tieOn(s, r, (_i, what) => said.push(what), nothing);
      const b = s.growth.roots;
      expect(b.goes[0]!.q).toBe(0);
      expect(said[0]).toContain('Fergus’s old post');
      expect(b.tied).toBe(1);
      expect(b.goes.at(-1)!.c).toEqual(right);
      expect(s.growth.stuff.string).toBe(14 - b.made);
    }
    expect(nextTie({ ...newRoots(), goes: [{ c: right, q: 3, hours: 0 }] }, new Rng(1))).toEqual(right);
  });
  it('takes weeks, a bit at a time, and needs him now and then', () => {
    const s = keen().state;
    const b = s.growth.roots;
    b.found = true;
    b.goes = [{ c: right, q: 3, hours: 0 }];
    for (let n = 1; n <= TIES; n++) {
      expect(canTie(s)).toBe(true);
      tieOn(s, new Rng(n), nothing, nothing);
      expect(b.tied).toBe(n);
      expect(canTie(s)).toBe(false);
      grow(s, 1);
      expect(b.reach).toBeLessThan(n / TIES);
      grow(s, 4);
      expect(b.reach).toBeCloseTo(n / TIES, 5);
    }
    expect(canTie(s)).toBe(false);
    expect(canLie(s)).toBe(false);
    by(s);
    let seen = '';
    seeRoots(s, (_i, what) => { seen = what; }, nothing);
    expect(seen).toMatch(/other side/);
    grow(s, 3);
    expect(canTry(s)).toBe(true);
    tryRoots(s, nothing, nothing);
    expect(canTry(s)).toBe(false);
    grow(s, 12);
    s.weather.kind = 'sun';
    expect(canLie(s)).toBe(true);
    s.weather.kind = 'rain';
    expect(canLie(s)).toBe(false);
  });
  it('holds him up over the river, and lets him off again', () => {
    const sim = keen();
    const s = sim.state;
    by(s);
    for (let i = 0; i < 100; i++) lieOut(s, 0.05);
    expect(s.body.pose).toBe('sleep');
    expect(Math.abs(s.body.x - MIDDLE.x)).toBeLessThan(1.5);
    expect(outOnIt(s.body)).toBe(true);
    expect(outOnIt(SPOTS.willow)).toBe(false);
  });
  it('is slept on in the town, by himself, once it is strong enough', () => {
    const sim = keen(3);
    const s = sim.state;
    Object.assign(s.growth.roots, { found: true, tied: TIES, reach: 1, girth: 1, over: true, wet: true, made: 6, goes: [{ c: right, q: 3, hours: 0 }] });
    let over = 0;
    let wading = 0;
    for (let i = 0; i < 1200 * 24 * 4 && !(s.growth.roots.naps && !isWater(s.body.x, s.body.y)); i++) { sim.step(); if (s.doing?.id === 'rootnap' && s.body.pose === 'sleep') over++; if (isWater(s.body.x, s.body.y) && Math.abs(s.body.y - ACROSS) > 6 && s.body.x > 1690) wading++; }
    expect(s.growth.roots.naps).toBe(1);
    expect(over).toBeGreaterThan(1000);
    expect(wading).toBe(0);
    expect(s.growth.roots.slept).not.toBeNull();
    expect(isWater(s.body.x, s.body.y)).toBe(false);
    expect(s.growth.keeps.stories.some((k) => k.text.includes('willow root'))).toBe(true);
  }, 60_000);
  it('gives each neighbour one thing to say, once', () => {
    const s = keen().state;
    const said: string[] = [];
    const mark = (_i: string, what: string): void => { said.push(what); };
    speakOfRoots(s, 'wren', mark, nothing);
    expect(said).toHaveLength(0);
    s.growth.roots.girth = 1;
    sleptOut(s, nothing, nothing);
    s.hours += 13;
    for (const who of ['wren', 'wren', 'otto', 'marnie', 'fergus'] as const) speakOfRoots(s, who, mark, nothing);
    expect(said).toHaveLength(3);
    expect(said.join(' ')).not.toMatch(/\b(he|she|him|her|his)\b/i);
  });
  it('is something he can talk about, and old lives start with only the root', () => {
    const sim = keen();
    const s = sim.state;
    s.growth.roots.found = true;
    expect(answer('how is the root bridge?', s, newChat())).toMatch(/willow root/);
    s.growth.roots.tied = 2;
    s.growth.roots.reach = 0.5;
    expect(answer('how is the root bridge?', s, newChat())).toMatch(/half the way/);
    const old = JSON.parse(JSON.stringify(sim.save())) as { growth: Record<string, unknown> };
    delete old.growth.roots;
    expect(new Simulation(old as unknown as SimState).state.growth.roots).toEqual(newRoots());
  });
});
