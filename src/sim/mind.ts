import { hasToSay } from './talks';
import { dread, entranced, ready, shut } from './calling';
import { canStart, ripe } from './dairy';
import { canFly, canMake, wantsSticks, windFor } from './kite';
import { canPot, canTend, droops } from './bonsai';
import { canAsk, canLook } from './riddles';
import { seasonOf } from './calendar';
import { canRoll, canTrack } from './seasons';
import { calls, canGo, GOES, onNow } from './fair';
import { canVisit, unmet } from './newcomer';
import { canArrange, canFurnish } from './home';
import { canDonate, canHunt, gaps, hasGiftFor, HUNTS, sinceHunt } from './museum';
import { BOT_ACTS, botCan, botPull } from './robot';
import { canFeed, canFetch, canKnead, canLoaf, hasLoafFor, peckish, stuck } from './sourdough';
import { called, canOpen, canReread } from './friend';
import { canHang, canSew } from './hat';
import { canLie, canTie, canTry } from './roots';
import { canBake, canCut, wantsHandle } from './pastry';
import { leaning } from './well';
import { fondness } from './keeps';
import { isLow, isShy, riftWith } from './heart';
import { drawn } from './story';
import { pull, stageOf, type Who } from './loss';
import { exp, hypot, pow } from './exact';
import { CONFIG } from '../config';
import { ACTIVITIES, activity, type Activity } from './activities';
import { actOf, canBuild, creation, curiousAbout, interestIn, nagging, needsMending, readyToPlan, readyToPonder, shortOfStuff, staleness, themeOf, useOptions } from './growth';
import { pastime, possible } from './pastimes';
import { onHisMind, touches } from './heard';
import { deepest, QUIET } from './self';
import { lean, readyToTinker, ruleText } from './rules';
import { pageDue, pageWaits } from './books';
import { aimReady, readyToScheme, stepOf } from './aims';
import { buggy, readyToCode } from './code';
import type { Mood } from './poses';
import type { Rng } from './rng';
import { SPOTS, type SpotId } from './spots';
import { NEEDS, type FoodId, type Need, type Needs, type SimState } from './state';
import { place, type PlaceId, type Pt } from './town';
import { villager, type VillagerId } from './villagers';

export type Temperament = Record<keyof typeof CONFIG.animal.personality, number>;
const BISCUIT: Temperament = CONFIG.animal.personality;
const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));

/** Satisfaction lost per in-game hour while awake. Personality sets the appetite. */
const drainFor = (me: Temperament): Needs => ({
  hunger: 0.06 + 0.066 * me.foodie,
  energy: 0.046 + 0.02 * me.lazy,
  fun: 0.113,
  social: 0.04 + 0.09 * me.social,
  comfort: 0.119,
  curiosity: 0.033 + 0.087 * me.curious,
});
export const DRAIN: Needs = drainFor(BISCUIT);
export const drainOf = drainFor;
/** How loudly each need speaks when they compete. */
const voice = (me: Temperament): Needs => ({ hunger: 1.9, energy: 1.35, fun: 0.9, social: 0.75 + 0.3 * me.social, comfort: 0.8, curiosity: 0.55 + 0.4 * me.curious });

/** Discomfort grows faster the emptier a need gets, so he shrugs off a small want and drops everything for a big one. */
const ache = (n: number): number => pow(1 - n, 2.2);

export function within(hour: number, [from, to]: readonly [number, number]): boolean {
  return from <= to ? hour >= from && hour < to : hour >= from || hour < to;
}
/** By the clock, and with somebody there to open it. */
export const openNow = (s: SimState, id: PlaceId, hour = s.hours % 24): boolean => isOpen(id, hour) && !shut(s, id);
export const isOpen = (id: PlaceId, hour: number): boolean => {
  const h = place(id).hours;
  return h === null || within(hour, h);
};

/** Tastes he was born with, but has to discover by eating. */
export const TASTE: Record<FoodId, number> = { bun: 0.9, cheese: 0.7, berries: 0.45, fish: 0.8, cocoa: 0.75, carrot: 0.1, toast: 0.35, scraps: 0.6 };

export interface Option { thing?: number; act: Activity; who: VillagerId | null; score: number; need: Need; relief: number; why: string[] }

function firstSpot(act: Activity): Pt & { place: PlaceId | null } | null {
  const at = act.steps[0]!.at;
  return at in SPOTS ? SPOTS[at as SpotId] : null;
}

