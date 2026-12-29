/**
 * Sourdough, which he wished for. Marnie has put a jar out on a crate by the bakery with something alive in it, and
 * nobody mentions it. If he cares about sourdough he may see what it is for. It lives by his front door after that, and
 * wants feeding. Dough takes as long as it takes, and that depends on the jar and the weather. He only knows how long he
 * waited last time and what came out. A good loaf is for somebody: it makes it easier to go round, and settles nothing.
 */
import { hypot } from './exact';
import type { Mark } from './growth';
import { riftWith, soften, warm } from './heart';
import type { Rng } from './rng';
import type { SimState } from './state';
import type { Pt } from './town';
import { villager, type VillagerId } from './villagers';

/** Where the jar was left, and where it lives once it is his. */
export const CRATE: Pt = { x: 1188, y: 520 };
export const SILL: Pt = { x: 352, y: 536 };
export const NAMES = ['Gerald', 'Bubbles', 'Mister Gloop', 'Doris', 'Clive'] as const;

export interface Jar {
  since: number; name: (typeof NAMES)[number];
  /** How much it has left to eat. Over 1 it has been given too much. */
  food: number;
  /** How lively it is, 0 to 1. It never quite goes out. */
  life: number;
  /** It went flat and grey, and he has seen it. */
  flat: boolean;
}
export interface Dough { since: number; life: number; /** 1 is just right. */ rise: number }
export interface Loaf { rise: number; waited: number; q: number; burnt: boolean; hours: number }
export interface Sourdough {
  /** Whether he has noticed the jar. */
  found: boolean;
  jar: Jar | null;
  /** How it was after he last saw to it, so that he can tell what came of that. */
  last: { fed: 'fed' | 'overfed' | 'looked'; life: number } | null;
  dough: Dough | null;
  /** How many hours he thinks dough wants. He is not a patient animal, so this starts out wrong. */
  wait: number;
  /** Loaves in a row that nobody would want. */
  flops: number;
  loaves: Loaf[]; known: { key: string; text: string }[]; seen: number; baked: number;
  /** A loaf good enough to take to somebody, and who has had some. */
  share: { at: number; q: number } | null; fed: VillagerId[];
}
export const newSourdough = (): Sourdough => ({ found: false, jar: null, last: null, dough: null, wait: 4, flops: 0, loaves: [], known: [], seen: 0, baked: 0, share: null, fed: [] });

const unit = (v: number): number => Math.max(0, Math.min(1, v));
const NAMED = /\bsourdough\b/i;
const keen = (s: SimState): boolean => [...s.growth.interests.map((i) => i.name), ...s.growth.past].some((n) => NAMED.test(n));
const knows = (b: Sourdough, key: string): boolean => b.known.some((k) => k.key === key);
const HUNGRY = 0.3;
const EMPTY = 0.1;
/** Dough is ready between these two. */
const READY = 0.8;
const OVER = 1.25;
/** After this many bad ones he would sooner ask. */
const STUCK = 3;
/** Bread is for sharing while it is still worth sharing. */
const KEEPS = 30;

export const canFetch = (s: SimState): boolean => { const b = s.growth.sourdough; return b.found && !b.jar; };
export const canFeed = (s: SimState): boolean => !!s.growth.sourdough.jar;
/** Once he has had one go over in the night, he starts in the morning. */
export const canKnead = (s: SimState): boolean => { const b = s.growth.sourdough; return !!b.jar && !b.dough && !b.share && b.jar.life > 0.42 && b.jar.food > EMPTY && (!knows(b, 'late') || s.hours % 24 < 11); };
/** Until somebody shows him how to tell, he goes by the clock. */
export const canLoaf = (s: SimState): boolean => { const b = s.growth.sourdough; return !!b.dough && (knows(b, 'poke') ? b.dough.rise >= READY + 0.08 : s.hours - b.dough.since >= b.wait); };
export const peckish = (s: SimState): boolean => { const j = s.growth.sourdough.jar; return !!j && j.food < HUNGRY; };
/** He has made one doormat too many, and there is somebody who would know. */
export const stuck = (s: SimState): boolean => { const b = s.growth.sourdough; return b.flops >= STUCK && !knows(b, 'poke') && !riftWith(s, 'marnie') && s.lost?.who !== 'marnie'; };
/** Whether he has bread for this one. */
export const hasLoafFor = (s: SimState, who: VillagerId): boolean => !!s.growth.sourdough.share && who !== s.lost?.who;

