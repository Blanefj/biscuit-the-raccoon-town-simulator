import { describe, expect, it } from 'vitest';
import { walkable } from '../src/sim/path';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { bakeLoaf, breakBread, bubble, canFeed, canFetch, canKnead, canLoaf, CRATE, feed, fetchJar, hasLoafFor, jarText, knead, newSourdough, spotJar, stuck } from '../src/sim/sourdough';
import { SPOTS } from '../src/sim/spots';
import type { SimState } from '../src/sim/state';
import { stuckOn } from '../src/sim/wishes';
import { answer, newChat } from '../src/talk';

const nothing = (): void => {};
const keen = (seed = 1): Simulation => {
  const sim = new Simulation(undefined, seed);
  for (let i = 0; i < 100; i++) sim.step();
  sim.state.growth.past.push('sourdough');
  return sim;
};
const withJar = (): SimState => {
  const s = keen().state;
  s.growth.sourdough.found = true;
  fetchJar(s, new Rng(1), nothing, nothing);
  s.weather = { kind: 'sun', until: 1e9 };
  s.hours = Math.ceil(s.hours / 24) * 24 + 7;
  s.growth.skills.cooking = 1;
  return s;
};
const hours = (s: SimState, n: number): void => { for (let i = 0; i < n; i++) { s.hours++; bubble(s); } };
/** One good loaf, by way of dough that is just right. */
const bread = (s: SimState): void => { s.growth.sourdough.dough = { since: s.hours - 7, life: 1, rise: 1 }; bakeLoaf(s, new Rng(1), nothing, nothing); };
const upset = (s: SimState): void => { s.growth.heart.rifts.marnie = { at: s.hours, side: 'his', about: 'laughing', shy: s.hours - 50, tries: 0 }; };

