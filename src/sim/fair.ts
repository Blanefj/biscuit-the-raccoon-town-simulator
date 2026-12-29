/**
 * Days that are different from other days. A trader comes through, somebody plays in the plaza, there is a contest for
 * the longest fish, and the big days of the real year are kept in the town. Nobody is made to go. What is on is worked
 * out from the calendar, everybody finds it more tempting than usual, and who turns up is who turned up.
 */
import { today } from './calendar';
import type { Mark } from './growth';
import { bought, bringHome } from './home';
import { MATERIALS } from './crafts';
import type { Rng } from './rng';
import type { SimState } from './state';
import { inSeason, thingOf, THINGS, type Thing } from './things';
import type { Pt } from './town';
import { villager, townsfolk, type VillagerId } from './villagers';

export type Feast = 'newyear' | 'midwinter' | 'midsummer' | 'pumpkins' | 'snowday' | 'birthday';
export type Kind = 'music' | 'trader' | 'contest' | 'feast';
export interface Event { kind: Kind; /** Hours of the day. */ from: number; to: number; feast?: Feast; /** Whose birthday. */ who?: VillagerId | 'biscuit' }

/** Each neighbour's own day, by the real calendar. */
export const BIRTHDAYS: Partial<Record<VillagerId, readonly [month: number, day: number]>> = { marnie: [3, 14], otto: [11, 19], wren: [5, 1], fergus: [8, 8], tam: [2, 2] };
const FEASTS: readonly (readonly [Feast, number, number])[] = [['newyear', 12, 31], ['midwinter', 12, 21], ['midsummer', 6, 21], ['pumpkins', 10, 31]];

export interface Fair {
  /** The last thing on that he went to, so that he goes to each of them once. */
  went: string | null;
  tunes: string[];
  /** Times the trader and he have done business. */
  deals: number;
  /** His fish at the contest going on now, and what happened at the others. */
  cast: { key: string; id: string; cm: number } | null;
  won: number; entered: number; last: { who: VillagerId | 'biscuit'; cm: number; hours: number } | null;
  /** Which contest has been settled. */
  judged: string | null;
  met: string[];
}
export const newFair = (): Fair => ({ went: null, tunes: [], deals: 0, cast: null, won: 0, entered: 0, last: null, judged: null, met: [] });

export const dayNumber = (s: Pick<SimState, 'hours'>): number => Math.floor(s.hours / 24) + 1;
const daysTo = (s: SimState): { month: number; day: number; year: number } | null => {
  // A real day is sixty of theirs, and only one of those can be the party: the first to begin after six in the evening.
  const start = s.hours - (s.hours % 24);
  const now = today({ hours: start, epoch: s.epoch });
  const before = today({ hours: start - 24, epoch: s.epoch });
  return now && before && now.hour >= 18 && (before.hour < 18 || before.day !== now.day) ? now : null;
};

/** What is on today, if anything. */
export function onToday(s: SimState): Event | null {
  if (s.epoch === undefined) return null;
  const date = daysTo(s);
  if (date) {
    const f = FEASTS.find(([, m, d]) => m === date.month && d === date.day);
    if (f) return { kind: 'feast', feast: f[0], from: 17, to: f[0] === 'newyear' ? 24 : 22.5 };
    const born = today({ hours: 0, epoch: s.epoch })!;
    if (born.month === date.month && born.day === date.day && date.year > born.year) return { kind: 'feast', feast: 'birthday', who: 'biscuit', from: 14, to: 19 };
    const v = townsfolk(s).find((x) => BIRTHDAYS[x.id]?.[0] === date.month && BIRTHDAYS[x.id]?.[1] === date.day);
    if (v) return { kind: 'feast', feast: 'birthday', who: v.id, from: 14, to: 19 };
  }
  const n = dayNumber(s);
  if (n === s.snowDay) return { kind: 'feast', feast: 'snowday', from: 11, to: 17 };
  if (n % 14 === 0) return { kind: 'music', from: 18.5, to: 22 };
  if (n % 14 === 7) return { kind: 'contest', from: 12, to: 17 };
  if (n % 10 === 4) return { kind: 'trader', from: 9, to: 16 };
  return null;
}
/** The town is hung with things for the whole of a big day outside, though there is only one party. */
export const decked = (s: SimState): Feast | null => { const t = today(s); return t ? FEASTS.find(([, m, d]) => m === t.month && d === t.day)?.[0] ?? null : null; };
/** Whether it is going on this minute. */
export const onNow = (s: SimState): Event | null => { const e = onToday(s); const h = s.hours % 24; return e && h >= e.from && h < e.to && !(e.kind !== 'feast' && s.weather.kind === 'rain') ? e : null; };
export const keyOf = (s: SimState, e: Event): string => `${dayNumber(s)} ${e.feast ?? e.kind}`;

