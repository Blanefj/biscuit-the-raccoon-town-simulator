import { describe, expect, it } from 'vitest';
import { once, spareEnds, teachRobot } from '../keeper/robot';
import { plan } from '../keeper/plan';
import { mindOf } from '../keeper/local';
import { ALL_WHENS, BOT_PLACES, BOT_THINGS, newWorks, PLACES_IT_KNOWS, partText, readLine, readLines, step, THINGS, type BotLine, type Part, type When, type World, WINDING } from '../src/sim/bot';
import { walkable } from '../src/sim/path';
import { checkAnswer, DOORSTEP, isDown, leftAt, mendBot, patBot, runBot, settleBot, sitWithBot, speakOfBot, spotRobot, tapeText, taughtBot, watchedBot, windBot, type Reply } from '../src/sim/robot';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { SPOTS } from '../src/sim/spots';
import type { SimState } from '../src/sim/state';
import { answer, newChat } from '../src/talk';
import { Timeline, type LifeFile } from '../src/timeline';

const lines = (...l: string[]): BotLine[] => { const r = readLines(l); if (typeof r === 'string') throw new Error(r); return r; };
const part = (name: string, when: When, ...l: string[]): Part => ({ name, when, does: 'It does this.', lines: lines(...l) });
const world = (over: Partial<World> = {}): World & { did: string[] } => {
  const did: string[] = [];
  return { did, hours: 10, night: false, rain: false, jar: null, things: [], where: () => null, take: () => true, hand: (w, x) => did.push(`hand ${x} ${w}`), leave: (p, x) => did.push(`leave ${x} ${p}`), feed: () => did.push('feed'), along: () => {}, sound: (x) => did.push(`say ${x}`), tape: (x) => did.push(x), ...over };
};
/** So many minutes of it. */
const run = (parts: Part[], w: World, minutes: number, b = Object.assign(newWorks(DOORSTEP, 7), { wound: 1 })) => { for (let i = 0; i < minutes; i++) { w.hours += 1 / 60; step(b, parts, w); } return b; };
const say = (): void => {};
type Marked = [string, string, string, number];
const notes = (): { all: Marked[]; mark: (...a: Marked) => void } => { const all: Marked[] = []; return { all, mark: (...a) => { all.push(a); } }; };
/** One that he has mended and wound up, with these parts. */
function owner(...parts: Part[]): SimState {
  const s = new Simulation(undefined, 4).state;
  Object.assign(s.growth.robot, { found: true, work: 1, mended: s.hours, name: 'Clank', wants: 'It fetches things.', why: 'I like things.', parts, version: 1, works: Object.assign(newWorks(DOORSTEP, 3), { wound: 1 }) });
  s.doing = null;
  return s;
}
const live = (s: SimState, hours: number, mark = say as (...a: Marked) => void): void => { for (let i = 0; i < hours * 60; i++) { s.hours += 1 / 60; runBot(s, mark, say); } };

const purpose = { is: 'purpose', name: 'Clank', wants: 'It brings me an acorn every day.', why: 'I like being brought things.', pieces: [{ name: 'fetch', when: 'always', does: 'It finds an acorn and gives it to me.' }, { name: 'bed', when: 'evening', does: 'It goes home.' }] } satisfies Reply;

