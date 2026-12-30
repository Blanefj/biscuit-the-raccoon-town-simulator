import { createHash } from 'node:crypto';
import { ofThatDay } from '../keeper/brain';
import { plan } from '../keeper/plan';
import { TICK_MS, type Gift, type LifeFile } from '../src/timeline';
import type { DiaryEntry, SimState } from '../src/sim/state';
import type { Choice } from '../src/sim/will';
import type { Friend } from '../src/sim/friend';
import type { Museum } from '../src/sim/museum';
import type { Murk } from '../src/sim/murk';
import type { Note } from '../src/sim/notes';
import type { Notebook } from '../src/sim/notebook';
import type { Matter } from '../src/sim/story';
import type { Talk } from '../src/sim/talks';
import type { Wish } from '../src/sim/wishes';
import type { Sitting } from '../src/sim/books';
import saves from './saves.json';

/** Everything his own mind is asked, and what it is asked about. */
export interface About {
  choice: Choice; talk: Talk; page: DiaryEntry; dream: Murk; story: Matter; news: null; passage: Sitting; label: NonNullable<Museum['now']>;
  friend: NonNullable<Friend['now']>; note: Note; guess: NonNullable<Notebook['posed']>; wish: Wish;
}
export type Kind = keyof About;
export type Moment = { [K in Kind]: { id: string; kind: K; state: SimState; about: About[K] } }[Kind];

/** How many of each. He makes far more choices than anything else, but the rest is where he says the most. */
export const WANTED: Record<Kind, number> = { choice: 12, talk: 5, page: 5, dream: 3, story: 4, news: 3, passage: 3, label: 2, friend: 2, note: 2, guess: 2, wish: 1 };

/** Real saves of his life, from the branch that holds it. They never change, so the moments don’t either, until the rules do. */
export const SAVES: readonly string[] = saves;

/** What he had already answered. Without it, he comes to the same moments with nothing to say yet. */
const ANSWERED: ReadonlySet<Gift['kind']> = new Set(['choice', 'guess', 'wish', 'dream', 'news', 'story', 'talk', 'passage', 'label', 'friend', 'page', 'note']);

/** Lives the next few hours of one save the way the keeper does, and stops the clock whenever his mind would be asked. */
export async function momentsIn(file: LifeFile, name: string): Promise<Moment[]> {
  const found: Moment[] = [];
  const seen = new Set<string>();
  const keep = <K extends Kind>(kind: K, state: SimState, about: About[K], id: string | number): null => {
    const key = `${name}/${kind}/${id}`;
    if (!seen.has(key)) { seen.add(key); found.push(structuredClone({ id: key, kind, state, about }) as Moment); }
    return null;
  };
  await plan({ ...file, gifts: file.gifts.filter((g) => !ANSWERED.has(g.kind)) }, {
    rules: file.rules, now: file.start + file.n * TICK_MS, redo: new Set(), help: () => null, writingAhead: 0,
    // Time stands still, so a slow machine finds the same moments as a quick one.
    clock: () => 0,
    mull: async (s, c) => keep('choice', s, c, c.id), talking: async (s, t) => keep('talk', s, t, t.id), dreaming: async (s, d) => keep('dream', s, d, d.id),
    dwelling: async (s, m) => keep('story', s, m, `${m.key}.${m.said.length}`), visiting: async (s) => keep('news', s, null, s.lost!.visit!.id), reading: async (s, p) => keep('passage', s, p, p.id),
    labelling: async (s, x) => keep('label', s, x, x.id), meeting: async (s, f) => keep('friend', s, f, f.id), guess: async (s, p) => keep('guess', s, p, p.id), wishing: async (s, w) => keep('wish', s, w, w.id),
    pen: async (s, n) => (n.friend ? keep('note', s, n, n.hours.toFixed(1)) : null),
    // A day he can hardly remember never gets as far as his mind. Something is handed back, or the keeper would stop at the first few.
    write: async (s, days) => new Map(days.map((p) => { if (ofThatDay(s, p.day).length > 1) keep('page', s, p, p.day); return [p.day, p.text]; })),
  });
  return found;
}

/** Whether somebody has just spoken to him, which makes it a different question. */
const spokenTo = (m: Moment): boolean => !!m.state.growth.told && m.state.hours < m.state.growth.told.until;
/** A spread: one from each save in turn, until there are enough. */
export function choose(all: readonly Moment[][], wanted: Partial<Record<Kind, number>> = WANTED): Moment[] {
  const out: Moment[] = [];
  for (const kind of Object.keys(wanted) as Kind[]) {
    const piles = all.map((x) => x.filter((m) => m.kind === kind));
    const got: Moment[] = [];
    const had = new Set<string>();
    let answers = 0;
    for (let i = 0; piles.some((p) => i < p.length) && got.length < wanted[kind]!; i++) {
      for (const p of piles) {
        // Not always the first thing after a save, which would nearly always be the same hour of his day.
        const m = p[(i * 5 + piles.indexOf(p) * 3) % Math.max(1, p.length)];
        if (!m || had.has(m.id) || got.length >= wanted[kind]!) continue;
        // For as long as he can hear a voice, every choice is an answer to it. A couple of those is plenty.
        if (kind === 'choice' && spokenTo(m) && ++answers > 2) continue;
        had.add(m.id);
        got.push(m);
      }
    }
    out.push(...got);
  }
  return out;
}
/** Two runs can only be compared if he was asked the very same things. */
export const fingerprint = (ms: readonly Moment[]): string => createHash('sha256').update(JSON.stringify(ms)).digest('hex').slice(0, 12);
