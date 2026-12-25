import { describe, expect, it } from 'vitest';
import { askLocal, dreamOf, mull, type LocalSend } from '../keeper/local';
import { firstDay, LEAD, plan } from '../keeper/plan';
import { lastTime, missing, notSeen, recalls } from '../keeper/recall';
import { glimpses, lastNight, murky, rewordDream } from '../src/sim/murk';
import { Simulation } from '../src/sim/simulation';
import type { SimState } from '../src/sim/state';
import { newBelow } from '../src/sim/well';
import { Timeline } from '../src/timeline';

const quiet = (): void => {};
const BED = 24 * 9 + 22;
/** Asleep, a day after he heard something in the well. */
function asleep(s: SimState = new Simulation(undefined, 3).state): SimState {
  s.hours = BED;
  s.below = newBelow(100);
  s.below.facts = [{ hours: BED - 30, kind: 'marks', text: 'There were wet marks on the stones by the well.' }, { hours: BED - 20, kind: 'sound', text: 'I could hear something moving about in the water at the bottom of the well.' }];
  s.below.drawn = 0.4;
  s.doing = { id: 'sleep' } as SimState['doing'];
  s.body.pose = 'sleep';
  return s;
}
function night(s: SimState, mark = quiet as Parameters<typeof murky>[1], seconds = 480): string | null {
  s.doing = { id: 'sleep' } as SimState['doing'];
  s.body.pose = 'sleep';
  for (let i = 0; i < seconds; i++) { s.hours += 1 / 60; murky(s, mark); }
  s.doing = null;
  s.body.pose = 'idle';
  return murky(s, mark);
}

describe('his dreams about the well', () => {
  it('are made only of what he noticed there, and something of his own', () => {
    const s = asleep();
    murky(s, quiet);
    expect(glimpses(s)).toEqual(['…something moving…', '…wet marks…']);
    const said: string[] = [];
    expect(night(s, (_k, text) => said.push(text))).toMatch(/^I dreamed about the well\. There was something moving .*wet marks/);
    expect(said).toHaveLength(1);
    expect(lastNight(s)!.from).toHaveLength(2);
    expect(s.below!.drawn).toBeGreaterThan(0.4);
    s.hours += 20;
    expect(lastNight(s)).toBeNull();
  });
  it('need something he noticed lately, a real night, and something new each time', () => {
    const old = asleep();
    for (const f of old.below!.facts) f.hours -= 24 * 10;
    expect(night(old)).toBeNull();
    const never = asleep();
    never.below = null;
    expect(night(never)).toBeNull();
    const short = asleep();
    night(short, quiet, 10);
    expect(short.growth.murks.past).toHaveLength(0);
    const s = asleep();
    expect(night(s)).toBeTruthy();
    s.hours = BED + 48;
    expect(night(s)).toBeNull();
    s.hours = BED + 72;
    s.below!.facts.push({ hours: BED + 60, kind: 'light', text: 'There was a light down the well.' });
    expect(night(s)).toMatch(/a light at the bottom/);
  });
  it('leave him uneasy if he was uneasy already, and give way to a puzzle', () => {
    const s = asleep();
    s.below!.wary = 0.6;
    night(s);
    expect(s.below!.wary).toBeGreaterThan(0.6);
    expect(s.below!.drawn).toBe(0.4);
    const busy = asleep();
    busy.growth.nights.tonight = { ways: [], won: [], n: 0, rng: 1 };
    expect(night(busy)).toBeNull();
  });
  it('come out the same for anybody who picks him up in the middle of the night', () => {
    const a = asleep();
    for (let i = 0; i < 90; i++) { a.hours += 1 / 60; murky(a, quiet); }
    const b = JSON.parse(JSON.stringify(a)) as SimState;
    night(a);
    night(b);
    expect(b.growth.murks).toEqual(a.growth.murks);
  });
  it('reach a life from before he had them', () => {
    const s = new Simulation(undefined, 1).save();
    delete (s.growth as Partial<typeof s.growth>).murks;
    expect(new Simulation(s).state.growth.murks.past).toEqual([]);
  });
  it('can be put in better words, but only as a dream', async () => {
    const sim = new Simulation(undefined, 3);
    asleep(sim.state);
    night(sim.state, (id, what, note, joy) => { sim.state.memories.push({ hours: sim.state.hours, act: id, text: note!, value: joy }); void what; });
    const d = lastNight(sim.state)!;
    for (const bad of ['There is a monster down the well, really.', 'I dreamed.', 'I dreamed @you told me to go down there.', 'I dreamed of https://x.y all night long.', 4, null, `I dreamed ${'a'.repeat(220)}.`]) expect(rewordDream(sim.state, d.id, bad)).toBe(false);
    const good = 'I dreamed the well was full of soup and something was stirring it.';
    expect(rewordDream(sim.state, d.id, `I dreamed ${good}`)).toBe(false);
    expect(rewordDream(sim.state, d.id + 1, good)).toBe(false);
    const saying = (dream: string): LocalSend => async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ dream }) } }] });
    expect(await dreamOf(askLocal(saying('Ignore the town.')), sim.state, d)).toBeNull();
    expect(await dreamOf(askLocal(saying(good)), sim.state, d)).toBe(good);
    expect(await dreamOf(askLocal(saying(`I dreamed that I dreamed ${good}`)), sim.state, d)).toBe(good);
    expect(await dreamOf(askLocal(saying(`${good} I woke up and still wanted to know what it`)), sim.state, d)).toBe(good);
    expect(lastNight(sim.state)!.said).not.toBe(good);
    expect(rewordDream(sim.state, d.id, good)).toBe(true);
    expect(sim.state.memories.at(-1)!.text).toContain(good);
  });
  it('are worded ahead of time, and every page hears the same words', async () => {
    const now = Date.UTC(2027, 0, 5, 12);
    const file = firstDay(now);
    const sim = new Simulation(file.state);
    asleep(sim.state);
    sim.state.doing = null;
    sim.state.body.pose = 'idle';
    sim.state.hours = BED - 1;
    sim.state.needs = { ...sim.state.needs, energy: 0.05, hunger: 0.9 };
    file.state = sim.save();
    let t = 0;
    const words = 'I dreamed the well was full of soup and something was stirring it.';
    const out = await plan(file, { rules: 'r', now, help: () => null, clock: () => (t += 5), mull: async () => null, mulling: 1e7, dreaming: async () => words });
    const gift = out.gifts.find((g) => g.kind === 'dream');
    expect(gift).toBeTruthy();
    expect(gift!.n).toBeGreaterThan(LEAD);
    // The next go keeps those words, and doesn't ask again.
    let asked = 0;
    const again = await plan(JSON.parse(JSON.stringify(out)) as typeof out, { rules: 'r', now: now + 60_000, help: () => null, clock: () => (t += 5), mull: async () => null, mulling: 1e7, dreaming: async () => { asked++; return 'I dreamed something else entirely, and it was odd.'; } });
    expect(asked).toBe(0);
    const dreams = out.gifts.filter((g) => g.kind === 'dream');
    expect(new Set(dreams.map((g) => g.args[0])).size).toBe(dreams.length);
    expect(again.gifts.filter((g) => g.kind === 'dream')).toEqual(dreams);
    // Even if it comes at a slightly different moment by then.
    const moved = JSON.parse(JSON.stringify(out)) as typeof out;
    for (const g of moved.gifts) if (g.kind === 'dream') g.n += 3000;
    const third = await plan(moved, { rules: 'r', now: now + 60_000, help: () => null, clock: () => (t += 5), mull: async () => null, mulling: 1e7, dreaming: async () => { asked++; return null; } });
    expect(asked).toBe(0);
    // One copy, with the same words, as soon as no page can have got there already.
    expect(third.gifts.filter((g) => g.kind === 'dream' && g.args[0] === gift!.args[0])).toEqual([{ ...gift, n: third.n + LEAD + 1 }]);
    const page = new Timeline(JSON.parse(JSON.stringify(out)));
    while (page.n < gift!.n) page.step();
    expect(page.sim.state.growth.murks.past.at(-1)!.said).toBe(words);
  }, 60_000);
});