describe('the words his robot knows', () => {
  it('reads its own writing back, and nothing else', () => {
    const all = ['go home', 'leave bench', 'find acorn', 'give marnie', 'follow anyone 12', 'walk 5', 'turn -90', 'wait 10', 'dance 3', 'say tune', 'light on', 'feed jar', 'set red 0', 'add blue -2', 'if near otto', 'else', 'end', 'repeat 3', 'if red > 4', 'end', 'end', 'do other', 'if hungry jar', 'end'];
    expect(all.map((x) => partText({ lines: [readLine(x)!] })[0])).toEqual(all);
    for (const x of ['', 'eval 1', 'go moon', 'go home now', 'find cheese', 'give fergus', 'walk', 'walk 1e9', 'if', 'if near', 'red > 4', 'set pink 1', 'feed otto', 'do home', 'go constructor', 3, null, { do: 'go' }]) expect(readLine(x), String(x)).toBeNull();
    expect(readLine('walk 9999')).toEqual({ do: 'walk', n: 20 });
    expect(readLine('turn 0')).toEqual({ do: 'turn', n: 0 });
  });
  it('says what is wrong with a part that won’t work', () => {
    expect(readLines([])).toMatch(/no lines/);
    expect(readLines(['if rain', 'go home'])).toMatch(/no end for a if|no end for an? if/);
    expect(readLines(['go home', 'end'])).toMatch(/nothing to end/);
    expect(readLines(['else', 'end'])).toMatch(/else without/);
    expect(readLines(['if rain', 'end'])).toMatch(/doesn’t do anything/);
    expect(readLines(Array(15).fill('wait 1'))).toMatch(/more than/);
    expect(readLines(Array(5).fill('repeat 2'))).toMatch(/too deep/);
  });
  it('only knows places that it can stand in', () => {
    for (const p of BOT_PLACES) { expect(walkable(SPOTS[PLACES_IT_KNOWS[p]]), p).toBe(true); expect(leftAt({ what: 'acorn', place: p, hours: 0 }).x).toBeGreaterThan(0); }
    for (const t of BOT_THINGS) expect(walkable(SPOTS[THINGS[t]]), t).toBe(true);
    expect(walkable(DOORSTEP)).toBe(true);
    expect(Math.hypot(DOORSTEP.x - 460, DOORSTEP.y - 500)).toBeLessThan(40);
  });
});

describe('what it does with them', () => {
  it('goes, fetches, gives and counts', () => {
    const wren = { ...SPOTS.flowers };
    const w = world({ where: (x) => (x === 'wren' ? wren : null) });
    const b = run([part('post', 'always', 'find acorn', 'give wren', 'add red 1', 'if red = 2', 'say tune', 'set red 0', 'end', 'wait 5')], w, 400);
    expect(w.did).toContain('hand acorn wren');
    expect(w.did).toContain('say tune');
    expect(b.boxes.red).toBeLessThan(2);
    expect(b.travelled).toBeGreaterThan(500);
  });
  it('takes the right way through an if, an else and a repeat', () => {
    const w = world({ rain: true });
    run([part('a', 'wound', 'if rain', 'repeat 3', 'if holding', 'say sad', 'else', 'say beep', 'end', 'end', 'else', 'say alarm', 'end', 'say hello')], w, 4, Object.assign(newWorks(DOORSTEP, 1), { wound: 1, events: ['wound'], was: { night: false, rain: true, low: false } }));
    expect(w.did.filter((x) => x.startsWith('say '))).toEqual(['say beep', 'say beep', 'say beep', 'say hello']);
    expect(w.did).toContain('beeped');
  });
  it('drops what it always does for something that happens, and then carries on', () => {
    const parts = [part('wander', 'always', 'wait 50'), part('dark', 'evening', 'light on', 'go home'), part('pat', 'petted', 'say hello', 'do jig'), part('jig', 'asked', 'dance 2')];
    const w = world();
    const b = run(parts, w, 5);
    b.events.push('petted');
    run(parts, w, 2, b);
    expect(b.dancing).toBe(true);
    run(parts, w, 5, b);
    expect(b.dancing).toBe(false);
    expect(b.frames[0]!.part).toBe('wander');
    w.night = true;
    run(parts, w, 1, b);
    expect(b.light).toBe(true);
  });
  it('does two parts for the same thing one after the other', () => {
    const w = world();
    run([part('one', 'always', 'say hello', 'wait 2'), part('two', 'always', 'say tune', 'wait 2')], w, 12);
    expect(w.did.filter((x) => x.startsWith('say ')).slice(0, 3)).toEqual(['say hello', 'say tune', 'say hello']);
  });
  it('sees who comes near, once', () => {
    const w = world({ where: (x) => (x === 'otto' ? { x: DOORSTEP.x + 40, y: DOORSTEP.y } : null) });
    run([part('hi', 'sees otto', 'say hello'), part('sit', 'always', 'wait 3')], w, 30);
    expect(w.did.filter((x) => x === 'say hello')).toHaveLength(1);
  });
  it('bumps into things, and runs down', () => {
    const w = world();
    const b = run([part('march', 'always', 'walk 20'), part('ouch', 'bumped', 'say alarm', 'turn 180')], w, WINDING * 60 + 5);
    expect(w.did).toContain('bumped into something');
    expect(w.did).toContain('say alarm');
    expect(w.did.at(-1)).toBe('ran down');
    expect(b.wound).toBe(0);
    const { x } = b;
    run([part('march', 'always', 'walk 20')], w, 10, b);
    expect(b.x).toBe(x);
  });
  it('always stays in the town and gets to the end of a minute, whatever he writes', () => {
    const r = new Rng(9);
    const some = ['go hill', 'go woods', 'find carrot', 'give anyone', 'follow biscuit 9', 'walk 20', 'turn 77', 'wait 3', 'say beep', 'add red 9', 'if maybe', 'if near anyone', 'repeat 20', 'else', 'end', 'do a', 'do b', 'do c', 'feed jar', 'leave dock'];
    let ran = 0;
    for (let i = 0; i < 600; i++) {
      const parts = (['a', 'b', 'c'] as const).flatMap((name, k): Part[] => { const l = readLines(Array.from({ length: 2 + Math.floor(r.next() * 12) }, () => some[Math.floor(r.next() * some.length)]!)); return typeof l === 'string' ? [] : [{ name, when: ALL_WHENS[k ? Math.floor(r.next() * ALL_WHENS.length) : 0]!, does: '', lines: l }]; });
      if (!parts.length) continue;
      ran++;
      const b = run(parts, world({ where: (x) => (x === 'biscuit' ? SPOTS.well : null), take: () => r.next() < 0.5 }), 90);
      expect(walkable(b) || Math.hypot(b.x - DOORSTEP.x, b.y - DOORSTEP.y) < 1).toBe(true);
      expect(b.frames.length).toBeLessThanOrEqual(10);
      expect(Math.abs(b.boxes.red)).toBeLessThanOrEqual(999);
    }
    expect(ran).toBeGreaterThan(20);
  });
});

