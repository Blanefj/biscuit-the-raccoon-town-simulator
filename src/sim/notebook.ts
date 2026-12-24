/**
 * His notebook. Something surprises him, he settles on a question and a guess, and then he goes and looks, with the
 * thing he suspects and without it. This file knows what can be asked and how to count. It doesn't know the answers:
 * those are only ever what he was there to see, and he may come away with the wrong one.
 */
import { GROUND, itemName, placeName, type AimStep, type Ground, type Kind } from './aims';
import { plain } from './crafts';
import { hypot } from './exact';
import type { Mark } from './growth';
import { Rng } from './rng';
import { SPOTS } from './spots';
import type { SimState } from './state';
import { villager, type VillagerId } from './villagers';
import type { WeatherKind } from './weather';
import { signsNow, type SignKind } from './well';

/** What he watches for, and the one thing he suspects of having to do with it. */
export type Matter =
  | { of: 'well'; sign: Exclude<SignKind, 'risen'>; given: 'rain' | 'fed' | 'noise' }
  | { of: 'taken'; given: 'food' | 'place'; spot: Ground; what: Kind }
  | { of: 'rain'; given: 'cloud' | 'sun' }
  | { of: 'where'; given: 'morning'; who: VillagerId; spot: Ground };
export interface Trial { hours: number; given: boolean; saw: boolean; /** What he had left out, so that nothing is counted twice. */ id?: number }
export interface Question { id: number; matter: Matter; yes: boolean; /** Why he thinks so, in his own words, if he had any. */ why: string; since: number; trials: Trial[] }
export interface Found { matter: Matter; guess: boolean; /** Null if he couldn't tell. */ yes: boolean | null; hours: number; times: number }
export interface Notebook {
  next: number;
  /** What struck him, and the things he could ask about it, until he has settled on one. */
  posed: { id: number; at: number; struck: string; could: Matter[] } | null;
  asking: Question | null;
  found: Found[];
  last: number;
  /** When it last rained, when food last went down the well, and when he last made a noise there. */
  wet: number; fed: number; loud: number;
  /** A change in the weather he saw, and whether rain comes of it. */
  sky: { given: boolean; by: number } | null;
  /** A look he is in the middle of. Whatever he sees before he leaves is part of it. */
  look: { from: number; given: boolean; saw: boolean } | null;
  /** It has its own dice, so that having one doesn't change anything else that chance brings him. */
  rng: number | null;
}
export const newNotebook = (hours: number): Notebook => ({ next: 1, posed: null, asking: null, found: [], last: hours, wet: -99, fed: -99, loud: -99, sky: null, look: null, rng: null });

const FOOD: readonly Kind[] = ['bun', 'cheese', 'berries', 'carrot'];
const THINGS: readonly Kind[] = ['acorn', 'feather', 'button'];
/** How many looks of each kind before he makes up his mind, and how long before he gives up. */
export const EACH = 4;
const LONGEST = 24 * 30;
const TIRED = 24 * 12;
const AFTER = { rain: 10, fed: 14, noise: 1.5 } as const;
/** Rain that comes later than this came for some other reason. */
const SOON = 4;
export const keyOf = (m: Matter): string => (m.of === 'well' ? `well:${m.sign}:${m.given}` : m.of === 'taken' ? m.given === 'food' ? 'taken:food' : `taken:place:${m.spot}` : m.of === 'rain' ? `rain:${m.given}` : `where:${m.who}:${m.spot}`);
type Dice = { next(): number };
function dice(s: SimState): Dice {
  const n = s.growth.book;
  // The town's own number is only brought up to date when he is saved, so it can't be used to start from: not everyone saves.
  return { next: () => { const r = new Rng(n.rng ?? Math.imul(Math.floor(s.hours * 1200), 0x5bd1e995) ^ Math.floor(s.body.travelled)); const v = r.next(); n.rng = r.state; return v; } };
}
const one = <T,>(r: Dice, from: readonly T[]): T => from[Math.floor(r.next() * from.length)]!;
const dark = (h: number): boolean => h % 24 > 20 || h % 24 < 6;