/** Once an hour, whether he is there or not. Nothing here is luck, so that he can learn from it. */
export function bubble(s: SimState): void {
  const b = s.growth.sourdough;
  const hour = s.hours % 24;
  const warmth = { sun: 1, cloud: 0.8, fog: 0.6, rain: 0.55, snow: 0.5 }[s.weather.kind] * (hour > 6 && hour < 20 ? 1 : 0.6);
  const j = b.jar;
  if (j) {
    j.food = Math.max(0, j.food - 0.034 * warmth);
    j.life = Math.max(0.03, unit(j.life + (j.food > EMPTY ? 0.014 * warmth * (j.food > 1 ? 0.3 : 1) : -0.008)));
  }
  if (b.dough) b.dough.rise = Math.min(2.5, b.dough.rise + 0.16 * warmth * (0.4 + 0.6 * b.dough.life));
  if (b.share && s.hours - b.share.at > KEEPS) b.share = null;
}

export const jarText = (j: Jar): string => (j.life < 0.1 ? 'flat and grey, with one bubble if you wait' : j.food < EMPTY ? 'sunk down, and smelling sharp' : j.life > 0.65 ? 'right up to the lid and full of bubbles' : 'bubbling a bit');
export const loafText = (t: Loaf): string => (t.burnt ? 'a black one' : t.rise < 0.45 ? 'a brick' : t.rise < READY ? 'a small, heavy loaf' : t.rise > 1.6 ? 'something like a doormat' : t.rise > OVER ? 'a wide, flat loaf' : t.q >= 5 ? 'a loaf with a crust that sings' : t.q === 4 ? 'a proper round loaf' : 'a real loaf');

type Think = (line: string) => void;
/** Nobody tells him that it is there. */
export function spotJar(s: SimState, mark: Mark): string | null {
  const b = s.growth.sourdough;
  const at = s.body;
  if (b.found || at.inside || at.pose === 'sleep' || !keen(s) || hypot(at.x - CRATE.x, at.y - CRATE.y) > 130) return null;
  b.found = true;
  mark('aimed', 'There’s a jar on a crate by the bakery with something in it, and the something is BREATHING. It’s what sourdough starts from. It’s been put outside. Nobody puts out a thing they still want.', 'He found a jar of sourdough starter on a crate outside the bakery.', 0.5);
  return 'That jar just went “blip”. …Hello?';
}
export function fetchJar(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const b = s.growth.sourdough;
  if (!canFetch(s)) return;
  const name = NAMES[Math.floor(r.next() * NAMES.length)]!;
  b.jar = { since: s.hours, name, food: 0.2, life: 0.3, flat: false };
  think(`You live here now. Your name is ${name}.`);
  mark('aimed', `I carried the jar home with both arms. It’s called ${name}. It’s flour and water and it’s alive, and it has to be fed, like me. I’ve told ${name} that we’re going to make bread.`, `He took home a jar of sourdough starter and called it ${name}.`, 0.6);
}

/** What he can say for certain about the jar, from how it was last time and how it is now. */
function learnJar(b: Sourdough, j: Jar): string | null {
  const found = (key: string, text: string): string | null => { if (knows(b, key)) return null; b.known.push({ key, text }); return text; };
  if (!b.last) return null;
  if (j.food < EMPTY) return found('hungry', 'When it sinks and smells sharp, it isn’t cross. It’s hungry.');
  if (b.last.fed === 'overfed') return found('over', 'If I feed it when it isn’t hungry, it goes thin and sulks. I’d never have guessed that about anybody.');
  if (b.last.fed === 'fed' && j.life > b.last.life + 0.1) return found('fed', 'Give it its breakfast, leave it alone, and it climbs up the jar.');
  return null;
}
export function feed(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const b = s.growth.sourdough;
  const j = b.jar;
  if (!j) return;
  const { skills } = s.growth;
  const lesson = learnJar(b, j);
  b.seen++;
  skills.noticing = Math.min(1, skills.noticing + 0.004);
  for (const i of s.growth.interests) if (NAMED.test(i.name)) i.heat = Math.min(1, i.heat + 0.05);
  const flat = j.life < 0.1 && !j.flat;
  const back = j.flat && j.life > 0.3;
  if (flat) j.flat = true;
  if (back) j.flat = false;

  // Until he knows better he feeds it because he would like to be fed.
  const hungry = j.food < HUNGRY;
  let fed: NonNullable<Sourdough['last']>['fed'] = 'looked';
  if (hungry ? r.next() < (knows(b, 'hungry') ? 1 : 0.75) : !knows(b, 'over') && r.next() < 0.4) {
    fed = j.food > 0.55 ? 'overfed' : 'fed';
    if (fed === 'overfed') j.life = Math.max(0.03, j.life - 0.12);
    j.food = Math.min(1.3, j.food + 0.7);
  }
  b.last = { fed, life: j.life };
  s.spirits = Math.max(-1, Math.min(1, s.spirits + (flat ? -0.12 : back ? 0.2 : 0.03)));
  think(flat ? `${j.name}? …Blip if you can hear me.` : back ? `${j.name}! You’re BUBBLING!` : fed === 'overfed' ? 'You didn’t ask, but I could tell.' : fed === 'fed' ? `Flour for you, ${j.name}. None for me. A bit for me.` : `Morning, ${j.name}. You look ${j.life > 0.5 ? 'well' : 'thoughtful'}.`);
  if (flat && b.known.some((k) => k.key === 'back')) mark('aimed', `${j.name} went flat again. I know what to do this time. Flour, water, and coming back tomorrow.`, `${j.name}, his sourdough starter, went flat again.`, -0.15);
  else if (flat) mark('aimed', `${j.name} has gone flat. No bubbles. I forgot that somebody else gets hungry too. I’ve put some flour in and said sorry, and I’m going to keep coming.`, `His sourdough starter, ${j.name}, went flat because he forgot to feed it.`, -0.3);
  else if (back && knows(b, 'back')) think('There you are again.');
  else if (back) {
    b.known.push({ key: 'back', text: 'It’s never quite gone. If I keep turning up with flour, it comes back.' });
    mark('aimed', `${j.name} is BACK. There was one bubble, and then there were lots. You can forget somebody and still come back and put it right, if you keep turning up with flour.`, `He brought ${j.name}, his sourdough starter, back to life.`, 0.7);
  }
  else if (lesson) mark('aimed', `News of ${j.name}. ${lesson}`, `He learned something about sourdough: ${lesson[0]!.toLowerCase()}${lesson.slice(1)}`, 0.25);
}

