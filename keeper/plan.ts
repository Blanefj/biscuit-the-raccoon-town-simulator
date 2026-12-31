import { randomInt } from 'node:crypto';
import { Away } from '../src/sim/away';
import { Simulation } from '../src/sim/simulation';
import { makeOfIt } from '../src/sim/heard';
import type { Choice } from '../src/sim/will';
import type { Notebook } from '../src/sim/notebook';
import type { Wish } from '../src/sim/wishes';
import type { Murk } from '../src/sim/murk';
import type { Lean, Matter } from '../src/sim/story';
import type { Left, Talk } from '../src/sim/talks';
import type { Sitting } from '../src/sim/books';
import type { Labelled } from './labels';
import type { Museum } from '../src/sim/museum';
import type { Made } from './reading';
import type { Asking, Reply } from '../src/sim/robot';
import type { Met } from './friend';
import type { Friend } from '../src/sim/friend';
import type { Note } from '../src/sim/notes';
import type { DiaryEntry, SimState } from '../src/sim/state';
import { HOUR, TICK_MS, Timeline, type Gift, type LifeFile } from '../src/timeline';

/** Pages may already have worked out this much, so nothing before it may change. Covers the time to publish and to be noticed. */
export const LEAD = HOUR / 3;
/** The owner's words go sooner. A page that hasn't looked by then jumps a little to catch up. */
export const WORD_LEAD = HOUR / 20;
/** How far ahead to look for moments when he could use an idea. Longer than the gap between runs, since GitHub is often late. */
export const AHEAD = 3 * HOUR;
/** How far ahead to write his diary. Much longer, because GitHub sometimes forgets him for half a day, and pages cost him nothing. */
export const PAGES_AHEAD = 9 * HOUR;
/** No new questions this long after starting, so that the answers are out before anyone gets there. */
const ASKING_MS = 5 * 60_000;
/** Nor any more notes after this long, for the same reason. */
const NOTES_MS = 7 * 60_000;
/** And how long he can spend on his diary. */
const WRITING_MS = 6 * 60_000;
/** How many pages to ask for at once, and how many times. */
const PAGES = 5;
/** Goes up when pages come to be told better, and then the old tellings are done again. */
export const TELLING = 4;
const GOES = 6;
/** How far ahead his small mind makes his choices, when there is time. Much longer than the usual gap between runs. */
export const MIND_AHEAD = 7 * HOUR;
const NOTES = 3;

export interface Plan {
  rules: string;
  now: number;
  /** Asks for help with whatever he wants, if it is worth it. The answer comes back through sim.offer…. */
  help: (sim: Simulation, again: boolean) => Promise<boolean> | null;
  /** Kinds of idea that were on their way and won't reach him now, to be asked for again. Filled in here, and used up. */
  redo?: Set<Gift['kind']>;
  clock?: () => number;
  /** Writes up days from what he jotted down. */
  write?: (state: SimState, days: readonly DiaryEntry[]) => Promise<Map<number, string[]>>;
  /** Finds the words for a note he leaves. */
  pen?: (state: SimState, note: Note) => Promise<string | null>;
  /** Makes a choice for him. Throws if nobody is there to ask. */
  mull?: (state: SimState, choice: Choice) => Promise<{ key: string; thought: string; musing: string } | null>;
  /** Settles on a question for his notebook, and on a guess. */
  guess?: (state: SimState, posed: NonNullable<Notebook['posed']>) => Promise<{ key: string; yes: boolean; why: string } | null>;
  /** Finds his words for a wish. */
  wishing?: (state: SimState, wish: Wish) => Promise<string | null>;
  /** Finds his words for a dream. */
  dreaming?: (state: SimState, dream: Murk) => Promise<string | null>;
  /** Finds what he makes of the thing that matters most to him. */
  dwelling?: (state: SimState, matter: Matter) => Promise<{ words: string; lean: Lean; peace: boolean } | null>;
  /** Finds what he has to say to Fergus. */
  visiting?: (state: SimState) => Promise<string[] | null>;
  /** Finds what he and a neighbour say to each other, and how it leaves him. */
  talking?: (state: SimState, talk: Talk) => Promise<{ lines: string[]; left: Left; kept: string } | null>;
  /** Decides what to do with something he has found, and writes the label. */
  labelling?: (state: SimState, now: NonNullable<Museum['now']>) => Promise<Labelled | null>;
  /** Reads the page in front of him, and finds what he makes of it. */
  reading?: (state: SimState, page: Sitting) => Promise<Made | null>;
  /** Takes in what somebody outside has written to him. */
  meeting?: (state: SimState, now: NonNullable<Friend['now']>) => Promise<Met | null>;
  /** Decides what his robot is for, writes a part of it, or looks at how it is doing. */
  teaching?: (state: SimState, asking: Asking) => Promise<Reply | null>;
  /** The wish that has been read and settled outside, if he still has it. */
  settled?: number;
  /** How far past his choices to look for nights to write about. */
  writingAhead?: number;
  /** How long to spend on choices this time. The next go carries on from there. */
  mulling?: number;
  /** What the owner has said to him since last time, oldest first, and somebody to ask what he would make of it. One with `lines` is a real letter, for his doorstep. */
  words?: readonly { id: number; said: string; lines?: readonly string[] }[];
  hear?: (sim: Simulation, said: string) => Promise<unknown>;
}
/** The owner asked for this: Fergus dies, once, while he is out and about. Nobody in the town is told. */
const FAREWELL = 'fergus';

