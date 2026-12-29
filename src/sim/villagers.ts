import type { Pt } from './town';

export type VillagerId = 'marnie' | 'otto' | 'wren' | 'fergus' | 'tam';
export type Species = 'hedgehog' | 'badger' | 'rabbit' | 'frog' | 'mole' | 'mouse' | 'otter';
/** From this hour on, be here. `home` means indoors and out of sight. */
type Slot = readonly [from: number, at: Pt & { face: number }, home?: true];

export interface Villager { id: VillagerId; name: string; species: Species; job: string; day: readonly Slot[]; topics: readonly string[] }

const at = (x: number, y: number, face = Math.PI / 2) => ({ x, y, face });

export const VILLAGERS: readonly Villager[] = [
  { id: 'marnie', name: 'Marnie', species: 'hedgehog', job: 'baker',
    day: [[5.5, at(1310, 503)], [12, at(1375, 520)], [15.5, at(1170, 905, 3)], [17.5, at(1625, 850)], [20.5, at(1360, 500), true]],
    topics: ['sourdough', 'the oven', 'burnt edges', 'cinnamon'] },
  { id: 'otto', name: 'Otto', species: 'badger', job: 'librarian',
    day: [[8, at(925, 500)], [12.5, at(840, 612)], [14, at(925, 500)], [19, at(1450, 860)], [21.5, at(880, 480), true]],
    topics: ['overdue books', 'moss', 'long chapters', 'semicolons'] },
  { id: 'wren', name: 'Wren', species: 'rabbit', job: 'gardener',
    day: [[6.5, at(650, 880, 0.4)], [11, at(596, 960, 2.4)], [13, at(1070, 905, 0.3)], [15, at(650, 850, 0.4)], [18.5, at(1090, 1230)], [20.5, at(1570, 772), true]],
    topics: ['slugs', 'pumpkins', 'the good soil', 'rain'] },
  { id: 'fergus', name: 'Fergus', species: 'frog', job: 'retired ferryman',
    day: [[7, at(760, 1210, 2.6)], [11.5, at(1500, 862)], [14, at(748, 1235, 2.8)], [18, at(1660, 900, 0.2)], [22, at(1570, 772), true]],
    topics: ['the clever fish', 'the old ferry', 'knees', 'the river'] },
  // Not here from the start. See newcomer.ts.
  { id: 'tam', name: 'Tam', species: 'otter', job: 'boat mender',
    day: [[7, at(1676, 1074, 0.3)], [11.5, at(1462, 884)], [14, at(1610, 1094, 0.2)], [18.5, at(1040, 938)], [21.5, at(1640, 1022), true]],
    topics: ['knots', 'other rivers', 'spoons', 'leaks'] },
];
/** Biscuit as his neighbours know him. Not one of VILLAGERS: he has no timetable. */
const BISCUIT = { id: 'biscuit', name: 'Biscuit', species: 'raccoon', job: 'raccoon', day: [], topics: ['buns', 'the fish', 'his inventions'] } as unknown as Villager;
export const villager = (id: VillagerId): Villager => VILLAGERS.find((v) => v.id === id) ?? BISCUIT;

/** Everyone who lives here now. The dead are still counted, and whoever has moved away is not. */
export const townsfolk = (s: { neighbours: readonly { id: VillagerId; down?: string }[] }): Villager[] => VILLAGERS.filter((v) => s.neighbours.some((n) => n.id === v.id && n.down !== 'gone'));

export function slotAt(v: Villager, hour: number): Slot {
  let found = v.day[v.day.length - 1]!;
  for (const slot of v.day) if (hour >= slot[0]) found = slot;
  return found;
}
