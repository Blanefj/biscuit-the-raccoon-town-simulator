import { describe, expect, it } from 'vitest';
import { plan } from '../keeper/plan';
import { talkWith, type askLocal } from '../keeper/local';
import { Simulation } from '../src/sim/simulation';
import type { SimState } from '../src/sim/state';
import { newTalks, speakable, theirSide } from '../src/sim/talks';
import { activity } from '../src/sim/activities';
import { Timeline, type LifeFile } from '../src/timeline';
import { answer, newChat } from '../src/talk';
import { newCalling } from '../src/sim/calling';

const LINES = ['Do you ever look at the well?', 'Not if I can help it.', 'I look at it a lot.', 'I’ve seen you. I wondered when you’d say.', 'I didn’t know how to.', 'Well, you’ve said it now.'];
const KEPT = 'I think somebody noticed the whole time.';

/** Sat down with Wren at noon, with something on his mind about them. */
function sat(change: (s: SimState) => void = () => {}): Simulation {
  const sim = new Simulation(undefined, 3);
  sim.step();
  const s = sim.state;
  s.hours = 24 * 40 + 12;
  s.weather = { ...s.weather, kind: 'sun', until: s.hours + 40 };
  for (const id of ['marnie', 'otto', 'wren', 'fergus'] as const) { s.friends[id] = 0.8; s.growth.heart.seen[id] = s.hours; }
  for (const n of ['hunger', 'energy', 'fun', 'social', 'comfort', 'curiosity'] as const) s.needs[n] = 0.8;
  s.growth.will.mused = ['I wonder if Wren thinks I don’t listen.'];
  s.growth.story.on = [];
  change(s);
  const wren = s.neighbours.find((n) => n.id === 'wren')!;
  wren.home = false;
  s.aside = null;
  s.route = [];
  s.body.inside = null;
  s.doing = { ...s.doing!, id: 'chat', who: 'wren', thing: null, step: 0, stage: 'arrive', left: 0, total: 1, spot: null };
  s.folk!.wren!.doing = null;
  sim.step();
  return sim;
}
const now = (sim: Simulation) => sim.state.growth.talks.now;
const offer = (sim: Simulation, left = 'closer', lines: unknown = LINES, kept = KEPT): boolean => sim.offerTalk(now(sim)!.id, now(sim)!.key, lines, left, kept);
const over = (sim: Simulation): void => { for (let i = 0; i < 20 * 60 && sim.state.doing?.id === 'chat' && now(sim); i++) sim.step(); };

