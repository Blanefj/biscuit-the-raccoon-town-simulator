/**
 * Everything there is to find in and around Mossbell. Most of it belongs to one part of the year, some of it only comes
 * out at night or in the rain, and a few things are so rare that he may wait weeks for one. Nobody has given him the list.
 */
import { today } from './calendar';
import type { SimState } from './state';
import type { WeatherKind } from './weather';

export const KINDS = ['fish', 'bug', 'shell', 'fossil'] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_NAMES: Record<Kind, string> = { fish: 'Fish', bug: 'Bugs', shell: 'Shells', fossil: 'Fossils' };
/** What to draw it as. */
export type Look = 'fish' | 'long' | 'round' | 'wings' | 'dragon' | 'beetle' | 'hopper' | 'spider' | 'spiral' | 'cone' | 'clam' | 'coil' | 'trilobite' | 'leaf' | 'star' | 'tooth' | 'gem' | 'print';
export interface Thing {
  id: string; kind: Kind; name: string;
  /** The first and last month it can be found, wrapping past the new year. */
  months: readonly [number, number];
  /** How likely he is to come across it in one go. */
  luck: number;
  look: Look; colour: number; mark: number;
  /** What he would write on the label if nobody helped him with the words. */
  label: string;
  hours?: readonly [number, number]; weather?: readonly WeatherKind[];
  /** For a fish, how long they are, in centimetres. */
  size?: readonly [number, number];
}

const COMMON = 0.11;
const UNCOMMON = 0.03;
const RARE = 0.006;
const YEAR = [1, 12] as const;
type Extra = Pick<Thing, 'hours' | 'weather' | 'size'>;
const thing = (id: string, kind: Kind, name: string, months: Thing['months'], luck: number, look: Look, colour: number, mark: number, label: string, extra: Extra = {}): Thing => ({ id, kind, name, months, luck, look, colour, mark, label, ...extra });

