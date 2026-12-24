import { describe, expect, it } from 'vitest';
import { askLocal, guess, mull } from '../keeper/local';
import { firstDay, plan } from '../keeper/plan';
import { foundText, keyOf, lookFor, newNotebook, nextTest, questionText, settle, strike, tallyOf, turnPages, verdict, type Matter, type Trial } from '../src/sim/notebook';
import { hatch, testDue } from '../src/sim/aims';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { SPOTS } from '../src/sim/spots';
import { goesDown, newBelow } from '../src/sim/well';
import { Timeline } from '../src/timeline';

const NOON = Date.UTC(2027, 0, 5, 12);
const t = (given: boolean, saw: boolean, n = 1): Trial[] => Array.from({ length: n }, () => ({ hours: 0, given, saw }));
const quiet = (): void => {};
/** A night by the well, with a question about it. */
function asking(matter: Matter, yes = true) {
  const sim = new Simulation(undefined, 3);
  const s = sim.state;
  s.hours = 24 * 5 + 20.5;
  s.below = newBelow(s.hours);
  goesDown(s, 'stone', false);
  s.growth.book = { ...newNotebook(0), next: 2, posed: { id: 1, at: s.hours, struck: 'x', could: [matter] } };
  expect(settle(s, 1, keyOf(matter), yes, 'I just do.', quiet)).toBe(true);
  return s;
}
const AFTER_RAIN: Matter = { of: 'well', sign: 'marks', given: 'rain' };

