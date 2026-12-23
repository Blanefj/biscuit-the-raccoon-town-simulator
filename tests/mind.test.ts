import { describe, expect, it } from 'vitest';
import { ACTIVITIES, activity } from '../src/sim/activities';
import { available, isOpen, weigh } from '../src/sim/mind';
import { findPath, walkable } from '../src/sim/path';
import { Simulation } from '../src/sim/simulation';
import { DOORS, SPOTS } from '../src/sim/spots';
import { NEEDS } from '../src/sim/state';
import { VILLAGERS } from '../src/sim/villagers';

const DAY = 24 * 60 * 20;

/** Live several days and note what a patient observer would have seen. */
function live(days: number, seed: number) {
  const sim = new Simulation(undefined, seed);
  const starts: { id: string; hour: number; closed: boolean; reason: string }[] = [];
  const low = Object.fromEntries(NEEDS.map((n) => [n, 1]));
  const moods = new Set<string>();
  const moodTime: Record<string, number> = {};
  let previous: unknown = null;
  const desperate = { hunger: 0, energy: 0 };
  let seconds = 0;
  let awake = 0;
  let asleepAtTwo = 0;
  let wetOutside = 0;
  let wet = 0;
  let biggestJump = 0;
  let at = { x: sim.state.body.x, y: sim.state.body.y };
  for (let i = 0; i < days * DAY; i++) {
    sim.step();
    const s = sim.state;
    biggestJump = Math.max(biggestJump, Math.hypot(s.body.x - at.x, s.body.y - at.y));
    at = { x: s.body.x, y: s.body.y };
    if (s.doing && s.doing !== previous) {
      const shop = activity(s.doing.id).shop;
      starts.push({ id: s.doing.id, hour: s.hours % 24, closed: !!shop && !isOpen(shop, s.hours % 24), reason: s.doing.reason });
    }
    previous = s.doing;
    if (i % 20 === 0) {
      seconds++;
      if (s.needs.hunger < 0.05) desperate.hunger++;
      if (s.needs.energy < 0.05) desperate.energy++;
      const m = s.body.mood;
      if (s.body.pose !== 'sleep') { awake++; moodTime[m] = (moodTime[m] ?? 0) + 1; }
      moods.add(m);
      for (const n of NEEDS) low[n] = Math.min(low[n]!, s.needs[n]);
      if (s.weather.kind === 'rain') {
        wet++;
        // Under an awning or the oak counts as dry.
        if (!s.body.inside && !(s.doing?.id === 'shelter' && s.doing.stage !== 'walk')) wetOutside++;
      }
    }
    if (i % DAY === 17 * 60 * 20 && s.doing?.id === 'sleep') asleepAtTwo++;
  }
  const done = Object.values(sim.state.timesDone).reduce((a, b) => a + b, 0);
  return { sim, starts, low, moods, moodTime, desperate, seconds, awake, asleepAtTwo, done, wetShare: wetOutside / wet, biggestJump };
}
const lives = [1, 2, 3].map((seed) => live(10, seed));