describe('his sourdough', () => {
  it('is only his to find, by walking past while he cares', () => {
    for (const p of [SPOTS.crate, SPOTS.jar]) expect(walkable(p)).toBe(true);
    const s = keen().state;
    s.growth.past = [];
    s.growth.interests = [];
    Object.assign(s.body, { x: CRATE.x - 40, y: CRATE.y + 10, pose: 'walk', inside: null });
    expect(spotJar(s, nothing)).toBeNull();
    s.growth.past = ['sourdough'];
    expect(spotJar(s, nothing)).toMatch(/jar/);
    expect(spotJar(s, nothing)).toBeNull();
    expect([canFetch(s), canFeed(s)]).toEqual([true, false]);
    fetchJar(s, new Rng(1), nothing, nothing);
    expect([canFetch(s), canFeed(s)]).toEqual([false, true]);
  });
  it('goes flat if he forgets it, and comes back if he keeps turning up', () => {
    const s = withJar();
    const j = s.growth.sourdough.jar!;
    hours(s, 24 * 5);
    expect(j.life).toBeLessThan(0.1);
    expect(j.life).toBeGreaterThan(0);
    expect(canKnead(s)).toBe(false);
    const notes: string[] = [];
    const r = new Rng(2);
    for (let i = 0; i < 12; i++) { feed(s, r, (_k, text) => notes.push(text), nothing); hours(s, 14); }
    expect(notes.some((n) => /gone flat/.test(n))).toBe(true);
    expect(notes.some((n) => /is BACK/.test(n))).toBe(true);
    expect(j.life).toBeGreaterThan(0.4);
  });
  it('takes as long as it takes, and longer in the rain', () => {
    const rise = (kind: 'sun' | 'rain'): number => {
      const s = withJar();
      Object.assign(s.growth.sourdough.jar!, { life: 0.8, food: 0.8 });
      s.weather.kind = kind;
      knead(s, nothing, nothing);
      hours(s, 6);
      return s.growth.sourdough.dough!.rise;
    };
    expect(rise('sun')).toBeGreaterThan(rise('rain') + 0.2);
  });
  it('gives him a brick first, and he learns to wait from that', () => {
    const s = withJar();
    const b = s.growth.sourdough;
    const r = new Rng(3);
    const got: number[] = [];
    for (let i = 0; i < 12; i++) {
      Object.assign(b.jar!, { life: 0.6, food: 0.8 });
      expect(canKnead(s)).toBe(true);
      knead(s, nothing, nothing);
      while (!canLoaf(s)) hours(s, 1);
      bakeLoaf(s, r, nothing, nothing);
      got.push(b.loaves.at(-1)!.q);
      b.share = null;
      s.hours = Math.ceil(s.hours / 24) * 24 + 7;
    }
    expect(got[0]).toBeLessThan(3);
    expect(Math.max(...got.slice(2))).toBeGreaterThanOrEqual(4);
    expect(b.known.map((k) => k.key)).toContain('early');
    expect(new Set(b.known.map((k) => k.key)).size).toBe(b.known.length);
  });
  it('makes it easier to go round after a falling-out, and does not settle it', () => {
    const s = withJar();
    upset(s);
    bread(s);
    expect(hasLoafFor(s, 'marnie')).toBe(true);
    const was = s.friends.marnie;
    const notes: string[] = [];
    breakBread(s, 'marnie', (_k, text) => notes.push(text), nothing);
    expect(notes[0]).toMatch(/after laughing/);
    expect(s.growth.heart.rifts.marnie).toMatchObject({ tries: 2, about: 'laughing' });
    expect(s.friends.marnie).toBeGreaterThan(was);
    expect(hasLoafFor(s, 'marnie')).toBe(false);
    // And with nothing in his paws, nothing happens.
    breakBread(s, 'marnie', (_k, text) => notes.push(text), nothing);
    expect(notes).toHaveLength(1);
  });
  it('gets him shown the trick by Marnie, with a good loaf or with too many bad ones', () => {
    const good = withJar();
    bread(good);
    breakBread(good, 'marnie', nothing, nothing);
    const bad = withJar();
    for (let i = 0; i < 3; i++) { bad.growth.sourdough.dough = { since: bad.hours - 20, life: 1, rise: 2 }; bakeLoaf(bad, new Rng(1), nothing, nothing); }
    expect(stuck(bad)).toBe(true);
    breakBread(bad, 'otto', nothing, nothing);
    expect(stuck(bad)).toBe(true);
    breakBread(bad, 'marnie', nothing, nothing);
    expect(stuck(bad)).toBe(false);
    for (const s of [good, bad]) expect(s.growth.sourdough.known.map((k) => k.key)).toContain('poke');
  });
  it('is not worth taking to anybody once it is stale, or to Fergus', () => {
    const s = withJar();
    bread(s);
    s.lost = { who: 'fergus' } as never;
    expect(hasLoafFor(s, 'fergus')).toBe(false);
    s.lost = null as never;
    hours(s, 40);
    expect(hasLoafFor(s, 'otto')).toBe(false);
  });
  it('can be asked about, and is not wished for again', () => {
    const s = withJar();
    expect(answer('how is your sourdough?', s, newChat())).toMatch(/My jar is called/);
    bread(s);
    expect(answer('have you made any bread?', s, newChat())).toMatch(/loaf/);
    expect(jarText({ ...s.growth.sourdough.jar!, life: 0.03 })).toMatch(/flat/);
    expect(stuckOn(s, { name: 'sourdough', heat: 0.9, since: s.hours - 100 } as never)).toBe(false);
  });
  it('reaches a life from before there was any', () => {
    const old = new Simulation(undefined, 1).save();
    delete (old.growth as Partial<typeof old.growth>).sourdough;
    expect(new Simulation(old).state.growth.sourdough).toEqual(newSourdough());
  });
  it('gets found, fed and baked with by him, and by nobody else', () => {
    const lives = [1, 2].map((seed) => {
      const sim = keen(seed);
      for (let i = 0; i < 20 * 60 * 24 * 25; i++) sim.step();
      for (const m of Object.values(sim.state.folk!)) for (const id of ['jar', 'feed', 'knead', 'loaf']) expect(m.timesDone[id] ?? 0).toBe(0);
      return sim.state.growth.sourdough;
    });
    expect(Math.max(...lives.map((b) => b.seen))).toBeGreaterThan(2);
    expect(Math.max(...lives.map((b) => b.baked))).toBeGreaterThan(1);
  }, 90_000);
});
