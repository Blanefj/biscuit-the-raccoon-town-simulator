import { describe, expect, it } from 'vitest';
import { dwellOn, mindOf, type askLocal } from '../keeper/local';
import { newCalling } from '../src/sim/calling';
import { newHeart } from '../src/sim/heart';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import type { SimState } from '../src/sim/state';
import { confide, drawn, dwell, front, heartfelt, leansFor, mattering, newStory, tellStory } from '../src/sim/story';
import { answer, newChat } from '../src/talk';

const quiet = (): void => {};
const roll = (v: number): Rng => ({ next: () => v, range: (a: number) => a }) as unknown as Rng;
/** The well is asleep, and he nearly lost Otto the night before. */
function him(): SimState {
  const sim = new Simulation(undefined, 1);
  sim.step();
  const s = sim.state;
  s.hours = 24 * 40 + 12;
  s.growth.heart = newHeart(s.hours);
  s.growth.story = newStory();
  for (const id of ['marnie', 'otto', 'wren', 'fergus'] as const) { s.friends[id] = 0.8; s.growth.heart.seen[id] = s.hours; }
  s.calling = { ...newCalling(s.hours, 1), held: [{ who: 'otto', hours: s.hours - 10 }], solved: s.hours - 8, back: ['wren'] };
  s.body.pose = 'idle';
  return s;
}
const pass = (s: SimState, hours: number, mark: Parameters<typeof dwell>[1] = quiet): void => {
  for (let i = 0; i < hours; i++) { s.hours++; for (const id of ['marnie', 'otto', 'wren', 'fergus'] as const) s.growth.heart.seen[id] = s.hours; dwell(s, mark); }
};
const say = (s: SimState, words: string, lean = 'on', peace = false): boolean => tellStory(s, s.growth.story.open?.id, words, lean, peace);

describe('what his life is about', () => {
  it('starts with something that happened, and he holds two at most', () => {
    const s = him();
    pass(s, 1);
    expect(s.growth.story.on.map((m) => m.key).sort()).toEqual(['home:wren', 'keeping:', 'nearly:otto']);
    expect(front(s)).toHaveLength(2);
    expect(front(s)[0]!.key).toBe('nearly:otto');
    expect(mattering(s)).toEqual([]);
    expect(say(s, 'I still feel the sleeve in my paw.')).toBe(true);
    expect(mattering(s)).toEqual(['I still feel the sleeve in my paw.']);
  });
  it('finds words of his own when there is nobody to ask, and they move on', () => {
    const s = him();
    pass(s, 24 * 9);
    const otto = s.growth.story.on.find((m) => m.key === 'nearly:otto')!;
    expect(otto.said.length).toBeGreaterThan(2);
    expect(new Set(otto.said.map((x) => x.text)).size).toBe(otto.said.length);
    for (const x of otto.said) expect(heartfelt(x.text)).toBe(true);
  });
  it('fades for good, says so once, and leaves something behind', () => {
    const s = him();
    const notes: string[] = [];
    pass(s, 24 * 60, (_i, _w, note) => notes.push(note));
    expect(s.growth.story.on.some((m) => m.key === 'nearly:otto' || m.key === 'home:wren')).toBe(false);
    expect(notes.filter((n) => n.includes('Otto'))).toHaveLength(1);
    expect(s.growth.story.past.filter((p) => p.key === 'home:wren')).toHaveLength(1);
    expect(s.growth.keeps.stories.some((k) => k.who === 'otto')).toBe(true);
    // The well stirring again would make it matter again.
    s.calling!.wake = 0.4;
    pass(s, 1);
    expect(front(s).some((m) => m.kind === 'keeping')).toBe(true);
  });
  it('ends when it stops being so', () => {
    const s = him();
    s.calling!.taken = [{ who: 'wren', hours: s.hours, known: true }];
    pass(s, 1);
    expect(front(s)[0]!.key).toBe('missing:wren');
    s.calling!.taken = [];
    pass(s, 1);
    expect(s.growth.story.on.some((m) => m.key === 'missing:wren')).toBe(false);
  });
  it('refuses anything that is not a thing he could say', () => {
    const s = him();
    pass(s, 1);
    for (const x of [null, 7, '', 'short.', 'no full stop at the end', 'Look at https://example.com now.', `${'very '.repeat(40)}long.`, '<b>I am here now.</b>']) expect(say(s, x as string)).toBe(false);
    expect(tellStory(s, 999, 'I still feel the sleeve in my paw.', 'on', false)).toBe(false);
    expect(say(s, 'I still feel the sleeve in my paw.', 'burn the town down')).toBe(true);
    expect(front(s)[0]!.lean).toBeNull();
  });
  it('can’t be at peace with something that is still going on, or straight away', () => {
    const s = him();
    pass(s, 1);
    say(s, 'I still feel the sleeve in my paw.', 'on', true);
    expect(s.growth.story.on.every((m) => !m.peace)).toBe(true);
    expect(s.growth.story.on.find((m) => m.kind === 'nearly')!.said).toHaveLength(1);
  });
});

