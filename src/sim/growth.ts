import { newWill, type Will } from './will';
import { newNotebook, type Notebook } from './notebook';
import { newMurks, type Murks } from './murk';
import { newNights, type Nights } from './nights';
import type { Note } from './notes';
import { keepAlone, newKeeps, type Keeps } from './keeps';
import { newDairy, type Dairy } from './dairy';
import { kiteAct, newKites, shake, wantsSticks, type Kites } from './kite';
import { grow, newBonsai, type Bonsai } from './bonsai';
import { newRiddles, type Riddles } from './riddles';
import { newYear, type Year } from './seasons';
import { newFair, type Fair } from './fair';
import { newHome, type Home } from './home';
import { newMuseum, type Museum } from './museum';
import { bubble, newSourdough, type Sourdough } from './sourdough';
import { botAct, BOT_ACTS, newRobot, type Robot } from './robot';
import { newHeart, type Heart } from './heart';
import { newStory, type Story } from './story';
import { newShelf, type Shelf } from './books';
import { newTalks, type Talks } from './talks';
import { newFriend, thinkOfFriend, type Friend } from './friend';
import { newHat, type Hat } from './hat';
import { growRoots, newRoots, type Roots } from './roots';
import { newPastry, wantsHandle, type Pastry } from './pastry';
import { newWishes, yearn, type Wishes } from './wishes';
import { exp, hypot } from './exact';
import { CONFIG } from '../config';
import { activity, type Activity, type Outcome } from './activities';
import { balanced, cost, invent, MATERIALS, nothing, plain, powers, POWERS, type Design, type Material, type Power, type Stuff } from './crafts';
import { walkable } from './path';
import type { Rng } from './rng';
import { fishLeft, vigilAct } from './calling';
import { DOORS, SPOTS } from './spots';
import { asActivity, dream, pastime, skillFor, type Notion, type Pastime } from './pastimes';
import type { Told } from './heard';
import { buggy, coded, type Draft, type Program } from './code';
import { newCode, type Code } from './rules';
import { aimAct, newDoings, settle, type Doings } from './aims';
import type { Belief } from './self';
import type { Doing, Need, SimState } from './state';
import { BENCHES, LAMPS, OAK, pathDistance, PLACES, PLANTS, TELESCOPE, WORLD, type Pt } from './town';
import { VILLAGERS, type VillagerId } from './villagers';

const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));

// ---- What he can get better at, and what can catch his interest -------------------------
export const SKILLS = ['fishing', 'throwing', 'digging', 'reading', 'building', 'dancing', 'noticing', 'talking', 'cooking', 'coding'] as const;
export type Skill = (typeof SKILLS)[number];
export const THEMES = ['water', 'sky', 'plants', 'creatures', 'food', 'stories', 'places', 'digging', 'music', 'weather', 'people', 'making'] as const;
export type Theme = (typeof THEMES)[number];

const PRACTISES: Partial<Record<string, Skill>> = {
  fish: 'fishing', stones: 'throwing', dig: 'digging', gather: 'digging', bins: 'digging', read: 'reading', atlas: 'reading', study: 'reading', mail: 'reading', plan: 'building', build: 'building', mend: 'building', kite: 'building', wheel: 'building', stitch: 'building', guide: 'building', mendbot: 'building', teachbot: 'coding', watchbot: 'noticing', pastry: 'cooking', pot: 'digging', tend: 'noticing', riddle: 'noticing', guesses: 'noticing', feed: 'noticing', knead: 'cooking', loaf: 'cooking',
  dance: 'dancing', explore: 'noticing', stars: 'noticing', telescope: 'noticing', fireflies: 'noticing', butterfly: 'noticing', sniff: 'noticing', chat: 'talking', toast: 'cooking', code: 'coding', ponder: 'noticing', prints: 'noticing', snowman: 'building', bugs: 'noticing', comb: 'noticing', fossick: 'digging', donate: 'reading', furnish: 'building', contest: 'fishing', campfire: 'talking', listen: 'dancing', trade: 'talking', feast: 'talking',
};
const skillOf = (s: SimState, id: string, thing: number | null | undefined): Skill | undefined => { const p = id === 'own' ? pastime(s.growth, thing) : null; return p ? skillFor(p) : PRACTISES[id]; };
const ABOUT: Partial<Record<string, Theme>> = {
  fish: 'water', stones: 'water', wash: 'water', sunset: 'sky', stars: 'sky', telescope: 'sky', fireflies: 'creatures', butterfly: 'creatures', read: 'stories', wish: 'stories', atlas: 'places', explore: 'places',
  sniff: 'plants', oak: 'plants', carrot: 'plants', dig: 'digging', gather: 'digging', bins: 'digging', bugs: 'creatures', comb: 'water', fossick: 'digging', donate: 'stories', furnish: 'making', arrange: 'making', listen: 'music', trade: 'people', campfire: 'people', contest: 'water', feast: 'people', dance: 'music', browse: 'people', watch: 'people', rainwatch: 'weather', puddles: 'weather', shelter: 'weather', ghosts: 'weather', flakes: 'weather', snowwatch: 'weather', snowman: 'making', prints: 'creatures', blossom: 'plants', leaves: 'plants', paddle: 'water',
  bun: 'food', toast: 'food', cocoa: 'food', cheese: 'food', berries: 'food', kite: 'sky', fly: 'sky', wheel: 'food', stitch: 'making', mendbot: 'making', teachbot: 'making', windbot: 'making', watchbot: 'making', patbot: 'creatures', guide: 'plants', pastry: 'food', jar: 'food', feed: 'food', knead: 'food', loaf: 'food', pot: 'plants', tend: 'plants', riddle: 'stories', guesses: 'stories', build: 'making', mend: 'making', plan: 'making', code: 'making',
};
const OF_POWER: Record<Power, Theme> = { seat: 'people', swing: 'music', roof: 'weather', light: 'sky', grow: 'plants', spin: 'weather', chime: 'music', basin: 'water', show: 'stories' };
/** What each neighbour can't help talking about. */
const TALKS_OF: Record<VillagerId, Theme> = { marnie: 'food', otto: 'stories', wren: 'plants', fergus: 'water', tam: 'making' };
/** Starting points for when he has nobody but himself to ask. */
export const SUBJECTS: Record<Theme, readonly string[]> = {
  water: ['lighthouses', 'canals', 'tides', 'rafts', 'waterfalls', 'otters', 'watermills'], sky: ['comets', 'the moon', 'constellations', 'kites', 'sundials', 'auroras'], plants: ['bonsai', 'moss', 'sunflowers', 'orchards', 'tree rings', 'ferns'],
  creatures: ['moths', 'snails', 'owls', 'honey bees', 'hedgehogs', 'fireflies'], food: ['sourdough', 'cheesemaking', 'honey', 'picnics', 'mushrooms', 'jam'], stories: ['pirates', 'fairy tales', 'riddles', 'detectives', 'letters', 'puppets'],
  places: ['maps', 'mountains', 'lighthouse islands', 'caves', 'treehouses', 'deserts'], digging: ['fossils', 'buttons', 'crystals', 'pottery', 'old coins', 'mosaics'], music: ['bells', 'drums', 'whistles', 'lullabies', 'music boxes'],
  weather: ['clouds', 'umbrellas', 'snowflakes', 'windmills', 'rainbows', 'fog'], people: ['clocks', 'postcards', 'knitting', 'festivals', 'hats', 'markets'], making: ['knots', 'origami', 'wheels', 'bridges', 'furniture', 'baskets'],
};

