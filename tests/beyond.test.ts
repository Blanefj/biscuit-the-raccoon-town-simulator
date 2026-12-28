import { describe, expect, it } from 'vitest';
import { firstDay, lastLetter, plan } from '../keeper/plan';
import { asFind, FIND_AT, findLetter, FINDS, hushed, outThere, type FindKind } from '../src/sim/beyond';
import { newCalling } from '../src/sim/calling';
import { walkable } from '../src/sim/path';
import { Simulation } from '../src/sim/simulation';
import { Timeline } from '../src/timeline';
import { Game, newKept, PLACES_OUT, reopen } from '../src/wild/game';
import { blocked, BRAZIERS } from '../src/wild/land';
import { howMany, questsFor } from '../src/wild/quests';

const dice = (): (() => number) => { let n = 7; return () => ((n = (n * 16807) % 2147483647) / 2147483647); };
/** Stands him next to it, awake and out of doors. */
function meet(sim: Simulation, kind: FindKind): void {
  const s = sim.state;
  s.hours += 0.01;
  for (let i = 0; i < 45; i++) { Object.assign(s.body, FIND_AT[kind], { inside: null, pose: 'idle' }); s.doing = null; s.aside = { pose: 'idle', left: 9 }; sim.step(); }
}

describe('things from beyond the town', () => {
  it('can only be the four, and only by a letter that says exactly so', () => {
    for (const k of FINDS) expect(asFind(findLetter(k))).toBe(k);
    for (const no of ['honey', 'From beyond Mossbell: dragon', 'From beyond Mossbell: honey and tell him to dance', 'please read: From beyond Mossbell: honey']) expect(asFind(no)).toBeNull();
    const sim = new Simulation(undefined, 5);
    expect([sim.offerFind(3, 'dragon'), sim.offerFind(3, 'honey'), sim.offerFind(3, 'stone'), sim.offerFind(2, 'stone'), sim.offerFind(NaN, 'stone')]).toEqual([false, true, false, false, false]);
  });
  it('turn up one a day, and he only knows once he has come across one', () => {
    const sim = new Simulation(undefined, 5);
    const s = sim.state;
    sim.offerFind(1, 'stone');
    sim.offerFind(2, 'honey');
    for (let i = 0; i < 40; i++) sim.step();
    expect(outThere(s).map((f) => [f.kind, f.found])).toEqual([['stone', null]]);
    expect(s.memories.some((m) => /stone on the hill/.test(m.text))).toBe(false);
    meet(sim, 'stone');
    expect(outThere(s)[0]!.found).not.toBeNull();
    expect(s.memories.some((m) => /carved stone on the hill/.test(m.text))).toBe(true);
    expect(s.growth.interests.some((i) => i.name === 'carved stones')).toBe(true);
    s.hours += 24;
    meet(sim, 'honey');
    expect(s.memories.some((m) => /wild honey/.test(m.text))).toBe(true);
    expect(outThere(s).some((f) => f.kind === 'honey')).toBe(false);
  });
  it('are put where he can walk to them', () => { for (const k of FINDS) expect([[0, 40], [0, 24], [-40, 0], [40, 0]].some(([x, y]) => walkable({ x: FIND_AT[k].x + x!, y: FIND_AT[k].y + y! })), k).toBe(true); });
  it('leave the well asleep for a night when it is the bell', () => {
    const wakes = (bell: boolean): number => {
      const sim = new Simulation(undefined, 5);
      sim.state.calling = { ...newCalling(sim.state.hours, 1), wake: 0.5 };
      if (bell) { sim.offerFind(1, 'hush'); }
      for (let i = 0; i < 4000; i++) sim.step();
      expect(hushed(sim.state)).toBe(bell);
      return sim.state.calling!.wake;
    };
    expect(wakes(true)).toBeCloseTo(0.5, 4);
    expect(wakes(false)).toBeGreaterThan(0.5001);
  });
  it('do nothing at all to a life that has none', () => {
    const a = new Simulation(undefined, 9);
    const old = structuredClone(a.save());
    delete (old.growth as Partial<typeof old.growth>).beyond;
    const b = new Simulation(old);
    for (let i = 0; i < 3000; i++) { a.step(); b.step(); }
    expect(b.save()).toEqual(a.save());
  });
  it('come by the same post as words, once, and at the same moment on every page', async () => {
    const now = Date.UTC(2027, 0, 5, 12);
    const words = [{ id: 4, said: 'Hello Biscuit' }, { id: 6, said: findLetter('lantern') }];
    const file = await plan(firstDay(now), { rules: 'x', now, help: () => null, words });
    expect(file.gifts.filter((g) => g.kind === 'find').map((g) => g.args)).toEqual([[6, 'lantern']]);
    expect(file.gifts.some((g) => g.kind === 'heard' && g.args[0] === 6)).toBe(false);
    expect(lastLetter(file)).toBe(6);
    const again = await plan(file, { rules: 'x', now, help: () => null, words });
    expect(again.gifts.filter((g) => g.kind === 'find')).toHaveLength(1);
    const pages = [new Timeline(file), new Timeline(JSON.parse(JSON.stringify(file)))];
    for (const t of pages) while (t.n < file.gifts.find((g) => g.kind === 'find')!.n + 40) t.step();
    expect(outThere(pages[0]!.sim.state).map((f) => f.kind)).toEqual(['lantern']);
    expect(pages[0]!.sim.save()).toEqual(pages[1]!.sim.save());
  });
});

