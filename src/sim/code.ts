import { plain } from './crafts';
import { cos, sin } from './exact';
import type { Growth, Mark } from './growth';
import type { Rng } from './rng';
import type { Doing, SimState } from './state';

/**
 * Programs Biscuit writes. His language has eight words and all it can do is draw with chalk. A program is only ever a
 * list of these lines, worked through by `run` below with a limit on how long it may take. Whoever wrote it, nothing in
 * it is ever run as code by the page or the keeper.
 */
export const WORDS = ['forward', 'hop', 'turn', 'colour', 'dot', 'repeat', 'if', 'end'] as const;
export const BYS = ['one', 'round', 'hour', 'friends', 'things', 'day'] as const;
export const WHENS = ['day', 'night', 'rain', 'dry', 'happy'] as const;
export const CHALKS = ['red', 'mustard', 'plum', 'moss', 'water', 'pink', 'cream', 'ink'] as const;
export type Chalk = (typeof CHALKS)[number];
export type Line =
  | { do: 'forward' | 'hop' | 'turn' | 'repeat'; n: number; by: (typeof BYS)[number] }
  | { do: 'colour'; colour: Chalk }
  | { do: 'if'; when: (typeof WHENS)[number] }
  | { do: 'dot' | 'end' };
export interface Draft { name: string; says: string; lines: Line[] }
export interface Program extends Draft {
  id: number; version: number; made: number; /** When he last worked on it. */ touched: number;
  /** A line he got wrong, and what it should have been. He knows that something is off, and will be back. */
  bug: { at: number; was: Line } | null;
}
/** What a program can notice about the world. */
export interface Sense { hour: number; friends: number; things: number; day: number; night: boolean; rain: boolean; happy: boolean }
export interface Stroke { x0: number; y0: number; x1: number; y1: number; chalk: Chalk; dot: boolean }

export const MAX_LINES = 16;
const MAX_PROGRAMS = 8;
const MOST_STEPS = 3000;
const MOST_STROKES = 360;
/** Half the width of the patch of plaza he draws on. */
export const SLATE = 62;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export const sense = (s: SimState): Sense => {
  const hour = Math.floor(s.hours % 24);
  return { hour, friends: Object.values(s.friends).filter((f) => f >= 0.35).length, things: s.growth.creations.length, day: Math.floor(s.hours / 24) % 30, night: hour < 6 || hour >= 20, rain: s.weather.kind === 'rain', happy: s.body.mood === 'joyful' };
};

/** Work through a program, line by line. It always ends, and the picture always fits. */
export function run(lines: readonly Line[], w: Sense): Stroke[] {
  const out: Stroke[] = [];
  const loops: { at: number; left: number; round: number }[] = [];
  let [x, y, angle, chalk] = [0, 0, 0, 'red' as Chalk];
  /** The line after the end that belongs to this one. */
  const past = (i: number): number => { for (let k = i + 1, deep = 1; k < lines.length; k++) { const d = lines[k]!.do; if (d === 'repeat' || d === 'if') deep++; else if (d === 'end' && --deep === 0) return k + 1; } return lines.length; };
  const open: ('repeat' | 'if')[] = [];
  for (let i = 0, steps = 0; steps < MOST_STEPS && out.length < MOST_STROKES; steps++) {
    // Reaching the bottom with a loop still open counts as the end of it.
    const l: Line | undefined = lines[i] ?? (open.length ? { do: 'end' } : undefined);
    if (!l) break;
    const amount = (n: number, by: (typeof BYS)[number]): number => n * (by === 'one' ? 1 : by === 'round' ? (loops.at(-1)?.round ?? 1) : w[by]);
    i++;
    if (l.do === 'forward' || l.do === 'hop') {
      const d = clamp(amount(l.n, l.by), -400, 400);
      const [nx, ny] = [x + sin((angle * Math.PI) / 180) * d, y - cos((angle * Math.PI) / 180) * d];
      if (l.do === 'forward' && d !== 0) out.push({ x0: x, y0: y, x1: nx, y1: ny, chalk, dot: false });
      [x, y] = [nx, ny];
    } else if (l.do === 'turn') angle = (angle + amount(l.n, l.by)) % 360;
    else if (l.do === 'colour') chalk = l.colour;
    else if (l.do === 'dot') out.push({ x0: x, y0: y, x1: x, y1: y, chalk, dot: true });
    else if (l.do === 'repeat') {
      const times = Math.round(clamp(amount(l.n, l.by), 0, 40));
      if (times === 0) i = past(i - 1);
      else { loops.push({ at: i, left: times, round: 1 }); open.push('repeat'); }
    } else if (l.do === 'if') {
      const yes = l.when === 'day' ? !w.night : l.when === 'dry' ? !w.rain : w[l.when];
      if (yes) open.push('if'); else i = past(i - 1);
    } else if (open.at(-1) === 'if') open.pop();
    else if (open.at(-1) === 'repeat') {
      const loop = loops.at(-1)!;
      if (--loop.left > 0) { loop.round++; i = loop.at; } else { loops.pop(); open.pop(); if (i > lines.length) i = lines.length; }
    }
  }
  if (out.length === 0) return out;
  const xs = out.flatMap((p) => [p.x0, p.x1]);
  const ys = out.flatMap((p) => [p.y0, p.y1]);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(right - left, bottom - top) / 2;
  const k = Math.min(2.5, SLATE / Math.max(size, 1));
  const [cx, cy] = [(left + right) / 2, (top + bottom) / 2];
  return out.map((p) => ({ ...p, x0: (p.x0 - cx) * k, y0: (p.y0 - cy) * k, x1: (p.x1 - cx) * k, y1: (p.y1 - cy) * k }));
}