export interface Fact { text: string; title: string; url: string }
export interface Interest { name: string; theme: Theme; heat: number; since: number; facts: Fact[]; questions: string[]; tries: number }
export interface Creation { id: number; design: Design; powers: Power[]; x: number; y: number; made: number; quality: number; wear: number; uses: number; fans: VillagerId[]; stock: number; love: number }
export interface Project { design: Design; x: number; y: number; needs: Stuff; total: number; began: number }
/** Something an outside mind could help with. He never waits for it: the moment passes and he manages on his own. */
export interface Want { id: number; kind: 'interest' | 'research' | 'design' | 'reflect' | 'pastime' | 'program' | 'aim' | 'remember'; since: number; subject: string | null; question: string | null; theme: Theme | null }
export interface Growth {
  skills: Record<Skill, number>;
  /** How each activity has tended to turn out for him, learned by doing it. */
  liking: Record<string, number>;
  pulls: Record<Theme, number>;
  interests: Interest[];
  /** Names of everything he has been through, so he moves on to something new. */
  past: string[];
  stuff: Stuff;
  /** How badly he wants to make something. At 1 he starts planning. */
  itch: number;
  /** Which kinds of thing have proved useful, learned from what gets used. */
  leaning: Record<Power, number>;
  project: Project | null;
  /** A design that arrived while he was drawing. */
  idea: Design | null;
  creations: Creation[];
  /** Things to do that he has invented. */
  pastimes: Pastime[];
  /** One that came to him while he was thinking. */
  notion: Notion | null;
  /** How tired he is of the same old things. At 1 he thinks of something new. */
  restless: number;
  lastPastime: number;
  /** The last thing he was told, and the number of the letter it came in, so that none is heard twice. */
  told: Told | null;
  /** Whoever it is that writes to him. */
  friend: Friend;
  /** What he believes about himself and his world. */
  self: Belief[];
  /** Programs he has written, the one that came to him while he was writing, and when he last did. */
  programs: Program[];
  draft: Draft | null;
  lastCode: number;
  /** What he is trying to do, and everything that has come of it. */
  doings: Doings;
  /** Notes he has left about the town. */
  notes: Note[];
  /** What he will never forget. */
  keeps: Keeps;
  /** What he has tried with milk. */
  dairy: Dairy;
  /** His kites, and what he has found out about them. */
  kites: Kites;
  /** His pastry wheels, and what has come off the tray. */
  pastry: Pastry;
  /** The willow root, and what he is making of it. */
  roots: Roots;
  /** The tiny hat for Fergus. */
  hat: Hat;
  /** His little tree. */
  bonsai: Bonsai;
  /** What he chalks on the slate by the bench. */
  riddles: Riddles;
  /** His jar of starter, and the bread that comes of it. */
  sourdough: Sourdough;
  /** The tin robot from his doorstep, and everything he has told it to do. */
  robot: Robot;
  /** The room Otto gave him, and what he has put in it. */
  museum: Museum;
  /** What he has in his house, and where he has put it. */
  home: Home;
  /** Days when something was on. */
  fair: Fair;
  /** The seasons he has seen. */
  year: Year;
  /** What stays with him from one day to the next. */
  heart: Heart;
  /** What his life is about just now, and what he makes of it. */
  story: Story;
  talks: Talks;
  /** The old books Otto lends him, and what he has made of them. */
  shelf: Shelf;
  /** What he would like to do and can't, here. */
  wishes: Wishes;
  /** Rules of his own, which only he writes. */
  code: Code;
  /** The choice in front of him, and what he is turning over. */
  will: Will;
  /** What he is wondering, how he is testing it, and what he has found out that way. */
  book: Notebook;
  /** What he dreams about, and the hunches that come of it. */
  nights: Nights;
  /** His dreams about the well. */
  murks: Murks;
  /** What he has done a lot of lately, fading over a few days. */
  rut: Record<string, { n: number; at: number }>;
  letter: number;
  want: Want | null;
  nextId: number;
  lastInterest: number;
  lastPlan: number;
  lastStudy: number;
  /** Goes up whenever the set of things standing in the town changes. */
  rev: number;
}
const each = <K extends string>(keys: readonly K[], v: number): Record<K, number> => Object.fromEntries(keys.map((k) => [k, v])) as Record<K, number>;
export const newGrowth = (hours: number): Growth => ({
  skills: each(SKILLS, 0.08), liking: {}, pulls: each(THEMES, 0), interests: [], past: [], stuff: { ...nothing(), wood: 2, string: 1 }, itch: 0.2, leaning: each(POWERS, 1),
  project: null, idea: null, creations: [], pastimes: [], notion: null, restless: 0.5, lastPastime: hours - 100, told: null, friend: newFriend(), self: [], programs: [], draft: null, lastCode: hours - 100, doings: newDoings(hours), robot: newRobot(), dairy: newDairy(), kites: newKites(), museum: newMuseum(), hat: newHat(), roots: newRoots(), home: newHome(hours), fair: newFair(), pastry: newPastry(), bonsai: newBonsai(), riddles: newRiddles(), sourdough: newSourdough(), year: newYear(), heart: newHeart(hours), story: newStory(), talks: newTalks(), shelf: newShelf(), wishes: newWishes(hours), notes: [], keeps: newKeeps(hours), code: newCode(hours), will: newWill(), book: newNotebook(hours), nights: newNights(), murks: newMurks(), rut: {}, letter: 0, want: null, nextId: 1, lastInterest: hours, lastPlan: hours - 200, lastStudy: hours - 60, rev: 0,
});