// ---- Saying it -------------------------------------------------------------------------------------------
const SIGN = { light: ['is there a light down the well', 'there’s a light down the well'], marks: ['are there wet marks by the well', 'there are wet marks by the well'], sound: ['is something moving in the well', 'something moves in the well'] } as const;
const GIVEN = { rain: 'after rain', fed: 'after food goes down it', noise: 'after a noise' } as const;
const SKY = { sun: 'sunshine', cloud: 'cloud' } as const;
/** The question, without a capital or a question mark. */
export function questionText(m: Matter): string {
  if (m.of === 'well') return `${SIGN[m.sign][0]} more often ${m.sign === 'marks' && m.given === 'fed' ? 'after food goes down the well' : GIVEN[m.given]}`;
  if (m.of === 'taken') return m.given === 'food' ? 'does food he leaves out go missing more often than other things' : `do things left ${placeName(m.spot)} go missing more often than things left elsewhere`;
  if (m.of === 'rain') return `does rain come more often after ${SKY[m.given]}`;
  return `is ${villager(m.who).name} ${placeName(m.spot)} more often in the morning`;
}
/** What he now believes, right or wrong. */
export function foundText(f: Pick<Found, 'matter' | 'yes'>): string {
  const m = f.matter;
  if (f.yes === null) return `He couldn’t tell: ${questionText(m)}?`;
  const y = f.yes;
  if (m.of === 'well') return y ? `${cap(SIGN[m.sign][1])} more often ${m.sign === 'marks' && m.given === 'fed' ? 'after food goes down the well' : GIVEN[m.given]}.` : `${cap(SIGN[m.sign][1])} no more often ${m.sign === 'marks' && m.given === 'fed' ? 'after food goes down the well' : GIVEN[m.given]}.`;
  if (m.of === 'taken') return m.given === 'food' ? `Food he leaves out goes missing ${y ? 'more' : 'no more'} often than other things.` : `Things left ${placeName(m.spot)} go missing ${y ? 'more' : 'no more'} often than things left elsewhere.`;
  if (m.of === 'rain') return `Rain comes ${y ? 'more' : 'no more'} often after ${SKY[m.given]}.`;
  return `${villager(m.who).name} is ${placeName(m.spot)} ${y ? 'more' : 'no more'} often in the morning.`;
}
export const times = (k: number): string => (k === 0 ? 'no times at all' : k === 1 ? 'only once' : k === 2 ? 'twice' : `${k} times`);
const cap = (t: string): string => t[0]!.toUpperCase() + t.slice(1);
const mine = (t: string): string => t.replace(/\bhis\b/g, 'my').replace(/\bhe leaves\b/g, 'I leave').replace(/^He couldn’t/, 'I couldn’t');

// ---- Counting --------------------------------------------------------------------------------------------
/** Seeing it with what he suspects, or not seeing it without, speaks for a link. The other two speak against. */
export function tallyOf(q: Pick<Question, 'trials' | 'yes'>): { pro: number; con: number } {
  const link = q.trials.filter((t) => t.given === t.saw).length;
  return q.yes ? { pro: link, con: q.trials.length - link } : { pro: q.trials.length - link, con: link };
}
/** How far apart the two kinds of look came out. Null while there is too little to go on, or if it never happened at all. */
export function verdict(trials: readonly Trial[]): boolean | null {
  const a = trials.filter((t) => t.given);
  const b = trials.filter((t) => !t.given);
  if (a.length < EACH || b.length < EACH || !trials.some((t) => t.saw)) return null;
  const by = a.filter((t) => t.saw).length / a.length - b.filter((t) => t.saw).length / b.length;
  // A few looks have to be plain. After more of them, less will do.
  if (trials.length < EACH * 3) return by >= 0.4 ? true : by <= 0.1 ? false : null;
  return by >= 0.22;
}
export const rightSoFar = (n: Notebook): { right: number; of: number } => { const told = n.found.filter((f) => f.yes !== null); return { right: told.filter((f) => f.yes === f.guess).length, of: told.length }; };
/** One line, for the page and for his mind. */
export function wonderingText(q: Question): string {
  const { pro, con } = tallyOf(q);
  return `Wondering: ${questionText(q.matter)}? He thinks ${q.yes ? 'yes' : 'no'}. ${q.trials.length ? `Seen: ${pro} for, ${con} against.` : 'He hasn’t tested it yet.'}`;
}