export function knead(s: SimState, mark: Mark, think: Think): void {
  const b = s.growth.sourdough;
  const j = b.jar;
  if (!canKnead(s) || !j) return;
  b.dough = { since: s.hours, life: j.life, rise: 0 };
  j.food = Math.max(0, j.food - 0.25);
  think('Now you sit there and get bigger. I’ll sit here and not look.');
  if (b.baked === 0) mark('aimed', `I’ve made my first dough. It’s flour, water, salt and a spoonful of ${j.name}. Now I have to WAIT, which isn’t in the list of things I put in.`, 'He made sourdough for the first time, and has to wait for it to rise.', 0.35);
}

/** For somebody who has had some before. */
const AGAIN = [
  '{who} and I shared a loaf. I had the crusty end. There are two ends, so it works out.',
  'I took {who} some bread. We didn’t need plates. We didn’t need to talk much either.',
  '{who} saw me coming with a loaf and was already moving over. That’s a nice thing to have happen to you.',
  '{who} and I had bread. {who} saved me the middle, and I’d been saving it for {who}, so it went round twice.',
  'I had a whole loaf and I gave {who} the bigger half. I measured. It was hard.',
] as const;
const POKE = 'You poke it. If the dent comes back slowly, it’s ready. If it jumps back, wait. Marnie showed me.';
/** What he can say for certain about bread. */
function learnLoaf(b: Sourdough, t: Loaf): string | null {
  const found = (key: string, text: string): string | null => { if (knows(b, key)) return null; b.known.push({ key, text }); return text; };
  // The same wait, and not the same bread. Then it wasn't the waiting.
  const twin = b.loaves.find((o) => !o.burnt && Math.abs(o.waited - t.waited) < 1.5 && Math.abs(o.rise - t.rise) > 0.25);
  if (twin && !knows(b, 'weather')) return found('weather', 'I waited just as long as another time and it came out different. Dough goes by how warm it is. It can’t read a clock.');
  if (t.rise < READY) return found('early', 'If I bake it before it’s puffed up, I get a brick. The waiting is part of the recipe.');
  if (t.rise > OVER) return found('late', 'If I leave it too long, it gets tired and falls down. So there’s a right time, and it doesn’t shout when it comes. I’ll start in the morning, when I can keep an eye on it.');
  return null;
}
export function bakeLoaf(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const b = s.growth.sourdough;
  const d = b.dough;
  if (!d) return;
  const { skills } = s.growth;
  b.dough = null;
  const waited = s.hours - d.since;
  const burnt = r.next() < 0.2 * (1 - skills.cooking);
  const right = d.rise >= READY && d.rise <= OVER;
  const q = burnt ? 0 : right ? 3 + (d.life > 0.65 ? 1 : 0) + (skills.cooking > 0.4 ? 1 : 0) : d.rise < 0.45 || d.rise > 1.6 ? 0 : d.rise < READY ? 1 : 2;
  const t: Loaf = { rise: d.rise, waited, q, burnt, hours: s.hours };
  const first = right && !burnt && !b.loaves.some((x) => x.q >= 3);
  const best = b.loaves.reduce((m, x) => Math.max(m, x.q), 0);
  const lesson = burnt ? null : learnLoaf(b, t);
  b.loaves = [...b.loaves, t].slice(-20);
  b.baked++;
  // All he has to go on is how long it was. Next time a bit more, or a bit less.
  if (!burnt && !right) b.wait = d.rise < READY ? Math.min(14, Math.max(b.wait, waited) + 2) : Math.max(3, Math.min(b.wait, waited) - 1);
  b.flops = right ? 0 : b.flops + (burnt ? 0 : 1);
  skills.cooking = Math.min(1, skills.cooking + 0.012);
  for (const i of s.growth.interests) if (NAMED.test(i.name)) i.heat = Math.min(1, i.heat + (q >= 3 ? 0.12 : 0.04));
  s.spirits = Math.max(-1, Math.min(1, s.spirits + (q - 2) * 0.05));
  s.needs.hunger = Math.min(1, s.needs.hunger + (q >= 2 ? 0.2 : 0.06));
  if (q >= 3) b.share = { at: s.hours, q };
  const what = loafText(t);
  think(burnt ? 'That’s not a crust. That’s a warning.' : q >= 4 ? 'Shh. Listen. It’s crackling.' : q === 3 ? 'It’s BREAD. It’s actual BREAD.' : d.rise < READY ? 'Knock knock. …That hurt.' : 'It was taller before.');
  if (burnt) mark('aimed', 'My loaf went black on the outside and stayed dough on the inside. I didn’t know it could be both.', 'His loaf burnt.', -0.15);
  else if (first) mark('aimed', `I have made BREAD. Not a brick. It’s ${what} and it’s warm, and I made it out of waiting. It’s too much for one. I think that’s what a loaf is for.`, 'He baked his first good sourdough loaf.', 0.9);
  else if (lesson) mark('aimed', `Bread news. I got ${what}. ${lesson}`, `He learned something about sourdough: ${lesson[0]!.toLowerCase()}${lesson.slice(1)}`, 0.2);
  else if (q >= 4 && q > best) mark('aimed', `Today I baked ${what}. It’s the best one so far. I listened to it for a while.`, `He baked ${what}.`, 0.5);
}

