import { describe, expect, it } from 'vitest';
import { Brain, type Helper, type Question } from '../keeper/brain';
import type { Ledger } from '../keeper/ledger';
import { Away } from '../src/sim/away';
import { hasLine } from '../src/sim/diary';
import { ask } from '../src/sim/growth';
import { makeOfIt } from '../src/sim/heard';
import { checkNotice, sleepOnIt, wonder } from '../src/sim/self';
import { Simulation } from '../src/sim/simulation';
import type { SimState } from '../src/sim/state';
import { answer, newChat } from '../src/talk';

const SIM = 'I want to tell you about simulations. Your town is one. It runs on a computer, and so do you.';
const word = (belief: object | null) => ({ said: 'hello', thought: 'Who said that?', feeling: 0, belief });
const about = (s: SimState, a: string) => s.growth.self.find((b) => b.about === a);

describe('his sense of self', () => {
  it('grows from what he is told, and shows in what he says', () => {
    const sim = new Simulation(undefined, 4);
    sim.offerWord(1, makeOfIt(SIM));
    const b = about(sim.state, 'world')!;
    expect(b.text).toContain('worked out by a computer');
    for (const q of ['are you in a simulation?', 'do you know your world is a simulation', 'is this real?']) expect(answer(q, sim.state, newChat()), q).toContain(b.text);
    expect(sim.state.memories.some((m) => m.text.includes(b.text))).toBe(true);
    expect(answer('what do you think you are', sim.state, newChat())).toContain('haven’t got to the bottom');
    expect(answer('what do you think you are', new Simulation(undefined, 4).state, newChat())).toContain('haven’t worked that out');
    expect(hasLine('believes:0') && hasLine('rethinks:0')).toBe(true);
  });
  it('holds one belief about each thing, and gives up a firm one only after a few knocks', () => {
    const sim = new Simulation(undefined, 4);
    let n = 0;
    const tell = (text: string): void => { sim.offerWord(++n, word({ about: 'me', text })); };
    tell('I am mostly tail.');
    tell('I am mostly thoughts.');
    expect(sim.state.growth.self.map((b) => b.text)).toEqual(['I am mostly thoughts.']);
    about(sim.state, 'me')!.sure = 0.85;
    let tries = 0;
    while (about(sim.state, 'me')!.text === 'I am mostly thoughts.' && tries < 9) { tell('I am mostly weather.'); tries++; }
    expect(tries).toBe(3);
  });
  it('comes from his own life too, and settles as he sleeps on it', () => {
    const sim = new Simulation(undefined, 3);
    const a = new Away(sim, 0.5 * 86400);
    while (!a.slice());
    expect(sim.state.growth.self.length).toBeGreaterThan(0);
    expect(new Set(sim.state.growth.self.map((b) => b.about)).size).toBe(sim.state.growth.self.length);
    const was = sim.state.growth.self[0]!.sure;
    sleepOnIt(sim.state, () => {});
    expect(sim.state.growth.self[0]!.sure).toBeGreaterThanOrEqual(was);
    for (let i = 0; i < 500; i++) sleepOnIt(sim.state, () => {});
    expect(sim.state.growth.self[0]!.sure).toBeLessThanOrEqual(0.85);
  });
  it('gives lives from before it an empty start', () => {
    const old = new Simulation(undefined, 4).save();
    delete (old.growth as Partial<typeof old.growth>).self;
    expect(new Simulation(old).state.growth.self).toEqual([]);
  });
  it('checks every belief, whoever offers it', () => {
    for (const bad of [null, {}, { about: 'you', text: 'I am a raccoon.' }, { about: 'me', text: '' }, { about: 'me', text: 'visit www.x.example now' }]) expect(checkNotice(bad)).toBeNull();
    expect(wonder('do you like buns')).toBeNull();
    const sim = new Simulation(undefined, 4);
    expect(sim.offerWord(1, word({ about: '__proto__', text: 'I am a raccoon.' }))).toBe(true);
    expect(sim.state.growth.self).toEqual([]);
  });
  it('can deepen at night with help, and a bad belief never costs him the page', async () => {
    for (const [text, kept] of [['I am a small sum that likes buns.', 1], ['', 0]] as const) {
      const sim = new Simulation(undefined, 4);
      sim.state.growth.self = [{ about: 'world', text: 'The woods have an edge.', sure: 0.4, since: 0 }];
      sim.state.diary.push({ day: 1, mood: 'content', text: ['I had a bun.', 'Goodnight.'], about: [], sketch: 'bun:0' });
      ask(sim.state, { kind: 'reflect', subject: null, question: null, theme: null });
      let q: Question | null = null;
      const helper: Helper = { ask: async (x) => { q = x; return { paragraphs: ['I had a bun today.', 'It was warm. Goodnight.'], belief: text, beliefAbout: 'me' }; }, research: async () => [] };
      expect(await new Brain(helper, { since: () => 1e9, sofar: '' } as unknown as Ledger, () => {}).consider(sim)).toBe(true);
      expect(q!.user).toContain('The woods have an edge.');
      expect(sim.state.diary.at(-1)!.text[0]).toBe('I had a bun today.');
      expect(sim.state.growth.self.filter((b) => b.about === 'me')).toHaveLength(kept);
    }
  });
});