/** Plans are for a raccoon whose own needs are seen to. A hungry one has lunch, but a bored one is just the raccoon for it. */
const atEase = (s: SimState): number => clamp((Math.min(s.needs.hunger, s.needs.energy, s.needs.comfort) - 0.1) * 2.8, 0.05);

/** How hard the next page of his book pulls at him, to begin with. A bored raccoon plays first. */
const PAGE = 2.6;

/** Easy to put off at first, and harder the longer he leaves it. */
const itch = (hours: number): number => clamp(hours / 3, 0, 4);

/** Score one option. Every factor that matters also leaves a phrase behind, so the card can say why. */
export function weigh(s: SimState, act: Activity, who: VillagerId | null, thing: number | null = null, me: Temperament = BISCUIT): Option {
  const VOICE = voice(me);
  const hour = s.hours % 24;
  let need: Need = 'fun';
  let best = 0;
  let relief = 0;
  for (const n of NEEDS) {
    const gain = act.gain[n] ?? 0;
    const eased = VOICE[n] * (ache(s.needs[n]) - ache(clamp(s.needs[n] + gain)));
    relief += eased;
    if (eased > best) { best = eased; need = n; }
  }
  let score = 0.035 + Math.max(0, relief);
  const why: [number, string][] = [];

  for (const [trait, pull] of Object.entries(act.traits ?? {}) as [keyof typeof me, number][]) score *= 1 + (me[trait] - 0.4) * pull * 0.7;

  // Bedtime is a tide: it pulls hard late at night and hardly at all by day.
  if (act.id === 'sleep') {
    const late = hour < 12 ? 1 : clamp((hour - 21.6) / 2);
    score *= (s.needs.energy < 0.2 ? 0.6 : 0.12) + late * 2.4;
    if (late > 0.4) why.push([2, 'it’s late']);
  } else if (hour >= 23.5 || hour < 5) score *= 0.55;

  const own = creation(s, thing);
  const invented = act.id === 'own' ? pastime(s.growth, thing) : null;
  const spot = who ? s.neighbours.find((n) => n.id === who)! : own ?? (act.id === 'build' ? s.growth.project : firstSpot(act));
  const placeId = who ? null : (firstSpot(act)?.place ?? null);
  const wet = s.weather.kind === 'rain';
  if (wet) {
    score *= act.rainproof ? 1.35 : 0.12;
    if (act.rainproof && act.id !== 'puddles') why.push([1.5, 'it’s dry in there']);
  }

  if (placeId) {
    const love = s.placeLove[placeId] ?? 0;
    score *= 1 + love * 0.7;
    if (love > 0.3) why.push([love * 2, `${placeId === 'house' ? 'home' : `the ${place(placeId).name.toLowerCase().replace('stargazing ', '')}`} is one of his favourite places`]);
  }
  if (act.id === 'fish' && !s.me && gaps(s, 'fish')) { score *= 1.35; why.push([1.4, 'there are gaps in his museum']); }
  if (act.food) {
    // A mug of something won't do when he's properly hungry.
    if (s.needs.hunger < 0.3 && (act.gain.hunger ?? 0) < 0.25) score *= 0.3;
    const love = s.foodLove[act.food] ?? 0;
    score *= 1 + love * 0.6;
    if (love > 0.35 && act.id !== 'fish') why.push([love * 2.2, `he’s very fond of ${FOOD_NAMES[act.food]}`]);
  }
  // What he has learned to expect from this, and whether it touches on something he is keen on just now.
  const g = s.growth;
  score *= 1 + 0.7 * (g.liking[thing === null ? act.id : invented ? `own:${thing}` : `use:${thing}`] ?? 0);
  const keen = interestIn(s, themeOf(s, act.id, thing));
  if (keen > 0.15) {
    score *= 1 + 0.55 * keen;
    const i = g.interests.find((x) => x.heat === keen);
    if (i) why.push([0.7 + keen, `he can’t stop thinking about ${i.name}`]);
  }
  const deep = QUIET.includes(act.id) ? deepest(s) : null;
  if (deep) { score *= 1 + 0.3 * deep.sure; why.push([0.9 + deep.sure, deep.about === 'world' ? 'he’s been wondering what his world is' : 'he’s been wondering what he is']); }
  const told = onHisMind(s);
  if (told && touches(s, told, act.id, thing, who, placeId, act.food)) { score *= 1.7; why.push([2.8, 'he can’t stop thinking about what somebody told him']); }
  if (act.id === 'study') {
    const i = curiousAbout(s);
    if (i) { score *= 1.6 + 1.6 * i.heat; why.push([3, `he wants to know more about ${i.name}`]); }
  } else if (act.id === 'read' && g.shelf.book && pageDue(s)) { score = (score + 0.05) * (PAGE + itch(pageWaits(s))) * atEase(s) * clamp(s.needs.fun * 2.5, 0.3); why.push([3, 'he wants to know what his book says next']); }
  // What belongs to one time of year won't wait, and he can feel it.
  else if (act.season && !act.undated) { score = (score + 0.05) * (s.lastDone[act.id] === undefined ? 5 : 3.4) * atEase(s); }
  else if (act.id === 'campfire') { score = (score + 0.1) * (unmet(s) ? 9 : 4.5) * atEase(s); why.push([4, unmet(s) ? 'there’s smoke by the river, and nobody lives there' : 'he likes it by Tam’s fire']); }
  else if (GOES[act.id]) { const e = onNow(s); score = (score + 0.25) * (e?.kind === 'feast' ? 9 : s.me ? 8 : 5) * atEase(s); why.push([4, e ? calls(e).replace(/^[TE](?=he|very)/, (c) => c.toLowerCase()) : 'there’s something on']); }
  else if (act.id === 'furnish') { score = (score + 0.05) * 4 * atEase(s); why.push([3, 'he has thought of something to make for his house']); }
  else if (act.id === 'arrange') { score = (score + 0.05) * 4.2 * atEase(s); why.push([3, 'he keeps thinking about where things go in his house']); }
  else if (act.id === 'donate') { score = (score + 0.05) * 5 * atEase(s); why.push([3.2, 'he has found something, and there’s a gap for it in the museum']); }
  else if (act.id !== 'fish' && HUNTS[act.id] && !s.me) { const g = gaps(s, act.id); score = (score + 0.05) * (g ? 3.4 + itch(sinceHunt(s) - 10) : 1) * atEase(s); if (g) why.push([2.9, 'there are gaps in his museum']); }
  else if (act.id === 'plan') { score *= 3; why.push([3, 'he has an idea for something to make']); }
  else if (act.id === 'scheme') { score = (score + 0.05) * (g.doings.urges.length ? 6 : 4 + itch(s.hours - g.doings.last - 3)) * atEase(s); why.push([3, g.doings.urges.length ? 'something has happened, and he means to do something about it' : 'he’s got a feeling there’s something he wants to do']); }
  else if (act.id === 'aim' && g.doings.aim) { score = (score + 0.05) * (4.6 + itch(s.hours - g.doings.aim.touched - (stepOf(s)?.wait ?? 0))) * atEase(s); why.push([4, `he’s trying to ${g.doings.aim.name}`]); }
  else if (act.id === 'dairy') { score = (score + 0.05) * 1.3 * atEase(s); why.push([3, 'he still hasn’t got cheese worked out']); }
  else if (act.id === 'taste') { score = (score + 0.05) * 3; why.push([3, 'his cheese should be ready']); }
  else if (act.id === 'pot') { score = (score + 0.05) * 5 * atEase(s); why.push([3, 'there’s a tiny tree by the garden gate that nobody is looking after']); }
  else if (BOT_ACTS.has(act.id)) { const { by, why: because } = botPull(s, act.id); const easy = atEase(s); score = (score + 0.05) * by * easy * easy * easy; why.push([3, because]); }
  else if (act.id === 'jar') { score = (score + 0.05) * 5 * atEase(s); why.push([3, 'there’s a jar outside the bakery with something alive in it, and nobody seems to want it']); }
  else if (act.id === 'feed') { score = (score + 0.05) * (peckish(s) ? 5.2 : 3) * atEase(s); why.push([3, `${g.sourdough.jar!.name}, his sourdough starter, ${peckish(s) ? 'is hungry' : 'might like some company'}`]); }
  else if (act.id === 'knead') { score = (score + 0.05) * 4.8 * atEase(s); why.push([3, g.sourdough.baked ? 'his jar is bubbling, and he wants to have another go at bread' : 'his jar is bubbling, and he thinks he could make bread']); }
  else if (act.id === 'loaf') { score = (score + 0.05) * 6.5 * atEase(s); why.push([3.2, 'he thinks his dough has waited long enough']); }
  else if (act.id === 'riddle') { score = (score + 0.05) * 4.6 * atEase(s); why.push([3, 'the slate by the bench is empty and he has thought of a riddle']); }
  else if (act.id === 'guesses') { score = (score + 0.05) * 5 * atEase(s); why.push([3, 'somebody might have had a go at his riddle']); }
  else if (act.id === 'tend') { score = (score + 0.05) * (droops(s) ? 5.5 : 3.6) * atEase(s); why.push([3, droops(s) ? 'his little tree is drooping' : 'he wants to see how his little tree is getting on']); }
  else if (act.id === 'stitch') { score = (score + 0.05) * (g.hat.made ? 7 : 6) * atEase(s); why.push([3, g.hat.made ? 'he has thought of another way to sew Fergus’s hat' : 'there’s an empty peg by the well, and he’d like to make Fergus a hat for it']); }
  else if (act.id === 'mail') { score = (score + 0.05) * (canOpen(s) ? 11 : isLow(s) ? 5 : 3.4) * atEase(s); why.push([3.6, canOpen(s) ? 'there’s a letter on his step with his name on it' : `he wants to read ${called(s)}’s letter again`]); }
  else if (act.id === 'guide') { score = (score + 0.05) * 7 * atEase(s); why.push([3.1, g.roots.tied ? 'the willow root has got to the end of its pole' : 'there’s a willow root reaching out over the river, and he wants to help it across']); }
  else if (act.id === 'tryroots') { score = (score + 0.05) * 6 * atEase(s); why.push([3, 'his root bridge has got to the other side, and he can’t wait']); }
  else if (act.id === 'rootnap') { score = (score + 0.05) * (g.roots.naps ? 2.2 : 11) * atEase(s); why.push([3.2, g.roots.naps ? 'he likes lying on his bridge with the river going past' : 'his root bridge is strong enough to lie on']); }
  else if (act.id === 'hang') { score = (score + 0.05) * 9 * atEase(s); why.push([3.2, g.hat.ready ? 'he has finished the hat for Fergus' : 'the wind has had Fergus’s hat off its peg']); }
  else if (act.id === 'wheel') { score = (score + 0.05) * (g.pastry.made ? 4 : 4.5) * atEase(s); why.push([3, g.pastry.wheel ? 'he has thought of something to change about his pastry wheel' : 'he wishes he had a pastry wheel, and he has the bits']); }
  else if (act.id === 'pastry') { score = (score + 0.05) * (g.pastry.baked ? 2 + 2.5 * exp(-g.pastry.baked / 30) : 5.5) * atEase(s); why.push([3, 'he has a pastry wheel and it wants using']); }
  else if (act.id === 'kite') { score = (score + 0.05) * (g.kites.made ? 2.4 : 3) * atEase(s); why.push([3, g.kites.kite ? 'he has thought of something to change about his kite' : g.kites.made ? 'he hasn’t got a kite at the moment' : 'he thinks he could make a kite']); }
  else if (act.id === 'fly') { score = (score + 0.05) * (1.6 + 2.6 * windFor(s, g.kites.where)) * atEase(s); why.push([3, windFor(s, g.kites.where) > 0.45 ? 'there’s some wind about, and he has a kite' : 'he wants to see what his kite does']); }
  else if (act.id === 'tinker') { score = (score + 0.05) * 3; why.push([3, 'he wants to see whether his own rules are any good']); }
  else if (act.id === 'code') { score *= 3; const p = buggy(g); why.push([3, p ? `there’s a mistake in ${p.name} and it’s bothering him` : g.programs.length ? 'he has thought of something else to tell the chalk' : 'he wants to find out how instructions work']); }
  else if (act.id === 'ponder') { score *= 3; why.push([3, 'he’s a bit tired of all the usual things']); }
  else if (invented) {
    // However many games he knows, he has only so much appetite for games.
    const since = (s.hours - (s.lastDone.own ?? -99)) / 14;
    score *= 0.85 * (1 - 0.9 * exp(-since * since));
    if (invented.times === 0) { score *= 2; why.push([3, 'he only just invented it']); }
    else why.push([2, invented.times > 6 ? 'it’s become a habit of his' : 'he made it up himself']);
  } else if (act.id === 'build' && g.project) { const left = nagging(s); score *= 2.1 + 5 * left * atEase(s); why.push([3, `${g.project.design.name} ${left > 0.5 ? 'has been waiting for him for days' : 'isn’t finished yet'}`]); }
  else if (act.id === 'gather' && wantsHandle(s)) { score = (score + 0.05) * 2.2; why.push([2.5, 'he needs bits for a pastry wheel']); }
  else if (act.id === 'gather' && wantsSticks(s)) { score = (score + 0.05) * 2.2; why.push([2.5, 'he needs sticks for a kite']); }
  else if (act.id === 'gather' && g.project) { score *= canBuild(s) ? 0.8 : 1.7; why.push([2.5, `he needs bits and pieces for ${g.project.design.name}`]); }
  else if (own && act.id === 'mend') { score *= 1 + own.wear + own.love + 5 * clamp((own.wear - 0.4) / 0.4) * atEase(s); why.push([3, `${own.design.name} is falling apart`]); }
  else if (own) {
    score *= 0.9 + own.love * 0.8;
    const friend = s.neighbours.find((n) => n.visit?.thing === own.id && !n.walking);
    if (friend) why.push([2.6, `${villager(friend.id).name} is over at ${own.design.name}`]);
    else if (wet) why.push([2.4, 'it’s dry under there, because he built it that way']);
    else if (own.uses === 0) { score *= 1.5; why.push([2.4, 'he hasn’t tried it out yet']); }
    else why.push([1 + own.love, own.love > 0.5 ? `${own.design.name} is one of the best things he’s made` : 'he made it himself']);
  }
  if (who) {
    const bond = s.friends[who];
    score *= (0.75 + bond * 0.9) * (s.me ? 1 : fondness(s, who));
    if (bond > 0.35) why.push([bond * 2, `${villager(who).name} is a good friend`]);
    else if (bond < 0.08) why.push([0.6, `he hardly knows ${villager(who).name}`]);
    const rift = riftWith(s, who);
    // Bread gets him as far as the door.
    if (rift && act.id === 'chat' && hasLoafFor(s, who)) { score = (score + 0.05) * 2.6; why.push([3.6, `he has a loaf for ${villager(who).name}, and he wants to put things right`]); }
    else if (rift && isShy(s, rift)) { score *= 0.35; why.push([3.4, `it’s awkward with ${villager(who).name} just now`]); }
    else if (rift) { score = (score + 0.04) * 2; why.push([3.4, `he wants to put things right with ${villager(who).name}`]); }
    else if (act.id === 'chat' && isLow(s) && bond > 0.5) { score *= 1.4; why.push([2.6, `he’s been low, and ${villager(who).name} is easy to talk to`]); }
  }

  // Doing the same thing again soon is dull; a first time is exciting.
  const key = thing !== null ? `${act.id}:${thing}` : who ? `chat:${who}` : act.id;
  const last = s.lastDone[key];
  if (last === undefined) {
    if (!who && thing === null && act.id !== 'sleep') { score *= 1 + 0.35 * me.curious; why.push([0.35, FIRST_TIME[act.label.length % FIRST_TIME.length]!]); }
  } else {
    const rest = act.rest ?? 6;
    score *= 1 - 0.92 * exp(-((s.hours - last) / rest) * ((s.hours - last) / rest));
    if (s.hours - last > 60) why.push([0.8, 'it has been days']);
  }

  // However much he likes something, a week of it every day takes the shine off.
  if (!['sleep', 'aim', 'work', 'visit'].includes(act.id)) {
    const stale = staleness(s, act.id === 'chat' && who ? `chat:${who}` : invented ? `own:${thing}` : thing !== null ? `use:${thing}` : act.id) + (invented ? 0.4 * staleness(s, 'own') : 0);
    score /= 1 + 0.22 * Math.max(0, stale - 1);
    if (stale < 0.05 && last !== undefined) score *= 1.15;
  }

  const own_ = lean(s, act.id, who);
  score *= own_.by;
  if (own_.rule && own_.rule.more) why.push([2 + own_.rule.much, `he has a rule about it: ${ruleText(own_.rule).replace(/\.$/, '').replace(/^When/, 'when')}`]);

  const heart = drawn(s, act.id, who);
  if (heart) { score *= heart.by; why.push([2.7, heart.why]); }

  if (act.why) why.push([1, act.why]);

  const mood = s.body.mood;
  if (act.lively) score *= mood === 'sleepy' ? 0.35 : mood === 'joyful' ? 1.35 : mood === 'lonely' ? 0.7 : 1;
  if (mood === 'joyful' && act.lively) why.push([1.2, 'he’s in high spirits']);
  if (who || act.id === 'cocoa' || act.id === 'watch') score *= mood === 'lonely' ? 1.5 : mood === 'grumpy' ? 0.55 : 1;
  // A few hard days take the bounce out of him, and make somewhere soft look better. A few good ones put it back.
  const tide = s.me ? 0 : s.growth.heart.tide;
  if (act.lively) score *= 1 + 0.5 * tide;
  if (tide < -0.2 && !act.lively && ((act.gain.comfort ?? 0) >= 0.18 || QUIET.includes(act.id))) { score *= 1 - 0.6 * tide; why.push([1.6 - tide, 'he’s been a bit low lately']); }
  // Running low, he looks after himself before he gets on with anything.
  if (s.needs.comfort < 0.3 && (act.gain.comfort ?? 0) >= 0.18) { score *= 1.9; why.push([3.2, 'he’s out of sorts and wants comforting']); }
  if (s.needs.social < 0.3 && (who || (act.gain.social ?? 0) >= 0.2)) { score *= 1.6; why.push([3.1, 'he could do with some company']); }
  if (act.id === 'chat' && who && hasToSay(s, who)) { score *= 1.35; why.push([2.4, `there is something he has been meaning to say to ${villager(who).name}`]); }
  if (act.id === 'chat' && who && hasLoafFor(s, who)) {
    const asked = who === 'marnie' && !s.growth.sourdough.fed.includes(who);
    score *= asked ? 2.6 : 1.7;
    why.push([3.3, asked ? 'he has a loaf of his own bread, and nobody knows bread like Marnie' : `he has a loaf of his own bread to share with ${villager(who).name}`]);
  } else if (act.id === 'chat' && who === 'marnie' && stuck(s)) { score *= 1.8; why.push([3.3, 'his bread keeps going wrong, and Marnie would know why']); }
  // The busier the town is, the easier it is to forget somebody. He misses the ones he likes.
  if (act.id === 'chat' && who && !s.me && s.friends[who] > 0.3 && who !== s.lost?.who) { const gap = s.hours - (g.heart.seen[who] ?? s.hours); if (gap > 30) { score *= 1 + Math.min(0.8, (gap - 30) / 60); why.push([1.5, `he hasn’t had a proper talk with ${villager(who).name} for a while`]); } }
  if (act.id === 'chat' && who && hasGiftFor(s, who)) { score = (score + 0.05) * 1.9; why.push([3.4, `he has something he found for ${villager(who).name}`]); }
  if (act.id === 'chat' && who && s.growth.pastry.share) { score *= 1.6; why.push([3.3, 'he has pastry to hand round']); }
  if (act.id === 'chat' && who && s.growth.dairy.share) { score *= 1.6; why.push([3.3, 'he wants somebody to try his cheese']); }

  if (spot) {
    // A plan that takes him to the well has to get past how he feels about the well.
    score *= leaning(s, act.id === 'aim' && stepOf(s)?.where ? SPOTS[stepOf(s)!.where!] : spot);
    const far = hypot(spot.x - s.body.x, spot.y - s.body.y);
    score /= 1 + (far / 2600) * (0.6 + me.lazy) * (mood === 'sleepy' ? 2 : 1);
    if (far < 170) why.push([0.5, 'he’s right beside it']);
  }
  return { act, who, score, need, relief: best, why: why.sort((a, b) => b[0] - a[0]).map(([, t]) => t) };
}