export type Mark = (id: string, what: string, note: string, joy: number) => void;
const G = CONFIG.growth;

// ---- Learning from what happens -----------------------------------------------------------
export function themeOf(s: SimState, id: string, thing: number | null | undefined): Theme | null {
  if (id === 'own') return pastime(s.growth, thing)?.theme ?? null;
  const c = id === 'use' ? creation(s, thing) : null;
  return c ? OF_POWER[c.powers[0] ?? 'show'] : (ABOUT[id] ?? null);
}
export const interestIn = (s: SimState, theme: Theme | null): number => (theme ? Math.max(0, ...s.growth.interests.filter((i) => i.theme === theme).map((i) => i.heat)) : 0);

const FADE = 60;
/** How stale something has become: 0 when fresh, about 3 for something he does every single day. */
export const staleness = (s: SimState, key: string): number => { const x = s.growth.rut[key]; return x ? x.n * exp(-(s.hours - x.at) / FADE) : 0; };
const again = (s: SimState, key: string): void => { s.growth.rut[key] = { n: staleness(s, key) + 1, at: s.hours }; };

/** Practice shifts the odds: the good endings get likelier and the bad ones rarer. */
export function odds(s: SimState, act: Activity, thing: number | null | undefined = null): number[] {
  const skill = skillOf(s, act.id, thing);
  // There has to be a fish to catch one.
  if (act.id === 'fish') act = { ...act, outcomes: act.outcomes.map((o) => (o.gain?.hunger ? { ...o, weight: o.weight * fishLeft(s) } : o)) };
  if (!skill) return act.outcomes.map((o) => o.weight);
  const k = s.growth.skills[skill];
  return act.outcomes.map((o) => o.weight * (o.joy >= 0.3 ? 0.55 + 2.2 * k : o.joy < 0 ? 1.35 - k : 1));
}