// ---- Being surprised, and settling on a question -----------------------------------------------------------
export type Surprise = { of: 'well'; sign: SignKind } | { of: 'taken'; spot: Ground; what: Kind } | { of: 'rain'; was: WeatherKind } | { of: 'where'; who: VillagerId; x: number; y: number };
/** How likely each is to stay with him. The common ones hardly ever do. */
const STRIKES: Record<Surprise['of'], number> = { well: 0.9, taken: 0.7, rain: 0.2, where: 0.12 };
export function strike(s: SimState, x: Surprise): void {
  const n = s.growth.book;
  if (s.me || !n || n.posed || n.asking || s.hours - n.last < 8) return;
  // He tires of one subject and turns to another.
  const lately = n.found.slice(-3).filter((f) => f.matter.of === x.of).length;
  if (dice(s).next() > STRIKES[x.of] * [1, 0.5, 0.25, 0.1][lately]!) return;
  const could = about(x).filter((m) => !n.found.some((f) => keyOf(f.matter) === keyOf(m) && (f.yes !== null || s.hours - f.hours < 24 * 20)));
  if (could.length) n.posed = { id: n.next++, at: s.hours, struck: said(x), could };
}
function about(x: Surprise): Matter[] {
  if (x.of === 'well') { const { sign } = x; return sign === 'risen' ? [] : (['rain', 'fed', 'noise'] as const).map((given) => ({ of: 'well', sign, given })); }
  if (x.of === 'taken') return (['food', 'place'] as const).map((given) => ({ of: 'taken', given, spot: x.spot, what: x.what }));
  // What came just before it is the first thing anybody would suspect.
  if (x.of === 'rain') return (['cloud', 'sun'] as const).map((given) => ({ of: 'rain', given }));
  const spot = GROUND.map((g) => ({ g, d: hypot(SPOTS[g].x - x.x, SPOTS[g].y - x.y) })).filter((p) => p.d < 170).sort((a, b) => a.d - b.d)[0]?.g;
  return spot ? [{ of: 'where', given: 'morning', who: x.who, spot }] : [];
}
function said(x: Surprise): string {
  if (x.of === 'well') return { light: 'He saw a light down the well.', marks: 'He saw wet marks on the stones by the well.', sound: 'He heard something moving in the well.', risen: 'Something came back up the well.' }[x.sign];
  if (x.of === 'taken') return `The ${x.what} he left ${placeName(x.spot)} went missing.`;
  if (x.of === 'rain') return 'It started raining, and he hadn’t expected it.';
  return `He came across ${villager(x.who).name}.`;
}
/** He settles on one of them. The only way in, whoever did the choosing. */
export function settle(s: SimState, id: unknown, key: unknown, yes: unknown, why: unknown, mark: Mark): boolean {
  const n = s.growth.book;
  const matter = n?.posed?.id === id ? n!.posed!.could.find((m) => keyOf(m) === key) : undefined;
  if (!matter || typeof yes !== 'boolean') return false;
  n.asking = { id: n.posed!.id, matter, yes, why: plain(why, 110) ?? '', since: s.hours, trials: [] };
  n.posed = null;
  n.look = null;
  n.sky = null;
  const q = questionText(matter);
  mark('aimed', `I’m wondering something. ${cap(mine(q))}? I think ${yes ? 'yes' : 'no'}.${n.asking.why ? ` ${n.asking.why}` : ''}`, `He started wondering: ${q}? He thinks ${yes ? 'yes' : 'no'}.`, 0.12);
  return true;
}

