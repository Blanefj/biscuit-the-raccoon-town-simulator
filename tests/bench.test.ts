import { describe, expect, it } from 'vitest';
import { answer, type Answer, type Call } from '../bench/ask';
import { faults, invented, lifted, luck, markAll, middle, slip } from '../bench/marks';
import { choose, fingerprint, momentsIn, type Moment } from '../bench/moments';
import { blind, compare, report, type Run } from '../bench/report';
import type { LocalSend } from '../keeper/local';
import { firstDay } from '../keeper/plan';

const told = '<data>{"lately":["I gave Otto a warm bun by the river and Otto said thank you twice"]}</data>\nTwo lines, please, about Otto.';
const call = (x: Partial<Call> = {}): Call => ({ told, said: { thought: 'I fancy a bun.' }, cut: false, ms: 1000, tokens: 9, perSecond: 5, ...x });
const said = (id: string, words: string[], x: Partial<Answer> = {}): Answer => ({ id, go: 0, kind: 'choice', words, landed: words.length > 0, calls: [call()], ms: 1000, ...x });
const run = (name: string, answers: Answer[], moments = 'm'): Run => ({ name, moments, asks: 'a', model: 'x', answers });

describe('the marks', () => {
  it('spots a name or a number that nobody told him', () => {
    expect(invented('I saw Otto and Gerald.', told)).toEqual(['Gerald']);
    expect(invented('Perhaps I had seven buns.', told)).toEqual(['seven']);
    expect(invented('It was nine days.', '9 days ago')).toEqual([]);
    expect(invented('I’m glad. Tomorrow I’ll see Otto’s bun, and I’d like one.', told)).toEqual([]);
  });
  it('knows his own words from somebody else’s', () => {
    expect(lifted('I gave Otto a warm bun by the river.', told)).toBe(9);
    expect(faults('I gave Otto a warm bun by the river.', told)).toEqual(['copied']);
    // What he is asked to do isn’t something he was given.
    expect(lifted('Two lines, please, about Otto.', told)).toBe(1);
  });
  it('minds how he talks, and lets him like a bun', () => {
    expect(faults('I would like a bun.', told)).toEqual([]);
    expect(faults('The moon is like a bun.', told)).toEqual(['simile']);
    expect(faults('That sounds like a job.', told)).toEqual([]);
    expect(faults('My favorite bun.', told)).toEqual(['American']);
    expect(faults('Otto lost his bun.', told)).toEqual(['he or she']);
  });
  it('says what went wrong with his first answer', () => {
    expect(slip(said('1', ['x']))).toBeNull();
    expect(slip(said('1', [], { calls: [call({ said: null, cut: true })] }))).toBe('ran out of room');
    expect(slip(said('1', ['x'], { calls: [call({ said: { thought: 'He is hungry.' } }), call()] }))).toBe('he or she');
    expect(slip(said('1', ['x'], { calls: [call(), call()] }))).toBe('turned down');
  });
  it('notices when he says the same thing again, but not on another go', () => {
    const m = markAll([said('1', ['I want a warm bun now.']), said('2', ['I want a warm bun before tea.']), said('1', ['I want a warm bun now.'], { go: 1 })]);
    expect([...m.values()].map((x) => x.fresh)).toEqual([true, false, true]);
  });
  it('gives no marks for saying nothing', () => {
    const [m] = markAll([said('1', [])]).values();
    expect(m).toMatchObject({ landed: false, first: false, plain: false, true: false, own: false, fresh: false });
  });
  it('can tell luck from a difference', () => {
    expect(luck(0, 0)).toBe(1);
    expect(luck(3, 2)).toBe(1);
    expect(luck(5, 0)).toBeCloseTo(0.0625);
    expect(luck(6, 0)).toBeLessThan(0.05);
    expect(luck(2, 9)).toBe(luck(9, 2));
    expect(middle([4, 1, 9])).toBe(4);
  });
});

describe('two runs', () => {
  const ids = Array.from({ length: 8 }, (_, i) => String(i));
  const good = run('good', ids.map((i) => said(i, [`Bun number ${i} was warm.`.replace(/\d/, (d) => 'abcdefgh'[Number(d)]!)])));
  const bad = run('bad', ids.map((i) => said(i, [])));
  it('are set side by side, moment by moment', () => {
    expect(compare(bad, good)).toMatch(/Said something usable \| 0% \| 100% \| 8 \| 0 \| \*\*better\*\*/);
    expect(compare(good, bad)).toMatch(/Said something usable \| 100% \| 0% \| 0 \| 8 \| \*\*worse\*\*/);
    expect(compare(good, good)).toContain('no difference');
    expect(report(good)).toContain('Bun number a was warm.');
  });
  it('can’t be compared if he was asked different things', () => { expect(() => compare(good, run('other', good.answers, 'n'))).toThrow(/same moments/); });
  it('give nothing away on the blind sheet, and the key puts it right', () => {
    const other = run('zebra', ids.map((i) => said(i, [`Zebra says ${i}.`])));
    const { sheet, key } = blind({ ...good, name: 'quince' }, other);
    expect(sheet).not.toMatch(/quince|zebra\b/);
    const left = [...sheet.matchAll(/^\| (Bun|Zebra)/gm)].map((x) => (x[1] === 'Bun' ? 'quince' : 'zebra'));
    expect([...key.matchAll(/^\| \d+ \| (\w+)/gm)].map((x) => x[1])).toEqual(left);
    expect(new Set(left).size).toBe(2);
  });
});

describe('his moments', () => {
  const file = firstDay(Date.UTC(2026, 11, 1));
  file.state.rng = 5;
  it('are the same every time, and are asked the way the keeper asks', async () => {
    const all = await momentsIn(structuredClone(file), 'a');
    const ms = choose([all], { choice: 3 });
    expect(ms.length).toBe(3);
    expect(fingerprint(choose([await momentsIn(structuredClone(file), 'a')], { choice: 3 }))).toBe(fingerprint(ms));
    const m = ms[0] as Extract<Moment, { kind: 'choice' }>;
    const before = fingerprint([m]);
    const seeds: unknown[] = [];
    const send: LocalSend = async (body) => { seeds.push(body.seed); return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ choice: 1, thought: 'I fancy this.', turning_over: 'I wonder if it will rain.' }) } }] }; };
    const a = await answer(send, m);
    expect(a).toMatchObject({ landed: true, pick: { place: 0, of: m.about.could.length } });
    expect(a.words[0]).toBe('I fancy this.');
    expect(a.calls[0]!.told).toContain('These are all he can do');
    // The same question gets the same seed. Another go gets another.
    await answer(send, m);
    await answer(send, m, 1);
    await answer(send, m, 0, '2');
    expect(seeds[0]).toBe(seeds[1]);
    expect(new Set(seeds).size).toBe(3);
    // Nothing he answers here changes the moment.
    expect(fingerprint([m])).toBe(before);
  });
  it('count as nothing usable when his mind says nothing', async () => {
    const [m] = choose([await momentsIn(structuredClone(file), 'a')], { choice: 1 });
    expect(await answer(async () => ({ choices: [] }), m!)).toMatchObject({ landed: false, words: [] });
  });
});