const GRADES = [[0.25, 'getting the hang of'], [0.5, 'getting good at'], [0.75, 'really very good at']] as const;
/** Called when he finishes something, whatever it was. */
export function learn(s: SimState, r: Rng, d: Doing, o: Outcome, mark: Mark): void {
  const g = s.growth;
  const key = d.id === 'use' || d.id === 'own' ? `${d.id}:${d.thing}` : d.id;
  // He expects from things what he has got from them before; a surprise moves that more than another ordinary day.
  const was = g.liking[key] ?? 0;
  g.liking[key] = clamp(was + (o.joy - was) * 0.12, -1);
  again(s, d.who && d.id === 'chat' ? `chat:${d.who}` : key);
  if (d.id === 'own') again(s, 'own');

  const skill = skillOf(s, d.id, d.thing);
  if (skill) {
    const before = g.skills[skill];
    // Getting it wrong teaches more than getting it right.
    const now = clamp(before + (o.joy < 0.05 ? 0.004 : 0.0025) * (1 - before));
    g.skills[skill] = now;
    const grade = GRADES.find(([at]) => before < at && now >= at);
    if (grade) mark('skill', skill, `He is ${grade[1]} ${skill}, after a lot of practice.`, 0.4);
  }

  const theme = themeOf(s, d.id, d.thing);
  const nudge = (t: Theme, by: number): void => {
    g.pulls[t] = clamp(g.pulls[t] + by, 0, 1.5);
    for (const i of g.interests) if (i.theme === t) i.heat = clamp(i.heat + by * 0.35);
  };
  if (theme) nudge(theme, 0.05 + Math.max(0, o.joy) * 0.28);
  // Friends rub off on him, the closer the more.
  if (d.who) nudge(TALKS_OF[d.who] ?? 'making', 0.05 + s.friends[d.who] * 0.16);

  const find = (n: number, from: readonly Material[]): void => {
    const need = g.project?.needs;
    for (let k = 0; k < n; k++) {
      const wanted = need ? MATERIALS.filter((m) => need[m] > g.stuff[m]) : [];
      const m = wanted.length > 0 && r.next() < 0.55 ? wanted[Math.floor(r.next() * wanted.length)]! : from[Math.floor(r.next() * from.length)]!;
      g.stuff[m] = Math.min(G.pocket, g.stuff[m] + 1);
    }
  };
  if (d.id === 'gather') find(3 + Math.round(g.skills.digging * 3), ['wood', 'wood', 'wood', 'stone', 'string', 'seeds', 'cloth']);
  if (d.id === 'dig') find(1, ['metal', 'stone', 'glass']);
  if (d.id === 'bins') find(2, ['cloth', 'glass', 'metal', 'string']);
  if (d.id === 'explore') find(1, ['wood', 'seeds', 'stone', 'string']);
  if (d.id === 'fish' && d.outcome === 2) find(1, ['cloth']);
  if (d.id === 'use') used(s, r, d);
  if (d.id === 'study') studied(s);
  if (d.id === 'plan') planned(s, r, mark);
  if (d.id === 'ponder') pondered(s, r, mark);
  if (d.id === 'code') coded(s, r, d, mark);
  if (d.id === 'own') played(s, d, mark);
  // The same thing again is a little duller each time, and that is where new ideas come from.
  else g.restless = clamp(g.restless + ((s.timesDone[d.id] ?? 0) > 3 ? 0.03 : 0));
  if (d.id === 'build') worked(s, r, mark);
  if (d.id === 'mend') {
    const c = creation(s, d.thing);
    const m = c && spare(g, c);
    if (c && m) { g.stuff[m]--; c.wear = Math.max(0, c.wear - 0.35 - g.skills.building * 0.4); g.rev++; }
  }
}

/** Once an in-game hour: interests cool, things wear out and grow, and now and then something new takes hold. */
export function hourly(s: SimState, r: Rng, mark: Mark): void {
  const g = s.growth;
  for (const t of THEMES) g.pulls[t] *= 0.994;
  for (const i of g.interests) i.heat -= 0.0025 * (1 + (s.hours - i.since) / 500);
  for (const i of g.interests.filter((x) => x.heat < 0.08)) {
    g.interests.splice(g.interests.indexOf(i), 1);
    mark('bored', i.name, `He has moved on from ${i.name}.`, 0.05);
  }
  weather(s, r, mark);
  settle(s, r, mark);
  shake(s, r);
  grow(s);
  bubble(s);
  yearn(s, mark);
  thinkOfFriend(s, mark);
  growRoots(s);

  // What he hasn't bothered with for weeks he has forgotten, unless he is in the middle of it.
  const busy = s.doing?.id === 'own' ? s.doing.thing : null;
  for (const p of [...g.pastimes]) if (p.id !== busy && s.hours - Math.max(p.made, s.lastDone[`own:${p.id}`] ?? 0) > 24 * 40) drop(s, p);

  if (g.want && s.hours - g.want.since > G.patience) {
    const w = g.want;
    g.want = null;
    // Nobody suggested anything, so he settles on something himself.
    if (w.kind === 'interest' && w.theme) take(s, r, w.theme, null, mark);
    if (w.kind === 'remember') keepAlone(s, mark);
  }
  if (!g.want && g.interests.length < G.maxInterests && s.hours - g.lastInterest > G.hoursBetweenInterests) {
    const open = THEMES.filter((t) => !g.interests.some((i) => i.theme === t));
    const t = open.reduce((a, b) => (g.pulls[b] > g.pulls[a] ? b : a));
    if (g.pulls[t] > 0.75) ask(s, { kind: 'interest', subject: null, question: null, theme: t });
  }
}
export function ask(s: SimState, w: Omit<Want, 'id' | 'since'>): void {
  const g = s.growth;
  g.want = { ...w, id: g.nextId++, since: s.hours };
}

