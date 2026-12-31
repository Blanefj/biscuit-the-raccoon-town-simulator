import { describe, expect, it } from 'vitest';
import { ACTIVITIES } from '../src/sim/activities';
import { Away, COARSE } from '../src/sim/away';
import { hasLine, lineKey } from '../src/sim/diary';
import { Simulation } from '../src/sim/simulation';
import { NEEDS, type LifeEvent } from '../src/sim/state';

const DAY = 24 * 60;
function leave(days: number, seed: number) {
  const sim = new Simulation(undefined, seed);
  const events: LifeEvent[] = [];
  const away = new Away(sim, days * DAY);
  const inner = sim.onEvent!;
  sim.onEvent = (e) => { events.push(e); inner(e); };
  while (!away.slice());
  return { sim, away, events, recap: away.recap() };
}

describe('while you were away', () => {
  it('advances by exactly the time that passed, and stops at seven real days', () => {
    const sim = new Simulation(undefined, 3);
    for (let i = 0; i < 7; i++) sim.step();
    const from = sim.state.hours;
    const away = new Away(sim, 1234.55);
    while (!away.slice());
    expect(sim.state.hours - from).toBeCloseTo(1234.55 / 60, 6);
    const long = new Away(new Simulation(), 1e9);
    expect((long as unknown as { total: number }).total * 0.05).toBeCloseTo(7 * 24 * 3600, 3);
  });
  it('is the same sort of life as the one you watch', () => {
    // Measured over 36 lives, the real gap is 0.03 to 0.04. Lives branch on what happens in them, so with twelve, luck moves the most variable need (fun) by another 0.05 either way.
    const LIVES = 12;
    const measure = (fuse: number) => {
      const mean = Object.fromEntries(NEEDS.map((n) => [n, 0]));
      let events = 0;
      const days = 24;
      for (const seed of Array.from({ length: LIVES }, (_, i) => i + 1)) {
        const sim = new Simulation(undefined, seed);
        sim.onEvent = () => events++;
        for (let i = 0; i < (days * DAY * 20) / fuse; i++) {
          sim.step(fuse);
          if (sim.aligned(200)) for (const n of NEEDS) mean[n]! += sim.state.needs[n] / ((days * DAY * LIVES) / 10);
        }
      }
      return { mean, events };
    };
    const fine = measure(1);
    const coarse = measure(COARSE);
    for (const n of NEEDS) expect(Math.abs(fine.mean[n]! - coarse.mean[n]!), n).toBeLessThan(0.15);
    expect(coarse.events / fine.events).toBeGreaterThan(0.92);
    expect(coarse.events / fine.events).toBeLessThan(1.08);
    // Twenty-four lives take a while. GitHub needs about a minute and a half, and the page waits for this.
  }, 300_000);
  it('never gets stuck dithering, in any life', () => {
    // Regression: exhausted and starving at once, he used to alternate between the two forever.
    for (let seed = 1; seed <= 12; seed++) {
      const { sim, events } = leave(30, seed);
      const s = sim.state;
      expect(events.length, `seed ${seed}`).toBeGreaterThan(30 * 13);
      expect(s.hours - events.at(-1)!.hours, `seed ${seed}`).toBeLessThan(12);
    }
  }, 40_000);
  it('sees both emergencies through when they strike together', () => {
    const state = new Simulation(undefined, 9).save();
    Object.assign(state.needs, { hunger: 0.01, energy: 0.01 });
    const sim = new Simulation(state);
    const done: string[] = [];
    sim.onEvent = (e) => done.push(e.id);
    // What he does with it once he has had a rest is up to him.
    let rested = 0;
    for (let i = 0; i < 20 * 60 * 6; i++) { sim.step(); rested = Math.max(rested, sim.state.needs.energy); }
    expect(done.length).toBeGreaterThan(1);
    expect(rested).toBeGreaterThan(0.1);
    expect(sim.state.needs.energy).toBeGreaterThan(0.045);
  });
  it('recaps only things that really happened', () => {
    for (const seed of [1, 2, 3, 4]) {
      const { recap, events } = leave(6, seed);
      expect(recap.days).toBeCloseTo(6, 5);
      expect(recap.lines.length).toBeGreaterThanOrEqual(3);
      expect(recap.lines.length).toBeLessThanOrEqual(4);
      const notes = events.map((e) => e.note?.replace(/\.$/, ''));
      for (const l of recap.lines) {
        if (/ (good|best) friends with /.test(l.text)) continue;
        expect(notes.some((n) => n && l.text.startsWith(n)), l.text).toBe(true);
      }
      const nights = new Set(events.filter((e) => e.id === 'sleep').map((e) => Math.floor((e.hours - 12) / 24))).size;
      expect(nights).toBeLessThanOrEqual(6);
      expect(recap.habits[0]).toBe(nights === 1 ? 'slept one night' : `slept ${nights} nights`);
    }
  });
  it('can live through a full week away in a few seconds', () => {
    const start = performance.now();
    const { sim } = leave(105, 8);
    const week = (performance.now() - start) * 4;
    console.log(`a full week away: about ${Math.round(week)} ms`);
    expect(week).toBeLessThan(35_000);
    expect(JSON.stringify(sim.save()).length).toBeLessThan(400_000);
  }, 40_000);
});

describe('the diary', () => {
  it('has words for every ending of every activity', () => {
    for (const a of ACTIVITIES) if (a.id !== 'sleep') a.outcomes.forEach((_, i) => expect(hasLine(`${a.id}:${i}`), `${a.id}:${i}`).toBe(true));
    for (const extra of ['met', 'friends', 'gift']) expect(hasLine(`chat:${extra}`)).toBe(true);
  });
  it('writes one page per day, about that day only', () => {
    const { sim, events } = leave(40, 6);
    const { diary } = sim.state;
    expect(diary.length).toBeGreaterThan(36);
    diary.forEach((page, i) => {
      if (i > 0) expect(page.day).toBeGreaterThan(diary[i - 1]!.day);
      // From the small hours of that day to the small hours of the next.
      const near = events.filter((e) => e.hours > (page.day - 1) * 24 - 4 && e.hours < page.day * 24 + 5).map(lineKey);
      for (const key of page.about) expect(near, `day ${page.day}`).toContain(key);
      expect(page.text.join(' ')).not.toMatch(/[{}]|undefined/);
    });
  });
  it('does not repeat itself', () => {
    const pages = leave(40, 7).sim.state.diary.map((d) => d.text);
    expect(new Set(pages.map((p) => p.join(' '))).size).toBe(pages.length);
    // No sentence turns up on two pages in a row.
    for (let i = 1; i < pages.length; i++) for (const line of pages[i]!) expect(pages[i - 1], line).not.toContain(line);
  });
  it('never influences how he lives', () => {
    const a = new Simulation(undefined, 5);
    const b = new Simulation(undefined, 5);
    for (let i = 0; i < DAY * 20 * 3; i++) { a.step(); b.step(); if (i % 5000 === 0) b.state.diaryUsed = {}; }
    expect(b.state.body).toEqual(a.state.body);
    expect(b.state.needs).toEqual(a.state.needs);
  });
  it('gives older saves an empty diary rather than breaking', () => {
    const old = JSON.parse(JSON.stringify(new Simulation().save()));
    for (const k of ['today', 'sky', 'tally', 'diary', 'diaryUsed']) delete old[k];
    const sim = new Simulation(old);
    for (let i = 0; i < DAY * 20; i++) sim.step();
    expect(sim.state.diary.length).toBeGreaterThan(0);
  });
});
