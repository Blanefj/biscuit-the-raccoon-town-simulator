/**
 * What stays with him. Spirits rise and fall within the hour; this is slower. A day that went worse than he is used to
 * leaves him low for two or three, and a good one leaves him light. Friendships need keeping up, and can be hurt:
 * then it is awkward for a while, and somebody has to go round and put it right. It never gets so low that he stops
 * looking after himself, and it always lifts.
 */
import { exp } from './exact';
import type { Mark } from './growth';
import type { Rng } from './rng';
import type { SimState } from './state';
import { villager, townsfolk, type VillagerId } from './villagers';

/** Whose doing it was. */
export type Side = 'his' | 'theirs';
export interface Rift { at: number; side: Side; /** What it was about, to follow “about”. */ about: string; /** He would sooner keep out of the way until then. */ shy: number; tries: number }
export interface Weight { text: string; value: number; at: number }
export interface Heart {
  /** How the last few days have left him, -1 to 1. */
  tide: number;
  /** How well things usually go, which is what he measures them against. */
  usual: number;
  /** What it is that has stayed with him. */
  on: Weight[];
  rifts: Partial<Record<VillagerId, Rift>>;
  /** When he last had a proper talk with each of them. */
  seen: Partial<Record<VillagerId, number>>;
  /** When he last fell out with anybody, told somebody his troubles, and woke up wrong. */
  fell: number; confided: number; woke: number; mended: number;
}
export const newHeart = (hours: number): Heart => ({ tide: 0, usual: 0.25, on: [], rifts: {}, seen: {}, fell: hours - 48, confided: -999, woke: -999, mended: 0 });

const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const name = (who: VillagerId): string => villager(who).name;
const one = <T>(r: Rng, all: readonly T[]): T => all[Math.floor(r.next() * all.length)]!;
/** Two or three days, and most of it has gone. */
const FADE = 30;
const STAYS = 72;
/** However long it has been, a friend is never a stranger again. */
const FLOOR = 0.4;
/** This long without a proper talk, and a good friend notices. */
const NOTICES = 24 * 5;

// ---- How the days leave him ----------------------------------------------------------------
/** Something has happened. What counts is how it compares with what he is used to, and a hurt counts for more. */
export function stir(s: SimState, value: number, text: string): void {
  if (s.me) return;
  const h = s.growth.heart;
  const d = value - h.usual;
  h.tide = clamp(h.tide + d * (value <= -0.25 ? 0.62 : d < 0 ? 0.08 : value >= 0.5 ? 0.24 : 0.09), -0.8, 0.8);
  h.usual += d * 0.02;
  if (value <= -0.25 || value >= 0.55) h.on = [...h.on.filter((x) => x.text !== text), { text, value, at: s.hours }].slice(-4);
}
/** What weighs on him most, if anything does. */
export const heaviest = (s: SimState): Weight | null => s.growth.heart.on.filter((x) => x.value < 0).sort((a, b) => a.value - b.value)[0] ?? null;
export const isLow = (s: SimState): boolean => !s.me && s.growth.heart.tide < -0.2;
/** How he has been lately, to follow “he’s been” or “I’ve been”. Empty when there is nothing to say. */
export function lately(s: SimState): string {
  const { tide } = s.growth.heart;
  return s.me ? '' : tide < -0.45 ? 'having a hard few days' : tide < -0.2 ? 'a bit low lately' : tide > 0.35 ? 'having a lovely few days' : '';
}

// ---- Friends --------------------------------------------------------------------------------
/** Closer, or not so close. The nearer they are already, the less any one thing adds. */
export function warm(s: SimState, who: VillagerId, by: number): void {
  const f = s.friends[who];
  s.friends[who] = clamp(f + (by > 0 ? by * Math.min(1, (1 - f) * 2) : by));
}
export const riftWith = (s: SimState, who: VillagerId | null | undefined): Rift | null => (who && !s.me && who !== s.lost?.who ? s.growth.heart.rifts[who] ?? null : null);
export const isShy = (s: SimState, r: Rift): boolean => s.hours < r.shy;
/** For the page, and for whoever helps him think. */
export const rifts = (s: SimState): { who: VillagerId; name: string; rift: Rift }[] => townsfolk(s).flatMap((v) => { const rift = riftWith(s, v.id); return rift ? [{ who: v.id, name: v.name, rift }] : []; });