describe('his choices', () => {
  it('has at least 20 activities and really uses them', () => {
    expect(ACTIVITIES.length).toBeGreaterThanOrEqual(20);
    for (const l of lives) expect(new Set(l.starts.map((s) => s.id)).size).toBeGreaterThanOrEqual(20);
  });
  it('can reach every spot he and the villagers use', () => {
    const start = SPOTS.plaza;
    for (const [id, s] of Object.entries(SPOTS)) {
      const goal = 'in' in s && s.in ? DOORS[s.in] : s;
      expect(walkable(goal), id).toBe(true);
      if (id !== 'plaza') expect(findPath(start, goal).at(-1), id).toEqual({ x: goal.x, y: goal.y });
    }
    for (const v of VILLAGERS) for (const [hour, p] of v.day) {
      expect(walkable(p), `${v.id} at ${hour}`).toBe(true);
      expect(findPath(start, p).length, `${v.id} at ${hour}`).toBeGreaterThan(0);
    }
  });
  it('commits: he finishes nearly everything he starts', () => {
    for (const l of lives) expect(l.done / l.starts.length).toBeGreaterThan(0.85);
  });
  it('sleeps at night', () => {
    for (const l of lives) expect(l.asleepAtTwo).toBeGreaterThanOrEqual(8);
  });
  it('never sets out for a shop that is shut', () => {
    for (const l of lives) expect(l.starts.filter((s) => s.closed)).toEqual([]);
  });
  it('mostly gets out of the rain', () => {
    for (const l of lives) expect(l.wetShare).toBeLessThan(0.45);
  });
  it('looks after himself without being permanently satisfied', () => {
    for (const l of lives) {
      // He may cut it fine now and then, but he never lingers there, and no one mood takes over his life.
      expect(l.desperate.hunger / l.seconds).toBeLessThan(0.02);
      expect(l.desperate.energy / l.seconds).toBeLessThan(0.02);
      expect(Math.max(...Object.values(l.moodTime)) / l.awake).toBeLessThan(0.8);
      expect((l.moodTime.grumpy ?? 0) / l.awake).toBeLessThan(0.25);
      for (const n of NEEDS) expect(l.low[n], n).toBeLessThan(0.5);
      expect(l.moods.size).toBeGreaterThanOrEqual(5);
    }
  });
  it('always has a reason', () => {
    for (const l of lives) for (const s of l.starts) expect(s.reason).toMatch(/^[A-Z].+\.$/);
  });
  it('never teleports', () => {
    // A joyful sprint covers under 8px a step, plus at most one step's leftover time as he sets off.
    for (const l of lives) expect(l.biggestJump).toBeLessThan(16);
  });
});

describe('what shapes a choice', () => {
  const base = () => new Simulation(undefined, 5).state;
  it('hunger makes food more appealing', () => {
    const s = base();
    const full = weigh({ ...s, needs: { ...s.needs, hunger: 0.9 } }, activity('bun'), null).score;
    expect(weigh({ ...s, needs: { ...s.needs, hunger: 0.15 } }, activity('bun'), null).score).toBeGreaterThan(full * 3);
  });
  it('memory matters: love of a place, a food or a friend raises its pull, and repetition lowers it', () => {
    const s = base();
    const bun = weigh(s, activity('bun'), null).score;
    expect(weigh({ ...s, placeLove: { bakery: 0.8 } }, activity('bun'), null).score).toBeGreaterThan(bun);
    expect(weigh({ ...s, foodLove: { bun: 0.8 } }, activity('bun'), null).score).toBeGreaterThan(bun);
    expect(weigh({ ...s, lastDone: { bun: s.hours - 0.5 } }, activity('bun'), null).score).toBeLessThan(bun * 0.3);
    const chat = weigh(s, activity('chat'), 'otto').score;
    expect(weigh({ ...s, friends: { ...s.friends, otto: 0.8 } }, activity('chat'), 'otto').score).toBeGreaterThan(chat);
  });
  it('rain puts him off going out', () => {
    const s = base();
    const wet = { ...s, weather: { kind: 'rain' as const, until: s.hours + 2 } };
    expect(available(s, activity('fish'))).toBe(true);
    expect(available(wet, activity('fish'))).toBe(false);
    expect(weigh(wet, activity('cocoa'), null).score).toBeGreaterThan(weigh(s, activity('cocoa'), null).score);
  });
  it('makes friends over time', () => {
    for (const l of lives) expect(Math.max(...Object.values(l.sim.state.friends))).toBeGreaterThan(0.2);
  });
});

describe('continuity', () => {
  it('is the same life for the same seed, and a different one otherwise', () => {
    expect(live(2, 9).sim.save()).toEqual(live(2, 9).sim.save());
    expect(live(2, 9).sim.save()).not.toEqual(live(2, 10).sim.save());
  });
  it('carries on exactly where it left off after saving', () => {
    const a = new Simulation(undefined, 4);
    for (let i = 0; i < 31_337; i++) a.step();
    const b = new Simulation(JSON.parse(JSON.stringify(a.save())));
    for (let i = 0; i < 31_337; i++) { a.step(); b.step(); }
    expect(b.save()).toEqual(a.save());
  });
});