/** Take up a new interest, by the suggested name if there is a usable one. */
export function take(s: SimState, r: Rng, theme: Theme, offered: { name: string; questions: string[] } | null, mark: Mark): void {
  const g = s.growth;
  const known = [...g.past, ...g.interests.map((i) => i.name)];
  const own = SUBJECTS[theme].filter((n) => !known.includes(n));
  const name = offered && !known.includes(offered.name) ? offered.name : own[Math.floor(r.next() * own.length)];
  g.lastInterest = s.hours;
  g.pulls[theme] *= 0.4;
  if (!name) return;
  const questions = offered && offered.name === name && offered.questions.length ? offered.questions : [`What are ${name}?`, `How ${name} are made`, `The history of ${name}`];
  g.interests.push({ name, theme, heat: 0.55, since: s.hours, facts: [], questions: questions.slice(0, 4), tries: 0 });
  g.past = [...g.past, name].slice(-60);
  g.itch = clamp(g.itch + 0.2);
  mark('interest', name, `He has become fascinated by ${name}.`, 0.35);
}

// ---- Finding things out ------------------------------------------------------------------------
/** The interest he would look up next, if there is one with a question left. */
export function curiousAbout(s: SimState): Interest | null {
  if (s.hours - s.growth.lastStudy < G.hoursBetweenStudies) return null;
  return s.growth.interests.filter((i) => i.questions.length > 0 && i.facts.length < 8).sort((a, b) => b.heat - a.heat)[0] ?? null;
}
function studied(s: SimState): void {
  const g = s.growth;
  const w = g.want?.kind === 'research' ? g.want : null;
  g.lastStudy = s.hours;
  g.itch = clamp(g.itch + 0.12);
  if (!w) return;
  // Nothing came back in time. He leaves the question for another day, twice.
  g.want = null;
  const i = g.interests.find((x) => x.name === w.subject);
  if (i && ++i.tries >= 2) { i.questions.shift(); i.tries = 0; }
}
export function discovered(s: SimState, w: Want, facts: readonly Fact[], mark: Mark): void {
  const g = s.growth;
  const i = g.interests.find((x) => x.name === w.subject);
  if (!i || facts.length === 0) return;
  const fresh = facts.filter((f) => !i.facts.some((k) => k.text === f.text)).slice(0, 3);
  i.questions = i.questions.filter((q) => q !== w.question);
  i.tries = 0;
  if (fresh.length === 0) return;
  i.facts = [...i.facts, ...fresh].slice(-8);
  i.heat = clamp(i.heat + 0.15);
  g.itch = clamp(g.itch + 0.35);
  mark('learned', `${i.name}|${fresh[0]!.text}`, `He looked up ${i.name} and learned something: ${fresh[0]!.text}`, 0.35);
}

// ---- Inventing things to do ------------------------------------------------------------------
export const readyToPonder = (s: SimState): boolean => s.growth.restless >= 1 && s.hours - s.growth.lastPastime > G.hoursBetweenPastimes;
function drop(s: SimState, p: Pastime): void {
  const g = s.growth;
  g.pastimes.splice(g.pastimes.indexOf(p), 1);
  delete g.liking[`own:${p.id}`];
  delete s.lastDone[`own:${p.id}`];
}
function pondered(s: SimState, r: Rng, mark: Mark): void {
  const g = s.growth;
  if (g.want?.kind === 'pastime') g.want = null;
  const n = g.notion ?? dream(s, r);
  g.notion = null;
  g.restless = 0;
  g.lastPastime = s.hours;
  if (!n) return;
  // He can only keep so many going. The one he likes least is forgotten.
  const liked = (p: Pastime): number => g.liking[`own:${p.id}`] ?? 0;
  if (g.pastimes.length >= G.maxPastimes) drop(s, g.pastimes.reduce((a, b) => (liked(b) < liked(a) ? b : a)));
  g.pastimes.push({ ...n, id: g.nextId++, made: s.hours, times: 0 });
  mark('invented', n.name, `He invented something new to do, and called it ${n.name}.`, 0.6);
}
function played(s: SimState, d: Doing, mark: Mark): void {
  const p = pastime(s.growth, d.thing);
  if (!p) return;
  p.times++;
  // Not every invention is a good one, and he is allowed to notice.
  if (p.times >= 4 && (s.growth.liking[`own:${p.id}`] ?? 0) < 0) { drop(s, p); mark('dropped', p.name, `He has given up on ${p.name}.`, -0.05); }
}

// ---- Making things --------------------------------------------------------------------------------
export const creation = (s: SimState, id: number | null | undefined): Creation | null => s.growth.creations.find((c) => c.id === id) ?? null;
export const readyToPlan = (s: SimState): boolean => !s.growth.project && s.growth.itch >= 1 && s.hours - s.growth.lastPlan > G.hoursBetweenPlans;
/** Enough in his pockets to get on with it? */
export const canBuild = (s: SimState): boolean => { const g = s.growth; return !!g.project && MATERIALS.some((m) => g.project!.needs[m] > 0 && g.stuff[m] > 0); };
/** How much an unfinished thing nags at him: not at all for a day, and as much as it ever will after a week. */
export const nagging = (s: SimState): number => (s.growth.project ? clamp((s.hours - Math.max(s.growth.project.began, s.lastDone.build ?? 0) - 24) / 144) : 0);
/** Whether he has put anything into it yet. */
export const begun = (p: Project): boolean => MATERIALS.reduce((n, m) => n + p.needs[m], 0) < p.total;
export const shortOfStuff = (s: SimState): boolean => { const g = s.growth; return wantsSticks(s) || wantsHandle(s) || (g.project ? MATERIALS.some((m) => g.project!.needs[m] > g.stuff[m]) : MATERIALS.reduce((n, m) => n + g.stuff[m], 0) < 8); };