const FIRST_TIME = ['he hasn’t tried it before', 'he’s been meaning to', 'it’s new to him', 'he’s never been one to wait'] as const;
const FOOD_NAMES: Record<FoodId, string> = {
  bun: 'warm buns', cheese: 'market cheese', berries: 'berries', fish: 'fish', cocoa: 'cocoa', carrot: 'other people’s carrots', toast: 'toast', scraps: 'bin treasure',
};
export const foodName = (f: FoodId): string => FOOD_NAMES[f];

/** Is this possible right now at all? */
export function available(s: SimState, act: Activity): boolean {
  if (act.reflex || act.id === 'chat' || act.id === 'use' || act.id === 'mend' || act.id === 'own' || act.id === 'aim') return false;
  return suits(s, act);
}
function suits(s: SimState, act: Activity): boolean {
  const hour = s.hours % 24;
  if (act.id === 'build' && !canBuild(s)) return false;
  if (act.id === 'gather' && !shortOfStuff(s)) return false;
  if (act.id === 'plan' && (!readyToPlan(s) || s.growth.want)) return false;
  if (act.id === 'scheme' && !readyToScheme(s)) return false;
  if (act.id === 'tinker' && !readyToTinker(s)) return false;
  if (act.id === 'dairy' && !canStart(s)) return false;
  if (act.id === 'taste' && !ripe(s)) return false;
  if (act.id === 'kite' && !canMake(s)) return false;
  if (act.id === 'mail' && !canOpen(s) && !canReread(s)) return false;
  if (act.id === 'stitch' && !canSew(s)) return false;
  if (act.id === 'guide' && !canTie(s)) return false;
  if (act.id === 'tryroots' && !canTry(s)) return false;
  if (act.id === 'rootnap' && !canLie(s)) return false;
  if (act.id === 'hang' && !canHang(s)) return false;
  if (act.id === 'wheel' && !canCut(s)) return false;
  if (act.id === 'pastry' && !canBake(s)) return false;
  if (act.id === 'pot' && !canPot(s)) return false;
  if (act.id === 'tend' && !canTend(s)) return false;
  if (act.id === 'riddle' && !canAsk(s)) return false;
  if (act.id === 'jar' && !canFetch(s)) return false;
  if (BOT_ACTS.has(act.id) && !botCan[act.id]!(s)) return false;
  if (act.season) { const now = seasonOf(s); if (now ? !act.season.includes(now) : !act.undated) return false; }
  if (act.id === 'snowman' && !canRoll(s)) return false;
  if (act.id === 'campfire' && !canVisit(s)) return false;
  if (GOES[act.id] && !canGo(s, act.id)) return false;
  if (act.id === 'furnish' && !canFurnish(s)) return false;
  if (act.id === 'arrange' && !canArrange(s)) return false;
  if (act.id === 'donate' && !canDonate(s)) return false;
  if (act.id !== 'fish' && HUNTS[act.id] && !canHunt(s, act.id)) return false;
  if (act.id === 'prints' && !canTrack(s)) return false;
  if (act.id === 'feed' && !canFeed(s)) return false;
  if (act.id === 'knead' && !canKnead(s)) return false;
  if (act.id === 'loaf' && !canLoaf(s)) return false;
  if (act.id === 'guesses' && !canLook(s)) return false;
  if (act.id === 'fly' && !canFly(s)) return false;
  if (act.id === 'code' && (!readyToCode(s) || s.growth.want)) return false;
  if (act.id === 'ponder' && (!readyToPonder(s) || s.growth.want)) return false;
  if (act.id === 'study' && (!curiousAbout(s) || s.growth.want)) return false;
  if (act.hours && !within(hour, act.hours)) return false;
  // Leave time to get there and finish before the shutters come down.
  if (act.shop && !(openNow(s, act.shop, hour) && openNow(s, act.shop, (hour + 0.8) % 24))) return false;
  return !act.weather || act.weather.includes(s.weather.kind);
}

