// A copy of Biscuit is given a sense: each hour of what people are doing on Wikipedia reaches him as a feeling in his
// fur. He is never told what it is, or the time. He makes words for feelings that keep coming back. The last week is
// kept from him, to test whether his words mean anything. Nothing here touches the real Biscuit.
import { readFileSync, writeFileSync } from 'node:fs';
import { Rng } from '../../src/sim/rng';
import { Simulation } from '../../src/sim/simulation';

const DIR = 'experiments/sense';
const SENSES = ['pace', 'heft', 'undoing', 'fiddling', 'fresh', 'cutting'] as const;
/** How each reads in his fur, when there is more of it than usual, or less. */
const FUR = { pace: ['a hum', 'a hush'], heft: ['a weight', 'a lightness'], undoing: ['a prickle', 'a smoothness'], fiddling: ['an itch', 'a stillness'], fresh: ['a sprouting', 'a staleness'], cutting: ['a draught', 'a stuffiness'] } as const;
const SOUNDS = { pace: ['br', 'um'], heft: ['gl', 'omb'], undoing: ['skr', 'itt'], fiddling: ['tw', 'iddle'], fresh: ['pl', 'ee'], cutting: ['sw', 'ish'] } as const;
const LOW = { pace: ['m', 'oo'], heft: ['f', 'iff'], undoing: ['l', 'ull'], fiddling: ['st', 'o'], fresh: ['d', 'ust'], cutting: ['th', 'ug'] } as const;
type Hour = { t: number } & Record<(typeof SENSES)[number], number>;
type Vec = number[];

const hours = JSON.parse(readFileSync(process.env.HOURS ?? `${DIR}/hours.json`, 'utf8')) as Hour[];
// A week if there is enough to spare one, otherwise the last quarter.
const TEST = Math.min(24 * 7, Math.floor(hours.length / 4));
const cut = hours.length - TEST;
const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const dist = (a: Vec, b: Vec): number => a.reduce((s, v, i) => s + (v - b[i]!) ** 2, 0);
const nearest = (v: Vec, c: Vec[]): number => c.reduce((best, x, i) => (dist(v, x) < dist(v, c[best]!) ? i : best), 0);
const hod = (h: Hour): number => new Date(h.t).getUTCHours();
const weekend = (h: Hour): boolean => [0, 6].includes(new Date(h.t).getUTCDay());

/** Each sense measured against what he has felt before (never against the hidden week). */
function felt(data: Vec[]): Vec[] {
  const m = data[0]!.map((_, i) => mean(data.slice(0, cut).map((v) => v[i]!)));
  const sd = data[0]!.map((_, i) => Math.sqrt(mean(data.slice(0, cut).map((v) => (v[i]! - m[i]!) ** 2))) || 1);
  return data.map((v) => v.map((x, i) => Math.max(-3, Math.min(3, (x - m[i]!) / sd[i]!))));
}
/** The same feelings with the daily and weekly round taken out, so that only the unusual is left. */
function surprises(f: Vec[]): Vec[] {
  const usual = new Map<string, Vec>();
  const key = (i: number): string => `${hod(hours[i]!)}:${weekend(hours[i]!)}`;
  for (let i = 0; i < cut; i++) if (!usual.has(key(i))) { const same = f.slice(0, cut).filter((_, j) => key(j) === key(i)); usual.set(key(i), same[0]!.map((_, k) => mean(same.map((v) => v[k]!)))); }
  return f.map((v, i) => v.map((x, k) => x - (usual.get(key(i))?.[k] ?? 0)));
}
function cluster(train: Vec[], k: number, seed: number): { centres: Vec[]; loss: number } {
  const r = new Rng(seed);
  const centres = [train[Math.floor(r.next() * train.length)]!];
  while (centres.length < k) { const d = train.map((v) => Math.min(...centres.map((c) => dist(v, c)))); let roll = r.next() * d.reduce((a, b) => a + b, 0); centres.push(train[d.findIndex((x) => (roll -= x) <= 0)]!); }
  for (let it = 0; it < 30; it++) {
    const groups = centres.map(() => [] as Vec[]);
    for (const v of train) groups[nearest(v, centres)]!.push(v);
    groups.forEach((g, i) => { if (g.length) centres[i] = g[0]!.map((_, j) => mean(g.map((v) => v[j]!))); });
  }
  return { centres, loss: mean(train.map((v) => dist(v, centres[nearest(v, centres)]!))) };
}
const best = (train: Vec[], k: number): Vec[] => Array.from({ length: 8 }, (_, i) => cluster(train, k, i + 1)).sort((a, b) => a.loss - b.loss)[0]!.centres;

