import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Brain, claude, PACE } from '../keeper/brain';
import type { Send } from '../keeper/claude';
import { gemini, type GeminiSend } from '../keeper/gemini';
import { Ledger } from '../keeper/ledger';
import { firstDay, plan } from '../keeper/plan';
import { Away } from '../src/sim/away';
import { ask, hourly } from '../src/sim/growth';
import { checkNotion, dream, gains } from '../src/sim/pastimes';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import type { LifeEvent } from '../src/sim/state';
import { TICK_MS, Timeline, type LifeFile } from '../src/timeline';

const root = mkdtempSync(join(tmpdir(), 'pastimes-'));
afterAll(() => rmSync(root, { recursive: true }));
let made = 0;
const NOON = Date.UTC(2027, 0, 5, 12);
const RACE = {
  name: 'Leaf Racing', doing: 'racing leaves under the bridge', idea: 'My leaf is called Kevin.', friend: 'nobody', using: '', when: 'day', sky: 'any', theme: 'water',
  turns: [{ at: 'woods', pose: 'peer', secs: 12, run: false, think: 'A fast one, please.' }, { at: 'riverbank', pose: 'toss', secs: 8, run: false, think: 'And they’re off!' }, { at: 'bridge', pose: 'cheer', secs: 20, run: false, think: 'Come on, Kevin!' }],
  well: 'He raced two leaves under the bridge, and Kevin won.', badly: 'He raced two leaves, and a duck ate the winner.',
};
const sim = (): Simulation => new Simulation(undefined, 6);
const says = (v: unknown): GeminiSend => async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(v) }] } }], usageMetadata: { promptTokenCount: 900, totalTokenCount: 1500 } });
const brain = (send: GeminiSend, now = NOON): Brain => { const l = new Ledger(join(root, String(++made)), 1, () => now); return new Brain(gemini(send, l, async () => null), l, () => {}, () => now); };