// ---- Finding out -------------------------------------------------------------------------------------------
const step = (act: AimStep['do'], think: string, o: Partial<AimStep> = {}): AimStep => ({ do: act, what: null, who: null, where: null, pose: null, wait: 0, think, ...o });
const till = (s: SimState, hour: number): number => (((hour - (s.hours % 24)) % 24) + 24) % 24;
/** What he could go and do about it now, going for whichever kind of look he has had less of. Null if there is only waiting. */
export function nextTest(s: SimState): { key: string; name: string; why: string; steps: AimStep[] } | null {
  const n = s.growth.book;
  const q = n?.asking;
  if (!q) return null;
  const r = dice(s);
  const count = (g: boolean): number => q.trials.filter((t) => t.given === g).length;
  const want = count(true) === count(false) ? r.next() < 0.5 : count(true) < count(false);
  for (const given of [want, !want]) {
    if (count(given) >= EACH + 2) continue;
    const t = testFor(s, r, q.matter, given);
    if (t) return { key: `book:${q.id}`, why: mine(`${cap(questionText(q.matter))}?`), ...t };
  }
  return null;
}
function testFor(s: SimState, r: Dice, m: Matter, given: boolean): { name: string; steps: AimStep[] } | null {
  const n = s.growth.book;
  const get = (k: Kind, think: string): AimStep[] => (s.growth.doings.bag.includes(k) ? [] : [step('get', think, { what: k })]);
  if (m.of === 'well') {
    if (!s.below) return null;
    // Two of the three are only ever there in the dark.
    const night = m.sign === 'sound' ? 0 : till(s, 20.2);
    const look = (wait: number): AimStep => step('look', 'I’m looking, and then I’m writing it down.', { where: 'well', wait });
    const since = s.hours + night - (m.given === 'rain' ? n.wet : m.given === 'fed' ? n.fed : n.loud);
    // He may have come along at the right time by luck, and needn't do a thing.
    if (given ? since < AFTER[m.given] * 0.8 : since > AFTER[m.given] * 1.5) return { name: `check the well ${given ? { rain: 'after rain', fed: 'after feeding it', noise: 'after a noise' }[m.given] : { rain: 'when it’s been dry', fed: 'when nothing’s gone down it', noise: 'when it’s been quiet' }[m.given]}`, steps: [look(night)] };
    if (!given || m.given === 'rain') return null;
    if (m.given === 'fed') { const k = one(r, FOOD); return { name: 'feed the well and check it afterwards', steps: [...get(k, 'This is for the well.'), step('drop', 'Down it goes.', { what: k, where: 'well' }), look(m.sign === 'sound' ? 3 : Math.max(2, night - 3))] }; }
    return { name: 'make a noise at the well and check it afterwards', steps: [step('try', 'Hello?', { where: 'well', pose: one(r, ['dance', 'cheer', 'dig'] as const), wait: night }), look(0)] };
  }
  if (m.of === 'taken') {
    const out = (spot: Ground): boolean => s.growth.doings.lying.some((l) => l.spot === spot && l.by === 'biscuit' && !l.buried);
    if (out(m.spot)) return null;
    const leave = (k: Kind, where: Ground): AimStep[] => [...get(k, 'This one’s for the notebook.'), step('leave', 'Now I leave it alone.', { what: k, where })];
    const look = (where: Ground, wait: number): AimStep => step('look', 'Is it still there?', { where, wait });
    if (m.given === 'food') return { name: `leave something ${placeName(m.spot)} and see if it goes`, steps: [...leave(one(r, given ? FOOD : THINGS), m.spot), look(m.spot, 14)] };
    // One here and one there, on the same day, so that nothing else is different.
    const k = m.what === 'note' || m.what === 'stone' ? 'bun' : m.what;
    const other = one(r, (['laneBench', 'parkBench', 'oakShade', 'plaza', 'cabbages', 'hilltop', 'riverbank'] as const).filter((g) => g !== m.spot && !out(g)));
    return { name: `leave ${itemName(k)} in two places and see which goes`, steps: [...leave(k, m.spot), step('get', 'And another one just like it.', { what: k }), ...leave(k, other).slice(-1), look(m.spot, 14), look(other, 0)] };
  }
  if (m.of === 'where') return { name: `see if ${villager(m.who).name} is ${placeName(m.spot)} in the ${given ? 'morning' : 'afternoon'}`, steps: [step('look', `Is ${villager(m.who).name} here?`, { where: m.spot, wait: s.hours % 24 > (given ? 7 : 13) && s.hours % 24 < (given ? 11 : 17) ? 0 : till(s, given ? 8 : 14) })] };
  // Nobody can make it foggy. All he can do is keep an eye on the sky.
  return null;
}
/**
 * He needn't make a trip of it: he also notices when he happens to be there. It goes down whether or not there was
 * anything to see, and not again for a while, or he would only count the times that struck him.
 */
