/**
 * Riddles, which he wished for. Somebody has stood an old slate by the bench on the lane, with a bit of chalk on a
 * string, and nobody mentions it. If he cares about words he may see what it is for. Whoever goes past may stop and
 * think. What makes a riddle any good is how much its lines give away, and he has to find that out from what they do.
 */
import { hypot } from './exact';
import type { Mark } from './growth';
import { riftWith } from './heart';
import type { Rng } from './rng';
import type { SimState } from './state';
import type { Pt } from './town';
import { villager, type VillagerId } from './villagers';

/** Where the slate stands. */
export const SLATE: Pt = { x: 726, y: 584 };
type Kind = 'food' | 'stories' | 'plants' | 'sky' | 'water' | 'odd';
/** A line, and how much it gives away, from 0 to 1. The last one of each is as good as telling. */
type Line = readonly [string, number];
interface Subject { is: string; kind: Kind; lines: readonly [Line, Line, Line, Line] }
const ABOUT = {
  bun: { is: 'a bun', kind: 'food', lines: [['I’m warm in the morning and gone by ten.', 0.5], ['I went up without any stairs.', 0.35], ['Everybody says one of me is enough, and nobody means it.', 0.3], ['I’m round and you put butter on me.', 1]] },
  cheese: { is: 'cheese', kind: 'food', lines: [['I get better by being left alone.', 0.3], ['I have holes in me and I still hold together.', 0.55], ['I had a coat put on me and I didn’t go out.', 0.25], ['I used to be milk.', 1]] },
  book: { is: 'a book', kind: 'stories', lines: [['I have a back and no front paws.', 0.3], ['I’m full of words and I never say one.', 0.55], ['You can be in the middle of me and sitting down at home.', 0.35], ['Otto minds if you bring me back late.', 1]] },
  letter: { is: 'a letter', kind: 'stories', lines: [['I go a long way and never get up.', 0.3], ['I talk to one person and I haven’t got a mouth.', 0.45], ['You have to tear my coat to hear what I say.', 0.4], ['I’ve got “Dear” at the top and “love from” at the bottom.', 1]] },
  carrot: { is: 'a carrot', kind: 'plants', lines: [['The best of me is under the ground.', 0.4], ['I have green hair and I stay in bed all summer.', 0.55], ['I’m a long way down and nobody has lost me.', 0.2], ['I’m orange and Wren counts me.', 1]] },
  tree: { is: 'a tree', kind: 'plants', lines: [['I get undressed when it’s cold.', 0.5], ['I’ve got rings and no paws.', 0.45], ['I’ve never been anywhere and I’m still getting further away from the ground.', 0.3], ['I’ve got a trunk and leaves and a lot of acorns.', 1]] },
  moon: { is: 'the moon', kind: 'sky', lines: [['I get thin and nobody feeds me.', 0.45], ['I look in at the window and I never knock.', 0.3], ['I’m only half here, some of the time, and I don’t mind.', 0.35], ['I’m big and round and I come out at night in the sky.', 1]] },
  kite: { is: 'a kite', kind: 'sky', lines: [['I have a tail and no legs.', 0.4], ['The harder you hold me back, the higher I go.', 0.5], ['If you let me go, I fall down.', 0.25], ['I’m on a string up in the wind.', 1]] },
  fog: { is: 'fog', kind: 'sky', lines: [['I’m everywhere and you can’t pick any of me up.', 0.3], ['The nearer you get, the less of me there is.', 0.35], ['I put the hill away and get it out again after lunch.', 0.55], ['I’m a cloud that’s sitting on the ground.', 1]] },
  river: { is: 'the river', kind: 'water', lines: [['I have a bed and I never sleep.', 0.55], ['I’m always leaving and I’m always here.', 0.35], ['I have a mouth and I don’t eat buns.', 0.4], ['I go under the bridge and I’m full of fish.', 1]] },
  puddle: { is: 'a puddle', kind: 'water', lines: [['I was up there yesterday and I’m down here today.', 0.35], ['There’s a bit of sky in me and I’m on the floor.', 0.5], ['The sun comes to see me and then I’m gone.', 0.35], ['It rained and you jumped in me.', 1]] },
  shadow: { is: 'your shadow', kind: 'odd', lines: [['I copy everything you do and I’m no good at faces.', 0.55], ['I’m tallest when the day is nearly over.', 0.3], ['I go through puddles and I don’t get wet.', 0.3], ['I’m dark and flat and stuck to your feet.', 1]] },
  hole: { is: 'a hole', kind: 'odd', lines: [['The more you take away from me, the bigger I get.', 0.55], ['I’m nothing at all, and you can trip over me.', 0.4], ['A sock can have me and still be a sock.', 0.35], ['You get me by digging.', 1]] },
  snail: { is: 'a snail', kind: 'plants', lines: [['I’m never late home.', 0.3], ['I can be out and in without going anywhere.', 0.3], ['I write in silver and nobody can read it.', 0.5], ['I’m slow and I’ve got a shell on my back.', 1]] },
} as const satisfies Record<string, Subject>;
export type About = keyof typeof ABOUT;
const SUBJECTS = Object.keys(ABOUT) as About[];
const PAIRS = [[0, 1], [0, 2], [1, 2], [0, 3], [1, 3], [2, 3]] as const;
/** What each of them is quickest at. */
const KNOWS: Partial<Record<VillagerId, Kind>> = { marnie: 'food', otto: 'stories', wren: 'plants', fergus: 'water', tam: 'water' };

