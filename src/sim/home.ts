/**
 * The inside of his house. He makes some of it, is given some of it, and brings some of it home, and then he decides
 * where it goes. What he likes is whatever he is like just then, so the room changes when he does. Some things have
 * nothing to do with taste: the crust of his first good loaf is there because it was the first.
 */
import { seasonOf, type Season } from './calendar';
import type { Mark } from './growth';
import type { Material } from './crafts';
import type { Rng } from './rng';
import type { SimState } from './state';
import type { Theme } from './growth';
import { alive, thingOf } from './things';
import { villager, type VillagerId } from './villagers';

/** Where a thing can go. There is room for one in each. */
export const SLOTS = ['wall', 'sill', 'ceiling', 'corner', 'rug', 'blanket', 'shelf'] as const;
export type Slot = (typeof SLOTS)[number];
export type Source = 'start' | 'made' | 'kept' | 'trader' | VillagerId;
export interface Furniture {
  id: string; name: string; slot: Slot; theme: Theme; from: Source;
  /** What it takes, for something he can make. */
  needs?: Partial<Record<Material, number>>;
  season?: Season;
  /** For something out of his own life: whether it has happened yet. */
  when?: (s: SimState) => boolean;
  /** What he says about it once it is up. */
  says: string;
}
const f = (id: string, slot: Slot, name: string, theme: Theme, from: Source, says: string, extra: Partial<Furniture> = {}): Furniture => ({ id, slot, name, theme, from, says, ...extra });

