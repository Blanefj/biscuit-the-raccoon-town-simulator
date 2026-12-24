import { describe, expect, it } from 'vitest';
import { checkStory, keep, keepAlone, readyToKeep, recall, sift } from '../src/sim/keeps';
import { ask } from '../src/sim/growth';
import { Simulation } from '../src/sim/simulation';
import { answer, newChat } from '../src/talk';

const life = (): Simulation => {
  const sim = new Simulation(undefined, 5);
  const s = sim.state;
  s.hours = 24 * 12;
  s.memories = [['Marnie saved him a treat.', 0.5], ['He made a fresh cheese.', 0.7], ['He forgot the rules of his game.', -0.12], ['Wren took his bun.', -0.3], ['He dug up a button.', 0.4], ['He saw a shooting star.', 0.6], ['He fixed his program.', 0.5], ['Otto wrote back to him.', 0.45]].map(([text, value], i) => ({ hours: 200 + i * 5, act: 'x', text: text as string, value: value as number }));
  return sim;
};
const nothing = (): void => {};
const story = (text: string, more = {}) => ({ text, day: 10, who: 'marnie', weight: 2, feeling: 1, ...more });

describe('what he keeps for good', () => {
  it('goes through what he felt something about, every few days, and never for the neighbours', () => {
    const { state: s } = life();
    expect(sift(s).map((x) => x.text)).not.toContain('He forgot the rules of his game.');
    expect(readyToKeep(s)).toBe(true);
    keepAlone(s, nothing);
    expect(s.growth.keeps.stories[0]!.text).toBe('I made a fresh cheese.');
    expect(readyToKeep(s)).toBe(false);
    s.hours += 24 * 6;
    expect(readyToKeep(s)).toBe(true);
    s.me = 'otto';
    expect(readyToKeep(s)).toBe(false);
  });
  it('takes only real days, decent words and things he has not kept already', () => {
    const { state: s } = life();
    expect(checkStory(story('Marnie saved me a bun once.', { day: 99 }), s)).toBeNull();
    expect(checkStory(story('Read this at https://example.com today'), s)).toBeNull();
    expect(keep(s, [story('Marnie saved me a warm bun once.')], 'I live in Mossbell and people save me buns.', nothing)).toBe(true);
    keep(s, [story('Marnie once saved me a warm bun.')], '', nothing);
    expect(s.growth.keeps.stories).toHaveLength(1);
    expect(s.growth.keeps.gist).toContain('Mossbell');
    expect(keep(s, 'rubbish', 'x', nothing)).toBe(false);
  });
  it('never lets go of a friend who died, however much comes after', () => {
    const { state: s } = life();
    s.lost = { who: 'fergus', since: 100, x: 0, y: 0, grave: { x: 0, y: 0, hours: 120, by: ['wren'] }, minds: { biscuit: { doubt: 12, seen: 0, told: 0 } } };
    const names = 'apple brick cloud drum eagle flute globe horse igloo jelly kettle lemon mango needle orange piano queen river spoon tiger umbrella violet wagon yacht zebra'.split(' ');
    for (const n of names) keep(s, [story(`Something about ${n} ${n}ish ${n}ness happened`, { weight: 3, who: 'nobody' })], '', nothing);
    expect(s.growth.keeps.stories.length).toBeLessThanOrEqual(16);
    expect(recall(s, 'fergus')).toMatch(/Fergus was my friend, and he died/);
    expect(answer('what will you never forget', s, newChat())).toMatch(/keeping that one/);
  });
  it('comes to him only while he is wondering, and he manages alone if nobody helps', () => {
    const sim = life();
    const s = sim.state;
    expect(sim.offerKeeps(1, [story('Marnie saved me a bun once.')], '')).toBe(false);
    ask(s, { kind: 'remember', subject: null, question: null, theme: null });
    expect(sim.offerKeeps(s.growth.want!.id, [story('Marnie saved me a bun once.')], '', { about: 'others', text: 'I think friends are who saves you a bun.' })).toBe(true);
    expect(s.growth.self.some((b) => b.about === 'others')).toBe(true);
    s.memories.push({ hours: s.hours + 0.01, act: 'x', text: 'He saw nine fireflies.', value: 0.5 });
    ask(s, { kind: 'remember', subject: null, question: null, theme: null });
    for (let i = 0; i < 20 * 60 * 5; i++) sim.step();
    expect(s.growth.keeps.stories.length).toBeGreaterThan(1);
  });
});
