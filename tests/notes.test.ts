import { describe, expect, it } from 'vitest';
import { firstDay, plan } from '../keeper/plan';
import { hatch, settle } from '../src/sim/aims';
import { makeOfIt } from '../src/sim/heard';
import { answered, keepNote, tellNote, wordsOf } from '../src/sim/notes';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { VILLAGERS } from '../src/sim/villagers';
import { answer, newChat } from '../src/talk';
import { HOUR, TICK_MS, Timeline, type LifeFile } from '../src/timeline';

const NOON = Date.UTC(2027, 0, 5, 12);
const again = (f: LifeFile): LifeFile => JSON.parse(JSON.stringify(f)) as LifeFile;
const WORDS = 'I left you a bun but it walked off. Did you see it? From Biscuit.';

describe('the notes he leaves', () => {
  it('always say something, in better words if there are any', () => {
    const s = new Simulation(undefined, 5).state;
    keepNote(s, 12, 'hilltop', null);
    keepNote(s, 12, 'hilltop', null);
    keepNote(s, 14, 'laneBench', 'marnie');
    expect(s.growth.notes).toHaveLength(2);
    expect(wordsOf(s.growth.notes[1]!)).toMatch(/Dear Marnie.*From Biscuit/);
    expect(tellNote(s, 12, 'bridge', WORDS)).toBe(false);
    expect(tellNote(s, 12, 'hilltop', 'Go to https://example.com now')).toBe(false);
    expect(tellNote(s, 12, 'hilltop', WORDS)).toBe(true);
    expect(tellNote(s, 12, 'hilltop', `${WORDS} Again.`)).toBe(false);
    answered(s, 'marnie', 'Come by before four.');
    expect(s.growth.notes[1]!.reply).toBe('Come by before four.');
    expect(answer('what does your note say', s, newChat())).toContain('Come by before four.');
    expect(answer('did you leave a note on the hill', s, newChat())).toMatch(/note/);
  });
  it('are found again if he left them before any of this', () => {
    const s = new Simulation(undefined, 5).state;
    s.growth.doings.lying.push({ id: 9, kind: 'note', spot: 'hilltop', by: 'biscuit', for: null, since: 3, buried: false, stage: 0, grown: 0, seen: true });
    s.growth.doings.gone.push({ id: 7, kind: 'note', spot: 'laneBench', by: 'otto', hours: 2, seen: true }, { id: 8, kind: 'bun', spot: 'well', by: 'wind', hours: 2, seen: true });
    s.growth.doings.past.push({ key: 'letter:otto', name: 'write to Otto and see if Otto writes back', done: true, hours: 1 });
    settle(s, new Rng(1), () => {});
    settle(s, new Rng(1), () => {});
    expect(s.growth.notes.map((n) => [n.spot, n.to])).toEqual([['laneBench', 'otto'], ['hilltop', null]]);
  });
  it('get their words at the moment they are put down, and nothing else changes', async () => {
    const start = firstDay(NOON);
    start.state.growth.doings.bag = ['note'];
    const step = (o: object) => ({ do: 'leave', what: 'note', who: null, where: 'hilltop', pose: null, wait: 0, think: 'There.', ...o }) as never;
    start.state.growth.doings.aim = { id: 1, key: 'own:x', name: 'leave a note on the hill', why: 'Somebody might like one.', steps: [step({})], at: 0, tries: 0, began: start.state.hours, touched: start.state.hours, puzzle: null, asked: [], from: null };
    const run = async (pen?: () => Promise<string>) => { const f = again(await plan(again(start), { rules: 'r', now: NOON, help: () => null, ...(pen ? { pen } : {}) })); const t = new Timeline(f); while (t.n < 2.9 * HOUR) t.step(); return { f, s: t.sim.state }; };
    const [a, b] = [await run(), await run(async () => WORDS)];
    const hill = b.s.growth.notes.find((n) => n.spot === 'hilltop')!;
    expect(hill.about).toBe('leave a note on the hill');
    expect(hill.told).toBe(WORDS);
    for (const n of b.s.growth.notes) delete n.told;
    expect(JSON.stringify(b.s)).toBe(JSON.stringify(a.s));
    const asked: number[] = [];
    await plan(b.f, { rules: 'r', now: NOON + HOUR * TICK_MS, help: () => null, pen: async (_, n) => { asked.push(n.hours); return null; } });
    expect(asked).not.toContain(hill.hours);
  }, 60_000);
  it('he knows when somebody has read one, and a thank you is a thank you', () => {
    expect(makeOfIt('I found your note on the hill. Thank you. It made my day.')).toMatchObject({ feeling: 0.7, thought: expect.stringContaining('My note') });
    expect(makeOfIt("I saw you left me a bun, and I appreciate it. I'm sorry it got stolen.").feeling).toBeGreaterThan(0);
  });
});

describe('plans about somebody who has died', () => {
  it('are never made again, not even to make friends for him', () => {
    for (let seed = 1; seed < 400; seed++) {
      const s = new Simulation(undefined, 5).state;
      for (const v of VILLAGERS) s.friends[v.id] = 0.6;
      s.lost = { who: 'fergus', since: 0, x: 0, y: 0, grave: null, minds: { biscuit: { doubt: 12, seen: 0, told: 0 } } };
      hatch(s, new Rng(seed), () => {});
      const a = s.growth.doings.aim;
      expect(`${a?.name} ${a?.from}`).not.toMatch(/fergus/i);
    }
  });
});
