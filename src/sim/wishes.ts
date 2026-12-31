/**
 * Wishes. Now and then something he cares about is something the town has no way of letting him do. Then he wishes.
 * A wish does nothing at all by itself. It is an idea, in his words, for somebody outside to read and make up their
 * own mind about. If it ever comes true nobody tells him: the town will simply have more in it than it did.
 */
import { plain } from './crafts';
import type { Interest, Mark } from './growth';
import type { SimState } from './state';

export interface Wish { id: number; about: string; said: string; at: number }
export interface Wishes { open: Wish | null; past: Wish[]; count: number; /** When the last one was over. */ last: number }
const LASTING = 36;
const BETWEEN = 24 * 12;
export const newWishes = (hours: number): Wishes => ({ open: null, past: [], count: 0, last: hours - BETWEEN + 24 });

/** What there is something to do about already: look at it, grow it, dig for it, build it, bake it or write it. */
const CAN = /\b(kites?|bonsai|riddles?|pastr(y|ies)|hats?|bridges?|roots?|chees\w*|sourdough|bread|loa(f|ves)|comets?|moon|stars?|constellations?|planets?|telescopes?|(sun)?flowers?|gardens?|gardening|ferns?|moss|orchards?|plants?|seeds?|trees?|acorns?|fish(ing)?|fireflies|butterfl(y|ies)|buns?|toast|cocoa|berries|carrots?|letters?|notes?|detectives?|myster(y|ies)|fossils?|museums?|collect(ing|ions?)|shells?|snails?|insects?|bugs?|beetles?|moths?|snow\w*|buttons?|coins?|treasure|digging|bells?|chimes?|windmills?|pinwheels?|swings?|benches|lanterns?|lamps?|furniture|rugs?|quilts?|decorat\w*|danc(e|es|ing)|napping|books?|programs?|coding|chalk|robots?|clockwork|dreams?|wells?)\b/i;
/** Things to think about. Nobody can build those. */
const THOUGHTS = /\b(identit\w*|choices?|simulat\w*|time|self|minds?|conscious\w*|exist\w*|death|dying|grief|worlds?|cozy|cosy|secrets?|diar(y|ies)|builders?|free will|memor(y|ies)|friendship|feelings?)\b/i;
/** He has something of his own to do with it: a thing he built, a game, a program. */
const hasOne = (s: SimState, name: string): boolean => {
  const { creations, project, pastimes, programs } = s.growth;
  const own = [...creations.map((c) => c.design.name), project?.design.name ?? '', ...pastimes.map((p) => p.name), ...programs.map((p) => p.name)].join(' ').toLowerCase();
  return name.toLowerCase().split(/[^\p{L}]+/u).some((w) => w.length > 4 && own.includes(w.replace(/s$/, '')));
};
export const stuckOn = (s: SimState, i: Interest): boolean => i.heat > 0.5 && s.hours - i.since > LASTING && !CAN.test(i.name) && !THOUGHTS.test(i.name) && !hasOne(s, i.name);

/** Once an hour. One at a time, and never twice about the same thing. */
export function yearn(s: SimState, mark: Mark): void {
  const w = s.growth.wishes;
  if (w.open || s.hours - w.last < BETWEEN || s.body.pose === 'sleep') return;
  const i = [...s.growth.interests].sort((a, b) => b.heat - a.heat).find((x) => !w.past.some((p) => p.about === x.name) && stuckOn(s, x));
  if (!i) return;
  const said = `I wish I could do something with ${i.name}, and not only read about it.`;
  w.open = { id: ++w.count, about: i.name, said, at: s.hours };
  s.thought = { text: said, n: s.thought.n + 1 };
  mark('wished', said, wished(said), 0.4);
}
const wished = (said: string): string => `He made a wish: “${said}”`;

/** Better words for it, and nothing more. */
export function rewordWish(s: SimState, id: number, raw: unknown): boolean {
  const o = s.growth.wishes.open;
  const said = plain(raw, 140);
  if (!o || o.id !== id || !said || said !== raw || said === o.said || !/^I wish .{8,}[.!]$/.test(said) || /[@/…]/.test(said)) return false;
  const e = s.today.find((x) => x.id === 'wished' && x.what === o.said);
  const m = s.memories.find((x) => x.act === 'wished' && x.text === wished(o.said));
  if (e) { e.what = said; e.note = wished(said); }
  if (m) m.text = wished(said);
  if (s.thought.text === o.said) s.thought = { text: said, n: s.thought.n + 1 };
  o.said = said;
  return true;
}
/** It has been read and settled, one way or the other. He isn't told: it just stops going round in his head. */
export function letGo(s: SimState, id: number): boolean {
  const w = s.growth.wishes;
  if (w.open?.id !== id) return false;
  w.past = [...w.past, w.open].slice(-40);
  w.open = null;
  w.last = s.hours;
  return true;
}
