import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Question } from '../keeper/brain';
import { HttpError, inTurn } from '../keeper/gemini';
import { Ledger, NO_LIMIT } from '../keeper/ledger';
import { askLocal, astray, connectLocal, mindOf, mull, page, standIn, steady, subjectFor, type LocalSend } from '../keeper/local';
import { enough, learned, missing } from '../keeper/recall';
import { firstDay, plan } from '../keeper/plan';
import { Simulation } from '../src/sim/simulation';
import type { DiaryEntry, SimState } from '../src/sim/state';
import type { Choice } from '../src/sim/will';

/** Answers in turn, and then goes on giving the last one. */
const saying = (...said: unknown[]): LocalSend & { asked: { messages: { content: string }[]; max_tokens: number }[] } => {
  const asked: { messages: { content: string }[]; max_tokens: number }[] = [];
  return Object.assign(async (body: Record<string, unknown>) => {
    asked.push(body as never);
    return { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(said[Math.min(asked.length, said.length) - 1]) } }] };
  }, { asked });
};
function him(): SimState {
  const s = new Simulation(undefined, 1).state;
  s.hours = 500;
  s.memories = [];
  s.growth.interests = [{ name: 'pastry wheels', theme: 'food', heat: 1, facts: [{ text: 'Professional kitchens used pastry wheels in Italy as early as 1549.' }], questions: [] }] as unknown as SimState['growth']['interests'];
  return s;
}
const could = (label: string) => ({ key: `${label}::`, act: 'x', who: null, thing: null, label, why: '', reason: '', pull: 1 });
const choice = { id: 1, usual: 0, want: null, made: false, could: [could('baking some pastry'), could('going to see Fergus')] } as unknown as Choice;

describe('what a small mind is told', () => {
  it('has something he read only if he is thinking about it', () => {
    const s = him();
    expect(learned(s, 'I wonder if it will rain', 0)).toBeUndefined();
    expect(learned(s, 'I wonder if my pastry will rise', 0)).toMatch(/^Professional kitchens/);
  });
  it('leaves out what is only on the list of things to do', async () => {
    const s = him();
    s.lost = { who: 'fergus' } as unknown as SimState['lost'];
    s.growth.will.musing = 'I wonder if it will rain.';
    s.growth.will.at = s.hours;
    const send = saying({ choice: 1, thought: 'I fancy this.' });
    await mull(askLocal(send), s, choice);
    const told = send.asked[0]!.messages[1]!.content;
    expect(told).toContain('going to see Fergus');
    expect(told).not.toContain('1549');
    expect(told).not.toContain('he_remembers_in_his_own_words');
    s.growth.will.musing = 'I wonder if Fergus liked rain.';
    await mull(askLocal(send), s, choice);
    expect(send.asked[1]!.messages[1]!.content).toContain('he_remembers_in_his_own_words');
    expect(missing(s, 'Fergus')).toBeTruthy();
  });
  it('lets a subject rest once he has gone on about it, by any part of its name', async () => {
    const s = him();
    s.growth.will.mused = ['Will my pastry rise?', 'Is it going to rain?'];
    expect(enough(s)).toEqual([]);
    s.growth.will.mused.push('I hope the pastry is not burnt.');
    expect(enough(s)).toEqual(['pastry wheels']);
    expect(learned(s, 'my pastry', 0)).toBeUndefined();
    for (let id = 0; id < 40; id++) expect(subjectFor(s, id)).not.toBe('pastry wheels');
    const send = saying({ choice: 1, thought: 'I fancy this.' });
    await mull(askLocal(send), s, choice);
    expect(send.asked[0]!.messages[1]!.content).toContain('gone on about pastry wheels enough');
  });
  it('is the same at the start from one choice to the next, so it need only be read once', () => {
    const s = him();
    const before = mindOf(s);
    s.hours += 1;
    s.growth.will.mused = ['Will my pastry rise?', 'I hope the pastry is not burnt.'];
    expect(mindOf(s)).toBe(before);
  });
  it('stays as he last read it, with what is new told beside it, until that costs as much as a new page', () => {
    const page = (o: object): { system: string; user: string } => ({ system: `He is a raccoon.\nThis is data:\n<data>${JSON.stringify(o)}</data>\nPlain words.${' '.repeat(400)}`, user: 'What next?' });
    const settle = steady();
    const old = page({ friends: { Wren: 'very close', Otto: 'friends' }, plan: 'a perch', book: 'Plato' });
    expect(settle(old)).toEqual(old);
    expect(settle(old)).toEqual(old);
    const now = page({ friends: { Wren: 'awkward <', Otto: 'friends' }, plan: 'a perch', diary: 'It rained.' });
    const told = settle(now);
    expect(told.system).toBe(old.system);
    expect(told.user.endsWith('What next?')).toBe(true);
    const newer = JSON.parse(/<data>(.*)<\/data>/.exec(told.user)![1]!);
    // Only what is different, and nothing left out.
    expect(newer).toEqual({ friends: { Wren: 'awkward <' }, book: 'nothing any more', diary: 'It rained.' });
    expect(told.user).not.toContain('awkward <');
    // Back as it was, there is nothing to say.
    expect(settle(old)).toEqual(old);
    let goes = 0;
    while (settle(now).system === old.system) expect(++goes).toBeLessThan(20);
    expect(goes).toBeGreaterThan(0);
    expect(settle(now)).toEqual(now);
    // Another sort of question pushes the page out, so he may as well have a new one.
    expect(settle({ system: 'You look things up.', user: 'Bees?' })).toEqual({ system: 'You look things up.', user: 'Bees?' });
    expect(settle(old)).toEqual(old);
    // If who he is has changed, it isn't the same page.
    const other = { ...now, system: now.system.replace('a raccoon', 'an old raccoon') };
    expect(settle(other)).toEqual(other);
  });
});

