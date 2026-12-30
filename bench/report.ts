import { createHash } from 'node:crypto';
import type { Answer } from './ask';
import { faults, invented, luck, markAll, middle, NAMES, slip, type Marks } from './marks';
import type { Kind } from './moments';

export interface Run { name: string; moments: string; asks: string; model: string; answers: Answer[] }
const per = (n: number, of: number): string => (of ? `${Math.round((n / of) * 100)}%` : '–');
const row = (...x: (string | number)[]): string => `| ${x.join(' | ')} |`;
const count = (x: readonly string[]): string => [...x.reduce((m, y) => m.set(y, (m.get(y) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'none';
const cell = (t: string): string => t.replaceAll('|', '/').replace(/\s+/g, ' ');
const tests = Object.keys(NAMES) as (keyof typeof NAMES)[];

/** How one run went, and what he said. */
export function report(r: Run): string {
  const marks = markAll(r.answers);
  const of = (a: Answer): Marks => marks.get(`${a.id}#${a.go}`)!;
  const kinds = [...new Set(r.answers.map((a) => a.kind))];
  const picks = r.answers.flatMap((a) => (a.pick ? [a.pick] : []));
  const calls = r.answers.flatMap((a) => a.calls);
  const share = (xs: readonly Answer[], t: keyof typeof NAMES): string => per(xs.filter((a) => of(a)[t]).length, xs.length);
  const wrong = r.answers.flatMap((a) => a.words.flatMap((w) => faults(w, a.calls.map((c) => c.told).join('\n'))));
  return [
    `# ${r.name}`, '', `${r.answers.length} answers from ${r.model}. Moments ${r.moments}, questions ${r.asks}.`, '',
    row('', 'All', ...kinds), row('---', ...['', ...kinds].map(() => '---')), row('Answers', r.answers.length, ...kinds.map((k) => r.answers.filter((a) => a.kind === k).length)),
    ...tests.map((t) => row(NAMES[t], share(r.answers, t), ...kinds.map((k) => share(r.answers.filter((a) => a.kind === k), t)))),
    row('Seconds, in the middle', middle(r.answers.map((a) => of(a).seconds)).toFixed(0), ...kinds.map((k) => middle(r.answers.filter((a) => a.kind === k).map((a) => of(a).seconds)).toFixed(0))), '',
    `- **First answers that went wrong:** ${count(r.answers.flatMap((a) => slip(a) ?? []))}`,
    `- **Faults in what he ended up saying:** ${count(wrong)}`,
    ...(picks.length ? [`- **His choices:** took the strongest pull ${per(picks.filter((p) => p.strongest).length, picks.length)} of the time, and did the usual thing ${per(picks.filter((p) => p.usual).length, picks.length)}. He took the first on the list ${per(picks.filter((p) => p.place === 0).length, picks.length)} of the time, when pure chance would be ${per(picks.reduce((n, p) => n + 1 / p.of, 0), picks.length)}.`] : []),
    `- **Speed:** ${middle(calls.map((c) => c.perSecond)).toFixed(1)} tokens a second, ${calls.length} questions, ${Math.round(r.answers.reduce((n, a) => n + a.ms, 0) / 60_000)} minutes in all.`, '',
    '## What he said', '',
    ...r.answers.flatMap((a) => {
      const told = a.calls.map((c) => c.told).join('\n');
      return [`**${a.id}**${a.go ? ` (go ${a.go + 1})` : ''}, ${Math.round(a.ms / 1000)}s${slip(a) ? `, first answer: ${slip(a)}` : ''}`, ...(a.words.length ? a.words.map((w) => { const f = faults(w, told); return `- ${w}${f.length ? ` *(${f.join(', ')}${f.includes('invented') ? `: ${invented(w, told).join(', ')}` : ''})*` : ''}`; }) : ['- *nothing usable*']), ''];
    }),
  ].join('\n');
}

const both = (a: Run, b: Run): [Answer, Answer][] => {
  if (a.moments !== b.moments) throw new Error('These two weren’t asked about the same moments, so they can’t be compared. Run them both again.');
  const at = new Map(b.answers.map((x) => [`${x.id}#${x.go}`, x]));
  return a.answers.flatMap((x) => { const y = at.get(`${x.id}#${x.go}`); return y ? [[x, y] as [Answer, Answer]] : []; });
};
/** Whether the second run is better than the first, moment by moment, and whether that could just be luck. */
export function compare(a: Run, b: Run): string {
  const pairs = both(a, b);
  const [ma, mb] = [markAll(pairs.map((p) => p[0])), markAll(pairs.map((p) => p[1]))];
  const of = (m: Map<string, Marks>, x: Answer): Marks => m.get(`${x.id}#${x.go}`)!;
  const verdict = (up: number, down: number): string => (up === down ? 'no difference' : luck(up, down) < 0.05 ? (up > down ? '**better**' : '**worse**') : `${up > down ? 'a bit better' : 'a bit worse'}, but it could be luck`);
  const quick = pairs.filter(([x, y]) => y.ms < x.ms * 0.9).length;
  const slow = pairs.filter(([x, y]) => y.ms > x.ms * 1.1).length;
  return [
    `# ${a.name} and ${b.name}`, '', `${pairs.length} moments that both of them answered.${a.asks === b.asks ? '' : ' They were asked in different ways.'}${a.model === b.model ? '' : ` ${a.name} is ${a.model}, and ${b.name} is ${b.model}.`}`, '',
    row('', a.name, b.name, 'Better on', 'Worse on', 'So'), row('---', '---', '---', '---', '---', '---'),
    ...tests.map((t) => {
      const up = pairs.filter(([x, y]) => !of(ma, x)[t] && of(mb, y)[t]).length;
      const down = pairs.filter(([x, y]) => of(ma, x)[t] && !of(mb, y)[t]).length;
      return row(NAMES[t], per(pairs.filter(([x]) => of(ma, x)[t]).length, pairs.length), per(pairs.filter(([, y]) => of(mb, y)[t]).length, pairs.length), up, down, verdict(up, down));
    }),
    row('Seconds, in the middle', middle(pairs.map(([x]) => x.ms / 1000)).toFixed(0), middle(pairs.map(([, y]) => y.ms / 1000)).toFixed(0), quick, slow, 'see below'), '',
    'The same mind can be a fifth quicker or slower from one run to the next, because the computer is. Only a bigger difference than that says anything.', '',
    'These marks only catch broken rules, made-up names and repeats. Which of them sounds more like him is for the blind sheet to say.', '',
  ].join('\n');
}

const KINDS: Record<Kind, string> = { choice: 'Setting off to do something', talk: 'A talk with a neighbour', page: 'A diary page', dream: 'A dream', story: 'Something that matters to him', news: 'Talking to Fergus', passage: 'What he made of a book', label: 'A museum label', friend: 'What he made of your letter or words', note: 'A note to you', guess: 'A guess', wish: 'A wish' };
/** The words alone, side by side, with nothing to say whose they are. The key is kept apart. */
export function blind(a: Run, b: Run): { sheet: string; key: string } {
  const pairs = both(a, b).filter(([x, y]) => x.words.length && y.words.length && x.words.join() !== y.words.join());
  const flip = (x: Answer): boolean => createHash('sha256').update(`${a.name} ${b.name} ${x.id}#${x.go}`).digest()[0]! % 2 === 1;
  return {
    sheet: ['# Which sounds more like Biscuit?', '', 'Pick left, right or neither for each one. The other file says which was which.', '', ...pairs.flatMap(([x, y], i) => {
      const [l, r] = flip(x) ? [y, x] : [x, y];
      return [`## ${i + 1}. ${KINDS[x.kind]}`, '', row('Left', 'Right'), row('---', '---'), row(l.words.map(cell).join('<br>'), r.words.map(cell).join('<br>')), ''];
    })].join('\n'),
    key: ['# Which was which', '', row('', 'Left', 'Right', 'Moment'), row('---', '---', '---', '---'), ...pairs.map(([x], i) => row(i + 1, flip(x) ? b.name : a.name, flip(x) ? a.name : b.name, x.id)), ''].join('\n'),
  };
}
