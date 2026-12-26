import { describe, expect, it } from 'vitest';
import { askLocal, mindOf, mull, page, type LocalSend } from '../keeper/local';
import { heaviest, isLow, lately, newHeart, pulse, riftWith, rifts, soften, stir, talked, upset, warm } from '../src/sim/heart';
import { feel } from '../src/sim/mind';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import type { DiaryEntry, SimState } from '../src/sim/state';
import type { Choice } from '../src/sim/will';
import { answer, newChat } from '../src/talk';

const quiet = (): void => {};
/** Always rolls the same. */
const roll = (v: number): Rng => ({ next: () => v, range: (a: number) => a }) as unknown as Rng;
function him(friendly = 0.8): SimState {
  const sim = new Simulation(undefined, 1);
  sim.step();
  const s = sim.state;
  s.hours = 24 * 20 + 12;
  s.growth.heart = newHeart(s.hours);
  for (const id of ['marnie', 'otto', 'wren', 'fergus'] as const) { s.friends[id] = friendly; s.growth.heart.seen[id] = s.hours; }
  return s;
}
const pass = (s: SimState, hours: number): void => { for (let i = 0; i < hours; i++) { s.hours++; pulse(s, roll(0.5), quiet); } };

describe('how the days leave him', () => {
  it('hurts more than it lifts, lasts for days, and always goes', () => {
    const s = him();
    stir(s, -0.5, 'It went wrong.');
    const { tide } = s.growth.heart;
    expect(isLow(s)).toBe(true);
    expect(lately(s)).not.toBe('');
    expect(heaviest(s)!.text).toBe('It went wrong.');
    const up = him();
    stir(up, 0.5, 'It went well.');
    expect(up.growth.heart.tide).toBeGreaterThan(0);
    expect(up.growth.heart.tide).toBeLessThan(-tide);
    pass(s, 24);
    expect(s.growth.heart.tide).toBeLessThan(tide * 0.35);
    pass(s, 72);
    expect(Math.abs(s.growth.heart.tide)).toBeLessThan(0.05);
    expect(heaviest(s)).toBeNull();
  });
  it('counts against what he is used to, and has a bottom', () => {
    const s = him();
    for (let i = 0; i < 200; i++) stir(s, 0.5, 'Another treat.');
    pass(s, 48);
    const before = s.growth.heart.tide;
    stir(s, 0.5, 'Another treat.');
    expect(s.growth.heart.tide - before).toBeLessThan(0.02);
    for (let i = 0; i < 20; i++) stir(s, -1, 'Oh no.');
    expect(s.growth.heart.tide).toBeGreaterThanOrEqual(-0.8);
    s.needs = { hunger: 0.1, energy: 0.8, fun: 0.8, social: 0.8, comfort: 0.8, curiosity: 0.8 };
    expect(feel(s)).toBe('hungry');
  });
  it('gets smaller when he tells a friend', () => {
    const s = him();
    stir(s, -0.5, 'It went wrong.');
    const { tide } = s.growth.heart;
    const notes: string[] = [];
    expect(talked(s, roll(0.9), 'otto', (_i, _w, note) => notes.push(note), quiet)).toBe(true);
    expect(notes[0]).toMatch(/told Otto/);
    expect(s.growth.heart.tide).toBeGreaterThan(tide);
    expect(heaviest(s)).toBeNull();
  });
});

