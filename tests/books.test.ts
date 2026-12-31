import { describe, expect, it } from 'vitest';
import { plan } from '../keeper/plan';
import { readPage } from '../keeper/reading';
import { PAGES } from '../keeper/shelf';
import type { askLocal } from '../keeper/local';
import { BOOKS, bookOf, fromBooks, newShelf, pageDue, SITTINGS, type BookId } from '../src/sim/books';
import { activity } from '../src/sim/activities';
import { weigh } from '../src/sim/mind';
import { Simulation } from '../src/sim/simulation';
import type { SimState } from '../src/sim/state';
import { Timeline, type LifeFile } from '../src/timeline';
import { answer, newChat } from '../src/talk';

const MADE = 'I think the crow should have just eaten the cheese.';

/** In the library armchair at noon. */
function sat(change: (s: SimState) => void = () => {}): Simulation {
  const sim = new Simulation(undefined, 3);
  sim.step();
  const s = sim.state;
  s.hours = 24 * 40 + 12;
  s.weather = { ...s.weather, kind: 'sun', until: s.hours + 40 };
  for (const n of ['hunger', 'energy', 'fun', 'social', 'comfort', 'curiosity'] as const) s.needs[n] = 0.8;
  change(s);
  s.aside = null;
  s.route = [];
  s.doing = { ...s.doing!, id: 'read', who: null, thing: null, step: 0, stage: 'arrive', left: 0, total: 1, spot: null };
  sim.step();
  return sim;
}
const shelf = (sim: Simulation) => sim.state.growth.shelf;
const offer = (sim: Simulation, made: unknown = MADE, felt = 'glad', { whole = null, about = null, belief = null, then = null }: Record<string, unknown> = {}): boolean => { const n = shelf(sim).now!; return sim.offerPassage(n.id, n.book, n.part, 'The Fox and the Crow', made, felt, whole, about, belief, then); };
const WHOLE = 'I think wanting things is most of the trouble, and I still want things.';
/** Part of the way through one. */
const at = (book: BookId, part: number) => (s: SimState): void => { s.growth.shelf = { ...newShelf(), book, at: { [book]: part } }; };
const over = (sim: Simulation): void => { for (let i = 0; i < 20 * 120 && sim.state.doing?.id === 'read'; i++) sim.step(); };