describe('what it does to him', () => {
  it('draws him a little towards what he feels like doing, and no further', () => {
    const s = him();
    pass(s, 1);
    expect(leansFor(s, front(s)[0]!).map((l) => l.lean)).toContain('near');
    say(s, 'I still feel the sleeve in my paw.', 'near');
    expect(drawn(s, 'chat', 'otto')!.by).toBeGreaterThan(1.3);
    expect(drawn(s, 'chat', 'otto')!.by).toBeLessThanOrEqual(1.7);
    expect(drawn(s, 'chat', 'marnie')).toBeNull();
    expect(drawn(s, 'eat', null)).toBeNull();
  });
  it('tells a friend once, never the one it is about', () => {
    const s = him();
    pass(s, 1);
    say(s, 'I still feel the sleeve in my paw.', 'tell');
    const notes: string[] = [];
    const mark = (_i: string, _w: string, note: string): void => { notes.push(note); };
    expect(confide(s, roll(0), 'otto', mark, quiet)).toBe(false);
    expect(confide(s, roll(0), 'marnie', mark, quiet)).toBe(true);
    expect(confide(s, roll(0), 'marnie', mark, quiet)).toBe(false);
    expect(notes).toEqual(['He told Marnie about the night the water nearly took Otto.']);
    expect(front(s)[0]!.told).toEqual(['marnie']);
  });
  it('is in what he thinks with, and in what he says when asked', () => {
    const s = him();
    pass(s, 1);
    say(s, 'I still feel the sleeve in my paw.');
    expect(mindOf(s)).toContain('I still feel the sleeve in my paw.');
    expect(answer('What matters to you just now?', s, newChat())).toContain('sleeve in my paw');
  });
});

describe('asking his mind', () => {
  const asks = (...answers: unknown[]): ReturnType<typeof askLocal> => (async () => answers.shift() ?? null) as unknown as ReturnType<typeof askLocal>;
  it('takes one plain line and what he feels like doing, and asks again if it is the same as before', async () => {
    const s = him();
    pass(s, 1);
    const m = front(s)[0]!;
    say(s, 'I still feel the sleeve in my paw.');
    const same = { now: 'I still feel the sleeve in my paw.', does: 1 };
    expect(await dwellOn(asks(same, { now: 'I count everybody at supper now', does: 1 }), s, m)).toEqual({ words: 'I count everybody at supper now.', lean: 'near', peace: false });
    expect(await dwellOn(asks(same, same), s, m)).toBeNull();
    expect(await dwellOn(asks({ now: 'I count everybody at supper.', does: 99 }), s, m)).toBeNull();
    expect(await dwellOn(asks(null, null), s, m)).toBeNull();
  });
});

describe('the town around it', () => {
  it('gives an old life one, comes out the same twice, and leaves the neighbours alone', () => {
    const old = JSON.parse(JSON.stringify(new Simulation(undefined, 5).state)) as SimState;
    delete (old.growth as Partial<SimState['growth']>).story;
    const run = (): string => {
      const sim = new Simulation(JSON.parse(JSON.stringify(old)) as SimState, 5);
      for (let i = 0; i < 1200 * 30; i++) sim.step();
      return JSON.stringify(sim.state);
    };
    const a = run();
    expect(run()).toBe(a);
    expect((JSON.parse(a) as SimState).growth.story.on.length).toBeLessThan(12);
    const s = him();
    s.me = 'otto';
    pass(s, 5);
    expect(s.growth.story.on).toEqual([]);
    expect(front(s)).toEqual([]);
  });
});