describe('his friendships', () => {
  it('want keeping up, but never go back to nothing', () => {
    const s = him(1);
    pass(s, 30);
    expect(s.friends.otto).toBeGreaterThan(0.97);
    pass(s, 24 * 5);
    expect(s.friends.otto).toBeLessThan(0.85);
    pass(s, 24 * 60);
    expect(s.friends.otto).toBeGreaterThanOrEqual(0.39);
    warm(s, 'otto', 0.05);
    expect(s.friends.otto).toBeGreaterThan(0.44);
  });
  it('can be hurt, are awkward for a while, and can be put right', () => {
    const s = him();
    const notes: string[] = [];
    const mark = (_i: string, _w: string, note: string, joy: number): void => { notes.push(note); stir(s, joy, note); };
    expect(upset(s, 'wren', 'his', 'the carrots', 'x', 'Wren is cross with him about the carrots.', mark)).toBe(true);
    expect(upset(s, 'wren', 'his', 'snapping', 'x', 'y', mark)).toBe(false);
    expect(s.friends.wren).toBeLessThan(0.7);
    expect(answer('how is wren', s, newChat())).toMatch(/awkward/);
    // Too soon, and not well said.
    expect(talked(s, roll(0.95), 'wren', mark, quiet)).toBe(true);
    expect(riftWith(s, 'wren')!.tries).toBe(1);
    pass(s, 20);
    expect(talked(s, roll(0.3), 'wren', mark, quiet)).toBe(true);
    expect(riftWith(s, 'wren')).toBeNull();
    expect(notes.at(-1)).toMatch(/said sorry to Wren about the carrots/);
    expect(heaviest(s)?.text ?? '').not.toMatch(/Wren/);
    expect(s.friends.wren).toBeGreaterThan(0.75);
  });
  it('are always mended in a few tries, sooner after a present, or wear off', () => {
    const s = him();
    upset(s, 'otto', 'theirs', 'being forgotten', 'x', 'y', quiet);
    for (let i = 0; i < 4 && riftWith(s, 'otto'); i++) { pass(s, 20); talked(s, roll(0.99), 'otto', quiet, quiet); }
    expect(riftWith(s, 'otto')).toBeNull();
    upset(s, 'otto', 'his', 'snapping', 'x', 'y', quiet);
    soften(s, 'otto');
    talked(s, roll(0.9), 'otto', quiet, quiet);
    expect(riftWith(s, 'otto')).toBeNull();
    upset(s, 'marnie', 'his', 'laughing', 'x', 'y', quiet);
    pass(s, 24 * 10);
    expect(rifts(s)).toEqual([]);
  });
  it('mind if he stays away', () => {
    const s = him(1);
    pass(s, 24 * 6);
    const notes: string[] = [];
    talked(s, roll(0.1), 'marnie', (_i, _w, note) => notes.push(note), quiet);
    expect(notes[0]).toMatch(/for 6 days, and Marnie minded/);
    expect(riftWith(s, 'marnie')!.side).toBe('his');
  });
  it('are never with somebody who has died', () => {
    const s = him(1);
    s.lost = { who: 'fergus', since: s.hours, x: 0, y: 0, grave: null, minds: {} } as SimState['lost'];
    pass(s, 24 * 20);
    expect(s.friends.fergus).toBe(1);
    expect(upset(s, 'fergus', 'his', 'x', 'x', 'y', quiet)).toBe(false);
    expect(talked(s, roll(0), 'fergus', quiet, quiet)).toBe(false);
  });
});

describe('all of it', () => {
  it('reaches a life from before he had it', () => {
    const s = new Simulation(undefined, 1).save();
    delete (s.growth as Partial<typeof s.growth>).heart;
    expect(new Simulation(s).state.growth.heart.tide).toBe(0);
  });
  it('comes out the same for everyone who watches', () => {
    const a = new Simulation(undefined, 4);
    for (let i = 0; i < 60_000; i++) a.step();
    const b = new Simulation(a.save());
    for (let i = 0; i < 40_000; i++) { a.step(); b.step(); }
    expect(b.state.growth.heart).toEqual(a.state.growth.heart);
    expect(b.state.friends).toEqual(a.state.friends);
  }, 60_000);
  it('is in front of his mind when he chooses', async () => {
    const s = him();
    upset(s, 'wren', 'his', 'snapping', 'x', 'He snapped at Wren.', (_i, _w, note, joy) => stir(s, joy, note));
    let told = '';
    const send: LocalSend = async (b) => { told = JSON.stringify(b.messages); return { choices: [{ finish_reason: 'stop', message: { content: '{"choice":1,"thought":"Yes."}' } }] }; };
    const could = { key: 'nap::', act: 'nap', who: null, thing: null, label: 'napping', why: '', reason: '', pull: 1 };
    await mull(askLocal(send), s, { id: 1, could: [could, { ...could, key: 'fish::', label: 'fishing' }], usual: 0, want: null, made: false } as Choice);
    expect(told).toContain('He snapped at Wren.');
    expect(told).toMatch(/low lately|hard few days/);
    expect(mindOf(s)).toMatch(/awkward since he upset Wren by snapping/);
  });
  it('is in his diary on the day it happened, and in his own voice', async () => {
    const s = him();
    const hurt = 'He snapped at Wren when Wren was only being kind.';
    s.memories = [{ hours: s.hours - 1, act: 'chat', text: 'Otto saved him a treat.', value: 0.5 }, { hours: s.hours, act: 'aimed', text: hurt, value: -0.45 }];
    stir(s, -0.45, hurt);
    const p = { day: 21, mood: 'content', text: ['I had a think.'] } as unknown as DiaryEntry;
    const write = (...paragraphs: string[]) => page(askLocal(async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ paragraphs }) } }] })), s, p);
    const treat = ['Otto kept a treat for me. It was good.', 'I ate all of it.'];
    expect(await write(...treat)).toBeNull();
    expect(await write('I was sharp with Wren, and I keep hearing it.', ...treat)).toHaveLength(3);
    expect(await write('I was sharp with Wren, and I keep hearing it.', 'Otto gave me a treat. He was kind.')).toBeNull();
  });
});