/** So hungry that nothing else will do. */
export const STARVING = 0.045;
const feeds = (a: Activity): boolean => (a.gain.hunger ?? 0) > 0.1;
/** Whether there is anything to be had just now, and not only by luck. */
export const foodAbout = (s: SimState): boolean => ACTIVITIES.some((a) => feeds(a) && !a.rare && available(s, a));
/** Going to him, when that is on someone's mind. */
export function lostOption(s: SimState, who: Who, me?: Temperament): Option | null {
  const p = pull(s, who);
  if (!p) return null;
  const o = weigh(s, activity('lookin'), null, null, me);
  return { ...o, score: (o.score * 0.2 + p.score) * (who === 'biscuit' ? drawn(s, 'lookin', null)?.by ?? 1 : 1), why: [p.why] };
}

/** Home, and the covers over his head. */
export const bedOption = (s: SimState): Option => ({ ...weigh(s, activity('sleep'), null), score: s.needs.hunger < 0.08 ? 0.5 : 2.6, why: ['he wants to be under the covers, all of him, including his ears'] });
/** The well, on the nights when he dares. */
export function wellOption(s: SimState): Option | null {
  const id = ready(s);
  if (!id || Math.min(s.needs.energy, s.needs.hunger) < 0.1) return null;
  const o = weigh(s, actOf(s, id, null), null);
  const c = s.calling!;
  const why = id === 'watchwell' ? 'something woke him, and it’s coming from the well' : c.solved !== null ? 'it’s his job now, and it has to be done every night' : c.taken.length ? 'he wants them back, and nobody else is going to do it' : 'he thinks he knows what Fergus used to do there';
  return { ...o, score: (id === 'vigil' ? 3.2 : 2.4) - dread(s) * 0.8, why: [why] };
}