export const FURNITURE: readonly Furniture[] = [
  f('fishdrawing', 'wall', 'his drawing of the clever fish', 'water', 'start', 'It watches me have my toast.'),
  f('roundrug', 'rug', 'the round red rug', 'food', 'start', 'It’s been here longer than I have.'),
  f('blueblanket', 'blanket', 'the blue blanket', 'sky', 'start', 'It knows what shape I am.'),

  f('map', 'wall', 'a map of Mossbell', 'places', 'made', 'We’re the dot. The dot’s got ears.', { needs: { cloth: 1, string: 1 } }),
  f('buttons', 'wall', 'his best buttons in a frame', 'digging', 'made', 'They’re all facing me. It’s like having a very small crowd.', { needs: { wood: 1, metal: 1 } }),
  f('leafwreath', 'wall', 'a ring of red leaves', 'plants', 'made', 'The tree had finished with them.', { needs: { string: 1 }, season: 'autumn' }),
  f('snowflake', 'wall', 'a big paper snowflake', 'weather', 'made', 'This one can’t melt. I checked by breathing on it.', { needs: { cloth: 1 }, season: 'winter' }),
  f('oldkite', 'wall', 'one of his kites', 'sky', 'kept', 'It’s having a rest from being up.', { when: (s) => s.growth.kites.goes.length > 8 }),
  f('ribbon', 'wall', 'his ribbon for the longest fish', 'water', 'kept', 'It’s only a ribbon. I mention it to everybody who comes in, but it’s only a ribbon.', { when: (s) => s.growth.fair.won > 0 }),
  f('jamjar', 'sill', 'flowers in a jam jar', 'plants', 'made', 'They’re facing out. I think they miss it.', { needs: { glass: 1 }, season: 'spring' }),
  f('candle', 'sill', 'a candle in a cup', 'stories', 'made', 'It makes everything move a bit. I like that and I don’t.', { needs: { string: 1, glass: 1 } }),
  f('toyboat', 'sill', 'a boat about as big as a bun', 'water', 'made', 'It’s got a sail and nobody on it. I waved.', { needs: { wood: 1, cloth: 1 } }),
  f('bottles', 'sill', 'three bottles, green, blue and brown', 'making', 'made', 'In the morning there are three colours on my floor, and I stand in the blue one.', { needs: { glass: 2 } }),
  f('paperstars', 'ceiling', 'stars on strings', 'sky', 'made', 'Now I can do the stars when it’s raining.', { needs: { string: 1, cloth: 1 } }),
  f('sticksmobile', 'ceiling', 'sticks that go round', 'making', 'made', 'It turns when I walk under it. It’s noticed me.', { needs: { wood: 1, string: 1 } }),
  f('lantern', 'ceiling', 'a tin lantern with holes in it', 'stories', 'made', 'It puts spots on the walls. It’s like being inside a strawberry.', { needs: { metal: 1, string: 1 } }),
  f('stool', 'corner', 'a stool with three legs', 'making', 'made', 'It had four. We don’t talk about it.', { needs: { wood: 2 } }),
  f('basket', 'corner', 'a basket for odd things', 'places', 'made', 'They hadn’t got a place. Now they’ve got one.', { needs: { string: 2, wood: 1 } }),
  f('stoneheap', 'corner', 'a very good heap of stones', 'digging', 'made', 'It isn’t a mess. There’s an order. I know the order.', { needs: { stone: 2 } }),
  f('stripedrug', 'rug', 'a stripy rug made of scraps', 'making', 'made', 'It goes with my tail. I didn’t plan that. I did plan that.', { needs: { cloth: 2 } }),
  f('mossrug', 'rug', 'a green rug, nearly moss', 'plants', 'made', 'It’s like standing outside, inside.', { needs: { cloth: 1, seeds: 1 } }),
  f('moonrug', 'rug', 'a rug with the moon on it', 'sky', 'made', 'I can say I’ve stood on it.', { needs: { cloth: 2, string: 1 } }),
  f('patchquilt', 'blanket', 'a quilt with a lot of corners', 'stories', 'made', 'Every bit of it used to be something else. Same as me, probably.', { needs: { cloth: 2, string: 1 } }),
  f('starblanket', 'blanket', 'a dark blanket with stars', 'sky', 'made', 'If I put my head under, it’s still night.', { needs: { cloth: 2 } }),
  f('crust', 'corner', 'the crust of his first good loaf', 'food', 'kept', 'It isn’t for eating. I’ve told myself several times.', { when: (s) => s.growth.sourdough.loaves.some((l) => l.q >= 3) || s.growth.sourdough.fed.length > 0 }),
  f('plank', 'shelf', 'a shelf for what he keeps', 'making', 'made', 'It’s a plank and it’s a museum of just me.', { needs: { wood: 1, metal: 1 }, when: (s) => s.growth.museum.home.length > 0 }),

  f('mustardblanket', 'blanket', 'a yellow knitted blanket', 'people', 'marnie', 'It smells a bit of the bakery. I sleep better and wake up hungrier.'),
  f('copperpan', 'wall', 'an old copper pan', 'food', 'marnie', 'You can see your face in it, but wider.'),
  f('bookstack', 'corner', 'a stack of old books', 'stories', 'otto', 'One’s about drains. I’ve kept it at the bottom, where drains go.'),
  f('brasslamp', 'sill', 'a little brass lamp', 'stories', 'otto', 'It’s read more books than anybody.'),
  f('herbs', 'ceiling', 'a bunch of herbs', 'plants', 'wren', 'The whole room smells green. It’s upside down and it doesn’t seem to mind.'),
  f('potplant', 'corner', 'a big leafy plant', 'plants', 'wren', 'It’s taller than me. We’ve agreed not to mention it.'),

  f('wrongclock', 'wall', 'a clock that’s always wrong', 'people', 'trader', 'It says ten past four. It’s right twice a day, and the rest of the time it’s confident.'),
  f('cactus', 'sill', 'a cactus with one flower', 'plants', 'trader', 'I hugged it. Once.'),
  f('drum', 'corner', 'a painted drum', 'music', 'trader', 'It’s for special occasions, like when I walk past it.'),
  f('searug', 'rug', 'a blue rug with waves on it', 'water', 'trader', 'The trader said it’s from the sea. I took my shoes off, and I don’t wear shoes.'),
  f('glassball', 'ceiling', 'a green glass ball in a net', 'water', 'trader', 'It used to float. Now it hangs. It’s taken it well.'),
  f('songbird', 'sill', 'a tin bird that nearly sings', 'music', 'trader', 'You wind it up and it goes “eep”. That’s all of it. It’s perfect.'),
];
export const furniture = (id: string): Furniture => FURNITURE.find((x) => x.id === id)!;