/** What each of them does about it. */
export const GOES: Readonly<Record<string, Kind>> = { listen: 'music', trade: 'trader', contest: 'contest', feast: 'feast' };
export function canGo(s: SimState, act: string): boolean {
  const e = onNow(s);
  return !!e && e.kind === GOES[act] && (e.to - (s.hours % 24)) > 0.7 && s.growth.fair.went !== keyOf(s, e);
}

// ---- Visitors ------------------------------------------------------------
export interface Guest { id: 'pim' | 'juniper'; name: string; species: 'mole' | 'mouse'; at: Pt; way: readonly Pt[] }
/** They come over the bridge, and go back the same way. */
const ROAD: readonly Pt[] = [{ x: 1890, y: 890 }, { x: 1690, y: 890 }];
export const GUESTS: Readonly<Record<'trader' | 'music', Guest>> = {
  trader: { id: 'pim', name: 'Pim', species: 'mole', at: { x: 1392, y: 936 }, way: [...ROAD, { x: 1440, y: 905 }] },
  music: { id: 'juniper', name: 'Juniper', species: 'mouse', at: { x: 1176, y: 874 }, way: [...ROAD, { x: 1300, y: 890 }] },
};
const WALK = 0.5;
/** Who is visiting, where they have got to, and whether they are walking. A sum, so there is nothing to remember. */
export function visiting(s: SimState): { guest: Guest; x: number; y: number; walking: boolean; heading: Pt; travelled: number; busy: boolean } | null {
  const e = onToday(s);
  if (!e || (e.kind !== 'trader' && e.kind !== 'music')) return null;
  const guest = GUESTS[e.kind];
  const h = s.hours % 24;
  const part = h < e.from ? 1 - (e.from - h) / WALK : h > e.to ? 1 - (h - e.to) / WALK : 1;
  if (part <= 0) return null;
  const way = [...guest.way, guest.at];
  const lengths = way.slice(1).map((p, i) => Math.abs(p.x - way[i]!.x) + Math.abs(p.y - way[i]!.y));
  let left = part * lengths.reduce((a, b) => a + b, 0);
  const travelled = left;
  let i = 0;
  while (i < lengths.length - 1 && left > lengths[i]!) left -= lengths[i++]!;
  const k = Math.min(1, left / lengths[i]!);
  const [a, b] = [way[i]!, way[i + 1]!];
  const back = h > e.to ? -1 : 1;
  return { guest, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, walking: part < 1, heading: part < 1 ? { x: (b.x - a.x) * back, y: (b.y - a.y) * back } : { x: 0, y: 1 }, travelled, busy: part === 1 && s.weather.kind !== 'rain' };
}

/** Where the neighbours stand, so that they aren't all in one place. */
const RING: Partial<Record<VillagerId, Pt>> = { marnie: { x: 1048, y: 946 }, otto: { x: 1230, y: 944 }, wren: { x: 1180, y: 964 }, fergus: { x: 1010, y: 915 }, tam: { x: 1010, y: 915 } };
const BANK: Partial<Record<VillagerId, Pt>> = { marnie: { x: 640, y: 1372 }, otto: { x: 640, y: 1196 }, wren: { x: 552, y: 1424 }, fergus: { x: 520, y: 1146 }, tam: { x: 520, y: 1146 } };
const QUEUE: Partial<Record<VillagerId, Pt>> = { marnie: { x: 1452, y: 986 }, otto: { x: 1322, y: 908 }, wren: { x: 1292, y: 988 }, fergus: { x: 1500, y: 985 }, tam: { x: 1400, y: 1000 } };
export const standFor = (who: VillagerId, act: string): Pt | null => (act === 'contest' ? BANK : act === 'trade' ? QUEUE : act === 'listen' || act === 'feast' ? RING : {})[who] ?? null;
export const LOOKS_AT: Readonly<Record<string, Pt>> = { contest: { x: 430, y: 1290 }, trade: GUESTS.trader.at, listen: GUESTS.music.at, feast: { x: 1120, y: 880 } };

