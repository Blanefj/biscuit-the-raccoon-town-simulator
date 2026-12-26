/**
 * One of the neighbours has died. Nobody is told. Each of the others has to notice, in their own time, that something
 * is wrong: by coming across him, getting no answer, and thinking about it, or by hearing it from someone who has.
 */
import { hypot } from './exact';
import { plain } from './crafts';
import { recall } from './keeps';
import type { SimState } from './state';
import { villager, VILLAGERS, type VillagerId } from './villagers';

export type Who = VillagerId | 'biscuit';
export interface Loss {
  who: VillagerId; since: number; x: number; y: number;
  /** Where he has been laid to rest, once somebody has. */
  grave: { x: number; y: number; hours: number; by: Who[] } | null;
  /** How far each of the others has got: how much has not added up, and when they last stopped by him. */
  minds: Partial<Record<Who, { doubt: number; seen: number; told: number }>>;
  /** His last visit to the grave, and what he found to say there. Nobody answers. */
  visit?: { id: number; lines: string[]; next: number };
  /** What he has told him lately, so that he brings something new. */
  news?: string[];
}
/** 0 has no idea, 1 thinks he is asleep, 2 puzzled, 3 worried, 4 understands. */
export type Stage = 0 | 1 | 2 | 3 | 4;
export const stageOf = (l: Loss | null | undefined, who: Who): Stage => { const d = l?.minds[who]?.doubt ?? 0; return d >= 9 ? 4 : d >= 6 ? 3 : d >= 3 ? 2 : d > 0 ? 1 : 0; };
/** He can only be understood by looking. Hearing about it gets someone this far and no further. */
const BY_HEARSAY = 8;
/** How sharp each of them is about other people. */
const NOTICES: Record<Who, number> = { biscuit: 1, marnie: 1.1, otto: 1.2, wren: 0.9, fergus: 0 };
const THOUGHTS: Record<1 | 2 | 3 | 4, readonly string[]> = {
  1: ['Fergus is having a nap.', 'Shh. He’s asleep.', 'Typical Fergus. Asleep again.'],
  2: ['Fergus? …He didn’t even snore.', 'He was lying just like that before.', 'Why isn’t he answering?'],
  3: ['Fergus. Fergus. Wake up now, please.', 'He hasn’t moved. Not even in the rain.', 'Something is wrong with Fergus.'],
  4: ['Oh.', 'He isn’t going to wake up, is he.', 'Fergus has gone. This is only where he was.'],
};
const RESTING: readonly string[] = ['I’ll just sit here a bit.', 'The river’s still going, Fergus. I checked.', 'I brought you the news. There isn’t much.', 'You’d have said your knees knew.'];
const name = (w: Who): string => (w === 'biscuit' ? 'Biscuit' : villager(w).name);

interface Them { id: Who; x: number; y: number; about: boolean; friend: number; curious: number }
const everyone = (s: SimState): Them[] => {
  const l = s.lost!;
  const out: Them[] = [{ id: 'biscuit', x: s.body.x, y: s.body.y, about: s.body.pose !== 'sleep' && !s.body.inside, friend: s.friends[l.who], curious: 1 }];
  for (const n of s.neighbours) if (n.id !== l.who) out.push({ id: n.id, x: n.x, y: n.y, about: !n.home, friend: s.folk?.[n.id]?.friends[l.who] ?? 0.2, curious: NOTICES[n.id] });
  return out;
};

export interface Told { /** A diary line of his. */ mark(text: string, note: string, joy: number): void; say(line: string): void }

