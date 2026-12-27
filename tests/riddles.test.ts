import { describe, expect, it } from 'vitest';
import { walkable } from '../src/sim/path';
import { answerTo, canAsk, canLook, chalkUp, givesAway, lookAt, newRiddles, nextRiddle, passBy, riddleText, SLATE, spotSlate } from '../src/sim/riddles';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { SPOTS } from '../src/sim/spots';
import type { SimState } from '../src/sim/state';
import { stuckOn } from '../src/sim/wishes';
import { answer, newChat } from '../src/talk';

const nothing = (): void => {};
const keen = (seed = 1): Simulation => {
  const sim = new Simulation(undefined, seed);
  for (let i = 0; i < 100; i++) sim.step();
  sim.state.growth.past.push('letters');
  return sim;
};
/** Noon, in the dry, with only one neighbour anywhere near the slate. */
const withSlate = (who = 'otto'): SimState => {
  const s = keen().state;
  s.growth.riddles.found = true;
  s.hours = Math.floor(s.hours / 24) * 24 + 36;
  s.weather = { kind: 'sun', until: 1e9 };
  for (const n of s.neighbours) Object.assign(n, { home: false, x: n.id === who ? SLATE.x + 40 : 2000, y: SLATE.y + 30 });
  return s;
};
const wait = (s: SimState, r: Rng, seconds = 400): void => { for (let i = 0; i < seconds; i++) passBy(s, r, nothing); };

describe('his riddles', () => {
  it('begin with a slate that is only his to find', () => {
    expect(walkable(SPOTS.slate)).toBe(true);
    const s = keen().state;
    s.growth.past = [];
    s.growth.interests = [];
    Object.assign(s.body, { x: SPOTS.slate.x, y: SPOTS.slate.y, pose: 'walk', inside: null });
    expect(spotSlate(s, nothing)).toBeNull();
    s.growth.past = ['letters'];
    expect(canAsk(s)).toBe(false);
    expect(spotSlate(s, nothing)).toMatch(/CLOCK/);
    expect(spotSlate(s, nothing)).toBeNull();
    expect(canAsk(s)).toBe(true);
  });
  it('never say their own answer', () => {
    const r = new Rng(3);
    for (let i = 0; i < 400; i++) {
      const x = nextRiddle(newRiddles(), r);
      const word = answerTo(x).split(' ').at(-1)!;
      expect(riddleText(x).toLowerCase()).not.toMatch(new RegExp(`\\b${word}\\b`));
      expect(riddleText(x).length).toBeLessThan(140);
    }
  });
  it('get somebody to stop and think, and he hears how long it took', () => {
    const s = withSlate();
    const g = s.growth.riddles;
    const r = new Rng(2);
    g.up = { about: 'river', pair: 0, hours: s.hours, chalk: 1, guesses: [] };
    const seen: string[] = [];
    Object.assign(s.body, { x: SLATE.x + 60, y: SLATE.y + 40, inside: null, pose: 'idle' });
    for (let i = 0; i < 400; i++) passBy(s, r, (_k, _t, note) => seen.push(note));
    expect(g.up.guesses).toHaveLength(1);
    expect(seen).toEqual(['Otto stopped to think about his riddle, and he saw it happen.']);
    lookAt(s, nothing, nothing);
    expect(g.up).not.toBeNull();
    s.hours += 20;
    const notes: string[] = [];
    lookAt(s, (_k, _t, note) => notes.push(note), nothing);
    expect(notes[0]).toMatch(/^Otto worked out his riddle after thinking about it for/);
    expect(g.up).toBeNull();
    expect(g.stopped).toBe(1);
  });
  it('teach him not to give it away, and not to be too clever', () => {
    const s = withSlate();
    const g = s.growth.riddles;
    const r = new Rng(5);
    g.up = { about: 'bun', pair: 3, hours: s.hours, chalk: 1, guesses: [] };
    wait(s, r);
    lookAt(s, nothing, nothing);
    g.up = { about: 'moon', pair: 2, hours: s.hours, chalk: 1, guesses: [{ who: 'wren', since: s.hours - 20, until: s.hours, how: 'stuck', said: 'a slug?', seen: false }] };
    lookAt(s, nothing, nothing);
    expect(g.known.map((k) => k.key)).toEqual(['easy', 'hard']);
    for (let i = 0; i < 200; i++) { const e = givesAway(nextRiddle(g, r)); expect(e).toBeGreaterThan(0.55); expect(e).toBeLessThan(0.9); }
  });
  it('wash off in the rain, and nobody stops at a wet slate', () => {
    const s = withSlate();
    const g = s.growth.riddles;
    s.weather.kind = 'rain';
    for (const n of s.neighbours) n.home = true;
    g.up = { about: 'fog', pair: 0, hours: s.hours, chalk: 1, guesses: [] };
    wait(s, new Rng(1));
    expect(g.up.chalk).toBe(0);
    for (const n of s.neighbours) n.home = false;
    wait(s, new Rng(1));
    expect(g.up.guesses).toHaveLength(0);
    lookAt(s, nothing, nothing);
    expect(g.known[0]!.key).toBe('rain');
    expect(canAsk(s)).toBe(true);
  });
  it('are no use to somebody who has fallen out with him', () => {
    const s = withSlate();
    s.growth.riddles.up = { about: 'fog', pair: 0, hours: s.hours, chalk: 1, guesses: [] };
    s.growth.heart.rifts.otto = { since: s.hours, deep: 0.5, why: 'laughed', by: 'otto' } as never;
    wait(s, new Rng(1));
    expect(s.growth.riddles.up.guesses).toHaveLength(0);
  });
  it('do not run out', () => {
    const s = withSlate();
    const r = new Rng(9);
    const g = s.growth.riddles;
    g.known = [{ key: 'easy', text: '' }, { key: 'hard', text: '' }];
    for (let i = 0; i < 150; i++) { chalkUp(s, r, nothing, nothing); const now = g.up!.about; expect(g.past.slice(-3).map((p) => p.about)).not.toContain(now); s.hours += 70; lookAt(s, nothing, nothing); expect(g.up).toBeNull(); }
    expect(g.past.length).toBeLessThanOrEqual(60);
  });
  it('can be asked about, and are not wished for again', () => {
    const s = withSlate();
    chalkUp(s, new Rng(1), nothing, nothing);
    expect(answer('tell me a riddle', s, newChat())).toMatch(/What am I\?/);
    expect(answer('what is the answer to your riddle?', s, newChat())).toContain(answerTo(s.growth.riddles.up!));
    expect(stuckOn(s, { name: 'riddles', heat: 0.9, since: s.hours - 100 } as never)).toBe(false);
    expect(canLook(s)).toBe(false);
  });
  it('reach a life from before there were any', () => {
    const old = new Simulation(undefined, 1).save();
    delete (old.growth as Partial<typeof old.growth>).riddles;
    expect(new Simulation(old).state.growth.riddles).toEqual(newRiddles());
  });
  it('get found, asked and answered in an ordinary life, and by nobody else', () => {
    const lives = [1, 2].map((seed) => {
      const sim = keen(seed);
      for (let i = 0; i < 20 * 60 * 24 * 25; i++) sim.step();
      for (const m of Object.values(sim.state.folk!)) expect((m.timesDone.riddle ?? 0) + (m.timesDone.guesses ?? 0)).toBe(0);
      return sim.state.growth.riddles;
    });
    expect(Math.max(...lives.map((g) => g.made))).toBeGreaterThan(2);
    expect(Math.max(...lives.map((g) => g.stopped))).toBeGreaterThan(0);
  }, 90_000);
});
