import { astray, recites } from '../keeper/local';
import { alike } from '../src/sim/will';
import type { Answer } from './ask';

/**
 * Marks that ordinary code can give. It can tell when he breaks his own rules, says something nobody told him, or
 * says the same thing again. It can’t tell whether he is any good. That is what the blind sheet is for.
 */
const NUMBER = /\b(?:\d+|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand)\b/gi;
const AMERICAN = /\b(?:color|favorite|gray|neighbor|cookies?|realiz\w+|recogniz\w+|center|fall leaves|mom|gotten)\b/i;
const POETIC = /\b(?:whisper\w*|tapestry|dances?|dancing|shimmer\w*|gentl[ey]|a sense of|heart (?:sings|soars|aches)|embrac\w+|bittersweet|echoes)\b/i;
/** “Like a” anything, except when he would like one. */
const SIMILE = /(?<!\b(?:sounds?|looks?|feels?|seems?) )(?<!\b(?:would|I|I’d|I'd|you|they|don’t|didn’t|might|to|do|you’d|they’d|really|we|we’d) )\blike (?:a|an|the)\b|\bas if\b|\bas \w+ as (?:a|an|the)\b/i;
const sentences = (t: string): string[] => t.split(/(?<=[.!?…]["”’']?)\s+/).filter(Boolean);
const WORDS = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
const bare = (t: string): string[] => t.toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Names and numbers that were nowhere in what he was told. The first word of a sentence has a capital anyway, so it doesn’t count. */
export function invented(line: string, told: string): string[] {
  // “9” and “nine” are the same thing.
  const known = new Set(bare(told).flatMap((w) => [w, WORDS[Number(w)] ?? w, String(WORDS.indexOf(w))]));
  const names = sentences(line).flatMap((x) => x.replace(/^[“"‘]/, '').split(/\s+/).slice(1)).map((w) => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').replace(/[’']s$/, '')).filter((w) => /^\p{Lu}\p{Ll}/u.test(w) && !/^I[’']/.test(w));
  return [...new Set([...names, ...(line.match(NUMBER) ?? [])])].filter((w) => !bare(w).every((x) => known.has(x)));
}
/** What he was given, without the part that says how to answer. */
const given = (told: string): string => (told.match(/<data>[\s\S]*?<\/data>/g) ?? []).join('\n');
/** The longest run of words he took straight from what he was given. */
export function lifted(line: string, told: string): number {
  const his = bare(line);
  const all = ` ${bare(given(told)).join(' ')} `;
  let most = 0;
  for (let i = 0; i < his.length; i++) while (i + most < his.length && all.includes(` ${his.slice(i, i + most + 1).join(' ')} `)) most++;
  return most;
}
const COPIED = 8;

export type Fault = 'simile' | 'poetic' | 'American' | 'long' | 'he or she' | 'invented' | 'copied';
export function faults(line: string, told: string): Fault[] {
  const out: Fault[] = [];
  if (SIMILE.test(line)) out.push('simile');
  if (POETIC.test(line)) out.push('poetic');
  if (AMERICAN.test(line)) out.push('American');
  if (sentences(line).some((x) => bare(x).length > 24)) out.push('long');
  if (astray(line.replace(/\b[Ff]rom,? Biscuit\b/, ''))) out.push('he or she');
  if (invented(line, told).length) out.push('invented');
  if (lifted(line, told) >= COPIED) out.push('copied');
  return out;
}
const texts = (x: unknown): string[] => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(texts) : []);
/** What was wrong with something he said, before anything was put right or asked again. */
export function slip(a: Answer): string | null {
  const c = a.calls[0];
  if (!c) return 'no answer';
  if (c.cut) return 'ran out of room';
  if (!c.said) return 'no answer';
  const said = Object.values(c.said).flatMap(texts).map((x) => x.replace(/\b[Ff]rom,? Biscuit\b/, ''));
  if (said.some(recites)) return 'read out a rule';
  // In a talk, somebody else can say his name.
  if (a.kind !== 'talk' && said.some(astray)) return 'he or she';
  return a.calls.length > 1 ? 'turned down' : null;
}

export interface Marks { landed: boolean; first: boolean; plain: boolean; true: boolean; own: boolean; fresh: boolean; seconds: number }
export const NAMES: Record<Exclude<keyof Marks, 'seconds'>, string> = {
  landed: 'Said something usable', first: 'Right the first time', plain: 'Kept to his way of talking', true: 'No name or number made up', own: 'In his own words', fresh: 'Not said already in this run',
};
/** Marks for each answer. `before` is what he has said to the same kind of question already. */
export function mark(a: Answer, before: readonly string[]): Marks {
  const told = a.calls.map((c) => c.told).join('\n');
  const all = a.words.flatMap((w) => faults(w, told));
  // “I know.” is something anybody says twice.
  const start = (t: string): string => { const w = bare(t); return w.length < 6 ? t : w.slice(0, 4).join(' '); };
  // Every wish has to start the same way, and so does every dream and every note.
  const set = a.kind === 'wish' || a.kind === 'dream' || a.kind === 'note';
  // Saying nothing breaks no rules, so it gets no marks for that either.
  const said = a.words.length > 0;
  return {
    landed: a.landed, first: a.landed && a.calls.length === 1,
    plain: said && !all.some((f) => f !== 'invented' && f !== 'copied'), true: said && !all.includes('invented'), own: said && !all.includes('copied'),
    fresh: said && !a.words.some((w) => before.some((b) => alike(b, w) || (!set && start(b) === start(w)))),
    seconds: a.ms / 1000,
  };
}
export function markAll(answers: readonly Answer[]): Map<string, Marks> {
  const out = new Map<string, Marks>();
  const said = new Map<string, string[]>();
  for (const a of answers) {
    // Another go at the same moments ought to sound much the same, so each go is by itself.
    const key = `${a.kind}#${a.go}`;
    const before = said.get(key) ?? [];
    out.set(`${a.id}#${a.go}`, mark(a, before));
    said.set(key, [...before, ...a.words]);
  }
  return out;
}

/** How likely it is that a coin would come down so unevenly. Under one in twenty isn’t likely to be luck. */
export function luck(better: number, worse: number): number {
  const n = better + worse;
  let p = 0;
  for (let k = 0, c = 0.5 ** n; k <= Math.min(better, worse); c = (c * (n - k)) / (k + 1), k++) p += c;
  return Math.min(1, 2 * p);
}
export const middle = (x: readonly number[]): number => { const s = [...x].sort((a, b) => a - b); const h = s.length >> 1; return !s.length ? 0 : s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2; };