/** What his own mind settles. If the days turn out differently he is simply asked again when it comes up. */
const ownMind = (g: Gift): boolean => g.kind === 'choice' || g.kind === 'guess' || g.kind === 'wish' || g.kind === 'dream' || g.kind === 'news' || g.kind === 'story' || g.kind === 'talk' || g.kind === 'passage' || g.kind === 'label' || g.kind === 'friend' || g.kind === 'robot' || g.kind === 'settled';
/** Better words for something he has done already. They change nothing that comes after. */
const onlyWords = (g: Gift): boolean => g.kind === 'page' || g.kind === 'note';

/** Something the owner sent, said out loud or left on his step. */
const sent = (g: Gift): g is Extract<Gift, { kind: 'heard' | 'post' }> => g.kind === 'heard' || g.kind === 'post';
/** The last letter he has had or is about to have. */
export const lastLetter = (file: LifeFile): number => file.gifts.reduce((m, g) => (sent(g) ? Math.max(m, g.args[0]) : m), file.state.growth?.letter ?? 0);

const starting = (state: SimState, now: number, movedIn: boolean): LifeFile => ({ v: 3, rules: '', start: now, n: 0, state, gifts: [], movedIn });
export const firstDay = (now: number): LifeFile => starting(new Simulation(undefined, randomInt(2 ** 31)).save(), now, false);
/** A life from the old page, brought up to now. */
export function movedIn(kept: { state: SimState; at: number }, now: number): LifeFile {
  const sim = new Simulation(kept.state);
  const away = new Away(sim, (now - kept.at) / 1000);
  while (!away.slice());
  return starting(sim.save(), now, true);
}

/**
 * Carries him from where the last file left him up to now, then lives the next few hours ahead of time. Whenever he
 * wants an idea, time stands still until the answer comes. The answer is written down with its tick, so that every
 * page can hand it to him at that same instant.
 */