/**
 * He has stopped to see somebody and he has bread with him. If things are awkward it gives him something to hold while he
 * says it, and what they say is still up to them.
 */
export function breakBread(s: SimState, who: VillagerId, mark: Mark, think: Think): void {
  const b = s.growth.sourdough;
  // A baker who sees a loaf like that can't leave it alone.
  if (who === 'marnie' && stuck(s) && !b.share) {
    b.flops = 0;
    b.known.push({ key: 'poke', text: POKE });
    warm(s, who, 0.05);
    think('You just POKE it? All this time?');
    mark('aimed', `I took Marnie the worst of my loaves and put it down, and it went “thud”. Marnie didn’t laugh. We sat on the bakery step and Marnie told me the secret. ${POKE}`, 'He showed Marnie his worst loaf, and Marnie sat with him and explained how to tell when dough is ready.', 0.6);
    return;
  }
  if (!b.share || !hasLoafFor(s, who)) return;
  const hot = s.hours - b.share.at < 5;
  b.share = null;
  const { name } = villager(who);
  const rift = riftWith(s, who);
  const first = !b.fed.includes(who);
  if (first) b.fed.push(who);
  const m = s.folk?.[who];
  if (m) m.thought = { text: who === 'marnie' ? 'That’s my old jar in there. I’d know it anywhere.' : hot ? 'It’s still warm.' : 'He baked this himself?', n: m.thought.n + 1 };
  s.needs.social = Math.min(1, s.needs.social + 0.25);
  s.needs.hunger = Math.min(1, s.needs.hunger + 0.15);
  warm(s, who, 0.05);
  const loaf = hot ? 'a warm loaf' : 'a loaf';
  if (rift) {
    soften(s, who);
    think('I brought bread. I didn’t know what else to bring.');
    mark('aimed', `I took ${name} ${loaf}. We hadn’t got back to normal, after ${rift.about}. I held it out before I could say anything wrong. ${name} took it, and moved up to make room.`, `He took ${name} ${loaf} while things were still awkward between them.`, 0.35);
    return;
  }
  // A baker can't help it.
  if (who === 'marnie' && !knows(b, 'poke')) {
    b.known.push({ key: 'poke', text: POKE });
    think('You just POKE it? All this time?');
    mark('aimed', `Marnie and I sat on the bakery step and shared my loaf. Marnie knocked on the bottom of it and listened. ${POKE}`, 'He shared his bread with Marnie on the bakery step, and Marnie showed him how to tell when dough is ready.', 0.8);
    return;
  }
  think('It’s better with two. I tested it with one.');
  mark('aimed', first ? `I took ${name} ${loaf} and we sat down and had it together, ends first. Nobody said much. It was the good kind of not saying much.` : AGAIN[(b.baked + b.fed.length) % AGAIN.length]!.replaceAll('{who}', name), `He shared his bread with ${name}.`, first ? 0.6 : 0.35);
}