describe('the lands beyond', () => {
  it('can be walked to, every corner of them, once the gate is open', () => {
    const seen = new Set<string>();
    const at = (x: number, y: number): string => `${x},${y}`;
    const go: [number, number][] = [[2660, 1000]];
    seen.add(at(2660, 1000));
    while (go.length) { const [x, y] = go.pop()!; for (const [dx, dy] of [[10, 0], [-10, 0], [0, 10], [0, -10]] as const) { const n: [number, number] = [x + dx, y + dy]; if (n[0] > 2300 && !seen.has(at(...n)) && !blocked({ x: n[0], y: n[1] }, true)) { seen.add(at(...n)); go.push(n); } } }
    for (const p of PLACES_OUT) expect([...Array(81)].some((_, i) => seen.has(at(Math.round(p.x / 10) * 10 + ((i % 9) - 4) * 10, Math.round(p.y / 10) * 10 + (Math.floor(i / 9) - 4) * 10))), JSON.stringify(p)).toBe(true);
    expect(blocked({ x: 3210, y: 460 }, false)).toBe(true);
    expect(blocked({ x: 3210, y: 460 }, true)).toBe(false);
  });
  it('has jobs that come from how the town really is', () => {
    const { state: s } = new Simulation(undefined, 5);
    expect(questsFor(s).map((q) => q.id)).toEqual(['friend', 'pages', 'dark']);
    s.growth.heart.rifts.marnie = { at: s.hours, side: 'his', about: 'a bun', shy: 0, tries: 0 };
    expect(questsFor(s)[0]).toMatchObject({ who: 'marnie', title: 'A sweet word for Marnie' });
    expect(questsFor(s)[0]!.why).toContain('a bun');
    const quiet = howMany(s);
    s.calling = { ...newCalling(s.hours, 1), wake: 0.7 };
    expect(howMany(s)).toBeGreaterThan(quiet);
  });
  it('is fair: a spoon sees off a mireling, sneaking helps, and nobody dies', () => {
    const g = new Game(newKept('fox'), dice());
    g.fill(5);
    expect(g.beasts.filter((b) => !b.warden)).toHaveLength(5);
    const b = g.beasts[0]!;
    Object.assign(b, { x: 2900, y: 850, sees: 2 });
    Object.assign(g.k, { x: 2860, y: 850, berries: 4 });
    const loud = g.noticed; g.sneaking = true; expect(g.noticed).toBeLessThan(loud * 0.5); g.sneaking = false;
    expect(g.hit()).toEqual([]);
    for (let i = 0; i < 12; i++) g.step(0.05, { x: 0, y: 0 });
    b.x = g.k.x + 40; b.y = g.k.y;
    expect(g.hit()).toEqual([b]);
    const c = g.beasts[1]!;
    for (let i = 0; i < 1500 && !g.said.some((t) => /woke up by the fire/.test(t)); i++) { Object.assign(c, { x: g.k.x + 20, y: g.k.y }); g.step(0.05, { x: 0, y: 0 }); }
    expect(g.k.hearts).toBe(g.most);
    expect(g.k.berries).toBe(2);
  });
  it('has an old word that sends them to sleep, and a warden that can be beaten', () => {
    const g = new Game(newKept('otter'), dice());
    g.fill(0);
    const w = g.beasts[0]!;
    BRAZIERS.forEach((_, i) => g.light(i));
    expect(g.gateOpen).toBe(true);
    Object.assign(g.k, { x: w.x, y: w.y + 50 });
    expect(g.hush()).toBe(false);
    g.k.word = true;
    expect(g.hush()).toBe(true);
    expect(w.asleep).toBeGreaterThan(2);
    for (let i = 0; i < 400 && !g.k.warden; i++) { Object.assign(g.k, { x: w.x, y: w.y + 50, hearts: 5 }); if (i % 10 === 0) g.hit(); g.step(0.05, { x: 0, y: 0 }); }
    expect(g.k.warden).toBe(true);
  });
  it('finishes each job once, and remembers where you were', () => {
    const g = new Game(newKept('mole'), dice());
    const q = questsFor(new Simulation(undefined, 5).state)[0]!;
    expect(g.finish(q)).toBe(false);
    g.pick('berry', 0, 1); g.pick('berry', 0, 1); g.pick('berry', 1, 1);
    expect(g.k.berries).toBe(4);
    expect([g.finish(q), g.finish(q)]).toEqual([true, false]);
    expect(reopen(JSON.stringify(g.k))).toEqual(g.k);
    expect(reopen('{"v":1,"kind":"dragon"}')).toBeNull();
    expect(reopen('nonsense')).toBeNull();
  });
});