describe('his voice', () => {
  it('is his own, and never calls a neighbour he or she', () => {
    for (const t of ['Otto knows. He’s got a snack.', 'I hope she likes it.', 'Biscuit is hungry.', 'Biscuit’s own plan.']) expect(astray(t)).toBe(true);
    for (const t of ['Otto knows. They have a snack.', 'The cheese is here.', 'I’ll run Biscuit Breeze again.', 'There, that’s the one.']) expect(astray(t)).toBe(false);
  });
  it('gets a second go, and after that he says nothing', async () => {
    const bad = { choice: 2, thought: 'She will like this.', turning_over: 'I wonder if it will rain.' };
    const once = saying(bad, { ...bad, thought: 'Marnie will like this.' });
    expect((await mull(askLocal(once), him(), choice))!.thought).toBe('Marnie will like this.');
    const never = saying(bad);
    const r = await mull(askLocal(never), him(), choice);
    expect(never.asked).toHaveLength(2);
    expect(r).toMatchObject({ thought: '', musing: 'I wonder if it will rain.' });
    expect(r!.key).toBeTruthy();
  });
});

describe('when nobody cleverer can be reached', () => {
  const q = (kind: Question['kind'], user = 'What next?'): Question => ({ kind, share: 1, system: 'Help.', user, maxTokens: 2500, schema: {} });
  const book = (): Ledger => new Ledger(join(mkdtempSync(join(tmpdir(), 'small-')), 'ledger.json'), NO_LIMIT);
  const busy = async (): Promise<never> => { throw new HttpError(429); };
  it('his own mind steps in, and it counts as his turn', async () => {
    const ledger = book();
    const send = saying({ name: 'kites' });
    const ask = inTurn([['Gemini', busy], ['His own mind', standIn(askLocal(send), ledger, () => 60)]]);
    expect(ledger.since('interest')).toBeGreaterThan(1e9);
    expect(await ask(q('interest'))).toEqual({ name: 'kites' });
    expect(send.asked[0]!.max_tokens).toBeLessThanOrEqual(900);
    expect(ledger.since('interest')).toBeLessThan(5000);
    expect(ledger.spent).toBeCloseTo(0);
  });
  it('but not if he is short of time, or it is too much for a small mind', async () => {
    const send = saying({});
    const with_ = (spare: number) => inTurn([['Gemini', busy], ['His own mind', standIn(askLocal(send), book(), () => spare)]]);
    await expect(with_(10)(q('interest'))).rejects.toThrow('429');
    await expect(with_(60)(q('design'))).rejects.toThrow('429');
    await expect(with_(60)(q('remember', 'a'.repeat(12_000)))).rejects.toThrow('429');
    await expect(with_(60)(q('aim'))).rejects.toThrow('429');
    expect(send.asked).toHaveLength(0);
  });
  it('he writes his own page, and only a true one', async () => {
    const s = him();
    s.memories = ['Biscuit had a bun by the pond.', 'Otto waved at him.'].map((text, i) => ({ hours: 485 + i, act: 'x', text, value: 0.5 }));
    const p = { day: 21, mood: 'content', text: ['I had a bun by the pond.', 'Otto waved at me.'] } as unknown as DiaryEntry;
    const write = (...paragraphs: unknown[]) => page(askLocal(saying({ paragraphs })), s, p);
    const good = ['There was a bun, and then there wasn’t.', 'Otto put a paw up. I put one up too. I think that went well.'];
    expect(await write(...good)).toEqual(good);
    expect(await write(good[0], 'Marnie came round as well.')).toBeNull();
    expect(await write('Marnie came round as well.', ...good)).toEqual(good);
    expect(await write(good[0], 'Otto lifted his paw.')).toBeNull();
    expect(await write(...p.text)).toBeNull();
    expect(await write(good[0])).toBeNull();
    s.memories = [];
    expect(await write(...good)).toBeNull();
    s.memories = [{ hours: 485, act: 'x', text: 'Otto waved.', value: 0 }, { hours: 486, act: 'x', text: 'He had a bun.', value: 0 }];
    expect(await write(good[0], 'See https://x.y for more of this.')).toBeNull();
  });
  it('it is done in the same go as his choices, and looks no further than they do', async () => {
    const now = Date.UTC(2027, 0, 5, 12);
    let t = 0;
    let days: number[] = [];
    let ends = 0;
    const words = ['It was a day, and I was in it.', 'I would do most of it again.'];
    const out = await plan(firstDay(now), { rules: 'r', now, help: () => null, clock: () => (t += 5), mulling: 1e7, writingAhead: 0, mull: async (s) => { ends = s.hours; return null; }, write: async (s, d) => { expect(s.hours - ends).toBeLessThan(24); if (days.length) return new Map(); days = d.map((x) => x.day); return new Map([[days[0]!, words]]); } });
    expect(days.length).toBeGreaterThan(0);
    expect(out.gifts.filter((g) => g.kind === 'page')).toHaveLength(1);
  }, 60_000);
});

describe('the line to his mind', () => {
  it('is a new one each time, so it can’t have gone dead while he was busy', async () => {
    const lines = new Set<unknown>();
    const server = createServer((q, r) => { lines.add(q.socket); q.resume(); r.end('{"choices":[]}'); });
    server.keepAliveTimeout = 200;
    await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done); });
    const send = connectLocal(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
    for (let i = 0; i < 4; i++) {
      expect(await send({})).toEqual({ choices: [] });
      // Too busy to notice anybody hanging up.
      for (const end = Date.now() + 260; Date.now() < end;);
    }
    expect(lines.size).toBe(4);
    server.close();
  });
});