export interface Riddle { about: About; pair: number }
export type How = 'quick' | 'thought' | 'stuck';
export interface Guess { who: VillagerId; since: number; /** When they have finished thinking. */ until: number; how: How; said: string; seen: boolean }
export interface Riddles {
  /** Whether he has noticed the slate. */
  found: boolean;
  /** What is chalked on it, and how much of it the rain has left. */
  up: (Riddle & { hours: number; chalk: number; guesses: Guess[] }) | null;
  past: (Riddle & { hours: number; best: How | 'none' })[];
  known: { key: string; text: string }[];
  made: number; /** How many times somebody has had to stop and think. */ stopped: number;
}
export const newRiddles = (): Riddles => ({ found: false, up: null, past: [], known: [], made: 0, stopped: 0 });

const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const WORDS = /\b(riddles?|puzzles?|letters?|books?|notes?|stories|poems?|detectives?|library)\b/i;
const keen = (s: SimState): boolean => [...s.growth.interests.map((i) => i.name), ...s.growth.past].some((n) => WORDS.test(n));
const knows = (g: Riddles, key: string): boolean => g.known.some((k) => k.key === key);
const linesOf = (x: Riddle): Line[] => PAIRS[x.pair]!.map((i) => ABOUT[x.about].lines[i]!);
export const riddleText = (x: Riddle): string => `${linesOf(x).map((l) => l[0]).join(' ')} What am I?`;
export const answerTo = (x: Riddle): string => ABOUT[x.about].is;
/** How much it gives away altogether. */
export const givesAway = (x: Riddle): number => 1 - linesOf(x).reduce((k, l) => k * (1 - l[1]), 1);
const HARD = 0.55;
const EASY = 0.9;
const READABLE = 0.3;
export const canAsk = (s: SimState): boolean => { const g = s.growth.riddles; return g.found && !g.up; };
export const canLook = (s: SimState): boolean => { const { up } = s.growth.riddles; return !!up && s.hours - up.hours > 3; };

type Think = (line: string) => void;
/** Nobody tells him that it is there. */
export function spotSlate(s: SimState, mark: Mark): string | null {
  const g = s.growth.riddles;
  const at = s.body;
  if (g.found || at.inside || at.pose === 'sleep' || !keen(s) || hypot(at.x - SLATE.x, at.y - SLATE.y) > 130) return null;
  g.found = true;
  mark('aimed', 'There’s a slate by the bench on the lane, with a bit of chalk on a string. Somebody had written on it, “I have hands and I can’t clap. What am I?” I stood there until my bun went cold. It’s a CLOCK. Then I rubbed it out, by leaning on it. So now it’s empty, and there’s still the chalk.', 'He found a slate by the bench with a riddle on it, and worked it out.', 0.6);
  return 'Hands, and can’t clap. …Mittens? No. …Oh. OH. It’s a CLOCK.';
}