function checkLine(raw: unknown): Line | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, all: readonly T[]): T | null => (all.includes(v as T) ? (v as T) : null);
  const word = pick(r.do, WORDS);
  if (!word) return null;
  if (word === 'dot' || word === 'end') return { do: word };
  if (word === 'colour') { const colour = pick(r.colour, CHALKS); return colour && { do: word, colour }; }
  if (word === 'if') { const when = pick(r.when, WHENS); return when && { do: word, when }; }
  if (typeof r.n !== 'number' || !Number.isFinite(r.n)) return null;
  const most = word === 'turn' ? 360 : word === 'repeat' ? 36 : 60;
  const n = Math.round(clamp(r.n, word === 'repeat' ? 1 : -most, most));
  return n === 0 ? null : { do: word, n, by: pick(r.by, BYS) ?? 'one' };
}
/** Only a program that really draws something, by day and by night, is worth his chalk. */
export function checkProgram(raw: unknown): Draft | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const name = plain(r.name, 28);
  const says = plain(r.says, 110);
  if (!name || !says || !Array.isArray(r.lines) || r.lines.length < 3 || r.lines.length > MAX_LINES) return null;
  const lines = r.lines.map(checkLine);
  if (lines.some((l) => l === null)) return null;
  const ok = lines as Line[];
  let deep = 0;
  for (const l of ok) { if (l.do === 'repeat' || l.do === 'if') deep++; if (l.do === 'end' && --deep < 0) return null; if (deep > 4) return null; }
  const worlds: Sense[] = [0, 9, 15, 21].flatMap((hour) => [true, false].map((rain) => ({ hour, friends: 2, things: 3, day: 5, night: hour < 6 || hour >= 20, rain, happy: false })));
  return worlds.every((w) => run(ok, w).length >= 3) ? { name, says, lines: ok } : null;
}

// ---- What he can think of by himself. Harder ones come to him as he gets better at it.
const f = (n: number, by: (typeof BYS)[number] = 'one'): Line => ({ do: 'forward', n, by });
const hop = (n: number): Line => ({ do: 'hop', n, by: 'one' });
const t = (n: number, by: (typeof BYS)[number] = 'one'): Line => ({ do: 'turn', n, by });
const rep = (n: number, by: (typeof BYS)[number] = 'one'): Line => ({ do: 'repeat', n, by });
const c = (colour: Chalk): Line => ({ do: 'colour', colour });
const end: Line = { do: 'end' };
type Maker = (one: (from: readonly number[]) => number, chalk: () => Chalk) => Draft;
const IDEAS: readonly Maker[] = [
  (_, k) => ({ name: 'Hello Square', says: 'It goes round and comes back to where it started. Like me.', lines: [c(k()), rep(4), f(40), t(90), end] }),
  (one, k) => { const n = one([5, 7, 9]); return { name: 'Star Maker', says: 'You tell it to turn too far, and that’s what makes it a star.', lines: [c(k()), rep(n), f(50), t(n === 7 ? 154 : 180 - 180 / n), end] }; },
  (one, k) => ({ name: 'The Long Way Round', says: 'Every step is a bit longer than the last one. I walk like that near the bakery.', lines: [c(k()), rep(one([28, 32, 36])), f(2, 'round'), t(one([59, 89, 91, 121, 144])), end] }),
  (one, k) => { const n = one([6, 8, 9, 10]); return { name: 'Flower Sum', says: 'A flower is one petal, told to do it again.', lines: [c(k()), rep(n), rep(2), rep(6), f(8), t(15), end, t(90), end, t(360 / n), end, c('mustard'), { do: 'dot' }] }; },
  (_, k) => ({ name: 'Weather Window', says: 'It looks at the sky before it draws. I didn’t know chalk could look.', lines: [{ do: 'if', when: 'rain' }, c('water'), rep(12), f(30), hop(-30), t(30), end, end, { do: 'if', when: 'dry' }, c(k()), rep(18), f(12), t(20), end, end] }),
  (_, k) => ({ name: 'Friend Counter', says: 'One loop for me, and one for each friend. It knows how many I’ve got.', lines: [c('ink'), rep(12), f(4), t(30), end, c(k()), rep(1, 'friends'), rep(12), f(10), t(30), end, t(90), end] }),
  (_, k) => ({ name: 'Chalk Clock', says: 'It really tells the time. I checked it against my tummy.', lines: [c('ink'), rep(12), hop(34), f(6), hop(-40), t(30), end, c(k()), t(30, 'hour'), f(24)] }),
];
/** Something new if he has an idea left, and otherwise a new version of something old. */
export function compose(s: SimState, r: Rng): Draft {
  const g = s.growth;
  const one = <T>(from: readonly T[]): T => from[Math.floor(r.next() * from.length)]!;
  const chalk = (): Chalk => one(CHALKS.slice(0, 6));
  const known = IDEAS.slice(0, 2 + Math.floor(g.skills.coding * 14)).map((make) => make(one, chalk));
  const fresh = known.filter((d) => !g.programs.some((p) => p.name === d.name));
  if (fresh.length && (g.programs.length < 3 || r.next() < 0.6)) return fresh[0]!;
  const again = one(g.programs.length ? g.programs : known);
  // The same loop, in other colours and with its rounds changed. He likes to see what happens.
  const lines = again.lines.map((l): Line => (l.do === 'colour' && l.colour !== 'ink' ? c(chalk()) : l));
  return checkProgram({ ...again, lines: lines.length + 1 < MAX_LINES ? [...lines, c(chalk()), { do: 'dot' }] : lines }) ?? known[0]!;
}