function planned(s: SimState, r: Rng, mark: Mark): void {
  const g = s.growth;
  if (g.want?.kind === 'design') g.want = null;
  const hottest = [...g.interests].sort((a, b) => b.heat - a.heat)[0] ?? null;
  const dearest = [...g.creations].sort((a, b) => b.love - a.love)[0];
  // Useful things are worth making again, but a fifth swing is less use than a first lamp.
  const drawn = Object.fromEntries(POWERS.map((k) => [k, g.leaning[k] / square(1 + g.creations.filter((c) => c.powers.includes(k)).length)])) as Record<Power, number>;
  const design = g.idea ?? invent(r, drawn, hottest?.name ?? null, dearest && dearest.love > 0.3 && r.next() < 0.4 ? dearest.design : null);
  // No two things in one small village may share a name.
  const taken = g.creations.map((c) => c.design.name);
  const plainName = design.name.replace(/^The /, '');
  for (const word of ['Second', 'Better', 'Newest', 'Other', 'Final']) if (taken.includes(design.name)) design.name = `The ${word} ${plainName}`.slice(0, 40);
  g.idea = null;
  g.itch = 0;
  g.lastPlan = s.hours;
  // Only so much fits in one small village. The least loved thing makes way, and he keeps the bits.
  if (g.creations.length >= G.maxCreations) {
    const least = g.creations.reduce((a, b) => (b.love - b.wear < a.love - a.wear ? b : a));
    scrap(g, least);
    mark('undone', least.design.name, `He took apart ${least.design.name} to use the bits.`, 0);
  }
  const at = findSite(s, r, design);
  if (!at) return;
  const needs = cost(design.parts);
  g.project = { design, ...at, needs, total: MATERIALS.reduce((n, m) => n + needs[m], 0), began: s.hours };
  g.rev++;
}
function scrap(g: Growth, c: Creation): void {
  const bits = cost(c.design.parts);
  for (const m of MATERIALS) g.stuff[m] = Math.min(G.pocket, g.stuff[m] + Math.floor(bits[m] / 2));
  g.creations.splice(g.creations.indexOf(c), 1);
  delete g.liking[`use:${c.id}`];
  g.rev++;
}
function worked(s: SimState, r: Rng, mark: Mark): void {
  const g = s.growth;
  const p = g.project;
  if (!p) return;
  let hands = 3 + Math.round(g.skills.building * 5);
  for (const m of MATERIALS) while (hands > 0 && p.needs[m] > 0 && g.stuff[m] > 0) { p.needs[m]--; g.stuff[m]--; hands--; }
  g.rev++;
  if (MATERIALS.some((m) => p.needs[m] > 0)) return;
  const quality = clamp(0.35 + g.skills.building * 0.55 + r.range(-0.08, 0.12) - (balanced(p.design.parts) ? 0 : 0.2), 0.12);
  g.creations.push({ id: g.nextId++, design: p.design, powers: powers(p.design.parts), x: p.x, y: p.y, made: s.hours, quality, wear: 0, uses: 0, fans: [], stock: 0, love: 0.2 });
  g.project = null;
  g.pulls.making = clamp(g.pulls.making + 0.3, 0, 1.5);
  mark('made', p.design.name, `He finished making ${p.design.name}${quality < 0.4 ? ', and it wobbles' : ''}.`, 0.7);
}

const square = (v: number): number => v * v;
const FIXED: readonly Pt[] = [...LAMPS, ...BENCHES, TELESCOPE];
/** Somewhere off the lanes with room for it, near a place he likes, or near something it would go well with. */
export function findSite(s: SimState, r: Rng, design: Design): Pt | null {
  const kinds = powers(design.parts);
  const half = Math.max(24, ...design.parts.map((p) => Math.abs(p.x) + p.w / 2));
  const keep: Pt[] = [...Object.values(SPOTS), ...Object.values(DOORS), ...VILLAGERS.flatMap((v) => v.day.map((slot) => slot[1]))];
  let best: Pt | null = null;
  let most = -Infinity;
  for (let i = 0; i < 260; i++) {
    const p = { x: Math.round(r.range(150, WORLD.w - 150)), y: Math.round(r.range(240, WORLD.h - 100)) };
    const lane = pathDistance(p);
    if (lane < half * 0.6 + 34 || lane > 210) continue;
    if (![-1, -0.5, 0, 0.5, 1].every((k) => walkable({ x: p.x + k * half, y: p.y }) && walkable({ x: p.x + k * half, y: p.y + 20 }))) continue;
    // Never in front of a building, or on top of a spot somebody uses.
    if (PLACES.some((q) => ['house', 'library', 'bakery', 'cafe', 'garden', 'market'].includes(q.id) && p.x > q.clear.x - half && p.x < q.clear.x + q.clear.w + half && p.y > q.clear.y && p.y < q.clear.y + q.clear.h + 40)) continue;
    if (keep.some((q) => Math.abs(q.x - p.x) < half + 26 && q.y < p.y + 30 && q.y > p.y - 95)) continue;
    if (s.growth.creations.some((c) => hypot(c.x - p.x, c.y - p.y) < 135)) continue;
    // Not where a tree would hide it, nor on top of the lamps, benches and telescope.
    if (Math.abs(p.x - OAK.x) < 150 + half && p.y > OAK.y - 290 && p.y < OAK.y + 20) continue;
    if (PLANTS.some((t) => t.kind !== 'bush' && Math.abs(t.x - p.x) < half + 48 && p.y < t.y + 6 && p.y > t.y - 135)) continue;
    if (FIXED.some((q) => Math.abs(q.x - p.x) < half + 34 && Math.abs(q.y - p.y) < 70)) continue;
    let score = r.next() * 0.5 - lane / 400;
    for (const q of PLACES) score += Math.max(0, 1 - hypot(q.x - p.x, q.y - p.y) / 420) * (0.35 + (s.placeLove[q.id] ?? 0));
    for (const c of s.growth.creations) if (goesWith(kinds, c.powers)) score += Math.max(0, 1 - hypot(c.x - p.x, c.y - p.y) / 320) * 0.8;
    if (score > most) { most = score; best = p; }
  }
  return best;
}