// ---- What comes of it -----------------------------------------------------
type Think = (line: string) => void;
/** Which of the neighbours have been today, or are on their way. */
const here = (s: SimState, act: string): VillagerId[] => s.neighbours.filter((n) => { const f = s.folk?.[n.id]; return !n.down && n.id !== s.lost?.who && !!f && (f.doing?.id === act || (f.lastDone[act] ?? -1) > s.hours - (s.hours % 24)); }).map((n) => n.id);
const list = (who: readonly VillagerId[]): string => { const names = who.map((id) => villager(id).name); return names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)!}`; };
function warm(s: SimState, who: readonly VillagerId[], by: number): void {
  // An evening together counts as seeing somebody.
  for (const id of who) if (id !== s.lost?.who) { s.friends[id] = Math.min(1, s.friends[id] + by); s.growth.heart.seen[id] = s.hours; }
  s.needs.social = Math.min(1, s.needs.social + 0.08 * who.length);
}

export const TUNES = ['The Long Way Round', 'Two Buns', 'Mind the Step', 'Nobody’s Boat', 'Rain on a Tin Hat', 'The Mole’s Goodnight', 'Moss, Moss, Moss', 'A Small Brown Tune'] as const;
export function listen(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const f = s.growth.fair;
  const first = f.tunes.length === 0;
  const fresh = TUNES.filter((t) => !f.tunes.includes(t));
  const tune = fresh.length ? fresh[Math.floor(r.next() * fresh.length)]! : null;
  const with_ = here(s, 'listen');
  warm(s, with_, 0.02);
  if (tune) f.tunes.push(tune);
  think(tune ? 'I’ve got it. I’ve got the tune. Nobody talk to me.' : 'I knew ALL of those.');
  const crowd = with_.length ? ` ${list(with_)} came too, and nobody said anything for a whole song.` : ' I was the only one who came, so it was all for me.';
  mark('aimed', first ? `A mouse called Juniper came over the bridge with a squeezebox and played it in the plaza until it got dark. I didn’t know a box could be that sad and then that happy. I’ve got one of the tunes. It’s called “${tune}”.${crowd}`
    : tune ? `Juniper came back and played. The new one is “${tune}”, and it hasn’t left my head yet.${crowd}` : `Juniper played tonight, and I knew every one. I hummed the low bits.${crowd}`, first ? 'He heard Juniper play in the plaza.' : `He listened to Juniper play${tune ? ` “${tune}”` : ''}.`, first ? 0.7 : 0.35);
}

const NEWS = ['There’s a town two hills over where the clock runs backwards and everybody is very well rested.', 'The sea is still there. Pim checked.', 'Somebody downriver has taught a duck to deliver letters. Not well.', 'There’s a hill to the north that hums.', 'There’s a market where they only sell things beginning with P.', 'Pim once met a raccoon with no stripes, who didn’t want to talk about it.', 'The ferry two towns down has been painted yellow, and there have been arguments.'] as const;
export function trade(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const f = s.growth.fair;
  const first = !f.met.includes('pim');
  if (first) f.met.push('pim');
  const hello = first ? 'A mole called Pim came over the bridge with a cart. Pim buys things and sells things, and doesn’t live anywhere, on purpose. ' : 'Pim was here with the cart. ';
  const news = ` Pim’s news: “${NEWS[f.deals % NEWS.length]!}”`;
  const x = bought(s);
  const { stuff } = s.growth;
  const has = MATERIALS.reduce((n, m) => n + stuff[m], 0);
  if (!x || has < 4 || r.next() < 0.15) {
    think(x ? 'I’ve got a stick and a wave. Is that enough?' : 'I’ve already got one of everything.');
    mark('aimed', `${hello}${x && has < 4 ? `I wanted ${x.name}, but all I had to swap was a wave. Pim took the wave and kept the rest for next time.` : 'I looked at everything twice and didn’t swap anything. Pim said that looking is free.'}${news}`, 'He looked over the trader’s cart.', 0.2);
    f.deals++;
    return;
  }
  // He gives what he has most of.
  const most = [...MATERIALS].sort((a, b) => stuff[b] - stuff[a])[0]!;
  const paid = Math.min(3, stuff[most]);
  stuff[most] -= paid;
  if (paid < 3) for (const m of MATERIALS) if (stuff[m] > 0) { stuff[m]--; break; }
  f.deals++;
  bringHome(s, x.id);
  think('It’s MINE. It was on a cart and now it’s mine.');
  mark('aimed', `${hello}I swapped ${paid === 1 ? 'a bit' : paid === 2 ? 'two bits' : 'three bits'} of ${most} for ${x.name}. We both thought we’d won.${news}`, `He swapped some ${most} for ${x.name} off the trader’s cart.`, 0.5);
}

const likely = (t: Thing): number => Math.sqrt(t.size![1] * Math.sqrt(t.luck));
const weighted = (from: readonly Thing[], r: Rng): Thing => { let k = r.next() * from.reduce((n, t) => n + likely(t), 0); return from.find((t) => (k -= likely(t)) <= 0) ?? from[0]!; };
/** What comes up on the line. Bigger if he has had practice, and mostly a matter of luck. */
function pull(s: SimState, r: Rng, skill: number): { fish: Thing; cm: number } {
  const about = THINGS.filter((t) => t.kind === 'fish' && inSeason(s, t));
  const fish = weighted(about, r);
  const [low, high] = fish.size!;
  const k = 0.25 + 0.75 * r.next();
  return { fish, cm: Math.round(low + (high - low) * Math.min(1, k * (0.8 + skill * 0.4))) };
}
export function enter(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const e = onToday(s);
  if (e?.kind !== 'contest') return;
  const f = s.growth.fair;
  const { fish, cm } = pull(s, r, s.growth.skills.fishing);
  f.cast = { key: keyOf(s, e), id: fish.id, cm };
  f.entered++;
  warm(s, here(s, 'contest'), 0.015);
  think(`${cm} centimetres! Write it down before it moves!`);
  mark('aimed', `It was the day of the longest fish. ${f.entered === 1 ? 'Everybody stands round the pond being quiet at each other. ' : ''}Mine was ${fish.name}, ${cm} centimetres, and then I put it back.`, `He caught ${fish.name} of ${cm} centimetres in the fishing contest.`, 0.35);
}

/** Once a second. The contest is measured up at the end of the day, whether or not he was in it. */
export function mind(s: SimState, r: Rng, mark: Mark, think: Think): void {
  const f = s.growth.fair;
  if (s.epoch === undefined) return;
  const t = today(s)!;
  // The first proper snow of a winter gets a day of its own, and this one is tomorrow if it is already late.
  if ((t.month >= 11 || t.month < 4) && (s.snow ?? 0) > 0.3 && s.growth.year.snows > 0 && (s.snowDay === undefined || dayNumber(s) - s.snowDay > 60 * 150)) s.snowDay = dayNumber(s) + (s.hours % 24 > 10 ? 1 : 0);
  const e = onToday(s);
  if (e?.kind !== 'contest' || s.hours % 24 < e.to + 1 || f.judged === keyOf(s, e)) return;
  f.judged = keyOf(s, e);
  const day = s.hours - (s.hours % 24);
  const all: { who: VillagerId | 'biscuit'; cm: number }[] = townsfolk(s).filter((v) => (s.folk?.[v.id]?.lastDone.contest ?? -1) > day && v.id !== s.lost?.who).map((v) => ({ who: v.id, cm: pull(s, r, 0.35).cm }));
  const mine = f.cast?.key === f.judged ? f.cast : null;
  f.cast = null;
  if (mine) all.push({ who: 'biscuit', cm: mine.cm });
  if (all.length === 0) return;
  const best = all.reduce((a, b) => (b.cm > a.cm ? b : a));
  f.last = { ...best, hours: s.hours };
  if (!mine || s.body.pose === 'sleep') return;
  if (best.who === 'biscuit' && all.length > 1) {
    f.won++;
    s.spirits = Math.min(1, s.spirits + 0.35);
    think('I WON?');
    mark('aimed', f.won === 1 ? `I won the longest fish. ME. ${mine.cm} centimetres. There’s a ribbon, and it’s red, and it’s mine, and I said “well done everybody” in a very calm voice.` : `I won the longest fish again, with ${mine.cm} centimetres. That’s ${f.won} times. I’m trying to be ordinary about it.`, `He won the fishing contest with ${thingOf(mine.id).name} of ${mine.cm} centimetres.`, 0.8);
  } else if (best.who === 'biscuit') mark('aimed', 'I won the longest fish, but I was the only one fishing. I came first and last.', 'He was the only one in the fishing contest.', 0.15);
  else {
    const { name } = villager(best.who);
    think(`Well done, ${name}. Well DONE.`);
    mark('aimed', `${name} won the longest fish, with ${best.cm} centimetres. ${best.cm - mine.cm < 4 ? `Mine was ${mine.cm}. I’d like to see that tape measure.` : 'I clapped. It was a very long fish.'}`, `${name} won the fishing contest.`, 0.15);
  }
}

export function celebrate(s: SimState, mark: Mark, think: Think): void {
  const e = onNow(s) ?? onToday(s);
  if (e?.kind !== 'feast') return;
  const with_ = here(s, 'feast');
  warm(s, with_, 0.03);
  const all = with_.length ? list(with_) : '';
  const came = all ? ` ${all} ${with_.length === 1 ? 'was' : 'were'} there${with_.length > 2 ? ', which is everybody' : ''}.` : ' I was early, or everybody else was late. I kept it going until somebody came.';
  const say = (thought: string, says: string, note: string, joy = 0.6): void => { think(thought); mark('aimed', says + came, note, joy); };
  switch (e.feast) {
    case 'newyear': return say('Goodbye, old one. You were all right.', 'It’s the last night of the year. We hung lanterns up in the plaza so the new one could find us. I asked what happens to the old one, and nobody knew, so I said thank you to it, in case.', 'He saw the old year out in the plaza.');
    case 'midwinter': return say('It gets lighter from here. We made it.', 'It’s the longest night there is, so we all stood round the lights and made it shorter. From tomorrow there’s a little bit more day. I’m going to look out for the bit.', 'He kept the longest night with the others.');
    case 'midsummer': return say('The sun forgot to go to bed.', 'It’s the longest day. The sun wouldn’t go in and neither would we. We had supper in the plaza with no lamps, just to show off.', 'He kept midsummer in the plaza.');
    case 'pumpkins': return say('Boo. …sorry. Boo.', 'It’s Pumpkin Night. We put faces on them and lights in the faces. Mine came out looking worried, so I sat next to it.', 'He carved a pumpkin on Pumpkin Night.');
    case 'snowday': return say('Everything is shut and everybody is OUT.', 'It’s the first proper snow, and when that happens the town stops. There’s no work. There’s cocoa in the plaza, and you’re allowed to throw things at Otto, but only soft ones.', 'He was out in the first snow with the others.');
    case 'birthday': {
      if (e.who === 'biscuit') return say('They KNEW? I didn’t know!', 'It turns out I’ve got a birthday. There was a bun with a candle in it, and they sang, and I didn’t know where to put my face. I’m one more than I was. I wished for the same again.', 'They kept his birthday in the plaza.', 0.9);
      const { name } = villager(e.who!);
      if (e.who === s.lost?.who) return say(`Happy birthday, ${name}.`, `It would have been ${name}’s birthday. There was a cake anyway, with a slice cut out of it that nobody ate. I told the slice about the river.`, `He kept ${name}’s birthday without ${name}.`, 0.1);
      s.friends[e.who!] = Math.min(1, s.friends[e.who!] + 0.05);
      return say(`Happy birthday to ${name}, happy birthday to ${name}…`, `It’s ${name}’s birthday. I sang the loudest. I don’t know if that’s a present, but ${name} looked as if it was.`, `He sang at ${name}’s birthday.`);
    }
  }
}
export function went(s: SimState): void { const e = onToday(s); if (e) s.growth.fair.went = keyOf(s, e); }

const NAMES: Record<Kind, string> = { music: 'Juniper is playing in the plaza', trader: 'Pim the trader is in town', contest: 'It’s the day of the longest fish', feast: '' };
const FEAST_NAMES: Record<Feast, string> = { newyear: 'The last night of the year', midwinter: 'The longest night', midsummer: 'The longest day', pumpkins: 'Pumpkin Night', snowday: 'The first snow, and nobody is working', birthday: '' };
export const calls = (e: Event): string => (e.feast === 'birthday' ? `It’s ${e.who === 'biscuit' ? 'Biscuit' : villager(e.who!).name}’s birthday` : e.feast ? FEAST_NAMES[e.feast] : NAMES[e.kind]);