export async function plan(file: LifeFile, { rules, now, help, clock = Date.now, words = [], hear, redo = new Set(), write, pen, mull, guess, wishing, dreaming, visiting, dwelling, labelling, talking, reading, meeting, teaching, settled: over, mulling = 3 * 60_000, writingAhead = PAGES_AHEAD }: Plan): Promise<LifeFile> {
  const life = new Timeline(file);
  // Ideas were thought of for a future that new rules, or something said to him, can change. Find the ones that no longer fit.
  const due = file.gifts.filter((g) => g.n > file.n && !onlyWords(g)).sort((a, b) => a.n - b.n);
  const ahead = new Timeline(file);
  while (ahead.n < (due.at(-1)?.n ?? 0)) ahead.step();
  const gone = new Set(due.filter((g) => !ahead.taken.includes(g)));
  for (const g of gone) if (!ownMind(g)) redo.add(g.kind);
  const step = (): void => {
    life.step();
    for (; due[0] && due[0].n <= life.n; due.shift()) if (!gone.has(due[0]) && !ownMind(due[0]) && !life.taken.includes(due[0])) redo.add(due[0].kind);
  };
  const late = life.stopped(now);
  const target = life.tickAt(now);
  while (life.n < target) step();
  const { n } = life;
  const state = life.sim.save();
  const before = life.taken.length;

  // Usually new ideas wait their turn behind the ones on their way. When some were lost, there is a gap to fill now.
  const last = file.gifts.reduce((m, g) => (!onlyWords(g) && !(ownMind(g) && gone.has(g)) && (redo.size === 0 || sent(g)) ? Math.max(m, g.n) : m), 0);
  // A life nobody has seen yet can take ideas from the start.
  const settled = Math.max(last, file.n === 0 && n === 0 ? 0 : n + LEAD);
  const fresh: Gift[] = [];
  const { sim } = life;
  const wrap = <A extends unknown[]>(kind: Gift['kind'], offer: (...a: A) => boolean) => (...a: A): boolean => {
    // Exactly what will be read back from the file, and nothing that JSON would lose.
    const args = JSON.parse(JSON.stringify(a)) as A;
    const ok = offer.apply(sim, args);
    if (ok) fresh.push({ n: life.n, kind, args } as unknown as Gift);
    return ok;
  };
  // Heard as soon as every page can be sure to know, in order, and with a moment between them.
  const first = Math.max(n + WORD_LEAD, ...file.gifts.filter(sent).map((g) => g.n + HOUR / 30));
  const heard = lastLetter(file);
  const post = words.filter((w) => w.id > heard).map((w, i) => ({ ...w, at: Math.ceil(first + (i * HOUR) / 30) }));
  const end = n + (mull ? MIND_AHEAD : AHEAD);
  const deadline = clock() + (mull ? mulling : ASKING_MS);
  let posed = sim.state.growth.will.choice?.id;
  let wondered = sim.state.growth.book.posed?.id;
  let wished = sim.state.growth.wishes.open?.id;
  let dreamt = sim.state.growth.murks.past.at(-1)?.id;
  let visited = sim.state.lost?.visit?.id;
  let dwelt: number | undefined;
  let spoke = sim.state.growth.talks.now?.id;
  let opened = sim.state.growth.shelf.now?.id;
  let labelled = sim.state.growth.museum.now?.id;
  let met = sim.state.growth.friend.now?.id;
  let taught = sim.state.growth.robot.asking?.id;
  /** It was put into words on an earlier go, and he has just been given them. */
  const worded = (kind: 'wish' | 'dream' | 'news' | 'talk' | 'passage' | 'label' | 'friend' | 'robot', id: number): boolean => life.taken.some((g) => g.kind === kind && g.args[0] === id);
  /** The words he found for it before, if his day has moved about a little since. */
  const earlier = (kind: 'wish' | 'dream', id: number): string => String(file.gifts.filter((g) => g.kind === kind && g.args[0] === id).at(-1)?.args[1] ?? '');
  /** When he goes to bed on each of the days ahead. */
  const bed = new Map<number, number>();
  /** And when he puts down each note. */
  const left = new Map<number, number>();
  let day = sim.state.diary.at(-1)?.day;
  while (life.n < end) {
    step();
    if (sim.state.diary.at(-1)?.day !== day) bed.set(day = sim.state.diary.at(-1)!.day, life.n);
    const newest = sim.state.growth.notes.at(-1);
    if (newest && !left.has(newest.hours)) left.set(newest.hours, life.n);
    if (post[0] && life.n >= post[0].at) {
      const { id, said, lines } = post.shift()!;
      if (lines) { wrap('post', sim.offerPost)(id, [...lines]); continue; }
      const own = makeOfIt(said);
      const made = clock() > deadline ? null : ((await hear?.(sim, said)) ?? null);
      const offer = wrap('heard', sim.offerWord);
      if (!made || !offer(id, { ...made, said })) offer(id, own);
    }
    if (over !== undefined && life.n > n + LEAD && sim.state.growth.wishes.open?.id === over) wrap('settled', sim.offerWishOver)(over);
    if (life.n > settled && !sim.state.lost && life.n % 200 === 0) {
      const hour = sim.state.hours % 24;
      if (hour >= 8 && hour < 18 && sim.state.neighbours.some((x) => x.id === FAREWELL && !x.home)) wrap('death', sim.offerDeath)(FAREWELL);
    }
    // From here on, whatever he drops down the well goes somewhere. What comes of it is up to him, and to it.
    if (life.n > settled && !sim.state.below && life.n % 200 === 0) wrap('well', sim.offerWell)();
    // Some while after Fergus has been laid to rest, what he used to do begins to be missed.
    if (life.n > settled && !sim.state.calling && sim.state.lost?.grave && sim.state.hours - sim.state.lost.grave.hours > 24 * 20 && life.n % 200 === 0) wrap('calling', sim.offerCalling)();
    if (mull) {
      // Every choice after this one depends on it, so when time runs out there is no use looking further.
      if (clock() > deadline && !post.length) break;
      const { posed: struck } = sim.state.growth.book;
      if (struck && struck.id !== wondered && life.n > n + LEAD) {
        wondered = struck.id;
        try {
          const a = await guess?.(sim.state, struck);
          if (a) wrap('guess', sim.offerGuess)(struck.id, a.key, a.yes, a.why);
        } catch { mull = undefined; continue; }
      }
      const { open } = sim.state.growth.wishes;
      if (open && open.id !== wished && life.n > n + LEAD) {
        wished = open.id;
        try {
          const offer = wrap('wish', sim.offerWish);
          const old = earlier('wish', open.id);
          // Another day might have had another wish in it.
          const same = old.toLowerCase().includes(open.about.toLowerCase().replace(/s$/, ''));
          if (!worded('wish', open.id) && !(same && offer(open.id, old))) {
            const words = await wishing?.(sim.state, open);
            if (words) offer(open.id, words);
          }
        } catch { mull = undefined; continue; }
      }
      const dream = sim.state.growth.murks.past.at(-1);
      if (dream && dream.id !== dreamt && life.n > n + LEAD) {
        dreamt = dream.id;
        try {
          const offer = wrap('dream', sim.offerDream);
          if (!worded('dream', dream.id) && !offer(dream.id, earlier('dream', dream.id))) {
            const words = await dreaming?.(sim.state, dream);
            if (words) offer(dream.id, words);
          }
        } catch { mull = undefined; continue; }
      }
      const visit = sim.state.lost?.visit;
      if (visit && visit.id !== visited && life.n > n + LEAD) {
        visited = visit.id;
        try {
          const offer = wrap('news', sim.offerNews);
          const old = file.gifts.filter((g) => g.kind === 'news' && g.args[0] === visit.id).at(-1)?.args[1];
          if (!worded('news', visit.id) && !(old && offer(visit.id, old))) {
            const words = await visiting?.(sim.state);
            if (words) offer(visit.id, words);
          }
        } catch { mull = undefined; continue; }
      }
      const { now: talk } = sim.state.growth.talks;
      if (talk && talk.id !== spoke && life.n > n + LEAD) {
        spoke = talk.id;
        try {
          const offer = wrap('talk', sim.offerTalk);
          // Found before, for the same talk with the same neighbour, if his day has only moved about a little since.
          const old = file.gifts.filter((g) => g.kind === 'talk' && g.args[1] === talk.key).at(-1)?.args;
          if (!worded('talk', talk.id) && !(old && offer(talk.id, talk.key, old[2], old[3], old[4]))) {
            const a = await talking?.(sim.state, talk);
            if (a) offer(talk.id, talk.key, a.lines, a.left, a.kept);
          }
        } catch { mull = undefined; continue; }
      }
      const { now: page } = sim.state.growth.shelf;
      if (page && page.id !== opened && life.n > n + LEAD) {
        opened = page.id;
        try {
          const offer = wrap('passage', sim.offerPassage);
          // He has read this very part already, if his day has only moved about a little since.
          const old = file.gifts.filter((g) => g.kind === 'passage' && g.n > file.n && g.args[1] === page.book && g.args[2] === page.part).at(-1)?.args;
          if (!worded('passage', page.id) && !(old && offer(page.id, page.book, page.part, old[3], old[4], old[5], old[6], old[7], old[8], old[9]))) {
            const a = await reading?.(sim.state, page);
            if (a) offer(page.id, page.book, page.part, a.name, a.made, a.felt, a.whole, a.about, a.belief, a.then);
          }
        } catch { mull = undefined; continue; }
      }
      const { now: from } = sim.state.growth.friend;
      if (from && from.id !== met && life.n > n + LEAD) {
        met = from.id;
        try {
          const offer = wrap('friend', sim.offerFriend);
          // He has taken this very letter in already, if his day has only moved about a little since.
          const old = file.gifts.filter((g) => g.kind === 'friend' && g.n > file.n && g.args[0] === from.id).at(-1)?.args;
          if (!worded('friend', from.id) && !(old && offer(from.id, old[1], old[2], old[3], old[4]))) {
            const a = await meeting?.(sim.state, from);
            if (a) offer(from.id, a.made, a.felt, a.picture, a.ask);
          }
        } catch { mull = undefined; continue; }
      }
      const { asking } = sim.state.growth.robot;
      if (asking && asking.id !== taught && life.n > n + LEAD) {
        taught = asking.id;
        try {
          const offer = wrap('robot', sim.offerRobot);
          // He has settled this very thing already, if his day has only moved about a little since. Not how it is getting on, which will have changed.
          const old = file.gifts.filter((g) => g.kind === 'robot' && g.n > file.n && g.args[0] === asking.id).at(-1)?.args[1] as Reply | undefined;
          const same = old && old.is === asking.is && old.is !== 'review' && (old.is !== 'piece' || (old.name === asking.piece?.name && old.does === asking.piece.does));
          if (!worded('robot', asking.id) && !(same && offer(asking.id, old))) {
            const a = await teaching?.(sim.state, asking);
            if (a) offer(asking.id, a);
          }
        } catch { mull = undefined; continue; }
      }
      const { now: found } = sim.state.growth.museum;
      if (found && found.id !== labelled && life.n > n + LEAD) {
        labelled = found.id;
        try {
          const offer = wrap('label', sim.offerLabel);
          // He has labelled this very thing already, if his day has only moved about a little since.
          const old = file.gifts.filter((g) => g.kind === 'label' && g.n > file.n && g.args[1] === found.thing).at(-1)?.args;
          if (!worded('label', found.id) && !(old && offer(found.id, found.thing, old[2], old[3]))) {
            const a = await labelling?.(sim.state, found);
            if (a) offer(found.id, found.thing, a.fate, a.words);
          }
        } catch { mull = undefined; continue; }
      }
      const { open: matter, on } = sim.state.growth.story;
      if (matter && matter.id !== dwelt && life.n > n + LEAD) {
        dwelt = matter.id;
        try {
          const a = await dwelling?.(sim.state, on.find((m) => m.key === matter.key)!);
          if (a) wrap('story', sim.offerStory)(matter.id, a.words, a.lean, a.peace);
        } catch { mull = undefined; continue; }
      }
      const { choice } = sim.state.growth.will;
      // Once he has set off it is too late to ask.
      if (choice && choice.id !== posed && !choice.made && choice.could.length > 1 && life.n > n + LEAD && sim.state.doing?.stage === 'decide') {
        const id = posed = choice.id;
        try {
          const a = await mull(sim.state, choice);
          const offer = wrap('choice', sim.offerChoice);
          // Whatever comes of it, it is settled, or asking again later would undo everything since.
          if (!a || !offer(id, a.key, a.thought, a.musing)) offer(id, choice.could[choice.usual]!.key, '', '');
        } catch { mull = undefined; }
      }
    }
    if (life.n <= settled || !sim.state.growth.want || clock() > deadline) continue;
    const kept = { i: sim.offerInterest, f: sim.offerFacts, d: sim.offerDesign, t: sim.offerPastime, p: sim.offerPage, k: sim.offerKeeps, c: sim.offerProgram, a: sim.offerScheme };
    sim.offerInterest = wrap('interest', kept.i);
    sim.offerFacts = wrap('research', kept.f);
    sim.offerDesign = wrap('design', kept.d);
    sim.offerPastime = wrap('pastime', kept.t);
    sim.offerPage = wrap('reflect', kept.p);
    sim.offerKeeps = wrap('remember', kept.k);
    sim.offerProgram = wrap('program', kept.c);
    sim.offerScheme = wrap('aim', kept.a);
    const { kind } = sim.state.growth.want;
    try {
      const answer = help(sim, redo.has(kind));
      if (answer) redo.delete(kind);
      await answer;
    } finally { sim.offerInterest = kept.i; sim.offerFacts = kept.f; sim.offerDesign = kept.d; sim.offerPastime = kept.t; sim.offerPage = kept.p; sim.offerKeeps = kept.k; sim.offerProgram = kept.c; sim.offerScheme = kept.a; }
  }
  // Last of all, when nothing more can change the days ahead: the pages still without a telling. Tonight's first, then
  // the nights to come, then back through the old ones. Telling them changes nothing else, so it can't upset what is planned.
  if (pen) {
    let goes = 0;
    for (const x of [...sim.state.growth.notes].reverse()) {
      if (x.told || goes++ >= NOTES || clock() > deadline - ASKING_MS + NOTES_MS) continue;
      const words = await pen(sim.state, x);
      if (words) fresh.push({ n: Math.max(left.get(x.hours) ?? 0, Math.ceil(n + LEAD) + 1), kind: 'note', args: [x.hours, x.spot, words] });
    }
  }
  if (write) {
    // He only holds on to so many memories, so gather them on the way.
    const known = new Set(sim.state.memories);
    while (life.n < n + writingAhead) {
      step();
      if (sim.state.diary.at(-1)?.day === day) continue;
      bed.set(day = sim.state.diary.at(-1)!.day, life.n);
      for (const m of sim.state.memories) known.add(m);
    }
    const began = clock();
    const bare = sim.state.diary.filter((p) => (!p.told || (p.telling ?? 1) < TELLING) && !p.helped);
    const todo = [...bare.filter((p) => bed.has(p.day)), ...bare.filter((p) => !bed.has(p.day)).reverse()];
    for (let i = 0; i < GOES && todo.length && clock() < began + WRITING_MS; i++) {
      const days = todo.splice(0, PAGES);
      const told = await write({ ...sim.state, memories: [...known] }, days);
      if (!told.size) break;
      for (const p of days) {
        const lines = told.get(p.day);
        if (lines) fresh.push({ n: Math.max(bed.get(p.day) ?? 0, Math.ceil(n + LEAD) + 1), kind: 'page', args: [p.day, p.text.join(' '), lines, TELLING] });
      }
    }
  }
  // If he had to stop and wait, his clock starts again from now.
  return { v: 3, rules, start: late ? now - n * TICK_MS : file.start, n, state, gifts: [...life.taken.slice(before), ...fresh, ...file.gifts.filter((g) => g.n > life.n && !gone.has(g))], movedIn: file.movedIn };
}
