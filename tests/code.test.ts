import { describe, expect, it } from 'vitest';
import { Brain, PACE, type Helper, type Question } from '../keeper/brain';
import type { Ledger } from '../keeper/ledger';
import { checkProgram, compose, coded, listing, onSlate, readyToCode, run, sense, SLATE, type Line, type Sense } from '../src/sim/code';
import { hasLine } from '../src/sim/diary';
import { ask } from '../src/sim/growth';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import type { Doing, SimState } from '../src/sim/state';
import { answer, newChat } from '../src/talk';

const W: Sense = { hour: 9, friends: 3, things: 2, day: 4, night: false, rain: false, happy: false };
const one = (d: 'forward' | 'hop' | 'turn' | 'repeat', n: number, by: 'one' | 'round' | 'friends' | 'hour' | 'things' = 'one'): Line => ({ do: d, n, by });
const end: Line = { do: 'end' };
const finish = (s: SimState, outcome: number, seed = 1, mark = (): void => {}): void => coded(s, new Rng(seed), { id: 'code', outcome } as Doing, mark);
const thinker = (seed = 4): Simulation => { const sim = new Simulation(undefined, seed); sim.state.growth.self = [{ about: 'world', text: 'It is all worked out by a computer.', sure: 0.5, since: 0 }]; return sim; };

describe('his programming language', () => {
  it('does what it says', () => {
    const square = run([one('repeat', 4), one('forward', 40), one('turn', 90), end], W);
    expect(square).toHaveLength(4);
    expect(Math.hypot(square[3]!.x1 - square[0]!.x0, square[3]!.y1 - square[0]!.y0)).toBeLessThan(1e-6);
    // Loops inside loops, and counting by the round and by the world.
    expect(run([one('repeat', 3), one('repeat', 2), one('forward', 5), end, one('turn', 40), end], W)).toHaveLength(6);
    expect(run([one('repeat', 1, 'friends'), one('forward', 5), one('turn', 90), end, one('forward', 5)], W)).toHaveLength(4);
    expect(run([one('repeat', 1, 'things'), one('forward', 5), end, one('forward', 5)], { ...W, things: 0 })).toHaveLength(1);
    const len = run([one('repeat', 3), one('forward', 2, 'round'), end], W).map((p) => Math.hypot(p.x1 - p.x0, p.y1 - p.y0));
    expect(len[2]! / len[0]!).toBeCloseTo(3);
    const rain: Line[] = [{ do: 'if', when: 'rain' }, one('repeat', 2), one('forward', 9), end, end, one('forward', 9)];
    expect([run(rain, W).length, run(rain, { ...W, rain: true }).length]).toEqual([1, 3]);
  });
  it('always ends and always fits, whatever anyone writes', () => {
    const r = new Rng(8);
    const n = (k: number): number => Math.floor(r.next() * k);
    for (let i = 0; i < 3000; i++) {
      const lines = Array.from({ length: n(17) }, (): Line => [one('forward', n(121) - 60, 'hour'), one('hop', n(60)), one('turn', n(720) - 360, 'round'), one('repeat', 1 + n(36), 'hour'), end, { do: 'dot' } as Line, { do: 'if', when: 'happy' } as Line, { do: 'if', when: 'day' } as Line][n(8)]!);
      const out = run(lines, { ...W, hour: n(24) });
      expect(out.length).toBeLessThanOrEqual(360);
      for (const p of out) for (const v of [p.x0, p.y0, p.x1, p.y1]) expect(Math.abs(v)).toBeLessThanOrEqual(SLATE + 0.01);
    }
    const deep = Array.from({ length: 12 }, () => one('repeat', 36));
    expect(run([...deep, one('turn', 1)], W)).toEqual([]);
  });
  it('takes only its own words', () => {
    const good = { name: 'Hello Square', says: 'It goes round.', lines: [one('repeat', 4), one('forward', 40), one('turn', 90), end] };
    expect(checkProgram(good)).toEqual(good);
    for (const lines of [[], 'x', [{ do: 'eval', n: 1 }, ...good.lines], [...good.lines, end], [{ do: 'if', when: 'rain' }, ...good.lines, end], [{ do: 'colour', colour: 'url(x)' }, ...good.lines], Array(40).fill(good.lines[1])]) expect(checkProgram({ ...good, lines })).toBeNull();
    expect(checkProgram({ ...good, says: 'see https://x.example' })).toBeNull();
    expect(checkProgram({ ...good, lines: [one('repeat', 9999), { do: 'forward', n: 1e9, by: 'constructor', extra: 'alert(1)' }, one('turn', 90), end] })?.lines.slice(0, 2)).toEqual([one('repeat', 36), one('forward', 60)]);
  });
  it('can be read, with the loops set in', () => {
    expect(listing({ lines: [one('repeat', 4), one('forward', 2, 'round'), end] })).toEqual(['repeat 4', '  forward 2 × round', 'end']);
  });
});