/** Pairs that make each other better when they stand close together. */
const PAIRS: readonly (readonly [Power, Power])[] = [['seat', 'light'], ['seat', 'chime'], ['seat', 'roof'], ['seat', 'spin'], ['grow', 'basin'], ['swing', 'seat'], ['light', 'show']];
const goesWith = (a: readonly Power[], b: readonly Power[]): boolean => PAIRS.some(([p, q]) => (a.includes(p) && b.includes(q)) || (a.includes(q) && b.includes(p)));

// ---- Using them ------------------------------------------------------------------------------------------
type Gains = Partial<Record<Need, number>>;
/** What it would do for him this minute, given the hour, the weather and whatever stands around it. */
export function usefulness(s: SimState, c: Creation): Gains {
  const hour = s.hours % 24;
  const dark = hour > 19 || hour < 5.5;
  const near = s.growth.creations.filter((o) => o !== c && hypot(o.x - c.x, o.y - c.y) < 240).flatMap((o) => o.powers);
  const all = new Set<Power>([...c.powers, ...near]);
  const own = new Set(c.powers);
  const sum: Record<Need, number> = { hunger: 0, energy: 0, fun: 0, social: 0, comfort: 0, curiosity: 0 };
  if (own.has('seat')) { sum.comfort += 0.24; sum.energy += 0.04; if (all.has('chime') || all.has('basin')) sum.comfort += 0.08; if (all.has('light') && dark) sum.comfort += 0.1; }
  if (own.has('swing')) sum.fun += 0.42;
  if (own.has('roof')) sum.comfort += s.weather.kind === 'rain' ? 0.4 : 0.08;
  if (own.has('light')) { sum.comfort += dark ? 0.14 : 0; sum.curiosity += dark ? 0.16 : 0; }
  if (own.has('grow')) { sum.hunger += Math.min(0.36, c.stock * 0.18); sum.curiosity += 0.08; }
  if (own.has('spin')) sum.fun += s.weather.kind === 'sun' ? 0.14 : 0.24;
  if (own.has('chime')) { sum.fun += 0.14; sum.comfort += 0.08; }
  if (own.has('basin')) { sum.comfort += 0.1; sum.fun += 0.1; }
  if (own.has('show')) sum.curiosity += 0.16;
  // Company is a power no single thing has: somebody else has to be there.
  if (s.neighbours.some((n) => n.visit?.thing === c.id && !n.walking)) sum.social += 0.35;
  const works = (0.45 + c.quality * 0.7) * (1 - 0.7 * c.wear);
  return Object.fromEntries(Object.entries(sum).filter(([, v]) => v > 0).map(([k, v]) => [k, v * works]));
}