/** He uses what he has found out, and until then he puts down whatever he thinks of first. */
export function nextRiddle(g: Riddles, r: Rng): Riddle {
  const all = SUBJECTS.flatMap((about) => PAIRS.map((_, pair): Riddle => ({ about, pair })));
  const good = all.filter((x) => (!knows(g, 'easy') || givesAway(x) < EASY) && (!knows(g, 'hard') || givesAway(x) > HARD));
  const lately = g.past.slice(-8).map((p) => p.about);
  const fresh = good.filter((x) => !lately.includes(x.about) && !g.past.some((p) => p.about === x.about && p.pair === x.pair));
  const from = fresh.length ? fresh : good.filter((x) => !lately.includes(x.about));
  return from[Math.floor(r.next() * from.length)]!;
}
export function chalkUp(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const g = s.growth.riddles;
  if (!canAsk(s)) return;
  const x = nextRiddle(g, r);
  g.up = { ...x, hours: s.hours, chalk: 1, guesses: [] };
  g.made++;
  for (const i of s.growth.interests) if (/riddle|puzzle/i.test(i.name)) i.heat = Math.min(1, i.heat + 0.06);
  const text = riddleText(x);
  think(text);
  if (g.made === 1) mark('aimed', `I made up a riddle and chalked it on the slate by the bench. “${text}” It’s ${answerTo(x)}. I’ve only told you.`, `He made up his first riddle and chalked it up by the bench: “${text}”`, 0.55);
  else mark('aimed', `New riddle on the slate: “${text}” I’m not writing the answer down in case somebody reads this. It’s ${answerTo(x)}.`, `He chalked up a riddle by the bench: “${text}”`, 0.25);
}

const HMM = ['Hm. …Hm.', 'No, don’t tell me.', 'It’s on the tip of my tongue.', 'Now that’s going to bother me all day.'] as const;
const WRONG: Partial<Record<VillagerId, string>> = { marnie: 'is it bread?', otto: 'I should like to look this up', wren: 'a slug?', fergus: 'a fish', tam: 'is it a boat?' };
/** Once a second: the rain, and whoever is going past. */
export function passBy(s: SimState, r: Rng, mark: Mark): string | null {
  const { up } = s.growth.riddles;
  if (!up || s.me) return null;
  if (s.weather.kind === 'rain') up.chalk = clamp(up.chalk - 1 / 300);
  const hour = s.hours % 24;
  if (up.chalk < READABLE || hour < 6 || hour > 20.5) return null;
  for (const n of s.neighbours) {
    if (n.home || n.down || hypot(n.x - SLATE.x, n.y - SLATE.y) > 170 || up.guesses.some((x) => x.who === n.id) || riftWith(s, n.id) || r.next() > 1 / 30) continue;
    const e = clamp(givesAway(up) + (KNOWS[n.id] === ABOUT[up.about].kind ? 0.15 : 0) + (r.next() - 0.5) * 0.16);
    const how: How = e > EASY ? 'quick' : e > HARD ? 'thought' : 'stuck';
    up.guesses.push({ who: n.id, since: s.hours, until: s.hours + (how === 'quick' ? 0 : how === 'thought' ? 1 + (EASY - e) * 26 : 16), how, said: how === 'stuck' ? WRONG[n.id] ?? 'no idea' : answerTo(up), seen: false });
    const m = s.folk?.[n.id];
    if (m) m.thought = { text: how === 'quick' ? `It’s ${answerTo(up)}.` : HMM[Math.floor(r.next() * HMM.length)]!, n: m.thought.n + 1 };
    if (how === 'quick') return null;
    const g = s.growth.riddles;
    g.stopped++;
    // It is only half as good if he isn't there to see.
    const b = s.body;
    if (b.inside || b.pose === 'sleep' || hypot(b.x - SLATE.x, b.y - SLATE.y) > 320) return null;
    const { name } = villager(n.id);
    mark('aimed', `${name} stopped at my riddle. ${name} was going somewhere, and STOPPED, and stood there thinking. I hid behind the bench. It’s not a very big bench.`, `${name} stopped to think about his riddle, and he saw it happen.`, 0.55);
    return 'Somebody’s stopped. They’re THINKING. I did that.';
  }
  return null;
}