function says(s: SimState, who: Who, line: string, told: Told): void {
  if (who === 'biscuit') return told.say(line);
  const m = s.folk?.[who];
  if (m) m.thought = { text: line, n: m.thought.n + 1 };
}
/** What it does to someone to get as far as this. */
function reach(s: SimState, t: Them, stage: Stage, how: 'saw' | 'heard', told: Told): void {
  if (stage < 2) return;
  const grief = stage === 4 ? 0.35 + t.friend * 0.8 : 0.05 * stage;
  const m = t.id === 'biscuit' ? s : s.folk?.[t.id];
  if (!m) return;
  m.spirits = Math.max(-1, m.spirits - grief);
  if (stage === 4) m.memories.push({ hours: s.hours, act: 'lost', text: 'Fergus died.', value: -1 });
  if (t.id === 'biscuit') {
    if (stage === 2) told.mark('Fergus didn’t answer me today. He was lying down with his eyes shut and he didn’t even snore. I expect he’s very tired.', 'He noticed that Fergus would not wake.', -0.15);
    else if (stage === 3) told.mark(how === 'heard' ? 'I’ve been hearing things about Fergus. I’m going to go and see for myself, because they’re wrong.' : 'Fergus is still there. He’s been rained on and he hasn’t moved. Grown-ups don’t do that. Frogs don’t do that.', 'He is worried about Fergus.', -0.35);
    else told.mark('Fergus isn’t asleep. I sat with him a long while to make sure. He isn’t going to do the clever fish again. I don’t know where to put that.', 'He understood that Fergus has died.', -0.9);
  }
}

/** Once a second: whoever is near him takes it in, a little further each time. */
export function sense(s: SimState, chance: () => number, told: Told): void {
  const l = s.lost;
  if (!l) return;
  const at = l.grave ?? l;
  const here = everyone(s).filter((t) => t.about && hypot(t.x - at.x, t.y - at.y) < 120);
  const dark = s.hours % 24 < 6 || s.hours % 24 > 21 || s.weather.kind === 'rain';
  for (const t of here) {
    const m = (l.minds[t.id] ??= { doubt: 0, seen: -99, told: -99 });
    if (s.hours - m.seen < 4) continue;
    m.seen = s.hours;
    const was = stageOf(l, t.id);
    // Nobody worries about a friend asleep in the sunshine. Asleep in the rain, or in the night, is another thing.
    if (!l.grave) m.doubt += t.curious * (0.6 + t.friend * 0.6) * (dark ? 2.2 : 1) * (0.5 + chance());
    else m.doubt = Math.max(m.doubt, 9);
    const now = stageOf(l, t.id);
    const lines = now === 4 && was === 4 ? RESTING : THOUGHTS[Math.max(1, now) as 1];
    const line = lines[Math.floor(chance() * lines.length)]!;
    // Long after the day itself has faded, this is how he knows why he comes.
    says(s, t.id, (t.id === 'biscuit' && was === 4 && s.hours - l.since > 24 * 7 && chance() < 0.4 && recall(s, l.who)) || line, told);
    if (now > was) reach(s, t, now, 'saw', told);
  }
  // Whoever has got further tells whoever they're with.
  const all = everyone(s).filter((t) => t.about);
  for (const a of all) for (const b of all) {
    const from = l.minds[a.id];
    if (a === b || !from || from.doubt < 5 || hypot(a.x - b.x, a.y - b.y) > 90) continue;
    const to = (l.minds[b.id] ??= { doubt: 0, seen: -99, told: -99 });
    if (s.hours - to.told < 12 || to.doubt >= Math.min(from.doubt - 1, BY_HEARSAY)) continue;
    to.told = s.hours;
    const was = stageOf(l, b.id);
    to.doubt = Math.min(BY_HEARSAY, to.doubt + 3);
    says(s, a.id, from.doubt >= 9 ? `${name(b.id)}… it’s Fergus.` : 'Have you seen Fergus today?', told);
    if (stageOf(l, b.id) > was) reach(s, b, stageOf(l, b.id), 'heard', told);
  }
  // It takes two to carry him, and they both have to know.
  const bearers = here.filter((t) => stageOf(l, t.id) === 4);
  if (!l.grave && bearers.length >= 2) {
    l.grave = { x: 1580, y: 1150, hours: s.hours, by: bearers.map((t) => t.id) };
    for (const t of bearers) says(s, t.id, 'Somewhere he can hear the river.', told);
    const body = s.neighbours.find((n) => n.id === l.who);
    if (body) Object.assign(body, { down: 'buried', x: l.grave.x, y: l.grave.y });
    const others = bearers.filter((t) => t.id !== 'biscuit').map((t) => name(t.id)).join(' and ');
    if (bearers.some((t) => t.id === 'biscuit')) told.mark(`${others} and me buried Fergus by the river. I put a good stone on top. ${s.growth.doings.known.some((k) => k.key.startsWith('grows:') && k.yes) ? 'Things I bury sometimes come up. I haven’t said that to anyone.' : 'He’d have complained about the digging.'}`, `He helped bury Fergus by the river.`, -0.4);
    else told.mark(`${bearers.map((t) => name(t.id)).join(' and ')} have buried Fergus by the river. I wasn’t there. I’d have liked to be there.`, `${bearers.map((t) => name(t.id)).join(' and ')} buried Fergus.`, -0.5);
  }
}