export interface Home {
  own: { id: string; hours: number }[];
  /** What is where, and since when. */
  set: Partial<Record<Slot, { id: string; since: number }>>;
  /** When he last made something, and when he last moved things about. */
  made: number; moved: number;
  /** When a neighbour last gave him something for it. */
  gift: number;
}
export const newHome = (hours: number): Home => ({
  own: FURNITURE.filter((x) => x.from === 'start').map((x) => ({ id: x.id, hours })),
  set: { wall: { id: 'fishdrawing', since: hours }, rug: { id: 'roundrug', since: hours }, blanket: { id: 'blueblanket', since: hours } },
  made: hours - 100, moved: hours, gift: hours - 100,
});
const has = (s: SimState, id: string): boolean => s.growth.home.own.some((x) => x.id === id);
const met = (s: SimState, x: Furniture): boolean => (!x.when || x.when(s)) && (!x.season || x.season === seasonOf(s));

/** How much he fancies something: what he is keen on just now, how new it is, and how long he has been looking at it. */
export function fancy(s: SimState, x: Furniture): number {
  const heat = Math.max(0, ...s.growth.interests.filter((i) => i.theme === x.theme).map((i) => i.heat));
  const mine = s.growth.home.own.find((o) => o.id === x.id);
  const up = s.growth.home.set[x.slot];
  const age = mine ? s.hours - mine.hours : 0;
  const tired = up?.id === x.id ? Math.min(0.5, (s.hours - up.since) / 1600) : 0;
  // Something for the season looks right in it, and a bit sad afterwards.
  const apt = x.season ? (x.season === seasonOf(s) ? 0.35 : -0.6) : 0;
  return 0.3 + 0.7 * heat + 0.5 * Math.max(0, 1 - age / 300) + apt + (x.from === 'kept' ? 0.25 : 0) - tired;
}

/** What he could make for the house with what is in his pockets, the one he wants most first. */
function makeable(s: SimState): Furniture[] {
  return FURNITURE.filter((x) => x.from === 'made' && !has(s, x.id) && met(s, x) && Object.entries(x.needs!).every(([m, n]) => s.growth.stuff[m as Material] >= n)).sort((a, b) => fancy(s, b) - fancy(s, a));
}
/** The fuller the house, the longer it is before he wants another thing in it. */
export const canFurnish = (s: SimState): boolean => { const h = s.growth.home; return !s.me && !!seasonOf(s) && s.hours - h.made > 90 + 12 * h.own.length && makeable(s).length > 0; };

/** What would go where, if he did it now. */
function better(s: SimState): { slot: Slot; id: string } | null {
  let best: { slot: Slot; id: string; by: number } | null = null;
  for (const slot of SLOTS) {
    const up = s.growth.home.set[slot];
    const now = up ? fancy(s, furniture(up.id)) : 0;
    for (const o of s.growth.home.own) {
      const x = furniture(o.id);
      if (x.slot !== slot || o.id === up?.id) continue;
      const by = fancy(s, x) - now;
      if (by > (best?.by ?? 0.12)) best = { slot, id: o.id, by };
    }
  }
  return best;
}
/** Things of his own that the house ought to have in it. */
const owed = (s: SimState): Furniture | undefined => FURNITURE.find((x) => x.from === 'kept' && !has(s, x.id) && met(s, x));
export const canArrange = (s: SimState): boolean => { const h = s.growth.home; return !s.me && !!seasonOf(s) && s.hours - h.moved > 60 && (!!owed(s) || !!better(s)); };

type Think = (line: string) => void;
const gain = (s: SimState, id: string): void => { if (!has(s, id)) s.growth.home.own.push({ id, hours: s.hours }); };

export function furnish(s: SimState, mark: Mark, think: Think): void {
  const x = canFurnish(s) ? makeable(s)[0] : undefined;
  if (!x) return;
  for (const [m, n] of Object.entries(x.needs!)) s.growth.stuff[m as Material] -= n;
  const h = s.growth.home;
  const first = h.own.every((o) => furniture(o.id).from !== 'made');
  h.made = s.hours;
  // He can't wait to see it in there.
  h.moved = s.hours - 100;
  gain(s, x.id);
  s.growth.skills.building = Math.min(1, s.growth.skills.building + 0.006);
  think('That’s going in my house.');
  mark('aimed', first ? `I’ve made ${his(x.name)}. It isn’t for the town, it’s for indoors. I’ve never made a thing just for me to look at.` : `I’ve made ${his(x.name)} for my house.`, `He made ${x.name} for his house.`, 0.4);
}
/** The way he would say it himself. */
const his = (name: string): string => name.replace(/\bhis\b/g, 'my').replace(/\bhe\b/g, 'I').replace('I keeps', 'I keep');