export const THINGS: readonly Thing[] = [
  thing('stickleback', 'fish', 'a stickleback', YEAR, COMMON, 'fish', 0x8fa86b, 0xc8553a, 'It has three spikes and it’s smaller than my thumb. I respect that.', { size: [3, 8] }),
  thing('perch', 'fish', 'a perch', YEAR, COMMON, 'round', 0x9db06a, 0x4d5c3c, 'It has stripes, like my tail. We looked at each other for a while.', { size: [12, 38] }),
  thing('minnow', 'fish', 'a minnow', [3, 11], COMMON, 'fish', 0xa9b7a0, 0x6d7f74, 'There were about a hundred of these. This is the one who said yes.', { size: [4, 9] }),
  thing('roach', 'fish', 'a roach', [4, 11], COMMON, 'round', 0xb9c4cc, 0xc8553a, 'Red eyes. It hadn’t been crying. That’s just how they come.', { size: [10, 32] }),
  thing('gudgeon', 'fish', 'a gudgeon', [5, 10], UNCOMMON, 'long', 0xb59b72, 0x6b5a44, 'It has a tiny beard and it lives on the bottom, minding its business.', { size: [8, 17] }),
  thing('tench', 'fish', 'a tench', [5, 9], UNCOMMON, 'round', 0x6f7d3f, 0x4b5530, 'Very green, very slow, and up very early. I was up very early too.', { hours: [5, 9], size: [20, 55] }),
  thing('carp', 'fish', 'a carp', [6, 9], UNCOMMON, 'round', 0xc09a4f, 0x8a6a35, 'It’s older than me. It let me hold it for one second, and then it had things to do.', { size: [30, 80] }),
  thing('pike', 'fish', 'a pike', [10, 3], UNCOMMON, 'long', 0x7d8c55, 0xd8cf9c, 'All teeth at one end. I drew it from further away than the others.', { size: [40, 110] }),
  thing('grayling', 'fish', 'a grayling', [11, 2], UNCOMMON, 'fish', 0x9fb0bd, 0x8a6f9e, 'It has a big fin on its back like a sail, and it likes the cold. Somebody has to.', { size: [18, 45] }),
  thing('eel', 'fish', 'an eel', [6, 10], RARE, 'long', 0x5d6152, 0xc9bf8a, 'It isn’t a snake. I asked twice. It’s on its way to the sea, and I was in the way.', { weather: ['rain', 'fog', 'cloud'], hours: [18, 24], size: [35, 90] }),
  thing('orfe', 'fish', 'a golden orfe', [4, 6], RARE, 'fish', 0xe2943a, 0xf3cf8a, 'It’s ORANGE. Nobody told it that it’s a river fish and should be brown.', { size: [18, 48] }),
  thing('burbot', 'fish', 'a burbot', [12, 2], RARE, 'long', 0x8a7550, 0x4e4230, 'One whisker, right in the middle of its chin. Only comes when it’s freezing. I’ve got questions.', { size: [25, 60] }),

  thing('woodlouse', 'bug', 'a woodlouse', YEAR, COMMON, 'beetle', 0x7d8590, 0x565c66, 'When it’s worried it turns into a ball. I’ve tried this. It half works.'),
  thing('ladybird', 'bug', 'a ladybird', [3, 10], COMMON, 'beetle', 0xcf4a35, 0x33263b, 'Seven spots. I counted them out loud and it waited until I’d finished.'),
  thing('bumblebee', 'bug', 'a bumblebee', [3, 9], COMMON, 'beetle', 0xe0a93a, 0x33263b, 'It’s wearing a coat in the sun. It must be very busy or very cold.'),
  thing('brimstone', 'bug', 'a brimstone butterfly', [2, 4], UNCOMMON, 'wings', 0xe8dc6a, 0xd98f3a, 'The first butterfly of the year. It looked like a leaf that had changed its mind.', { weather: ['sun', 'cloud'] }),
  thing('orangetip', 'bug', 'an orange-tip butterfly', [4, 5], UNCOMMON, 'wings', 0xf4efe2, 0xe8883a, 'Somebody has dipped its corners in marmalade.', { weather: ['sun', 'cloud'] }),
  thing('peacock', 'bug', 'a peacock butterfly', [3, 9], COMMON, 'wings', 0xb5472f, 0x5b8291, 'It has four eyes painted on it, and two real ones. I didn’t know which to talk to.', { weather: ['sun', 'cloud'] }),
  thing('damselfly', 'bug', 'a damselfly', [5, 8], COMMON, 'dragon', 0x4f9bc4, 0xbfe0ea, 'A blue pin with wings. It sat on my nose as if I were furniture.'),
  thing('dragonfly', 'bug', 'a dragonfly', [6, 9], UNCOMMON, 'dragon', 0x5f9a55, 0xd5e8dc, 'It can go backwards. I’ve been watching for an hour and I still can’t.', { weather: ['sun', 'cloud'] }),
  thing('skater', 'bug', 'a pond skater', [4, 10], COMMON, 'spider', 0x5a4c44, 0x8a7a6c, 'It walks on the pond. On TOP. I tried it. See my other label, about being wet.'),
  thing('grasshopper', 'bug', 'a grasshopper', [7, 9], COMMON, 'hopper', 0x82a84c, 0x55703a, 'It plays its own legs. Imagine always having your fiddle with you.', { weather: ['sun', 'cloud'] }),
  thing('hawkmoth', 'bug', 'an elephant hawk moth', [5, 8], RARE, 'wings', 0xc9748c, 0x8f9a55, 'It’s PINK and GREEN and it only comes out when nobody can see. That’s the whole sad story.', { hours: [19, 24] }),
  thing('stagbeetle', 'bug', 'a stag beetle', [5, 7], RARE, 'beetle', 0x4a2a2a, 0x8a3b2c, 'It has antlers. It flew past at teatime, very badly, like a flying piano.', { hours: [16, 24] }),
  thing('glowworm', 'bug', 'a glow-worm', [6, 7], RARE, 'beetle', 0x5d5a3c, 0xcdf27a, 'It’s got its own lamp. I turned mine off so as not to be rude.', { hours: [20, 24] }),
  thing('spider', 'bug', 'a garden spider', [9, 11], COMMON, 'spider', 0xa9743f, 0xf0e2bd, 'It made a whole window out of nothing, and then it sat in the middle and waited for post.'),
  thing('wintermoth', 'bug', 'a winter moth', [11, 1], UNCOMMON, 'wings', 0xb9a88c, 0x8d7c64, 'All the other moths have gone in. This one has the whole dark to itself.', { hours: [16, 24] }),
  thing('snowflea', 'bug', 'a snow fly', [12, 2], RARE, 'hopper', 0x4c4a63, 0x7f7b9b, 'It walks about on the snow with no shoes on, and it’s tiny, and it doesn’t complain.', { weather: ['snow', 'cloud', 'sun'] }),

  thing('pondsnail', 'shell', 'a pond snail shell', YEAR, COMMON, 'cone', 0xc7a873, 0x8f7347, 'Nobody was in. I knocked.'),
  thing('ramshorn', 'shell', 'a ramshorn shell', YEAR, COMMON, 'spiral', 0x9a5f3f, 0x6b3d28, 'It goes round and round, and in the middle there’s a very small nothing.'),
  thing('mussel', 'shell', 'a river mussel shell', YEAR, COMMON, 'clam', 0x5a5a6e, 0xb9c7d8, 'Plain on the outside. On the inside it’s got the whole sky in it.'),
  thing('banded', 'shell', 'a banded snail shell', [4, 10], COMMON, 'spiral', 0xe6c95a, 0x7a5230, 'It has stripes that go in and never come out again.'),
  thing('gardensnail', 'shell', 'a garden snail shell', [3, 11], COMMON, 'spiral', 0xb08a5a, 0x73532f, 'Wren says they eat everything. This one has stopped, so I think it’s allowed.'),
  thing('peamussel', 'shell', 'a pea mussel shell', [3, 10], UNCOMMON, 'clam', 0xe5d9bd, 0xb59f77, 'It’s the size of a pea and it’s got a hinge. A HINGE. Who made the hinge?'),
  thing('doorsnail', 'shell', 'a door snail shell', YEAR, UNCOMMON, 'cone', 0x7c5a43, 0xb08d6d, 'Long and thin, with a little door it could shut behind it. I understand.'),
  thing('caddis', 'shell', 'a caddis case', [3, 6], UNCOMMON, 'cone', 0x9a9384, 0xc7bda5, 'A tiny coat made of stones. Somebody built this with their mouth and then left home in wings.'),
  thing('cowrie', 'shell', 'a cowrie', YEAR, RARE, 'clam', 0xead9c0, 0xa5653f, 'It’s from the sea. We haven’t got a sea. I’ve written that down and underlined it.'),

  thing('ammonite', 'fossil', 'an ammonite', YEAR, COMMON, 'coil', 0xa79a86, 0x6f6456, 'It’s a stone now, but it used to be somebody. It still looks like it’s going somewhere.'),
  thing('belemnite', 'fossil', 'a belemnite', YEAR, COMMON, 'cone', 0x8a7f78, 0x5c534e, 'Otto says it’s the inside of a sort of squid. I said it was a pencil. We’re both on the label.'),
  thing('fern', 'fossil', 'a fern in a stone', YEAR, COMMON, 'leaf', 0x8f8a80, 0x4d5348, 'Somebody pressed this, like in a book, and then forgot about it for longer than there have been books.'),
  thing('urchin', 'fossil', 'a sea urchin stone', YEAR, UNCOMMON, 'star', 0xb8ab93, 0x7d705c, 'It has a star on it, and nobody drew it. I checked with everybody.'),
  thing('trilobite', 'fossil', 'a trilobite', YEAR, UNCOMMON, 'trilobite', 0x7b736c, 0x4c4641, 'Like a woodlouse from before there were woodlice. It’s got its own row of steps.'),
  thing('sharktooth', 'fossil', 'a shark’s tooth', YEAR, UNCOMMON, 'tooth', 0x5e5652, 0x9b8c7c, 'A SHARK. Up our HILL. I’ve looked behind me twice while writing this.'),
  thing('oakleaf', 'fossil', 'a leaf that turned to stone', YEAR, UNCOMMON, 'leaf', 0xa58f6e, 0x6d5a3e, 'It fell off a tree that isn’t there any more, and somehow it’s the bit that stayed.'),
  thing('fishstone', 'fossil', 'a fish in a stone', YEAR, RARE, 'fish', 0x9c8f7c, 0x5f5546, 'The only fish that’s never got away from me. It’s been waiting a very long time to be caught.'),
  thing('amber', 'fossil', 'a gnat in amber', YEAR, RARE, 'gem', 0xe09a35, 0x4a2d1c, 'It stopped to look at something sticky, and it’s still looking. I moved along after that.'),
  thing('footprint', 'fossil', 'an enormous footprint', YEAR, RARE, 'print', 0x9a9080, 0x655c50, 'I put my foot in it. There was room for all of me and lunch. Whoever it was, they were going to the river too.'),
];
export const thingOf = (id: string): Thing => THINGS.find((t) => t.id === id)!;
/** Its name with nothing in front of it. */
export const bare = (t: Thing): string => t.name.replace(/^an? /, '');
export const alive = (t: Thing): boolean => t.kind === 'fish' || t.kind === 'bug';

const inside = (v: number, [a, b]: readonly [number, number]): boolean => (a <= b ? v >= a && v <= b : v >= a || v <= b);
/** Whether it can be found this month at all. */
export const inSeason = (s: SimState, t: Thing): boolean => { const d = today(s); return !!d && inside(d.month, t.months); };
/** Whether it might be about this minute. */
export const about = (s: SimState, t: Thing): boolean => inSeason(s, t) && (!t.hours || inside(s.hours % 24, t.hours)) && (!t.weather || t.weather.includes(s.weather.kind));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** For whoever is reading, not for him: when a gap might be filled. */
export function whenText(t: Thing): string {
  const [a, b] = t.months;
  const part = a === 1 && b === 12 ? 'All year' : a === b ? MONTHS[a - 1]! : `${MONTHS[a - 1]} to ${MONTHS[b - 1]}`;
  const late = t.hours ? (t.hours[0] >= 16 ? ', late in the day' : ', early in the day') : '';
  return `${part}${late}${t.luck <= RARE ? ', very rare' : ''}`;
}