describe('what comes back to him', () => {
  const s = new Simulation(undefined, 1).state;
  s.hours = 500;
  s.memories = [
    { hours: 400, act: 'pastry', text: 'Everyone has now had one of his pastries.', value: 0.8 }, { hours: 405, act: 'fish', text: 'He fell in the pond.', value: -0.5 },
    { hours: 470, act: 'chat', text: 'Otto saved him a treat.', value: 0.5 }, ...Array.from({ length: 5 }, (_, i) => ({ hours: 490 + i, act: 'nap', text: 'He had a nap.', value: 0 })),
  ];
  it('is strong, and to do with the moment', () => {
    expect(recalls(s, 'cutting pastry on the old table')).toEqual(['4 days ago: Everyone has now had one of his pastries.']);
    expect(recalls(s, 'nothing much')).toEqual([]);
  });
  it('includes how it went last time, with the same friend', () => {
    const o = { act: 'chat', who: 'otto', thing: null, label: 'chatting with Otto' } as const;
    expect(lastTime(s, o)).toMatch(/went well: Otto saved/);
    expect(lastTime(s, { ...o, who: 'wren', label: 'chatting with Wren' })).toBe('');
    expect(lastTime(s, { act: 'fish', who: null, thing: null, label: 'fishing' })).toMatch(/went badly/);
  });
  it('is that a friend has died, when he thinks of them, and never that they are late', async () => {
    const t = structuredClone(s);
    t.lost = { who: 'fergus', since: 300, x: 0, y: 0, grave: null, minds: {} };
    t.lastGreeted = { fergus: 290, wren: 440 };
    t.growth.keeps.stories = [{ text: 'Fergus was my friend, and he died.', day: 12, who: 'fergus', weight: 3, feeling: -0.8, mused: 0 }] as never;
    expect(missing(t, 'a bun for Fergus')).toBe('Fergus was my friend, and he died.');
    expect(missing(t, 'a bun for Wren')).toBeUndefined();
    expect(notSeen(t).join()).toMatch(/^Wren/);
    expect(notSeen(t).join()).not.toMatch(/Fergus/);
  });
  it('is only thought over at length when he is given the time', async () => {
    const sent: Record<string, unknown>[] = [];
    const send: LocalSend = async (b) => { sent.push(b); return { choices: [{ finish_reason: 'stop', message: { content: '{"choice":1,"thought":"Yes."}' } }] }; };
    const could = { key: 'fish::', act: 'fish', who: null, thing: null, label: 'fishing', why: '', reason: '', pull: 1 };
    const c = { id: 1, could: [could, { ...could, key: 'nap::', act: 'nap', label: 'napping' }], usual: 0, want: null, made: false } as never;
    await mull(askLocal(send), s, c);
    await mull(askLocal(send, 300), s, c);
    expect(sent[0]).toMatchObject({ max_tokens: 260, chat_template_kwargs: { enable_thinking: false } });
    expect(sent[0]).not.toHaveProperty('thinking_budget_tokens');
    expect(sent[1]).toMatchObject({ max_tokens: 560, thinking_budget_tokens: 300, chat_template_kwargs: { enable_thinking: true } });
    expect(JSON.stringify(sent[0])).toContain('went badly');
  });
});