/** He has come to sit by the grave. The neighbours do too, and keep what they say to themselves. */
export function sitBy(s: SimState): void {
  const l = s.lost;
  if (!s.me && l?.grave && stageOf(l, 'biscuit') === 4) l.visit = { id: (l.visit?.id ?? 0) + 1, lines: [], next: 0 };
}
/** Fergus never says anything back, and nobody else is there to be talked about from outside. */
const UNFIT = /[@/]|\b(he|she|him|her|his|hers|himself|herself)\b|\bFergus (says?|said|repl\w+|answer\w*|nod\w*|smile\w*|laugh\w*|whisper\w*|croak\w*)\b/i;
/** Whether it is something he could say there. */
export const sayable = (raw: unknown): raw is string => typeof raw === 'string' && plain(raw, 110) === raw && raw.length >= 8 && /[.!?…]$/.test(raw) && !UNFIT.test(raw);
/** What he says to him. It is only words: nothing he does afterwards depends on it. */
export function tellHim(s: SimState, id: unknown, lines: unknown): boolean {
  const v = s.lost?.visit;
  if (!v || v.id !== id || v.lines.length || s.doing?.id !== 'lookin' || s.doing.stage !== 'perform' || !Array.isArray(lines) || lines.length < 1 || lines.length > 4 || !lines.every(sayable)) return false;
  v.lines = [...lines];
  v.next = 1;
  s.lost!.news = [...(s.lost!.news ?? []), ...lines].slice(-9);
  s.thought = { text: lines[0]!, n: s.thought.n + 1 };
  return true;
}
/** The next thing he has to tell him. After the last of it he just sits. */
export function nextLine(s: SimState): string | null {
  const v = s.lost?.visit;
  if (s.me || !v?.lines.length || s.doing?.id !== 'lookin') return null;
  return v.lines[v.next++] ?? '…';
}

/** How much someone wants to go to him just now. */
export function pull(s: SimState, who: Who): { score: number; why: string } | null {
  const l = s.lost;
  const stage = stageOf(l, who);
  if (!l || stage < 2 || who === l.who) return null;
  const since = s.hours - (l.minds[who]?.seen ?? -99);
  const friend = (who === 'biscuit' ? s.friends[l.who] : s.folk?.[who]?.friends[l.who]) ?? 0.2;
  const hour = s.hours % 24;
  if (since < 9 || hour < 6.5 || hour > 21.5) return null;
  if (stage < 4) return { score: 0.35 + stage * 0.2 + friend * 0.4, why: 'he can’t stop wondering about Fergus' };
  // Grief comes round less often as the days pass, and is never quite gone.
  const days = (s.hours - l.since) / 24;
  return { score: (0.3 + friend * 0.7) * Math.max(0.25, 1 - days / 24), why: 'he’s been thinking about Fergus' };
}
/** Fergus’s neighbours, for anyone listing who is left. */
export const MOURNERS: readonly Who[] = ['biscuit', ...VILLAGERS.filter((v) => v.id !== 'fergus').map((v) => v.id)];
