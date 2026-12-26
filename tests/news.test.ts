import { describe, expect, it } from 'vitest';
import { newsFor } from '../keeper/local';
import { firstDay, LEAD, plan } from '../keeper/plan';
import { sayable } from '../src/sim/loss';
import { Simulation } from '../src/sim/simulation';
import type { SimState } from '../src/sim/state';
import { Timeline } from '../src/timeline';

/** Fergus is buried, and he hasn't been for days. */
function grieving(): SimState {
  const s = new Simulation(undefined, 4).save();
  s.hours = 24 * 9 + 8;
  s.lost = { who: 'fergus', since: 24, x: 1580, y: 1150, grave: { x: 1580, y: 1150, hours: 60, by: ['marnie'] }, minds: { biscuit: { doubt: 9, seen: -99, told: -99 } } };
  s.friends.fergus = 1;
  Object.assign(s.neighbours.find((n) => n.id === 'fergus')!, { down: 'buried', x: 1580, y: 1150, home: false });
  s.needs = { hunger: 0.9, energy: 0.9, fun: 0.9, social: 0.9, comfort: 0.9, curiosity: 0.9 };
  return s;
}
const NEWS = ['Wren’s carrots are up, and you’d have liked them.', 'Otto saved me a treat. I ate it for both of us.', 'What did you do with all that string?'];
const visits = (s: SimState): boolean => s.doing?.id === 'lookin' && s.doing.stage === 'perform';

describe('sitting with Fergus', () => {
  it('tells him one thing after another, and it changes nothing else', () => {
    const [a, b] = [new Simulation(grieving()), new Simulation(grieving())];
    let told = 0;
    let elsewhere = 0;
    let last = 0;
    const heard = new Set<string>();
    for (let i = 0; i < 28_800 * 4; i++) {
      a.step(); b.step();
      const id = a.state.lost!.visit?.id ?? 0;
      // The neighbours sit there too, but these are his visits.
      if (id !== last && !visits(a.state)) elsewhere++;
      last = id;
      if (visits(a.state) && !a.state.lost!.visit!.lines.length && a.offerNews(a.state.lost!.visit!.id, NEWS)) told++;
      if (visits(a.state)) heard.add(a.state.thought.text);
    }
    expect(told).toBeGreaterThan(0);
    expect(elsewhere).toBe(0);
    for (const l of NEWS.slice(0, 2)) expect(heard).toContain(l);
    expect([a.state.rng, a.state.body, a.state.needs, a.state.memories, a.state.diary]).toEqual([b.state.rng, b.state.body, b.state.needs, b.state.memories, b.state.diary]);
  });
  it('won’t say just anything, and only while he is there', () => {
    const sim = new Simulation(grieving());
    expect(sim.offerNews(1, NEWS)).toBe(false);
    for (const bad of ['Fergus says hello back.', 'He would have laughed at that.', 'See https://example.com for more.', '<b>Hello</b> there.', 'x', 4]) expect(sayable(bad), String(bad)).toBe(false);
    for (const good of NEWS) expect(sayable(good)).toBe(true);
  });
  it('keeps what will do, and asks again if hardly anything will', async () => {
    const s = grieving();
    s.lost!.news = [NEWS[1]!];
    let asked = 0;
    const ask = async (q: { user: string }): Promise<unknown> => { expect(q.user).toContain('told_him_already'); return ++asked === 1 ? { news: NEWS[1], makes_of_it: 'Fergus nods.', to_fergus: NEWS[2] } : { news: 'the river is up,.', makes_of_it: NEWS[2], to_fergus: NEWS[2] }; };
    expect(await newsFor(ask as never, s)).toEqual(['The river is up.', NEWS[2]]);
    expect(asked).toBe(2);
    expect(await newsFor((async () => null) as never, s)).toBeNull();
  });
  it('is worded ahead of time, and every page hears the same words', async () => {
    const now = Date.UTC(2027, 0, 5, 12);
    const file = firstDay(now);
    file.state = grieving();
    let t = 0;
    let asked = 0;
    const o = { rules: 'r', help: () => null, clock: () => (t += 5), mull: async () => null, mulling: 1e7, visiting: async () => { asked++; return NEWS; } };
    const out = await plan(file, { ...o, now });
    const gift = out.gifts.find((g) => g.kind === 'news')!;
    expect(gift.n).toBeGreaterThan(LEAD);
    const before = asked;
    const again = await plan(structuredClone(out), { ...o, now: now + 60_000 });
    expect(asked - before).toBeLessThanOrEqual(1);
    expect(again.gifts.filter((g) => g.kind === 'news' && g.args[0] === gift.args[0])).toEqual([gift]);
    const page = new Timeline(structuredClone(out));
    while (page.n < gift.n) page.step();
    expect(page.sim.state.lost!.visit!.lines).toEqual(NEWS);
    expect(page.sim.state.thought.text).toBe(NEWS[0]);
  }, 60_000);
});