const WHERE: Record<Slot, string> = { wall: 'on the wall', sill: 'on the windowsill', ceiling: 'up by the ceiling', corner: 'in the corner', rug: 'on the floor', blanket: 'on the bed', shelf: 'on the wall over the bed' };
export function arrange(s: SimState, mark: Mark, think: Think): void {
  if (!canArrange(s)) return;
  const h = s.growth.home;
  const own = owed(s);
  if (own) gain(s, own.id);
  const pick = own ? { slot: own.slot, id: own.id } : better(s);
  if (!pick) return;
  const old = h.set[pick.slot];
  const x = furniture(pick.id);
  const back = old && h.own.find((o) => o.id === pick.id)!.hours < old.since;
  h.set[pick.slot] = { id: pick.id, since: s.hours };
  h.moved = s.hours;
  s.needs.comfort = Math.min(1, s.needs.comfort + 0.2);
  think(x.says);
  const full = SLOTS.filter((k) => h.set[k]).length;
  const gone = old ? ` ${his(furniture(old.id).name).replace(/^./, (c) => c.toUpperCase())} ${h.own.length % 2 ? 'can live under the bed for now.' : 'can have a rest under the bed.'}` : '';
  mark('aimed', full === SLOTS.length && !old ? `I’ve put ${his(x.name)} ${WHERE[pick.slot]}, and there aren’t any empty places left. I sat on the bed and looked. It looks like somebody lives here. It’s me.`
    : back ? `I’ve put ${his(x.name)} back ${WHERE[pick.slot]}. I’d missed it.${gone}` : `I’ve put ${his(x.name)} ${WHERE[pick.slot]}. ${x.says}${gone}`, `He put ${x.name} ${WHERE[pick.slot]} in his house.`, full === SLOTS.length && !old ? 0.6 : 0.25);
}

/** A good friend now and then has something that would look better at his. Not often: it is a present. */
export function present(s: SimState, r: Rng, who: VillagerId, mark: Mark, think: Think): boolean {
  const h = s.growth.home;
  const x = FURNITURE.find((o) => o.from === who && !has(s, o.id));
  if (s.me || !x || !seasonOf(s) || s.friends[who] < 0.55 || s.hours - h.gift < 24 * 12 || r.next() > 0.12) return false;
  h.gift = s.hours;
  h.moved = s.hours - 100;
  gain(s, x.id);
  const { name } = villager(who);
  s.friends[who] = Math.min(1, s.friends[who] + 0.03);
  think('For my HOUSE?');
  mark('aimed', `${name} gave me something for my house. It’s ${his(x.name)}. ${s.growth.home.own.length % 2 ? 'I carried it home the long way, so that more people would see me with it.' : 'I said thank you three times, once for each paw I could spare.'}`, `${name} gave him ${x.name} for his house.`, 0.65);
  return true;
}
/** From somebody passing through. */
export const bought = (s: SimState): Furniture | undefined => FURNITURE.filter((x) => x.from === 'trader' && !has(s, x.id)).sort((a, b) => fancy(s, b) - fancy(s, a))[0];
export function bringHome(s: SimState, id: string): void { gain(s, id); s.growth.home.moved = s.hours - 100; }

/** What is in there, for whoever wants to know. */
export const roomText = (s: SimState): { id: string; name: string; where: string; says: string; since: number }[] => SLOTS.flatMap((k) => { const at = s.growth.home.set[k]; if (!at) return []; const x = furniture(at.id); return [{ id: at.id, name: x.name, where: WHERE[k], says: x.says, since: at.since }]; });
/** The things on his own shelf, newest first. */
export const keepsakes = (s: SimState): string[] => (s.growth.home.set.shelf ? s.growth.museum.home.slice(-4).reverse().map((p) => p.id) : []);
export const keepsakeText = (id: string): string => (alive(thingOf(id)) ? `his drawing of ${thingOf(id).name}` : thingOf(id).name);