const POSE_FOR: Record<Power, 'sit' | 'cheer' | 'stargaze' | 'peer' | 'eat' | 'sniff' | 'dig'> = { swing: 'cheer', seat: 'sit', grow: 'eat', basin: 'dig', light: 'stargaze', spin: 'peer', chime: 'peer', roof: 'sit', show: 'peer' };
const DOING: Record<Power, string> = { swing: 'swinging on', seat: 'sitting on', grow: 'nibbling from', basin: 'splashing in', light: 'sitting by', spin: 'watching', chime: 'ringing', roof: 'sitting under', show: 'admiring' };
/** The activity he is really doing: for his own things it depends on the thing. */
export function actOf(s: SimState, id: string, thing: number | null | undefined): Activity {
  const base = activity(id);
  if (id === 'aim') return aimAct(s, base);
  if (BOT_ACTS.has(id)) return botAct(s, base);
  if (id === 'kite' || id === 'fly') return kiteAct(s, base);
  if (id === 'vigil') return vigilAct(s, base);
  if (id === 'code') { const p = buggy(s.growth); return p ? { ...base, label: `looking for the mistake in ${p.name}` } : base; }
  if (id === 'build' && s.growth.project) return { ...base, label: `building ${s.growth.project.design.name}` };
  if (id === 'study') { const i = curiousAbout(s) ?? s.growth.interests[0]; return i ? { ...base, label: `reading up on ${i.name}` } : base; }
  if (id === 'own') { const p = pastime(s.growth, thing); return p ? asActivity(base, p) : base; }
  if (id !== 'use' && id !== 'mend') return base;
  const c = creation(s, thing);
  if (!c) return base;
  if (id === 'mend') return { ...base, label: `mending ${c.design.name}` };
  const lead = (['grow', 'swing', 'seat', 'basin', 'light', 'chime', 'spin', 'roof', 'show'] as const).find((p) => c.powers.includes(p) && (p !== 'grow' || c.stock >= 1)) ?? 'show';
  return {
    ...base, label: `${DOING[lead]} ${c.design.name}`, gain: usefulness(s, c),
    steps: [{ ...base.steps[0]!, pose: POSE_FOR[lead], think: [`I made this. ${lead === 'show' ? 'Look at it.' : 'It works!'}`, `${c.design.name}. Good name.`, c.quality < 0.45 ? 'It wobbles. That’s character.' : 'Very sturdy. Very me.'] }],
  };
}
function used(s: SimState, r: Rng, d: Doing): void {
  const c = creation(s, d.thing);
  if (!c) return;
  const before = Object.values(usefulness(s, c)).reduce((a, b) => a + b, 0);
  if (c.powers.includes('grow') && c.stock >= 1) c.stock = Math.max(0, c.stock - 2);
  c.uses++;
  c.love = clamp(c.love + (before - 0.25) * 0.12);
  c.wear = clamp(c.wear + 0.012 * (1.3 - c.quality) * r.range(0.6, 1.4));
  for (const p of c.powers) s.growth.leaning[p] = clamp(s.growth.leaning[p] + (before - 0.25) * 0.1, 0.25, 3);
}
/** Something he could mend it with. */
export function spare(g: Growth, c: Creation): Material | null {
  const bits = cost(c.design.parts);
  return MATERIALS.find((m) => bits[m] > 0 && g.stuff[m] > 0) ?? null;
}
export const needsMending = (s: SimState): Creation | null =>
  s.growth.creations.filter((c) => c.wear > 0.4 && spare(s.growth, c)).sort((a, b) => b.love + b.wear - a.love - a.wear)[0] ?? null;
export const roofs = (s: SimState): Creation[] => s.growth.creations.filter((c) => c.powers.includes('roof') && c.wear < 0.85);

function weather(s: SimState, r: Rng, mark: Mark): void {
  const g = s.growth;
  const rain = s.weather.kind === 'rain';
  for (const c of [...g.creations]) {
    const before = c.wear;
    c.wear += ((rain ? 2.4 : 1) * (1.5 - c.quality)) / (G.lifeInDays * 24);
    c.love *= 0.9995;
    if (c.powers.includes('grow')) {
      const watered = rain || g.creations.some((o) => o.powers.includes('basin') && hypot(o.x - c.x, o.y - c.y) < 240);
      if (c.stock < 4 && r.next() < (watered ? 0.14 : 0.07)) c.stock++;
    }
    if (c.wear >= 1) { scrap(g, c); mark('broke', c.design.name, `${c.design.name} finally fell to bits.`, -0.3); }
    else if (Math.floor(before * 4) !== Math.floor(c.wear * 4)) g.rev++;
  }
}

// ---- The neighbours make up their own minds about it all -----------------------------------------------
const TASTES: Record<VillagerId, readonly Power[]> = { marnie: ['grow', 'seat', 'chime'], otto: ['seat', 'light', 'show'], wren: ['grow', 'basin', 'spin'], fergus: ['basin', 'seat', 'swing'], tam: ['swing', 'spin', 'light'] };
/** Where a neighbour with nothing on might wander over to. */
export function tempts(s: SimState, id: VillagerId, from: Pt, r: Rng): Creation | null {
  const rain = s.weather.kind === 'rain';
  let best: Creation | null = null;
  let most = rain ? 0 : 0.55;
  for (const c of s.growth.creations) {
    const far = hypot(c.x - from.x, c.y - from.y);
    if (far > (rain ? 280 : 520) || c.wear > 0.85 || s.neighbours.some((n) => n.id !== id && n.visit?.thing === c.id)) continue;
    if (rain && !c.powers.includes('roof')) continue;
    const pull = c.powers.filter((p) => TASTES[id].includes(p)).length * 0.5 + c.quality * 0.4 + (rain ? 1 : 0) - far / 900 + r.next() * 0.4;
    if (pull > most) { most = pull; best = c; }
  }
  return best;
}
export function visited(s: SimState, id: VillagerId, name: string, c: Creation, mark: Mark): void {
  c.uses++;
  c.love = clamp(c.love + 0.03);
  if (c.powers.includes('grow') && c.stock > 0) c.stock--;
  for (const p of c.powers) s.growth.leaning[p] = clamp(s.growth.leaning[p] + 0.03, 0.25, 3);
  if (c.fans.includes(id)) return;
  c.fans.push(id);
  s.spirits = clamp(s.spirits + 0.25, -1);
  mark('fan', `${c.design.name}|${name}`, `${name} tried out ${c.design.name}.`, 0.45);
}

export const useOptions = (s: SimState): Creation[] => s.growth.creations.filter((c) => c.wear < 0.95 && Object.keys(usefulness(s, c)).length > 0);
export const asTheme = (v: unknown): Theme | null => (THEMES.includes(v as Theme) ? (v as Theme) : null);
export const tidyName = (v: unknown): string | null => plain(v, 32)?.replace(/[.!?…"“”]+/g, '').trim().toLowerCase() || null;