describe('his notebook', () => {
  it('counts what he saw for or against his guess, whichever it was', () => {
    const trials = [...t(true, true, 2), ...t(true, false), ...t(false, false), ...t(false, true)];
    expect(tallyOf({ trials, yes: true })).toEqual({ pro: 3, con: 2 });
    expect(tallyOf({ trials, yes: false })).toEqual({ pro: 2, con: 3 });
  });
  it('makes up his mind only after looking both ways', () => {
    expect(verdict(t(true, true, 20))).toBeNull();
    expect(verdict([...t(true, true, 4), ...t(false, false, 4)])).toBe(true);
    expect(verdict([...t(true, true, 2), ...t(true, false, 2), ...t(false, true, 2), ...t(false, false, 2)])).toBe(false);
    // Something that never happens tells him nothing.
    expect(verdict([...t(true, false, 9), ...t(false, false, 9)])).toBeNull();
  });
  it('starts from a surprise, one question at a time, and never one that wasn’t on offer', () => {
    const s = new Simulation(undefined, 3).state;
    s.growth.book.last = s.hours - 50;
    for (let i = 0; i < 20 && !s.growth.book.posed; i++) strike(s, { of: 'well', sign: 'light' });
    const { posed } = s.growth.book;
    expect(posed!.could.map(questionText)).toContain('is there a light down the well more often after rain');
    expect(settle(s, posed!.id, 'rain:sun', true, '', quiet)).toBe(false);
    expect(settle(s, posed!.id, keyOf(posed!.could[0]!), 'yes', '', quiet)).toBe(false);
    expect(settle(s, posed!.id, keyOf(posed!.could[0]!), false, '<b>No</b>', quiet)).toBe(true);
    for (let i = 0; i < 20; i++) strike(s, { of: 'well', sign: 'sound' });
    expect(s.growth.book.posed).toBeNull();
  });
  it('rolls the same however often he has been saved along the way', () => {
    const [a, b] = [new Simulation(undefined, 3), new Simulation(undefined, 3)];
    for (const sim of [a!, b!]) {
      sim.state.growth.book.last = -99;
      for (let i = 0; i < 4000; i++) { sim.step(); if (sim === b && i % 700 === 0) sim.save(); }
      for (let i = 0; i < 9; i++) strike(sim.state, { of: 'rain', was: 'cloud' });
    }
    expect(b!.save()).toEqual(a!.save());
    expect(a!.state.growth.book.rng).not.toBeNull();
  });
  it('writes down what is there, and not what he hoped for', () => {
    const s = asking(AFTER_RAIN);
    s.growth.book.wet = s.hours - 2;
    expect(lookFor(s, 'book:1', 'well', 0)).toBe('No marks.');
    s.below!.damp.push({ hours: s.hours, shape: 7, seen: true });
    s.growth.book.wet = s.hours - 60;
    expect(lookFor(s, 'book:1', 'well', 0)).toMatch(/marks by the well/);
    expect(s.growth.book.asking!.trials.map((x) => [x.given, x.saw])).toEqual([[true, false], [false, true]]);
    expect(tallyOf(s.growth.book.asking!)).toEqual({ pro: 0, con: 2 });
    // Broad daylight is no time to look for them.
    s.hours += 16;
    expect(lookFor(s, 'book:1', 'well', 0)).toBeNull();
    expect(s.growth.book.asking!.trials).toHaveLength(2);
  });
  it('counts passing by the same way whether or not there was anything to see', () => {
    const s = asking({ of: 'where', given: 'morning', who: 'wren', spot: 'cabbages' });
    const wren = s.neighbours.find((n) => n.id === 'wren')!;
    const at = (x: number): void => { Object.assign(s.body, { x, y: SPOTS.cabbages.y, inside: null, pose: 'walk' }); turnPages(s, quiet); };
    // Not there when he arrives, but there before he goes, is still there.
    for (const [day, here] of [[7, 'all along'], [8, 'never'], [9, 'in the end']] as const) {
      s.hours = 24 * day + 9;
      Object.assign(wren, { home: here !== 'all along', x: SPOTS.cabbages.x, y: SPOTS.cabbages.y });
      at(SPOTS.cabbages.x);
      expect(s.growth.book.asking!.trials).toHaveLength(day - 7);
      s.hours += 0.3;
      wren.home = here === 'never';
      at(SPOTS.cabbages.x);
      at(SPOTS.cabbages.x + 400);
    }
    expect(s.growth.book.asking!.trials.map((x) => x.saw)).toEqual([true, false, true]);
  });
  it('counts each thing he has left out once, gone or not', () => {
    const s = asking({ of: 'taken', given: 'food', spot: 'plaza', what: 'bun' });
    const lying = { spot: 'plaza' as const, by: 'biscuit' as const, for: null, buried: false, stage: 0 as const, grown: 0, seen: true };
    s.hours = 24 * 7 + 10;
    s.growth.doings.lying = [{ ...lying, id: 90, kind: 'button', since: s.hours - 20 }, { ...lying, id: 91, kind: 'bun', since: s.hours - 1 }];
    s.growth.doings.gone = [{ id: 92, kind: 'bun', spot: 'plaza', by: 'fergus', hours: s.hours - 2, seen: false }];
    Object.assign(s.body, { x: SPOTS.plaza.x, y: SPOTS.plaza.y, inside: null, pose: 'walk' });
    turnPages(s, quiet); turnPages(s, quiet);
    // The bun he has only just put down says nothing yet.
    expect(s.growth.book.asking!.trials.map((x) => [x.id, x.given, x.saw])).toEqual([[92, true, true], [90, false, false]]);
  });
  it('goes for the kind of look he has had less of, and does something about it', () => {
    const s = asking({ of: 'well', sign: 'sound', given: 'fed' });
    s.growth.book.asking!.trials = t(false, false, 3);
    const test = nextTest(s)!;
    expect(test.steps.map((x) => x.do)).toEqual(['get', 'drop', 'look']);
    expect(testDue(s)).toBe(true);
    hatch(s, new Rng(2), quiet);
    expect(s.growth.doings.aim!.key).toBe('book:1');
    expect(nextTest(asking({ of: 'rain', given: 'cloud' }))).toBeNull();
  });
  it('ends with what he found, right or wrong, and says so plainly', () => {
    for (const yes of [true, false]) {
      const s = asking(AFTER_RAIN, yes);
      s.growth.book.asking!.trials = [...t(true, true, 4), ...t(false, false, 4)];
      const notes: string[] = [];
      turnPages(s, (_i, _w, note) => { notes.push(note); });
      expect(s.growth.book.asking).toBeNull();
      expect(foundText(s.growth.book.found[0]!)).toBe('There are wet marks by the well more often after rain.');
      expect(notes[0]).toMatch(yes ? /guessed right/ : /guessed wrong/);
    }
  });
  it('reads properly, whatever the question', () => {
    const all: Matter[] = [...(['light', 'marks', 'sound'] as const).flatMap((sign) => (['rain', 'fed', 'noise'] as const).map((given) => ({ of: 'well' as const, sign, given }))), { of: 'taken', given: 'food', spot: 'porch', what: 'bun' }, { of: 'taken', given: 'place', spot: 'plaza', what: 'bun' }, { of: 'rain', given: 'sun' }, { of: 'where', given: 'morning', who: 'otto', spot: 'laneBench' }];
    expect(new Set(all.map(keyOf)).size).toBe(all.length);
    for (const matter of all) for (const yes of [true, false, null]) expect(foundText({ matter, yes })).toMatch(/^[A-Z].*[.?]$/);
  });
  it('gives his own mind the question and the guess, and nothing that would tell it the answer', async () => {
    const s = asking(AFTER_RAIN);
    const could: Matter[] = [AFTER_RAIN, { of: 'well', sign: 'marks', given: 'fed' }];
    let heard = '';
    const say = (o: object) => askLocal(async (b) => { heard = JSON.stringify(b.messages); return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(o) } }] }; });
    const posed = { id: 2, at: s.hours, struck: 'He saw wet marks on the stones by the well.', could };
    expect(await guess(say({ question: 2, because: 'Everybody gets hungry.', expects: 'yes' }), s, posed)).toEqual({ key: 'well:marks:fed', yes: true, why: 'Everybody gets hungry.' });
    expect(heard).not.toMatch(/deep|crumbs|damp|usual/);
    expect(await guess(say({ question: 9, because: '', expects: 'yes' }), s, posed)).toBeNull();
    s.growth.will.choice = { id: 1, usual: 0, want: null, made: false, could: [{ key: 'a::', act: 'a', who: null, thing: null, label: 'a', why: '', reason: '', pull: 1 }, { key: 'b::', act: 'b', who: null, thing: null, label: 'b', why: '', reason: '', pull: 1 }] };
    await mull(say({ choice: 1, thought: 'Hm.' }), s, s.growth.will.choice);
    expect(heard).toMatch(/Wondering: are there wet marks by the well more often after rain\? He thinks yes/);
  });
  it('is the same for everyone who watches', { timeout: 120_000 }, async () => {
    let asked = 0;
    let file = firstDay(NOON);
    // Some mornings nothing strikes him, so try a few.
    for (let seed = 1; seed < 12 && !asked; seed++) {
      const life = { ...firstDay(NOON), state: new Simulation(undefined, seed).save() };
      life.state.growth.book.last = -99;
      file = await plan(life, { rules: 'r', now: NOON, help: () => null, mulling: 1e9, mull: async (_s, c) => ({ key: c.could[c.usual]!.key, thought: 'Hm.', musing: '' }), guess: async (_s, p) => { asked++; return { key: keyOf(p.could[0]!), yes: true, why: 'Because.' }; } });
    }
    const gifts = file.gifts.filter((g) => g.kind === 'guess');
    expect(gifts.length).toBe(asked);
    expect(asked).toBeGreaterThan(0);
    const end = Math.max(...file.gifts.map((g) => g.n));
    const [a, b] = [0, 1].map(() => { const x = new Timeline(JSON.parse(JSON.stringify(file))); while (x.n < end) x.step(); return x; });
    expect(a!.taken).toHaveLength(file.gifts.length);
    expect(a!.sim.save()).toEqual(b!.sim.save());
  });
});