// ---- Writing them ------------------------------------------------------------------------------
/** It only occurs to him once he has begun to wonder how his world, or his own head, works. */
const curiousHow = (g: Growth): boolean => g.programs.length > 0 || g.self.some((b) => b.about === 'world' || b.about === 'mind');
export const buggy = (g: Growth): Program | null => g.programs.find((p) => p.bug) ?? null;
export const readyToCode = (s: SimState): boolean => curiousHow(s.growth) && s.hours - s.growth.lastCode > (buggy(s.growth) ? 9 : 60);
/** The one on the ground at the moment. */
export const onSlate = (g: Growth): Program | null => g.programs.reduce<Program | null>((a, b) => (!a || b.touched > a.touched ? b : a), null);

export function coded(s: SimState, r: Rng, d: Doing, mark: Mark): void {
  const g = s.growth;
  if (g.want?.kind === 'program') g.want = null;
  g.lastCode = s.hours;
  // He only does this now and then, so each time has to teach him more than another fish would. Mistakes teach the most.
  g.skills.coding = clamp(g.skills.coding + (d.outcome === 0 ? 0.03 : 0.045) * (1 - g.skills.coding), 0, 1);
  const wrong = buggy(g);
  if (wrong) {
    wrong.touched = s.hours;
    if (d.outcome !== 0) { mark('stumped', wrong.name, `He looked for the mistake in ${wrong.name} and couldn’t find it.`, -0.1); return; }
    wrong.lines[wrong.bug!.at] = wrong.bug!.was;
    wrong.bug = null;
    mark('debugged', wrong.name, `He found the mistake in ${wrong.name} and put it right.`, 0.5);
    return;
  }
  const draft = g.draft ?? compose(s, r);
  g.draft = null;
  const old = g.programs.find((p) => p.name === draft.name);
  const lines = draft.lines.map((l) => ({ ...l }));
  let p: Program;
  if (old) { p = old; Object.assign(p, { lines, says: draft.says, version: p.version + 1, touched: s.hours }); }
  else {
    p = { ...draft, lines, id: g.nextId++, version: 1, made: s.hours, touched: s.hours, bug: null };
    if (g.programs.length >= MAX_PROGRAMS) g.programs.splice(g.programs.indexOf(g.programs.reduce((a, b) => (b.touched < a.touched ? b : a))), 1);
    g.programs.push(p);
  }
  const turns = lines.flatMap((l, i) => (l.do === 'turn' ? [i] : []));
  if (d.outcome !== 0 && turns.length) {
    const i = turns[Math.floor(r.next() * turns.length)]!;
    const was = lines[i] as Extract<Line, { by: unknown }>;
    p.bug = { at: i, was };
    lines[i] = { ...was, n: was.n + (r.next() < 0.5 ? -1 : 1) * (6 + Math.floor(r.next() * 14)) || 5 };
    mark('bug', p.name, `He wrote a program called ${p.name}, and it did something else.`, 0.1);
  } else mark(old ? 'recoded' : 'coded', p.name, old ? `He made ${p.name} better. It’s on version ${p.version} now.` : `He wrote a program called ${p.name}, and it worked.`, 0.6);
}

const TIMES: Record<(typeof BYS)[number], string> = { one: '', round: ' × round', hour: ' × hour', friends: ' × friends', things: ' × things I’ve made', day: ' × day' };
const IF: Record<(typeof WHENS)[number], string> = { day: 'it’s light', night: 'it’s dark', rain: 'it’s raining', dry: 'it’s dry', happy: 'I’m happy' };
/** As he would write it down. */
export function listing(p: Pick<Program, 'lines'>): string[] {
  let deep = 0;
  return p.lines.map((l) => {
    if (l.do === 'end') deep = Math.max(0, deep - 1);
    const said = l.do === 'colour' ? `chalk ${l.colour}` : l.do === 'if' ? `if ${IF[l.when]}` : 'n' in l ? `${l.do} ${l.n}${TIMES[l.by]}` : l.do;
    const row = `${'  '.repeat(deep)}${said}`;
    if (l.do === 'repeat' || l.do === 'if') deep++;
    return row;
  });
}