describe('a proper talk', () => {
  it('is about something real, and each says their line in turn', () => {
    const sim = sat();
    expect(now(sim)).toMatchObject({ who: 'wren', key: 'mused:I wonder if Wren thinks I don’t listen.', first: 'biscuit' });
    expect(offer(sim)).toBe(true);
    const his = new Set<string>();
    const theirs = new Set<string>();
    for (let i = 0; i < 20 * 34; i++) { sim.step(); his.add(sim.state.thought.text); theirs.add(sim.state.folk!.wren!.thought.text); }
    for (const [i, l] of LINES.entries()) expect((i % 2 ? theirs : his).has(l)).toBe(true);
  });
  it('is remembered, and leaves something behind', () => {
    const sim = sat();
    const before = sim.state.friends.wren;
    offer(sim, 'wondering');
    over(sim);
    const { growth: g, memories, friends } = sim.state;
    expect(g.talks.past).toHaveLength(1);
    expect(g.talks.past[0]).toMatchObject({ who: 'wren', left: 'wondering', kept: KEPT });
    expect(g.will.musing).toBe(KEPT);
    expect(memories.some((m) => m.text === 'He and Wren talked about something he had been wondering about Wren.')).toBe(true);
    expect(friends.wren).toBeGreaterThan(before);
    expect(answer('What did Wren say to you?', sim.state, newChat())).toContain(KEPT);
  });
  it('can go badly', () => {
    const sim = sat();
    offer(sim, 'awkward');
    over(sim);
    expect(sim.state.memories.some((m) => /didn’t go well/.test(m.text) && m.value < 0)).toBe(true);
  });
  it('only mends a falling out when it can be mended', () => {
    const rift = (tries: number) => (s: SimState): void => { s.growth.heart.rifts.wren = { at: s.hours - 30, side: 'his', about: 'snapping', shy: 0, tries }; };
    const ready = sat(rift(9));
    expect(now(ready)!.can).toContain('mended');
    offer(ready, 'mended');
    over(ready);
    expect(ready.state.growth.heart.rifts.wren).toBeUndefined();
    const not = sat(rift(-9));
    expect(offer(not, 'mended')).toBe(false);
    expect(offer(not, 'awkward')).toBe(true);
    over(not);
    expect(not.state.growth.heart.rifts.wren!.tries).toBe(-8);
  });
  it('is an ordinary chat when nobody finds the words', () => {
    const sim = sat();
    over(sim);
    expect(sim.state.growth.talks.past).toEqual([]);
  });
  it('doesn’t happen every time', () => {
    const sim = sat((s) => { s.growth.talks = { ...newTalks(), last: s.hours - 2 }; });
    expect(now(sim)).toBeNull();
  });
  it('turns away words that won’t do', () => {
    const sim = sat();
    expect(offer(sim, 'mended')).toBe(false);
    expect(offer(sim, 'closer', LINES.slice(0, 2))).toBe(false);
    expect(offer(sim, 'closer', [...LINES.slice(0, 5), 'She said so.'])).toBe(false);
    expect(offer(sim, 'closer', [...LINES.slice(0, 5), LINES[0]])).toBe(false);
    expect(sim.offerTalk(now(sim)!.id, 'something else', LINES, 'closer', KEPT)).toBe(false);
    expect(speakable('See https://example.com for more.')).toBe(false);
    expect(offer(sim)).toBe(true);
    expect(offer(sim)).toBe(false);
  });
  it('asks his mind for both sides, and only from what they know', async () => {
    const sim = sat((s) => { s.calling = { ...newCalling(s.hours, 1), solved: s.hours - 90, back: ['wren'] }; });
    expect(theirSide(sim.state, 'wren', '')[0]).toContain('The well took Wren');
    expect(theirSide(sim.state, 'otto', '').join(' ')).not.toContain('The well took Otto');
    let user = '';
    const said = (names = LINES) => ({ ...Object.fromEntries(names.map((l, i) => [`${i + 1}_${i % 2 ? 'wren' : 'biscuit'}`, l])), left: 'closer', kept: KEPT });
    const ask = (r: unknown) => (async (q: { user: string }) => { user = q.user; return r; }) as unknown as ReturnType<typeof askLocal>;
    const t = now(sim)!;
    expect(await talkWith(ask(said()), sim.state, t)).toEqual({ lines: LINES, left: 'closer', kept: KEPT });
    expect(user).toContain('The well took Wren');
    expect(await talkWith(ask(said([...LINES.slice(0, 5), 'That’s what Wren thinks.'])), sim.state, t)).toBeNull();
    expect(await talkWith(ask({ ...said(), left: 'mended' }), sim.state, t)).toBeNull();
    // Nobody but him has been going to the well.
    expect(await talkWith(ask(said([...LINES.slice(0, 5), 'I go to the well every night too.'])), sim.state, t)).toBeNull();
    // A good talk isn't thrown away because what he made of it won't do.
    expect((await talkWith(ask({ ...said(), kept: 'She noticed.' }), sim.state, t))!.kept).toBe('Wren said “I’ve seen you. I wondered when you’d say.”');
  });
  it('goes the same way for everyone who watches', async () => {
    const start = Date.UTC(2027, 0, 5, 12);
    const { state } = sat((s) => { s.growth.talks = { ...newTalks(), last: s.hours, tried: s.hours - 9 }; });
    // With nothing left on his step to keep him from it.
    Object.assign(state.growth.robot, { found: true, mended: 0, name: 'Clank' });
    state.growth.talks.last = state.hours - 6;
    const file: LifeFile = { v: 3, rules: 'r', start, n: 0, state, gifts: [], movedIn: false };
    const got = await plan(JSON.parse(JSON.stringify(file)) as LifeFile, {
      rules: 'r', now: start, help: () => null,
      mull: async (_, c) => ({ key: (c.could.find((x) => x.act === 'chat') ?? c.could[c.usual]!).key, thought: '', musing: '' }),
      talking: async (_, t) => ({ lines: LINES, left: t.can[0]!, kept: KEPT }),
    });
    const talks = got.gifts.filter((g) => g.kind === 'talk');
    expect(talks.length).toBeGreaterThan(0);
    const watch = (): Timeline => { const t = new Timeline(JSON.parse(JSON.stringify(got)) as LifeFile); while (t.n < talks[0]!.n + 1200) t.step(); return t; };
    const [a, b] = [watch(), watch()];
    expect(a.taken.some((g) => g.kind === 'talk')).toBe(true);
    expect(a.sim.state.growth.talks.past.length).toBeGreaterThan(0);
    expect(JSON.stringify(a.sim.state)).toBe(JSON.stringify(b.sim.state));
  }, 60_000);
  it('is there for a life saved before there were any', () => {
    const old = sat().save();
    delete (old.growth as Partial<SimState['growth']>).talks;
    expect(new Simulation(old).state.growth.talks).toEqual(newTalks());
    expect(activity('chat').steps).toHaveLength(1);
  });
});