/** It has gone wrong between them. How they feel about him changes too. */
export function upset(s: SimState, who: VillagerId, side: Side, about: string, what: string, note: string, mark: Mark): boolean {
  const h = s.growth.heart;
  if (s.me || who === s.lost?.who || h.rifts[who]) return false;
  h.rifts[who] = { at: s.hours, side, about, shy: s.hours + 18, tries: 0 };
  h.fell = s.hours;
  warm(s, who, -0.12);
  const them = s.folk?.[who];
  if (them) { them.friends['biscuit' as VillagerId] = clamp((them.friends['biscuit' as VillagerId] ?? 0.4) - 0.2); them.spirits = clamp(them.spirits - 0.2, -1); }
  mark('aimed', what, note, -0.45);
  return true;
}
/** They have made it up. */
export function mend(s: SimState, who: VillagerId): void {
  const h = s.growth.heart;
  delete h.rifts[who];
  h.on = h.on.filter((x) => !(x.value < 0 && x.text.includes(name(who))));
  h.mended++;
  warm(s, who, 0.16);
  const them = s.folk?.[who];
  if (them) { them.friends['biscuit' as VillagerId] = clamp((them.friends['biscuit' as VillagerId] ?? 0.4) + 0.25); them.spirits = clamp(them.spirits + 0.3, -1); }
}
/** Whether this could be the time they manage it. Every try helps. */
export const readyToMend = (s: SimState, r: Rng, who: VillagerId, rift: Rift): boolean => r.next() < 0.35 + s.friends[who] * 0.3 + rift.tries * 0.25 - (isShy(s, rift) ? 0.2 : 0);
/** Not this time. */
export function putOff(s: SimState, who: VillagerId): void {
  const r = s.growth.heart.rifts[who];
  if (r) { r.tries++; r.shy = s.hours + 14; }
}
/** A present that went down well doesn't settle it, but it is easier to go round after that. */
export function soften(s: SimState, who: VillagerId): void {
  const r = riftWith(s, who);
  if (r) { r.shy = s.hours; r.tries += 2; }
}

type Think = (line: string) => void;
/** They have been talking. Returns whether that was what the talk was about. */
export function talked(s: SimState, r: Rng, who: VillagerId, mark: Mark, think: Think): boolean {
  const h = s.growth.heart;
  if (s.me || who === s.lost?.who) return false;
  const n = name(who);
  const away = s.hours - (h.seen[who] ?? s.hours);
  h.seen[who] = s.hours;
  const rift = h.rifts[who];
  if (rift) {
    if (readyToMend(s, r, who, rift)) {
      mend(s, who);
      if (rift.side === 'his') mark('aimed', one(r, [
        `I said sorry to ${n} about ${rift.about}. I’d practised it all the way there and then said it in the wrong order. ${n} said it was all right. I think it is.`,
        `${n} and I are friends again. I said sorry about ${rift.about}. We didn’t say anything for a bit, and then ${n} asked if I was hungry.`,
        `I went round and said the sorry I’d been carrying about. It was about ${rift.about}. ${n} had been hoping I’d come. I should have gone sooner.`,
      ]), `He said sorry to ${n} about ${rift.about}, and they made it up.`, 0.7);
      else mark('aimed', one(r, [
        `${n} said sorry about ${rift.about}. I said “about what?” and then I said “yes, all right, that”. We’re friends again.`,
        `I told ${n} that I’d minded about ${rift.about}. Out loud! ${n} hadn’t known. It’s much smaller now that there are two of us holding it.`,
      ]), `He told ${n} that he had minded about ${rift.about}, and they made it up.`, 0.7);
      think(`${n} and me. Back to normal. I feel about a stone lighter.`);
      return true;
    }
    putOff(s, who);
    mark('aimed', rift.side === 'his'
      ? one(r, [`I tried to say sorry to ${n} and it came out as something about the weather. ${n} said “hm”. I’ll try again.`, `${n} isn’t ready to laugh about ${rift.about} yet. I was. I shouldn’t have started with the laughing.`])
      : one(r, [`I went to see ${n} and we were both very polite. I didn’t say that I’d minded about ${rift.about}. I said “lovely day”.`, `I saw ${n} today. Neither of us mentioned ${rift.about}. We didn’t mention it very loudly.`]),
      `He tried to put things right with ${n}, and it didn’t come out as he meant.`, -0.25);
    think('That isn’t how I practised it.');
    return true;
  }
  if (away > NOTICES && s.friends[who] > 0.45 && r.next() < 0.6) {
    const days = Math.round(away / 24);
    upset(s, who, 'his', 'not coming round', one(r, [
      `I hadn’t been to see ${n} for ${days} days. ${n} said it was fine, in the voice that means it isn’t. I’d been thinking about ${n}. I just hadn’t said so to anybody.`,
      `${n} said “oh, it’s you”. Not the good “oh, it’s you”. It’s been ${days} days. I was busy, and I can’t remember what with.`,
      `I had so much to tell ${n}. ${n} had things to tell me too, ${days} days ago, and had told somebody else by now. I don’t like how that felt.`,
    ]), `He hadn’t been to see ${n} for ${days} days, and ${n} minded.`, mark);
    think('Has it been that long? It has. Oh.');
    return true;
  }
  // Troubles are for telling to somebody.
  if (isLow(s) && s.friends[who] > 0.5 && s.hours - h.confided > 20) {
    const it = heaviest(s);
    h.confided = s.hours;
    h.tide *= 0.55;
    h.on = h.on.filter((x) => x !== it);
    warm(s, who, 0.08);
    mark('aimed', one(r, [
      `I told ${n} that I’ve been a bit low. ${n} didn’t try to fix it. We sat there. It got smaller by itself.`,
      `${n} asked how I was and I said “fine”, and ${n} waited. So then I told the truth. It took ages. I feel better.`,
      `I brought ${n} a long face and we shared it out. There was less each. That’s just sums, but it felt like more than sums.`,
      `I didn’t want company, and then ${n} was company, and it was the right idea after all.`,
      `I told ${n} all about it today. ${n} said “that sounds hard”. It was! Nobody had said so.`,
    ]), `He told ${n} that he had been feeling low, and it helped.`, 0.5);
    think(`I’m glad I said it out loud. ${n} is good at listening.`);
    return true;
  }
  // Now and then it just comes out wrong, and more often when he is out of sorts.
  const cross = s.body.mood === 'grumpy' || isLow(s);
  if (s.friends[who] > 0.3 && s.hours - h.fell > 60 && r.next() < (cross ? 0.22 : 0.06)) {
    if (cross || r.next() < 0.5) {
      const [about, what, note] = one(r, [
        ['snapping', `I snapped at ${n}. ${n} only asked if I was all right. I wasn’t, and I was, and I said something sharp. I walked home the long way.`, `He snapped at ${n} when ${n} was only being kind.`],
        ['not listening', `${n} was telling me something that mattered and I was thinking about buns. ${n} stopped halfway. I still don’t know how it ended.`, `He wasn’t listening when ${n} told him something important.`],
        ['laughing', `I laughed at something ${n} said and it wasn’t a joke. ${n} went quiet. I’ve been hearing the quiet all day.`, `He laughed at something ${n} had meant seriously.`],
      ] as const);
      upset(s, who, 'his', about, what, note, mark);
      think('Oh. That came out wrong. That came out REALLY wrong.');
    } else {
      const [about, what, note] = one(r, [
        ['that remark', `${n} said that the things I make are “very… you”. I said thank you. Then I thought about it all the way home, and I don’t think it was a thank-you sort of thing.`, `${n} said something about the things he makes, and it hurt his feelings.`],
        ['being forgotten', `${n} had a lovely long chat with somebody else about a thing I’d wanted to be asked about. I was standing right there. I’m quite noticeable.`, `${n} forgot to ask him along, and he minded.`],
      ] as const);
      upset(s, who, 'theirs', about, what, note, mark);
      think('I don’t mind. …I do, though.');
    }
    return true;
  }
  return false;
}