/** Weigh everything, then choose among the few best, favouring the better ones. */
export function decide(s: SimState, rng: Rng, me: Temperament = BISCUIT, never: ReadonlySet<string> = new Set(), extra: readonly Option[] = []): { pick: Option; tempted: Option[]; options: Option[] } {
  let options: Option[] = [...extra];
  for (const act of ACTIVITIES) {
    const possible = !never.has(act.id) && available(s, act);
    const occurs = !act.rare || rng.next() < act.rare;
    if (possible && occurs) options.push(weigh(s, act.id === 'study' || act.id === 'build' || act.id === 'code' || act.id === 'kite' || act.id === 'fly' || BOT_ACTS.has(act.id) ? actOf(s, act.id, null) : act, null, null, me));
  }
  if (!never.has('aim') && aimReady(s)) {
    const act = actOf(s, 'aim', null);
    const next = stepOf(s)!;
    if (suits(s, act)) options.push(weigh(s, act, next.do === 'leave' ? null : next.who, null, me));
  }
  for (const p of s.growth.pastimes) {
    const act = actOf(s, 'own', p.id);
    if (possible(s, p) && suits(s, act)) options.push({ ...weigh(s, act, p.friend, p.id), thing: p.id });
  }
  const wet = s.weather.kind === 'rain';
  for (const c of useOptions(s)) if (!wet || c.powers.includes('roof')) options.push({ ...weigh(s, actOf(s, 'use', c.id), null, c.id), thing: c.id });
  const worn = within(s.hours % 24, [7, 20]) && !wet ? needsMending(s) : null;
  if (worn) options.push({ ...weigh(s, actOf(s, 'mend', worn.id), null, worn.id), thing: worn.id });
  if (s.weather.kind !== 'rain') for (const n of s.neighbours) {
    // Someone who understands doesn't go up for a chat.
    if (n.down === 'gone') continue;
    if (n.down && stageOf(s.lost, s.me ?? 'biscuit') >= 3) continue;
    if (entranced(s, n.id)) continue;
    if (!n.home && !n.walking) options.push(weigh(s, activity('chat'), n.id, null, me));
  }
  // Company is no use to an empty tummy, however much he wants it.
  if (s.needs.hunger < STARVING && options.some((o) => feeds(o.act))) options = options.filter((o) => feeds(o.act));
  options.sort((a, b) => b.score - a.score);
  const top = options[0]!;
  const few = options.slice(0, 4).filter((o) => o.score > top.score * 0.55);
  const weights = few.map((o) => pow(o.score, 2.5));
  let roll = rng.next() * weights.reduce((a, b) => a + b, 0);
  const pick = few[Math.max(0, weights.findIndex((w) => (roll -= w) <= 0))]!;
  return { pick, tempted: options.filter((o) => o !== pick).slice(0, 2), options };
}