describe('Biscuit and his robot', () => {
  it('finds it outside his door, mends it, and makes it his own', () => {
    const s = new Simulation(undefined, 4).state;
    const b = s.growth.robot;
    const n = notes();
    Object.assign(s.body, { x: SPOTS.dockEnd.x, y: SPOTS.dockEnd.y });
    expect(spotRobot(s, n.mark)).toBeNull();
    Object.assign(s.body, { x: 500, y: 540, inside: null });
    expect(spotRobot(s, n.mark)).toBeTruthy();
    expect(spotRobot(s, n.mark)).toBeNull();
    for (let i = 0; i < 5; i++) mendBot(s, n.mark, say);
    expect(b.mended).not.toBeNull();
    sitWithBot(s, 'teachbot');
    expect(b.asking!.is).toBe('purpose');
    expect(settleBot(s, b.asking!.id + 1, purpose)).toBe(false);
    expect(settleBot(s, b.asking!.id, { ...purpose, name: 'Otto' })).toBe(false);
    expect(settleBot(s, b.asking!.id, purpose)).toBe(true);
    // He is interrupted, and comes back to it with the same idea.
    sitWithBot(s, 'teachbot');
    expect(b.asking!.answer).toBeTruthy();
    taughtBot(s, new Rng(1), n.mark, say);
    expect([b.name, b.todo.length]).toEqual(['Clank', 2]);
    sitWithBot(s, 'teachbot');
    expect(settleBot(s, b.asking!.id, { is: 'piece', name: 'fetch', does: purpose.pieces[0]!.does, lines: ['find acorn', 'give biscuit', 'do nothing'], says: 'It has to find one first.' })).toBe(false);
    expect(settleBot(s, b.asking!.id, { is: 'piece', name: 'fetch', does: purpose.pieces[0]!.does, lines: ['find acorn', 'give biscuit'], says: 'It has to find one first.' })).toBe(true);
    taughtBot(s, new Rng(1), n.mark, say);
    // Nobody to ask this time, so he does it as simply as he can.
    sitWithBot(s, 'teachbot');
    taughtBot(s, new Rng(1), n.mark, say);
    expect(b.parts.map((p) => partText(p))).toEqual([['find acorn', 'give biscuit'], ['light on', 'go home']]);
    expect(b.works!.wound).toBe(1);
    expect(n.all.map((x) => x[2]).join(' ')).toMatch(/set off/);
  });
  it('gets what it was told to get, and he really has it', () => {
    const s = owner(part('fetch', 'always', 'find stone', 'give biscuit'));
    Object.assign(s.body, { ...SPOTS.well, inside: null });
    s.growth.doings.bag = [];
    const n = notes();
    live(s, 8, n.mark);
    expect(s.growth.robot.brought).toBeGreaterThan(0);
    expect(s.growth.doings.bag).toContain('stone');
    expect(n.all.filter((x) => /for the first time/.test(x[2]))).toHaveLength(1);
  });
  it('gets him into trouble with Wren, who tells him', () => {
    const s = owner(part('fetch', 'always', 'find carrot', 'leave bench'));
    s.growth.robot.count = 1;
    Object.assign(s.neighbours.find((x) => x.id === 'wren')!, { ...SPOTS.carrots, home: false });
    live(s, 6);
    expect(s.growth.doings.cross.wren).toBeGreaterThan(0);
    const n = notes();
    speakOfBot(s, 'wren', n.mark, say);
    expect(n.all[0]![2]).toMatch(/Wren told him/);
    speakOfBot(s, 'wren', n.mark, say);
    expect(n.all).toHaveLength(1);
  });
  it('feeds the jar too much if it isn’t told to look', () => {
    const s = owner(part('spoon', 'always', 'feed jar', 'wait 30'));
    s.growth.sourdough.jar = { name: 'Mister Gloop', since: 0, food: 0.6, life: 0.9, flat: false };
    live(s, 3);
    expect(s.growth.sourdough.jar!.life).toBeLessThan(0.9);
    const kind = owner(part('spoon', 'always', 'if hungry jar', 'feed jar', 'end', 'wait 30'));
    kind.growth.sourdough.jar = { name: 'Mister Gloop', since: 0, food: 0.1, life: 0.9, flat: false };
    live(kind, 3);
    expect(kind.growth.sourdough.jar!.life).toBe(0.9);
    expect(kind.growth.sourdough.jar!.food).toBeGreaterThan(0.5);
  });
  it('is watched, put right, given another job, or left to rest', () => {
    const watch = (r: Partial<Reply>): SimState => { const s = owner(part('fetch', 'always', 'wait 5')); sitWithBot(s, 'watchbot'); expect(settleBot(s, s.growth.robot.asking!.id, { is: 'review', says: 'It only stood there.', piece: null, ...r })).toBe(true); watchedBot(s, say, say); return s; };
    expect(watch({ verdict: 'happy' }).growth.robot.watched).toBe(1);
    const fix = watch({ verdict: 'fix', piece: { name: 'fetch', when: 'always', does: 'It goes and finds a stone.' } });
    expect(fix.growth.robot.todo).toHaveLength(1);
    const other = watch({ verdict: 'change' });
    sitWithBot(other, 'teachbot');
    expect(other.growth.robot.asking!.is).toBe('purpose');
    const rest = watch({ verdict: 'rest' });
    const { x } = rest.growth.robot.works!;
    live(rest, 5);
    expect(rest.growth.robot.works!.x).toBe(x);
    rest.hours += 24 * 5;
    live(rest, 1);
    expect(isDown(rest)).toBe(true);
    windBot(rest, say, say);
    expect(rest.growth.robot.works!.wound).toBe(1);
    expect(rest.growth.robot.works!.events).toContain('wound');
    patBot(rest, say, say);
    expect(rest.growth.robot.works!.events).toContain('petted');
  });
  it('is answered for in plain words of his own', () => {
    const s = owner();
    s.growth.robot.name = null;
    s.growth.robot.asking = { id: 1, is: 'purpose', at: 0, piece: null, answer: null };
    const b = s.growth.robot;
    expect(typeof checkAnswer(purpose, b)).toBe('object');
    for (const bad of [{ ...purpose, wants: 'He brings me things.' }, { ...purpose, why: 'see https://x.example' }, { ...purpose, pieces: [purpose.pieces[0]!] }, { ...purpose, pieces: [purpose.pieces[0]!, { ...purpose.pieces[1]!, when: 'constructor' }] }, null, 'x']) expect(typeof checkAnswer(bad, b)).toBe('string');
  });
});