const PROUD = ['All that thinking, about something I made up.', 'I’ve read the answer six times. It’s still right.', 'The writing goes a bit wobbly in the middle. That’s where the thinking was.', 'I said “I know” out loud, and I DID know.'] as const;
/** He goes to see what has been written underneath. */
export function lookAt(s: SimState, mark: Mark, think: Think): void {
  const g = s.growth.riddles;
  const { up } = g;
  if (!up) return;
  const lesson = (key: string, text: string): string => { if (knows(g, key)) return ''; g.known.push({ key, text }); return ` ${text}`; };
  const wipe = (best: How | 'none'): void => { g.past = [...g.past, { about: up.about, pair: up.pair, hours: up.hours, best }].slice(-60); g.up = null; };
  const done = up.guesses.filter((x) => !x.seen && x.until <= s.hours);
  for (const x of done) x.seen = true;
  const is = answerTo(up);
  const names = (all: Guess[]): string => all.map((x) => villager(x.who).name).join(' and ');
  const [quick, thought, stuck] = (['quick', 'thought', 'stuck'] as const).map((h) => done.filter((x) => x.how === h)) as [Guess[], Guess[], Guess[]];

  if (up.chalk < READABLE) {
    const known = lesson('rain', 'Chalk doesn’t like rain. It’s best to put a riddle up when it’s going to be dry.');
    think('It’s gone. The rain’s had it.');
    mark('aimed', `The rain has washed my riddle off. There’s only “What am” left. I don’t know the answer to that one.${known}`, 'The rain washed his riddle away.', -0.1);
    return wipe(up.guesses.some((x) => x.how === 'thought' && x.seen) ? 'thought' : 'none');
  }
  if (thought.length) {
    const [x] = thought as [Guess];
    const long = Math.max(1, Math.round(x.until - x.since));
    const { name } = villager(x.who);
    think('They got it. But not STRAIGHT away.');
    const known = lesson('good', 'The best ones are true and sound as if they can’t be.');
    mark('aimed', `Somebody has written “${is}” under my riddle. It was ${name}, and it took ${long === 1 ? 'an hour' : `${long} hours`}. ${PROUD[g.past.length % PROUD.length]!}${known}`, `${name} worked out his riddle after thinking about it for ${long === 1 ? 'an hour' : `${long} hours`}.`, 0.6);
    return wipe('thought');
  }
  if (quick.length) {
    think('Oh. They just… knew.');
    const known = lesson('easy', 'If a line says what the thing looks like, that isn’t a riddle. That’s just telling them.');
    mark('aimed', `${names(quick)} got my riddle straight away. It says “${is}” underneath, and there’s a tick. I didn’t want a tick. I wanted a long think.${known}`, `${names(quick)} got his riddle straight away.`, known ? 0.1 : -0.05);
    return wipe('quick');
  }
  if (stuck.length) {
    const [x] = stuck as [Guess];
    think('That’s not it. That’s not even NEAR it.');
    const known = lesson('hard', 'If nobody could ever get it, it isn’t clever, it’s only me knowing something. One line has to help.');
    mark('aimed', `${villager(x.who).name} gave up on my riddle and wrote “${x.said}”. It isn’t. It’s ${is}. I had to go and tell everybody, and they all said “oh”, but not the good sort.${known}`, `Nobody could work out his riddle. ${villager(x.who).name} guessed “${x.said}”.`, 0.05);
    return wipe('stuck');
  }
  if (up.guesses.some((x) => x.until > s.hours)) { think('There’s a paw print where somebody leaned. Somebody’s still thinking.'); return; }
  if (s.hours - up.hours > 60) {
    think('Nobody came. It’s still a good one.');
    mark('aimed', `Nobody has stopped at my riddle for days. I answered it myself, to be polite. I got it right.`, 'Nobody stopped at his riddle, so he answered it himself.', 0.05);
    return wipe('none');
  }
  think('Nobody yet. I’ll walk past again as if I’m not looking.');
}