const FEELING: Record<Need, readonly [string, string, string]> = {
  hunger: ['He’s starving', 'He’s getting hungry', 'He could manage a nibble'],
  energy: ['He can barely keep his eyes open', 'He’s tired', 'He fancied a rest'],
  fun: ['He’s bored stiff', 'He wants some fun', 'He felt playful'],
  social: ['He’s lonely', 'He’d like some company', 'He felt sociable'],
  comfort: ['He’s thoroughly uncomfortable', 'He wants somewhere cosy', 'He fancied somewhere nice'],
  curiosity: ['He’s desperate for something new', 'He’s curious', 'Something caught his interest'],
};
export function explain(s: SimState, o: Option): string {
  const level = s.needs[o.need];
  const feeling = o.relief < 0.015 ? 'Nothing was pressing' : FEELING[o.need][level < 0.25 ? 0 : level < 0.68 ? 1 : 2];
  return o.why[0] ? `${feeling}, and ${o.why[0]}.` : `${feeling}.`;
}
export const optionLabel = (o: Pick<Option, 'act' | 'who'>): string => (o.who && o.act.id === 'chat' ? `chatting with ${villager(o.who).name}` : o.act.id === 'sleep' ? 'going to bed' : o.act.label);

/** Mood is read off his needs and recent luck. The current mood gets a head start so it doesn't flicker. */
export function feel(s: SimState): Mood {
  const n = s.needs;
  const lack = (v: number, from: number): number => clamp((from - v) / from);
  const tide = s.me ? 0 : s.growth.heart.tide;
  const score: Record<Mood, number> = {
    content: 0.3,
    joyful: s.spirits * 1.1 + tide * 0.3 + (Math.min(n.hunger, n.energy) > 0.5 ? 0.05 : -0.15),
    hungry: lack(n.hunger, 0.42) * 1.5,
    sleepy: lack(n.energy, 0.36) * 1.6,
    lonely: lack(n.social, 0.38) * 1.35,
    grumpy: Math.max(lack(n.comfort, 0.36) * 1.35, -s.spirits * 1.3 - tide * 0.35),
    afraid: dread(s) * 1.05,
    curious: s.doing && (activity(s.doing.id).gain.curiosity ?? 0) >= 0.22 ? 0.37 : lack(n.curiosity, 0.36),
  };
  score[s.body.mood] += 0.09;
  return (Object.keys(score) as Mood[]).reduce((a, b) => (score[b] > score[a] ? b : a));
}