describe('his mind and his robot', () => {
  it('asks again if the lines don’t add up, and says why', async () => {
    const s = owner();
    s.growth.robot.todo = [{ name: 'fetch', when: 'always', does: 'It finds a stone.' }];
    sitWithBot(s, 'teachbot');
    const asked: string[] = [];
    const a = await teachRobot(async (q) => { asked.push(q.user); return asked.length < 2 ? { plan: 'x', lines: ['if rain', 'go home'], says: 'It is short.' } : { plan: 'x', lines: ['find stone', 'wait 5'], says: 'It is short' }; }, s, s.growth.robot.asking!);
    expect(a).toEqual({ is: 'piece', name: 'fetch', does: 'It finds a stone.', lines: ['find stone', 'wait 5'], says: 'It is short.' });
    expect(asked[1]).toMatch(/no end for/);
    expect(once(['go home', 'wait 6', 'go home', 'wait 6'])).toEqual(['go home', 'wait 6']);
    expect(once(['go home', 'wait 6', 'go home'])).toHaveLength(3);
    expect(spareEnds(['if rain', 'go home', 'end', 'end'])).toEqual(['if rain', 'go home', 'end']);
    expect(asked[0]!.length).toBeLessThan(5000);
    expect(mindOf(s)).toMatch(/Clank/);
  });
  it('reaches every page the same, and an old life has room for it', async () => {
    const old = new Simulation(undefined, 11).save();
    delete (old.growth as Partial<typeof old.growth>).robot;
    const file: LifeFile = { v: 3, rules: 'x', start: 0, n: 0, state: old, gifts: [], movedIn: false };
    const purposes: number[] = [];
    let f = file;
    for (let i = 0; i < 5; i++) {
      f = await plan(f, { rules: 'x', now: i * 6 * 3600_000 / 60 * 4, help: () => null, mull: async (_, c) => { const k = c.could.find((x) => /bot$/.test(x.act)); return { key: (k ?? c.could[c.usual]!).key, thought: '', musing: '' }; }, teaching: async (_, a) => { if (a.is === 'purpose') { purposes.push(a.id); return purpose; } if (a.is === 'piece') return { is: 'piece', name: a.piece!.name, does: a.piece!.does, lines: ['find stone', 'give biscuit', 'wait 5'], says: 'It’s written.' }; return { is: 'review', verdict: 'happy', says: 'It’s doing it.', piece: null }; } });
      if (f.state.growth.robot?.version) break;
    }
    const twice = [f, JSON.parse(JSON.stringify(f)) as LifeFile].map((x) => { const t = new Timeline(x); for (let i = 0; i < 72000 * 2; i++) t.step(); return JSON.stringify(t.sim.save()); });
    expect(twice[0]).toBe(twice[1]);
    const end = JSON.parse(twice[0]!) as SimState;
    expect(purposes.length).toBeGreaterThan(0);
    expect(end.growth.robot.name).toBe('Clank');
    expect(end.growth.robot.works!.travelled).toBeGreaterThan(0);
    // Stopping and starting again halfway makes no difference.
    const t = new Timeline(f);
    for (let i = 0; i < 72000; i++) t.step();
    const mid = new Timeline({ ...f, n: t.n, state: t.sim.save(), gifts: f.gifts });
    for (let i = 0; i < 72000; i++) mid.step();
    expect(JSON.stringify(mid.sim.save())).toBe(twice[0]);
  }, 60000);
  it('is something he can talk about', () => {
    const s = owner(part('fetch', 'always', 'find stone'));
    expect(answer('What does Clank do?', s, newChat())).toMatch(/Clank|tape/);
    expect(answer('show me your robot code', s, newChat())).toMatch(/find stone/);
    expect(tapeText({ what: 'gave acorn to wren', n: 2 })).toBe('gave an acorn to Wren, twice');
    expect(answer('where did your robot come from?', s, newChat())).toMatch(/outside my door/);
  });
});
