import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { Brain, type Question } from '../keeper/brain';
import { askGemini, HttpError, inTurn, reader } from '../keeper/gemini';
import { connectGroq, groq, type GroqReply, type GroqSend } from '../keeper/groq';
import { Ledger } from '../keeper/ledger';
import type { Page } from '../keeper/wikipedia';
import { ask, type Want } from '../src/sim/growth';
import { Simulation } from '../src/sim/simulation';

const root = mkdtempSync(join(tmpdir(), 'groq-'));
afterAll(() => rmSync(root, { recursive: true }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
let made = 0;
const NOON = Date.UTC(2027, 0, 5, 12);
const book = (): Ledger => new Ledger(join(root, String(++made)), 1, () => NOON);
const says = (v: unknown, why = 'stop'): GroqReply => ({ choices: [{ finish_reason: why, message: { content: typeof v === 'string' ? v : JSON.stringify(v) } }], usage: { prompt_tokens: 1000, completion_tokens: 500 } });
const q: Question = { kind: 'design', share: 1, system: 's', user: 'u', maxTokens: 5000, schema: { type: 'object', properties: { a: { type: 'array', items: { type: 'object', properties: {}, required: [] } } }, required: ['a'] } };
const PAGE: Page = { title: 'Comet', url: 'https://en.wikipedia.org/?curid=5962', text: `Comet tails always point away from the Sun, whichever way they travel. ${'ice '.repeat(2980)}` };
const wanting = (kind: Want['kind']): Simulation => {
  const sim = new Simulation(undefined, 11);
  sim.state.growth.interests.push({ name: 'comets', theme: 'sky', heat: 0.6, since: 0, facts: [], questions: [], tries: 0 });
  sim.state.diary.push({ day: 3, mood: 'content', text: ['I had a bun.', 'Goodnight.'], about: [], sketch: 'bun:0' });
  sim.state.memories.push({ hours: 5, act: 'chat', text: 'Marnie saved him a treat.', value: 0.5 });
  ask(sim.state, { kind, subject: 'comets', question: 'Why do comets have tails?', theme: 'sky' });
  return sim;
};
/** Gemini is busy, so it falls to Groq. */
const think = (sim: Simulation, send: GroqSend, l = book(), log: string[] = []) => {
  const both = inTurn([['Gemini', askGemini(async () => { throw new HttpError(503); }, l)], ['Groq', groq(send, l)]], (s) => log.push(s));
  return new Brain(reader(both, async () => PAGE), l, (s) => log.push(s), () => NOON).consider(sim);
};

describe('help from Groq', () => {
  it('steps in when Gemini is busy, for every kind of question, and always fits the free plan', async () => {
    const answers: Record<Want['kind'], unknown> = {
      interest: { name: 'tide pools', questions: ['What lives in a tide pool?'] },
      research: { facts: [{ text: 'A comet’s tail always points away from the Sun.', quote: 'Comet tails always point away from the Sun' }] },
      design: { name: 'The Comet Seat', purpose: 'For sitting.', parts: [{ shape: 'box', x: 0, y: 0, w: 60, h: 20, colour: 'plum', moves: false }, { shape: 'box', x: 0, y: 0, w: 60, h: 20, colour: 'plum', moves: false }] },
      reflect: { paragraphs: ['I had a bun and thought about ice.', 'Goodnight, comets.'] },
      remember: { stories: [{ text: 'Marnie saved me a bun, and she pretended it was an accident.', day: 1, who: 'marnie', weight: 2, feeling: 2 }], life: 'I came to Mossbell and people kept giving me buns.', belief: '', beliefAbout: 'me' },
      aim: { name: 'see what the fish does with a button', why: 'It’s round. The fish might respect that.', steps: [{ do: 'get', what: 'button', who: 'nobody', where: 'nowhere', pose: 'none', wait: 0, think: 'A round one.' }, { do: 'leave', what: 'button', who: 'nobody', where: 'dockEnd', pose: 'none', wait: 0, think: 'For you, fish.' }, { do: 'look', what: 'nothing', who: 'nobody', where: 'dockEnd', pose: 'none', wait: 8, think: 'Well?' }] },
      program: { name: 'Comet Tail', says: 'It draws a comet, over and over.', lines: [{ do: 'repeat', n: 5, by: 'one', colour: 'red', when: 'day' }, { do: 'forward', n: 30, by: 'one', colour: 'red', when: 'day' }, { do: 'turn', n: 144, by: 'one', colour: 'red', when: 'day' }, { do: 'end', n: 1, by: 'one', colour: 'red', when: 'day' }] },
      pastime: { name: 'Leaf Racing', doing: 'racing leaves', idea: 'Go, leaf.', friend: 'nobody', using: '', when: 'day', sky: 'any', theme: 'water', turns: [{ at: 'woods', pose: 'peer', secs: 12, run: false, think: 'A fast one.' }, { at: 'bridge', pose: 'cheer', secs: 9, run: false, think: 'Go on!' }], well: 'He won.', badly: 'He lost.' },
    };
    for (const kind of Object.keys(answers) as Want['kind'][]) {
      const l = book();
      let body: Record<string, unknown> = {};
      expect(await think(wanting(kind), async (b) => { body = b; return says(answers[kind]); }, l), kind).toBe(true);
      expect(body).not.toHaveProperty('tools');
      const out = body.max_completion_tokens as number;
      expect(out, kind).toBeGreaterThanOrEqual(1000);
      expect(out + JSON.stringify(body).length / 3, kind).toBeLessThan(8000);
      expect(l.spent, kind).toBeCloseTo(1000 * 0.33e-6 + 500 * 0.71e-6, 9);
    }
  });
  it('is held to the exact shape of answer', async () => {
    let body = '';
    await groq(async (b) => { body = JSON.stringify(b.response_format); return says({}); }, book())(q);
    expect(body.match(/"additionalProperties":false/g)?.length).toBe(2);
    expect(body).toContain('"strict":true');
  });
  it('is not asked when Gemini has answered', async () => {
    let calls = 0;
    const l = book();
    const both = inTurn([['Gemini', async () => ({ a: 1 })], ['Groq', groq(async () => { calls++; return says({}); }, l)]]);
    expect(await both(q)).toEqual({ a: 1 });
    expect(calls).toBe(0);
  });
  it('is survived when it is cut off, garbled or missing too', async () => {
    const bad: GroqSend[] = [async () => ({}), async () => says('not json'), async () => says('{}', 'length'), async () => says('null'), async () => { throw new HttpError(429); }, async () => { throw new Error('gone'); }];
    for (const send of bad) for (const kind of ['interest', 'design', 'research', 'pastime'] as const) expect(await think(wanting(kind), send)).toBe(false);
  });
  it('shares the one daily limit, and pays for anything that may have been charged', async () => {
    const l = book();
    await expect(groq(async () => { throw new HttpError(429); }, l)(q)).rejects.toThrow();
    expect(l.spent).toBe(0);
    await expect(groq(async () => { throw new HttpError(400); }, l)(q)).rejects.toThrow();
    expect(l.spent).toBeGreaterThan(0.002);
    const full = book();
    full.reserve('design', 1);
    let calls = 0;
    expect(await groq(async () => { calls++; return says({}); }, full)(q)).toBeNull();
    expect(calls).toBe(0);
  });
  it('waits once if asked to, and keeps the key to itself', async () => {
    const seen: [string, RequestInit][] = [];
    const answer = (after: string) => vi.stubGlobal('fetch', async (u: string, o: RequestInit) => { seen.push([u, o]); return new Response('KEY123', { status: 429, headers: { 'retry-after': after } }); });
    vi.useFakeTimers();
    answer('7');
    const p = connectGroq('KEY123')({}).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(60_000);
    const e = await p;
    expect(seen.length).toBe(2);
    expect(`${String(e)} ${JSON.stringify(e)}`).not.toContain('KEY123');
    answer('4000');
    await expect(connectGroq('KEY123')({})).rejects.toThrow();
    expect(seen.length).toBe(3);
    for (const [u, o] of seen) { expect(u).toBe('https://api.groq.com/openai/v1/chat/completions'); expect((o.headers as Record<string, string>).Authorization).toBe('Bearer KEY123'); expect(o.redirect).toBe('error'); }
  });
});
