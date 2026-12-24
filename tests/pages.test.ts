import { describe, expect, it } from 'vitest';
import { Brain, claude, copied, faithful, type Helper, type Question } from '../keeper/brain';
import { Ledger } from '../keeper/ledger';
import { AHEAD, firstDay, LEAD, PAGES_AHEAD, plan, TELLING } from '../keeper/plan';
import type { DiaryEntry, SimState } from '../src/sim/state';
import { HOUR, TICK_MS, Timeline, type LifeFile } from '../src/timeline';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const NOON = Date.UTC(2027, 0, 5, 12);
const again = (f: LifeFile): LifeFile => JSON.parse(JSON.stringify(f)) as LifeFile;
const live = (f: LifeFile, ticks: number): SimState => { const t = new Timeline(again(f)); while (t.n < f.n + ticks) t.step(); return t.sim.state; };
const write = async (_: SimState, days: readonly DiaryEntry[]) => new Map(days.map((d) => [d.day, [`Day ${d.day}, told properly.`, 'I had a think about it.']]));
const bare = (s: SimState) => s.diary.filter((p) => !p.told).map((p) => p.day);

describe('every page of his diary', () => {
  it('is written up ahead of time, without changing anything he does', async () => {
    const start = firstDay(NOON);
    const plain = await plan(again(start), { rules: 'r', now: NOON, help: () => null });
    const file = await plan(again(start), { rules: 'r', now: NOON, help: () => null, write });
    const told = live(file, AHEAD);
    expect(told.diary.length).toBeGreaterThan(5);
    expect(bare(told)).toEqual([]);
    // Enough for GitHub to miss most of a day.
    const later = live(file, PAGES_AHEAD);
    expect(later.diary.length).toBeGreaterThan(20);
    expect(bare(later)).toEqual([]);
    for (const p of told.diary) { delete p.told; delete p.telling; }
    expect(JSON.stringify(told)).toBe(JSON.stringify(live(plain, AHEAD)));
  }, 60_000);
  it('is asked for once, and again only for a day that turned out differently', async () => {
    const file = await plan(firstDay(NOON), { rules: 'r', now: NOON, help: () => null, write });
    let asked: number[] = [];
    const count = (s: SimState, days: readonly DiaryEntry[]) => { asked.push(...days.map((d) => d.day)); return write(s, days); };
    const now = NOON + HOUR * TICK_MS;
    const next = await plan(again(file), { rules: 'r', now, help: () => null, write: count });
    const had = live(file, AHEAD).diary.map((p) => p.day);
    expect(asked.filter((d) => had.includes(d))).toEqual([]);
    // Something said to him changes the days after it.
    asked = [];
    const heard = await plan(again(next), { rules: 'r', now: now + 60_000, help: () => null, words: [{ id: 3, said: 'I love comets, go and see Otto' }] });
    const mended = await plan(again(heard), { rules: 'r', now: now + 120_000, help: () => null, write: count });
    expect(asked.length).toBeGreaterThan(0);
    expect(bare(live(mended, AHEAD))).toEqual([]);
    expect(mended.gifts.filter((g) => g.kind === 'page' && !heard.gifts.some((h) => h.n === g.n)).every((g) => g.n > mended.n + LEAD)).toBe(true);
  }, 60_000);
  it('replaces an older way of telling a day, once', async () => {
    const f = firstDay(NOON);
    f.state.diary = [{ day: -3, mood: 'content', text: ['Dear diary,', 'A bun.', 'Night.'], about: [], sketch: 'bun:0', told: ['Old.', 'Telling.'] }];
    const sim = new Timeline(f).sim;
    expect(sim.offerTold(-3, 'Dear diary, A bun. Night.', ['New.', 'Telling.'], TELLING)).toBe(true);
    expect(sim.offerTold(-3, 'Dear diary, A bun. Night.', ['Newer.', 'Telling.'], TELLING)).toBe(false);
    expect(sim.offerTold(-3, 'Something else.', ['Newer.', 'Telling.'], TELLING + 1)).toBe(false);
    const asked: number[] = [];
    const out = await plan(f, { rules: 'r', now: NOON, help: () => null, write: (s, d) => { asked.push(...d.map((x) => x.day)); return write(s, d); } });
    expect(asked).toContain(-3);
    expect(live(out, AHEAD).diary[0]!.told![0]).toMatch(/told properly/);
  }, 60_000);
  it('goes back over the old ones, a few at a time', async () => {
    const start = firstDay(NOON);
    start.state.diary = Array.from({ length: 40 }, (_, i) => ({ day: i - 60, mood: 'content' as const, text: ['Dear diary,', `Bun ${i}.`, 'Night.'], about: [], sketch: 'bun:0' }));
    const s = live(await plan(start, { rules: 'r', now: NOON, help: () => null, write }), AHEAD);
    const left = bare(s);
    expect(left.length).toBeGreaterThan(20);
    expect(left.length).toBeLessThan(40);
    expect(Math.max(...left)).toBeLessThan(-20);
  }, 60_000);
  it('keeps only whole, decent pages for days that were asked about', async () => {
    let q: Question | null = null;
    const helper: Helper = { ask: async (x) => { q = x; return { pages: [{ day: 1, paragraphs: ['There was a bun today, and I had it.', 'I keep thinking about it.'] }, { day: 2, paragraphs: ['Look at https://example.com', 'Yes.'] }, { day: 9, paragraphs: ['Not a day.', 'At all.'] }] }; }, research: async () => [] };
    const l = new Ledger(join(mkdtempSync(join(tmpdir(), 'pages-')), 'l'), 1, () => NOON);
    const s = firstDay(NOON).state;
    s.diary = [1, 2].map((day) => ({ day, mood: 'content' as const, text: ['Dear diary,', 'I had a bun.', 'Night.'], about: [], sketch: 'bun:0' }));
    const got = await new Brain(helper, l, () => {}, () => NOON).pages(s, s.diary);
    expect([...got.keys()]).toEqual([1]);
    expect(q!.user).toContain('I had a bun.');
    expect(faithful('I saw Otto. Otto waved.', 'I saw Otto, and Otto waved at me.')).toBe(true);
    expect(copied(['I saw Otto by the well.', 'I had a warm bun.'], ['I saw Otto by the well.', 'I had a warm bun.'])).toBe(true);
    expect(copied(['I saw Otto by the well.', 'I had a warm bun.'], ['I saw Otto by the well.', 'Then there was a bun. I have opinions about it.'])).toBe(false);
    expect(faithful('I saw Otto. Otto waved.', 'I saw Otto and Wren.')).toBe(false);
    expect(faithful('I saw Otto. Otto waved.', 'I saw Otto, and he waved.')).toBe(false);
    expect(faithful('I had a bun.', 'Wren tried my cheese, and his smile was real.', 'Wren tried his cheese.')).toBe(false);
    expect(faithful('I had a bun.', 'Wren tried my cheese.', 'Wren tried his cheese.')).toBe(true);
    // Six full pages fit what is set aside for them, even with a key that costs money.
    let sent = 0;
    const f = JSON.parse(JSON.stringify(s)) as SimState;
    f.diary = Array.from({ length: 6 }, (_, i) => ({ day: i + 1, mood: 'content' as const, text: Array.from({ length: 6 }, () => 'I had a think about something for a good long while, and then I had a bun about it.'), about: [], sketch: 'bun:0' }));
    await new Brain(claude(async () => { sent++; throw new Error('stop here'); }, l), l, () => {}, () => NOON).pages(f, f.diary);
    expect(sent).toBe(1);
    const bad: Helper = { ask: async () => { throw new Error('gone'); }, research: async () => [] };
    expect((await new Brain(bad, l, () => {}, () => NOON).pages(s, s.diary)).size).toBe(0);
  });
});