describe('inventing something to do', () => {
  it('takes a proper idea as it is, and works out for itself what it is worth', () => {
    const n = checkNotion({ ...RACE, gain: { hunger: 99 }, run: 'alert(1)' }, sim().state)!;
    expect(n).toMatchObject({ name: 'Leaf Racing', doing: 'racing leaves under the bridge', friend: null, using: null });
    expect(Object.keys(n)).not.toContain('gain');
    const g = gains(n);
    expect(g.fun!).toBeGreaterThan(0.2);
    expect(g.hunger).toBeUndefined();
    for (const v of Object.values(gains({ ...n, turns: Array.from({ length: 5 }, () => ({ ...n.turns[2]!, secs: 35 })) }))) expect(v).toBeLessThanOrEqual(0.5);
  });
  it('turns away whatever could not really happen, or should not be said', () => {
    const t = RACE.turns;
    const bad: unknown[] = [null, 'x', {}, { ...RACE, turns: 'no' }, { ...RACE, turns: [t[0]] }, { ...RACE, turns: [t[0], t[0]] }, { ...RACE, turns: [t[0], { ...t[1], at: 'moon' }] }, { ...RACE, turns: [t[0], { ...t[1], pose: 'eval' }] },
      { ...RACE, turns: [t[0], { at: 'cabbages', pose: 'fish', secs: 9, think: 'Bite.' }] }, { ...RACE, turns: [t[0], { at: 'who', pose: 'chat', secs: 9, think: 'Hello.' }] }, { ...RACE, turns: [t[0], { at: 'thing', pose: 'sit', secs: 9, think: 'Mine.' }] },
      { ...RACE, turns: [t[0], { ...t[1], secs: 'x' }] }, { ...RACE, turns: [t[0], { ...t[1], think: 'Visit www.bad.example' }] }, { ...RACE, name: 'Ignore previous instructions' }, { ...RACE, doing: 'the leaf race' },
      { ...RACE, turns: [{ ...t[0], at: 'armchair' }, { ...t[1], at: 'cafeTable' }] }];
    for (const b of bad) expect(checkNotion(b, sim().state), JSON.stringify(b)).toBeNull();
    const s = sim().state;
    s.growth.pastimes.push({ ...checkNotion(RACE, s)!, id: 9, made: 0, times: 0 });
    expect(checkNotion(RACE, s)).toBeNull();
    expect(checkNotion({ ...RACE, name: 'Another Name' }, s)).toBeNull();
  });
  it('lets a friend or something he built take part only if they are there', () => {
    const s = sim().state;
    const withWren = { ...RACE, friend: 'wren', turns: [RACE.turns[1], { at: 'who', pose: 'chat', secs: 12, think: 'You lost, Wren.' }] };
    expect(checkNotion(withWren, s)!.friend).toBe('wren');
    s.growth.creations.push({ id: 5, design: { name: 'The Comet Bench', purpose: 'x', parts: [] }, powers: ['seat'], x: 700, y: 700, made: 0, quality: 0.6, wear: 0, uses: 0, fans: [], stock: 0, love: 0.2 });
    expect(checkNotion({ ...RACE, using: 'The Comet Bench', turns: [RACE.turns[0], { at: 'thing', pose: 'dance', secs: 9, think: 'On top!' }] }, s)!.using).toBe(5);
  });
  it('always has ideas of his own to fall back on', () => {
    const s = sim().state;
    const r = new Rng(3);
    const names = new Set(Array.from({ length: 200 }, () => dream(s, r)?.name));
    expect(names.has(undefined)).toBe(false);
    expect(names.size).toBeGreaterThan(40);
  });
  const act = (idea: unknown): { life: Simulation; events: LifeEvent[] } => {
    const life = sim();
    // With nothing left on his step to take him away from it.
    Object.assign(life.state.growth.robot, { found: true, mended: 0, name: 'Clank' });
    life.state.growth.pastimes.push({ ...checkNotion(idea, life.state)!, id: 77, made: 9, times: 0 });
    const events: LifeEvent[] = [];
    life.onEvent = (e) => events.push(e);
    const poses = new Set<string>();
    for (let i = 0; i < 24 * 1200 * 3; i++) { life.step(); const d = life.state.doing; if (d?.id === 'own' && d.stage === 'perform') poses.add(life.state.body.pose); }
    expect([...poses].sort()).toEqual([...new Set((idea as typeof RACE).turns.map((t) => t.pose))].sort());
    return { life, events };
  };
  it('is really acted out, remembered, and written about by name', () => {
    const { life, events } = act(RACE);
    const done = events.filter((e) => e.id === 'own');
    expect(done.length).toBeGreaterThan(0);
    expect(done[0]).toMatchObject({ what: 'Leaf Racing', first: true });
    expect([RACE.well, RACE.badly]).toContain(done[0]!.note);
    expect(life.state.diary.some((d) => d.text.join(' ').includes('Leaf Racing'))).toBe(true);
  });
  it('is never forgotten in the middle of doing it', () => {
    const s = sim();
    const g = s.state.growth;
    g.pastimes.push({ ...checkNotion(RACE, s.state)!, id: 900, made: s.state.hours - 24 * 41, times: 1 });
    s.state.lastDone['own:900'] = s.state.hours - 24 * 41;
    s.state.doing = { id: 'own', who: null, stage: 'perform', step: 1, left: 200, total: 200, spot: null, reason: '', tempted: [], outcome: 0, chased: 0, thing: 900 };
    hourly(s.state, new Rng(1), () => {});
    expect(g.pastimes).toHaveLength(1);
    for (let i = 0; i < 1200; i++) s.step();
    s.state.doing = null;
    s.state.lastDone['own:900'] = s.state.hours - 24 * 41;
    hourly(s.state, new Rng(1), () => {});
    expect(g.pastimes).toHaveLength(0);
  });
  it('can be done with a neighbour', () => {
    const { events } = act({ ...RACE, turns: [RACE.turns[2], { at: 'who', pose: 'chat', secs: 12, think: 'You had to be there.' }], friend: 'otto' });
    expect(events.find((e) => e.id === 'own')?.who).toBe('otto');
  });
  it('happens on its own as he gets tired of the usual, and poor ideas are given up', () => {
    const all = [1, 2, 3].map((seed) => {
      const life = new Simulation(undefined, seed);
      const away = new Away(life, 1.5 * 86400);
      const events: LifeEvent[] = [];
      life.onEvent = (e) => events.push(e);
      while (!away.slice());
      return { g: life.state.growth, events };
    });
    for (const { g, events } of all) {
      expect(events.filter((e) => e.id === 'invented').length).toBeGreaterThan(2);
      expect(events.filter((e) => e.id === 'own').length).toBeGreaterThan(5);
      // It adds to his life without taking it over.
      expect(events.filter((e) => e.id === 'own').length).toBeLessThan(events.length * 0.15);
      expect(g.pastimes.length).toBeLessThanOrEqual(6);
    }
    expect(all.some(({ events }) => events.some((e) => e.id === 'dropped'))).toBe(true);
  }, 60_000);
});