const K = 5;
/** How good are words made from these hours, on the week he hasn't felt? Each test has its own chance level. */
function score(f: Vec[]): { centres: Vec[]; words: number[]; tight: number; lasts: number; when: number } {
  const centres = best(f.slice(0, cut), K);
  const words = f.map((v) => nearest(v, centres));
  const tight = mean(f.slice(cut).map((v) => dist(v, centres[nearest(v, centres)]!)));
  const lasts = mean(words.slice(cut + 1).map((w, i) => (w === words[cut + i] ? 1 : 0)));
  // Knowing only the hour of the day, how often can his commonest word for that hour be guessed?
  const guess = Array.from({ length: 24 }, (_, h) => { const c = Array(K).fill(0); for (let i = 0; i < cut; i++) if (hod(hours[i]!) === h) c[words[i]!]++; return c.indexOf(Math.max(...c)); });
  return { centres, words, tight, lasts, when: mean(words.slice(cut).map((w, i) => (w === guess[hod(hours[cut + i]!)] ? 1 : 0))) };
}
/** The same numbers with each sense shuffled on its own: no hour hangs together any more. */
function scrambled(f: Vec[], seed: number): Vec[] {
  const r = new Rng(seed);
  const cols = f[0]!.map((_, k) => { const c = f.map((v) => v[k]!); for (const [a, b] of [[0, cut], [cut, f.length]] as const) for (let i = b - 1; i > a; i--) { const j = a + Math.floor(r.next() * (i - a + 1)); [c[i], c[j]] = [c[j]!, c[i]!]; } return c; });
  return f.map((_, i) => cols.map((c) => c[i]!));
}

const name = (c: Vec): { word: string; fur: string } => {
  const strong = SENSES.map((s, i) => ({ s, v: c[i]! })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
  const [a, b] = strong as [typeof strong[0], typeof strong[0]];
  const part = (x: typeof a) => (x.v > 0 ? SOUNDS : LOW)[x.s];
  if (Math.abs(a.v) < 0.35) return { word: 'hmm', fur: 'nothing in particular' };
  const word = part(a)[0] + (Math.abs(b.v) > 0.35 ? part(b)[1] : part(a)[1]);
  return { word, fur: [a, b].filter((x) => Math.abs(x.v) > 0.35).map((x) => FUR[x.s][x.v > 0 ? 0 : 1]).join(' and ') };
};

/** What the copy of him was doing each time, and so what he supposes is causing it. */
function live(words: number[]): string[] {
  const file = JSON.parse(readFileSync(`${DIR}/life.json`, 'utf8'));
  const sim = new Simulation(file.state);
  const doing: Record<string, number>[] = Array.from({ length: K }, () => ({}));
  const all: Record<string, number> = {};
  for (const w of words) {
    for (let i = 0; i < 1200; i++) sim.step();
    const id = sim.state.doing?.id ?? 'nothing';
    doing[w]![id] = (doing[w]![id] ?? 0) + 1;
    all[id] = (all[id] ?? 0) + 1;
  }
  return doing.map((d) => {
    const n = Object.values(d).reduce((a, b) => a + b, 0);
    const odd = Object.entries(d).filter(([, c]) => c >= 4).map(([id, c]) => ({ id, lift: c / n / (all[id]! / words.length) })).sort((a, b) => b.lift - a.lift)[0];
    return odd && odd.lift > 1.3 ? `${odd.id} (${odd.lift.toFixed(1)}x usual)` : 'nothing he can put a paw on';
  });
}

const raw = hours.map((h) => SENSES.map((s) => h[s]));
const f = felt(raw);
const report: Record<string, unknown> = { hours: hours.length, from: new Date(hours[0]!.t).toISOString(), to: new Date(hours.at(-1)!.t).toISOString(), heldOut: TEST };
for (const [which, data] of [['everything', f], ['surprises', surprises(f)]] as const) {
  const real = score(data);
  const fake = Array.from({ length: 40 }, (_, i) => score(scrambled(data, i + 100)));
  const beats = (key: 'tight' | 'lasts' | 'when', lower = false): { real: number; chance: number; beatenBy: number } => ({ real: +real[key].toFixed(3), chance: +mean(fake.map((x) => x[key])).toFixed(3), beatenBy: fake.filter((x) => (lower ? x[key] <= real[key] : x[key] >= real[key])).length });
  const guesses = live(real.words);
  report[which] = {
    heldOut: { tight: beats('tight', true), lasts: beats('lasts'), when: beats('when') },
    words: real.centres.map((c, w) => {
      const idx = real.words.flatMap((x, i) => (x === w ? [i] : []));
      const byHour = Array.from({ length: 24 }, (_, h) => idx.filter((i) => hod(hours[i]!) === h).length);
      const top = byHour.map((n, h) => ({ n, h })).sort((a, b) => b.n - a.n).slice(0, 6).map((x) => x.h).sort((a, b) => a - b);
      return { ...name(c), felt: idx.length, inHeldOutWeek: idx.filter((i) => i >= cut).length, guess: guesses[w], numbers: Object.fromEntries(SENSES.map((s, i) => [s, +mean(idx.map((j) => raw[j]![i]!)).toFixed(3)])), busiestHoursUTC: top.join(','), shareInThoseHours: +(top.reduce((a, h) => a + byHour[h]!, 0) / (idx.length || 1)).toFixed(2), weekendShare: +(idx.filter((i) => weekend(hours[i]!)).length / (idx.length || 1)).toFixed(2) };
    }),
  };
}
writeFileSync(process.env.OUT ?? `${DIR}/report.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