describe('Biscuit the programmer', () => {
  it('starts only once he wonders how things work', () => {
    expect(readyToCode(new Simulation(undefined, 4).state)).toBe(false);
    expect(readyToCode(thinker().state)).toBe(true);
  });
  it('has ideas of his own that all really work, and get harder', () => {
    const s = thinker().state;
    const names: string[] = [];
    for (let i = 0; i < 20; i++) {
      s.growth.skills.coding = i / 20;
      const d = compose(s, new Rng(i));
      expect(checkProgram(d), d.name).toEqual(d);
      s.growth.draft = d;
      s.hours += 60;
      finish(s, 0, i);
      if (!names.includes(d.name)) names.push(d.name);
      expect(s.growth.programs.length).toBeLessThanOrEqual(8);
    }
    expect(names[0]).toBe('Hello Square');
    expect(names).toContain('Chalk Clock');
    expect(s.growth.programs.some((p) => p.version > 1)).toBe(true);
  });
  it('makes mistakes that show, and puts them right', () => {
    const s = thinker().state;
    const right = structuredClone(compose(s, new Rng(1)));
    finish(s, 1);
    const p = onSlate(s.growth)!;
    expect(p.bug).not.toBeNull();
    expect(run(p.lines, sense(s))).not.toEqual(run(right.lines, sense(s)));
    s.hours += 10;
    expect(readyToCode(s)).toBe(true);
    finish(s, 1);
    expect(p.bug).not.toBeNull();
    finish(s, 0);
    expect(p.bug).toBeNull();
    expect(p.lines.map((l) => l.do)).toEqual(right.lines.map((l) => l.do));
    expect(p.lines.find((l) => l.do === 'turn')).toEqual(right.lines.find((l) => l.do === 'turn'));
  });
  it('does it in the course of an ordinary life, remembers it and can talk about it', () => {
    const sim = thinker();
    for (let i = 0; i < 20 * 60 * 24 * 9; i++) sim.step(1);
    const s = sim.state;
    expect(s.timesDone.code).toBeGreaterThan(0);
    expect(s.growth.programs.length).toBeGreaterThan(0);
    expect(s.memories.some((m) => /program called/.test(m.text))).toBe(true);
    expect(answer('what have you programmed', s, newChat())).toContain(onSlate(s.growth)!.name);
    expect(answer('show me your code', s, newChat())).toContain('repeat');
    for (const k of ['code', 'coded', 'recoded', 'bug', 'debugged', 'stumped']) expect(hasLine(`${k}:0`), k).toBe(true);
    // Every step of a saved life carries on the same.
    const [a, b] = [new Simulation(sim.save()), new Simulation(JSON.parse(JSON.stringify(sim.save())) as SimState)];
    for (let i = 0; i < 5000; i++) { a.step(); b.step(); }
    expect(JSON.stringify(a.save())).toBe(JSON.stringify(b.save()));
  }, 30_000);
  it('gives an older life the new skill instead of a hole', () => {
    const old = new Simulation(undefined, 4).save();
    delete (old.growth.skills as Partial<typeof old.growth.skills>).coding;
    delete (old.growth as Partial<typeof old.growth>).programs;
    const s = new Simulation(old).state;
    expect([s.growth.skills.coding, s.growth.programs]).toEqual([0.08, []]);
  });
  it('can be helped to an idea, which is checked like any other', async () => {
    for (const [lines, taken] of [[[one('repeat', 5), one('forward', 30), one('turn', 144), end], true], [[{ do: 'fetch', n: 1 }], false]] as const) {
      const sim = thinker();
      ask(sim.state, { kind: 'program', subject: null, question: null, theme: 'making' });
      let q: Question | null = null;
      const helper: Helper = { ask: async (x) => { q = x; return { name: 'Fern Star', says: 'A star for the ferns.', lines }; }, research: async () => [] };
      expect(await new Brain(helper, { since: () => 1e9, sofar: '' } as unknown as Ledger, () => {}).consider(sim)).toBe(taken);
      expect(q!.share).toBe(PACE.program.share);
      expect(sim.state.growth.draft?.name).toBe(taken ? 'Fern Star' : undefined);
    }
  });
});