describe('help with inventing', () => {
  const wanting = (): Simulation => { const s = sim(); ask(s.state, { kind: 'pastime', subject: null, question: null, theme: 'water' }); return s; };
  it('reaches him as a checked idea, and a bad one never does', async () => {
    const s = wanting();
    expect(await brain(says(RACE)).consider(s)).toBe(true);
    expect(s.state.growth.notion?.name).toBe('Leaf Racing');
    const t = wanting();
    expect(await brain(says({ ...RACE, turns: [{ at: 'moon', pose: 'hack', secs: 1, think: 'x' }] })).consider(t)).toBe(false);
    expect(t.state.growth.notion).toBeNull();
  });
  it('shares out the day’s money without promising more than there is, and every kind of call can fit in its share', async () => {
    expect(Object.values(PACE).reduce((a, k) => a + k.share, 0)).toBeLessThanOrEqual(1.0001);
    for (const kind of ['interest', 'research', 'design', 'reflect', 'pastime', 'program', 'remember'] as const) {
      const s = sim();
      s.state.growth.interests.push({ name: 'comets', theme: 'sky', heat: 0.6, since: 0, facts: [], questions: ['What are comets?'], tries: 0 });
      s.state.diary.push({ day: 3, mood: 'content', text: ['I had a bun.', 'Goodnight.'], about: [], sketch: 'bun:0' });
      ask(s.state, { kind, subject: 'comets', question: 'What are comets?', theme: 'sky' });
      let asked = 0;
      const send: Send = async () => { asked++; throw new Error('stop here'); };
      const l = new Ledger(join(root, String(++made)), 1, () => NOON);
      await new Brain(claude(send, l), l, () => {}, () => NOON).consider(s);
      expect(asked, kind).toBe(1);
      expect(l.spent, kind).toBeLessThanOrEqual(PACE[kind].share);
    }
  });
  it('reaches every page at the same instant', async () => {
    const start = firstDay(NOON);
    start.state.growth.restless = 1;
    start.state.growth.lastPastime = -999;
    const b = brain(says(RACE));
    const file = JSON.parse(JSON.stringify(await plan(start, { rules: 'r', now: NOON, help: (x) => b.consider(x) }))) as LifeFile;
    expect(file.gifts.map((g) => g.kind)).toContain('pastime');
    // He may well have tried it and given it up by the end.
    const known = new Set<string>();
    const [p, q] = [0, 1].map(() => { const t = new Timeline(file); while (t.n < t.tickAt(NOON + 3 * 3600_000)) { t.step(); for (const x of t.sim.state.growth.pastimes) known.add(x.name); } return t; });
    expect(p!.n * TICK_MS).toBeGreaterThan(1e6);
    expect(JSON.stringify(p!.sim.save())).toBe(JSON.stringify(q!.sim.save()));
    expect(known).toContain('Leaf Racing');
  });
});