function glance(s: SimState): void {
  const n = s.growth.book;
  const { matter: m, trials } = n.asking!;
  if (m.of === 'taken') return whatIsLeft(s, trials, m);
  if (m.of === 'rain') return;
  const at = SPOTS[m.of === 'well' ? 'well' : m.spot];
  const h = s.hours % 24;
  const out = s.body.inside || s.body.pose === 'sleep' || hypot(at.x - s.body.x, at.y - s.body.y) > 110 || (m.of === 'where' ? h < 7 || h > 19 : m.sign !== 'sound' && !dark(h));
  if (n.look) {
    if (!out) n.look.saw ||= seesNow(s, m);
    if (out || s.hours - n.look.from > 1.5) finishLook(s);
    return;
  }
  const last = trials.at(-1);
  if (!out && !(last && s.hours - last.hours < 4)) n.look = { from: s.hours, given: givenNow(s, m), saw: seesNow(s, m) };
}
type Watched = Extract<Matter, { of: 'well' | 'where' }>;
const givenNow = (s: SimState, m: Watched): boolean => { const n = s.growth.book; return m.of === 'where' ? s.hours % 24 < 12 : s.hours - (m.given === 'rain' ? n.wet : m.given === 'fed' ? n.fed : n.loud) < AFTER[m.given]; };
const seesNow = (s: SimState, m: Watched): boolean => (m.of === 'well' ? signsNow(s)[m.sign] : s.neighbours.some((x) => x.id === m.who && !x.home && !x.down && hypot(x.x - SPOTS[m.spot].x, x.y - SPOTS[m.spot].y) < 200));
function finishLook(s: SimState): void {
  const n = s.growth.book;
  if (n.look && n.asking) n.asking.trials.push({ hours: s.hours, given: n.look.given, saw: n.look.saw });
  n.look = null;
}
/** Everything he leaves out counts, whatever he left it for, once it has been there long enough for somebody to come by, and only when he is there to see. */
function whatIsLeft(s: SimState, trials: Trial[], m: Extract<Matter, { of: 'taken' }>): void {
  if (s.body.inside || s.body.pose === 'sleep') return;
  const g = s.growth.doings;
  const near = (spot: Ground): boolean => hypot(SPOTS[spot].x - s.body.x, SPOTS[spot].y - s.body.y) < 90;
  const put = (x: { id: number; kind: Kind; spot: Ground }, saw: boolean): void => { if (!trials.some((t) => t.id === x.id)) trials.push({ hours: s.hours, given: m.given === 'food' ? FOOD.includes(x.kind) : x.spot === m.spot, saw, id: x.id }); };
  for (const x of g.gone) if (x.hours > s.growth.book.asking!.since && near(x.spot)) put(x, true);
  for (const x of g.lying) if (x.by === 'biscuit' && !x.buried && s.hours - x.since > 12 && near(x.spot)) put(x, false);
}
/** He has gone to look. What he sees goes down, whichever way it points. Returns what there was, or null if it was no use looking then. */
export function lookFor(s: SimState, key: string, where: Ground, began: number): string | null {
  const n = s.growth.book;
  const q = n?.asking;
  if (!q || key !== `book:${q.id}`) return null;
  const m = q.matter;
  if (m.of === 'well') {
    if (m.sign !== 'sound' && !dark(s.hours)) return null;
    n.look ??= { from: s.hours, given: givenNow(s, m), saw: false };
    const saw = (n.look.saw ||= seesNow(s, m));
    finishLook(s);
    return saw ? `${cap(SIGN[m.sign][1])}.` : { light: 'No light.', marks: 'No marks.', sound: 'No sound.' }[m.sign];
  }
  const g = s.growth.doings;
  if (m.of === 'taken') {
    const gone = g.gone.find((x) => x.spot === where && x.hours > began);
    const here = g.lying.find((l) => l.spot === where && l.by === 'biscuit' && !l.buried && l.since >= began);
    const x = gone ?? here;
    if (!x) return null;
    whatIsLeft(s, q.trials, m);
    if (!q.trials.some((t) => t.id === x.id)) q.trials.push({ hours: s.hours, given: m.given === 'food' ? FOOD.includes(x.kind) : where === m.spot, saw: !!gone, id: x.id });
    if (gone) gone.seen = true;
    else { g.lying.splice(g.lying.indexOf(here!), 1); if (g.bag.length < 4) g.bag.push(here!.kind); }
    return gone ? `The ${x.kind} ${x.kind === 'berries' ? 'are' : 'is'} gone.` : `The ${x.kind} ${x.kind === 'berries' ? 'are' : 'is'} still here.`;
  }
  if (m.of === 'where') {
    n.look ??= { from: s.hours, given: givenNow(s, m), saw: false };
    const saw = (n.look.saw ||= seesNow(s, m));
    finishLook(s);
    return `${villager(m.who).name} is${saw ? '' : 'n’t'} here.`;
  }
  return null;
}
/** The weather has turned. It only counts if he was awake for it. */
export function turned(s: SimState, was: WeatherKind): void {
  const n = s.growth.book;
  if (s.me || !n) return;
  const awake = s.body.pose !== 'sleep';
  const now = s.weather.kind;
  if (now === 'rain' && awake) strike(s, { of: 'rain', was });
  if (n.asking?.matter.of !== 'rain') return;
  if (now === 'rain') { if (n.sky && awake) n.asking.trials.push({ hours: s.hours, given: n.sky.given, saw: true }); n.sky = null; } else if (awake && !n.sky) n.sky = { given: now === n.asking.matter.given, by: s.hours + SOON };
}
/** Once an in-game minute. */
export function turnPages(s: SimState, mark: Mark): string | null {
  const n = s.growth.book;
  if (s.me || !n) return null;
  if (s.weather.kind === 'rain') n.wet = s.hours;
  if (n.sky && s.hours > n.sky.by) { if (n.asking && s.body.pose !== 'sleep') n.asking.trials.push({ hours: s.hours, given: n.sky.given, saw: false }); n.sky = null; }
  // With nobody to ask, he goes by whatever comes into his head first.
  if (n.posed && s.hours - n.posed.at > 1) { const r = dice(s); const m = one(r, n.posed.could); settle(s, n.posed.id, keyOf(m), r.next() < 0.6, '', mark); return null; }
  const q = n.asking;
  if (!q) return null;
  glance(s);
  const looks = [true, false].map((g) => q.trials.filter((t) => t.given === g).length);
  const enough = looks.every((k) => k >= EACH);
  // Some things hardly ever come round, and he won't wait for them for ever.
  const longest = looks.includes(0) ? TIRED : LONGEST;
  const yes = verdict(q.trials);
  if (!(enough && (yes !== null || q.trials.length >= EACH * 3)) && s.hours - q.since < longest) return null;
  // He decides once he has a moment, not in his sleep.
  if (s.body.pose === 'sleep') return null;
  const f: Found = { matter: q.matter, guess: q.yes, yes, hours: s.hours, times: q.trials.length };
  n.found = [...n.found, f].slice(-30);
  n.asking = null;
  n.look = null;
  n.sky = null;
  n.last = s.hours;
  const how = yes === null ? '' : yes === q.yes ? ' I guessed right.' : ' I guessed wrong.';
  mark('aimed', `${mine(foundText(f))} I looked ${times(f.times)}.${how}`, `He finished with a question in his notebook. ${foundText(f)}${yes === null ? '' : ` He had guessed ${yes === q.yes ? 'right' : 'wrong'}.`}`, 0.3);
  return mine(foundText(f));
}