// ---- While time goes by ---------------------------------------------------------------------
/** Once an hour. */
export function pulse(s: SimState, r: Rng, mark: Mark): void {
  const h = s.growth.heart;
  h.tide *= exp(-1 / FADE);
  h.on = h.on.filter((x) => s.hours - x.at < STAYS);
  for (const v of townsfolk(s)) {
    if (v.id === s.lost?.who) continue;
    // Whatever it was about, it isn't about that any more. And nobody can drop in on someone the well has.
    if (s.calling?.taken.some((x) => x.who === v.id)) { h.seen[v.id] = s.hours; delete h.rifts[v.id]; continue; }
    const f = s.friends[v.id];
    // Friendship keeps for a day or two. After that it wants looking after.
    const since = s.hours - (h.seen[v.id] ??= s.hours);
    if (f > FLOOR) s.friends[v.id] = Math.max(FLOOR, f - (since > 36 ? 0.0022 : 0.0004));
    const rift = h.rifts[v.id];
    // Left long enough it stops mattering, though it is never quite made up.
    if (rift && s.hours - rift.at > 24 * 9) {
      delete h.rifts[v.id];
      mark('aimed', `${v.name} and I have stopped being funny with each other. Nobody said sorry. It just wore off. I’d rather we’d said it.`, `Things with ${v.name} went back to normal without anybody mentioning it.`, 0.1);
    }
  }
  if (Math.floor(s.hours % 24) !== 7) return;
  // Some mornings are heavier than others, and it needn't be about anything.
  const morning = (r.next() + r.next() - 1) * 0.3;
  h.tide = clamp(h.tide + morning, -0.8, 0.8);
  if (morning < -0.13 && s.hours - h.woke > 24 * 9) {
    h.woke = s.hours;
    mark('aimed', one(r, ['I woke up heavy today. Nothing’s happened. I looked for a reason and there wasn’t one, so I took it out for a walk.', 'I got up on the wrong side of myself. It wasn’t anybody’s fault. I had to go about like that until it wore off.']), 'He woke up feeling low, for no reason he could find.', -0.1);
  }
}