describe('his books', () => {
  it('are all there, and short enough for a sitting', () => {
    for (const b of BOOKS) {
      expect(PAGES[b.id]).toHaveLength(SITTINGS);
      expect(b.also.test(b.title.toLowerCase())).toBe(true);
      for (const { name, text } of PAGES[b.id]) {
        expect(name.length).toBeLessThanOrEqual(60);
        const n = text.split(' ').length;
        expect(n).toBeGreaterThan(100);
        expect(n).toBeLessThan(220);
        // What they say is about the book. Nothing in them is about him, his friends or the town.
        expect(text).not.toMatch(/Biscuit|raccoon|Mossbell|Marnie|Otto|Wren|Fergus/);
      }
    }
  });
  it('start with one that Otto lends him, and he keeps his place', () => {
    const sim = sat();
    expect(shelf(sim).now).toMatchObject({ book: 'aesop', part: 0 });
    expect(offer(sim)).toBe(true);
    over(sim);
    expect(shelf(sim)).toMatchObject({ book: 'aesop', at: { aesop: 1 }, now: null, wholes: [] });
    expect(sim.state.growth.will.musing).toBe(MADE);
    expect(sim.state.memories.some((m) => m.text === 'Otto lent him a real book, Aesop’s Fables, and he made a start on it.')).toBe(true);
    expect(fromBooks(sim.state)).toHaveLength(1);
    expect(pageDue(sim.state)).toBe(false);
    const said = answer('What are you reading?', sim.state, newChat());
    expect(said).toContain(MADE);
    expect(answer('What do you think of Plato?', sim.state, newChat())).toContain('haven’t got to that one');
  });
  it('are only the duke again when nobody reads them with him', () => {
    const sim = sat();
    over(sim);
    expect(shelf(sim)).toMatchObject({ book: null, at: {}, past: [] });
  });
  it('are not for every time he sits down', () => {
    expect(shelf(sat((s) => { s.growth.shelf.last = s.hours - 5; })).now).toBeNull();
  });
  it('pull at him once he has one, and not while there’s a game he needs more', () => {
    const pull = (change: (s: SimState) => void): number => { const { state: s } = sat(); s.growth.shelf = { ...newShelf(), last: s.hours - 30 }; change(s); return weigh(s, activity('read'), null).score; };
    const none = pull(() => {});
    const some = pull((s) => { s.growth.shelf.book = 'aesop'; });
    expect(some).toBeGreaterThan(none * 1.5);
    expect(pull((s) => { s.growth.shelf.book = 'aesop'; s.growth.shelf.last = s.hours - 5; })).toBe(none);
    expect(pull((s) => { s.growth.shelf.book = 'aesop'; s.needs.fun = 0.15; })).toBeLessThan(some);
  });
  it('can’t be lent by somebody who is gone', () => {
    const away = (s: SimState): void => { s.neighbours.find((n) => n.id === 'otto')!.down = 1 as never; };
    expect(shelf(sat(away)).now).toBeNull();
    expect(shelf(sat((s) => { away(s); s.growth.shelf.book = 'epictetus'; })).now).toMatchObject({ book: 'epictetus' });
  });
  it('get a last word when he reaches the end, which he keeps, and then he picks another', () => {
    const sim = sat(at('aesop', 2));
    const { could, last } = shelf(sim).now!;
    expect(last).toBe(true);
    expect(could).toHaveLength(3);
    expect(could).not.toContain('aesop');
    offer(sim, MADE, 'glad', { whole: WHOLE, then: could[1] });
    over(sim);
    expect(shelf(sim)).toMatchObject({ book: could[1], at: {}, wholes: [{ book: 'aesop', text: WHOLE, times: 1 }] });
    expect(sim.state.growth.keeps.stories.some((x) => x.text.includes('I read a whole book, Aesop’s Fables'))).toBe(true);
    expect(answer('Did you like Aesop?', sim.state, newChat())).toContain(WHOLE);
    expect(answer(`What about ${bookOf(could[1]!).title}?`, sim.state, newChat())).toContain('Otto has it ready');
  });
  it('can shake what he believes, but only once he has read all of one', () => {
    const THINKS = 'I think being cross is something I do, not something that happens to me.';
    const held = (part: number) => (s: SimState): void => { at('epictetus', part)(s); s.growth.self = [{ about: 'mind', text: 'My head is full of soup.', sure: 0.3, since: 0 }]; };
    const says = (part: number): string => { const sim = sat(held(part)); offer(sim, MADE, 'puzzled', { about: 'mind', belief: THINKS }); over(sim); return sim.state.growth.self.find((b) => b.about === 'mind')!.text; };
    expect(says(2)).toBe(THINKS);
    expect(says(1)).toBe('My head is full of soup.');
  });
  it('can be given up on, but not at the first page, and he can go back', () => {
    const early = sat();
    expect(shelf(early).now!.could).toEqual([]);
    offer(early, MADE, 'unmoved', { then: 'camus' });
    over(early);
    expect(shelf(early).book).toBe('aesop');
    const sim = sat(at('tao', 1));
    const other = shelf(sim).now!.could[0]!;
    offer(sim, MADE, 'cross', { then: other });
    over(sim);
    expect(shelf(sim)).toMatchObject({ book: other, at: { tao: 2 }, wholes: [] });
  });
  it('are all read before he starts any again', () => {
    const sim = sat((s) => { at('camus', 2)(s); s.growth.shelf.wholes = BOOKS.filter((b) => b.id !== 'camus' && b.id !== 'plato').map((b) => ({ book: b.id, text: WHOLE, hours: 1, times: 1 })); });
    expect(shelf(sim).now!.could).toEqual(['plato']);
    const all = sat((s) => { at('camus', 2)(s); s.growth.shelf.wholes = BOOKS.filter((b) => b.id !== 'camus').map((b) => ({ book: b.id, text: WHOLE, hours: 1, times: 1 })); });
    expect(shelf(all).now!.could).toHaveLength(3);
  });
  it('come in order, if they are volumes of the same one', () => {
    const read = (...ids: BookId[]) => ids.map((book) => ({ book, text: WHOLE, hours: 1, times: 1 }));
    const others = BOOKS.map((b) => b.id).filter((b) => !b.startsWith('bible'));
    const next = (book: BookId, ...ids: BookId[]) => shelf(sat((s) => { at(book, 2)(s); s.growth.shelf.wholes = read(...ids); })).now!.could;
    expect(next('aesop', ...others)).toEqual(['bible1']);
    expect(next('bible1', ...others)).toEqual(['bible2']);
    expect(next('bible2', ...others, 'bible1')).toEqual(['bible3']);
    // Asked about all of it, he goes by the last one he read.
    const s = sat(at('aesop', 1)).state;
    s.growth.shelf.wholes = [...read('bible1'), { book: 'bible2', text: 'I think Job was right to ask.', hours: 2, times: 1 }];
    s.growth.shelf.past = [{ id: 1, book: 'aesop', part: 0, name: 'The fox and the grapes', made: MADE, felt: 'glad', hours: 3 }];
    expect(answer('What did you think of the Bible?', s, newChat())).toContain('Job was right to ask');
    expect(answer('What did you think of The Bible, Part One?', s, newChat())).toContain(WHOLE);
    expect(answer('What about The Bible, Part Three?', s, newChat())).toContain('haven’t got to that one');
  });
  it('turns away words that won’t do', () => {
    const sim = sat();
    expect(offer(sim, 'He should have eaten it.')).toBe(false);
    expect(offer(sim, 'I think Marnie would have saved her bun.')).toBe(false);
    expect(offer(sim, 'See https://example.com for more.')).toBe(false);
    expect(offer(sim, 7)).toBe(false);
    expect(offer(sim, MADE, 'constructor')).toBe(false);
    expect(offer(sim)).toBe(true);
    expect(offer(sim)).toBe(false);
  });
  it('are read by his own mind, from the real words', async () => {
    const sim = sat();
    let user = '';
    const ask = (r: unknown) => (async (q: { user: string }) => { user = q.user; return r; }) as unknown as ReturnType<typeof askLocal>;
    const t = shelf(sim).now!;
    const said = { what_it_means: 'Wanting gets you into trouble.', made: 'I would have kept the goose.', felt: 'glad' };
    expect(await readPage(ask(said), sim.state, t)).toMatchObject({ name: 'The fox and the grapes', made: said.made, whole: null, about: null, then: null });
    expect(user).toContain('I thought those Grapes were ripe');
    // Reading it out isn't the same as making something of it.
    expect(await readPage(ask({ ...said, made: 'It was an ordinary goose with nothing inside, and that isn’t fast enough for him.' }), sim.state, t)).toBeNull();
    expect(await readPage(ask({ ...said, made: 'Biscuit would have kept the goose.' }), sim.state, t)).toBeNull();
    // At the end there is more to say, and what he believes stands by itself.
    const end = sat(at('aesop', 2));
    const l = shelf(end).now!;
    const all = { ...said, whole: WHOLE, touches: 'others', believes: 'I think most people want one more than they’ve got.', next: l.could[2] };
    expect(await readPage(ask(all), end.state, l)).toMatchObject({ whole: WHOLE, about: 'others', then: l.could[2] });
    // He doesn't say the same of every book.
    end.state.growth.shelf.wholes = [{ book: 'tao', text: WHOLE, hours: 1, times: 1 }];
    expect(await readPage(ask(all), end.state, l)).toMatchObject({ made: said.made, whole: null });
    expect(user).toContain('what_he_said_of_other_books');
    end.state.growth.shelf.wholes = [];
    expect(await readPage(ask({ ...all, believes: 'The book says people are greedy.' }), end.state, l)).toMatchObject({ whole: WHOLE, about: null, belief: null });
  });
  it('go the same way for everyone who watches', async () => {
    const start = Date.UTC(2027, 0, 5, 12);
    const { state } = sat((s) => { s.growth.shelf.last = s.hours; });
    state.growth.shelf.last = state.hours - 30;
    const file: LifeFile = { v: 3, rules: 'r', start, n: 0, state, gifts: [], movedIn: false };
    let asked = 0;
    const go = (f: LifeFile): Promise<LifeFile> => plan(JSON.parse(JSON.stringify(f)) as LifeFile, {
      rules: 'r', now: start, help: () => null,
      mull: async (_, c) => ({ key: (c.could.find((x) => x.act === 'read') ?? c.could[c.usual]!).key, thought: '', musing: '' }),
      reading: async (_, t) => { asked++; return { name: PAGES[t.book][t.part]!.name, made: MADE, felt: 'amused', whole: null, about: null, belief: null, then: null }; },
    });
    const got = await go(file);
    const pages = got.gifts.filter((g) => g.kind === 'passage');
    expect(pages.length).toBeGreaterThan(0);
    const before = asked;
    expect((await go(got)).gifts.filter((g) => g.kind === 'passage')).toEqual(pages);
    expect(asked).toBe(before);
    const watch = (): Timeline => { const t = new Timeline(JSON.parse(JSON.stringify(got)) as LifeFile); while (t.n < pages[0]!.n + 2400) t.step(); return t; };
    const [a, b] = [watch(), watch()];
    expect(a.sim.state.growth.shelf.past.length).toBeGreaterThan(0);
    expect(JSON.stringify(a.sim.state)).toBe(JSON.stringify(b.sim.state));
  }, 60_000);
  it('are there for a life saved before there were any', () => {
    const old = sat().save();
    delete (old.growth as Partial<SimState['growth']>).shelf;
    expect(new Simulation(old).state.growth.shelf).toEqual(newShelf());
  });
});
