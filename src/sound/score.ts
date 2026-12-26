import { Rng } from '../sim/rng';
import type { Mood } from '../sim/poses';
import type { WeatherKind } from '../sim/weather';

/**
 * The tune. Written bar by bar from the time alone, so that everyone who is listening hears the same music, and it
 * never repeats like a recording would. Everything stays in one scale, so the hour, the weather and his mood can
 * change the colour of it without a wrong note.
 */
export const BEAT = 0.8;
export const BAR = BEAT * 4;
/** `at` and `for` are in seconds from the start of the bar. */
export interface Note { voice: 'pad' | 'bass' | 'pluck' | 'bell'; at: number; for: number; midi: number; loud: number }
export interface Air { hour: number; weather: WeatherKind; mood: Mood }

/** F major. */
const SCALE = [0, 2, 4, 5, 7, 9, 11] as const;
export const midi = (degree: number): number => 53 + 12 * Math.floor(degree / 7) + SCALE[((degree % 7) + 7) % 7]!;

type Part = 'dawn' | 'day' | 'dusk' | 'night' | 'wet';
const CHORDS: Record<Part, readonly (readonly number[])[]> = {
  dawn: [[0, 0, 3, 3, 5, 5, 3, 4], [3, 3, 0, 0, 1, 1, 3, 4]],
  day: [[0, 3, 5, 4, 0, 3, 1, 4], [0, 4, 5, 3, 0, 3, 4, 4], [3, 0, 1, 5, 3, 0, 3, 4]],
  dusk: [[3, 0, 1, 5, 3, 0, 4, 4], [5, 3, 0, 4, 3, 3, 0, 0]],
  night: [[0, 0, 3, 3, 5, 5, 3, 3], [5, 5, 3, 3, 0, 0, 4, 4]],
  wet: [[5, 3, 0, 4, 5, 3, 1, 1], [1, 5, 3, 0, 1, 5, 3, 3]],
};
/** Beats on which the tune moves, one line to a bar. */
const RHYTHMS = [[0, 1.5, 2.5], [0, 1, 2], [0, 2], [0.5, 1, 2.5], [0, 1.5, 2, 3.5], [1, 2, 3], [0, 0.5, 2]] as const;
/** Four pairs of bars: say it, answer it, say it again a little differently, and come home. */
const FORM = [0, 1, 0, 2, 0, 1, 3, 4] as const;

export function partOf({ hour, weather, mood }: Air): Part {
  if (weather === 'rain' || mood === 'lonely' || mood === 'grumpy' || mood === 'afraid') return 'wet';
  return hour < 5 || hour >= 21 ? 'night' : hour < 8 ? 'dawn' : hour < 17.5 ? 'day' : 'dusk';
}
const seeded = (...of: number[]): Rng => new Rng(of.reduce((h, n) => Math.imul(h ^ (n | 0), 0x9e3779b1) ^ (h >>> 15), 0x4d6f7373));
const TUNE: Record<Part, number> = { dawn: 0.6, day: 0.75, dusk: 0.7, night: 0.5, wet: 0.55 };

/** Everything that is played in one bar. `bar` counts from the beginning of time. */
export function compose(bar: number, air: Air): Note[] {
  const phrase = Math.floor(bar / 8);
  const i = bar - phrase * 8;
  const part = partOf(air);
  const r = seeded(phrase, 1);
  const options = CHORDS[part];
  const chords = options[Math.floor(r.next() * options.length)]!;
  const root = chords[i]!;
  const out: Note[] = [];
  const own = seeded(bar, 2);
  // Nobody plays exactly on the beat.
  const add = (voice: Note['voice'], beat: number, beats: number, degree: number, loud: number): void => {
    out.push({ voice, at: beat * BEAT + own.next() * 0.018, for: beats * BEAT, midi: midi(degree), loud: loud * (0.88 + own.next() * 0.24) });
  };

  // A held chord underneath. When it stays the same for two bars it is only played once.
  const held = i > 0 && chords[i - 1] === root && i % 2 === 1;
  if (!held) {
    const long = chords[i + 1] === root && i % 2 === 0 ? 8 : 4;
    for (const step of part === 'day' ? [0, 2, 4] : [0, 2, 4, 6]) add('pad', 0, long + 0.4, fold(root + step, 0), step === 6 ? 0.55 : 0.8);
    add('bass', 0, long * 0.8, root > 3 ? root - 14 : root - 7, 0.8);
  }

  // Soft picking, in some verses and not others.
  const picking = r.next();
  if ((part === 'day' || part === 'dusk') && picking < (air.mood === 'joyful' ? 0.9 : 0.6)) {
    const shape = [0, 2, 4, 2] as const;
    shape.forEach((step, k) => { if (k > 0 || !held) add('pluck', k, 1, fold(root + step, 0), 0.3); });
  }

  // The tune: one small idea to a verse, bent to fit whatever chord it lands on. Some verses leave it out and breathe.
  const energy = air.mood === 'joyful' ? 0.2 : air.mood === 'sleepy' ? -0.25 : 0;
  const singing = r.next() < TUNE[part] + energy;
  const which = FORM[i]!;
  if (singing && !(which === 3 && part === 'night')) {
    const idea = seeded(phrase, 10 + which);
    let beats: readonly number[] = which === 4 ? [0] : RHYTHMS[Math.floor(idea.next() * RHYTHMS.length)]!;
    if (part === 'night' || air.mood === 'sleepy') beats = beats.filter((b) => Number.isInteger(b)).slice(0, 2);
    let at = 9 + Math.floor(seeded(phrase, 5).next() * 4);
    beats.forEach((beat, k) => {
      const step = idea.next();
      at += k === 0 ? Math.round(step * 2) - 1 : step < 0.4 ? 1 : step < 0.75 ? -1 : step < 0.88 ? 2 : -2;
      const strong = beat % 2 === 0 || k === beats.length - 1;
      const note = clear(Math.max(7, Math.min(15, at)), root, strong);
      const next = beats[k + 1] ?? 4;
      add(part === 'night' || part === 'dawn' ? 'bell' : 'pluck', beat, which === 4 ? 4 : next - beat, note, strong ? 0.8 : 0.62);
    });
  }
  // A far-off high note now and then.
  if (own.next() < 0.12) add('bell', 2 + Math.floor(own.next() * 2), 3, fold(root + 4, 14), 0.3);
  return out.sort((a, b) => a.at - b.at);
}

const fold = (degree: number, from: number): number => from + (((degree - from) % 7) + 7) % 7;
const inChord = (degree: number, root: number): boolean => [0, 2, 4].includes((((degree - root) % 7) + 7) % 7);
/** The nearest note that sits well here: a note of the chord on a strong beat, and otherwise nothing that rubs. */
function clear(degree: number, root: number, strong: boolean): number {
  const well = (d: number): boolean => inChord(d, root) || (!strong && ![3, 6].includes(((d % 7) + 7) % 7));
  for (const by of [0, 1, -1, 2, -2]) if (well(degree + by)) return degree + by;
  return degree;
}
