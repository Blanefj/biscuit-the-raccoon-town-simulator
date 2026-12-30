import { place, type PlaceId, type Pt } from './town';

const DOWN = Math.PI / 2;
const UP = -Math.PI / 2;

export type Building = 'house' | 'library' | 'museum' | 'cafe';
export interface Stand extends Pt { face: number; place: PlaceId | null; in?: Building }

/** Where he stands on the lane before stepping inside. */
export const DOORS: Record<Building, Pt> = {
  house: { x: 460, y: 500 }, library: { x: 880, y: 480 }, museum: { x: 880, y: 480 }, cafe: { x: 1570, y: 772 },
};
/** The museum is a room at the back of the library. */
export const placeOf = (id: Building): PlaceId => (id === 'museum' ? 'library' : id);
const room = (id: Building, dx: number, face: number): Stand => ({ x: place(placeOf(id)).x + dx, y: place(placeOf(id)).y - 5, face, place: placeOf(id), in: id });

export const SPOTS = {
  bed: room('house', -46, DOWN),
  pantry: room('house', 66, UP + 0.6),
  homeWindow: room('house', 10, DOWN),
  armchair: room('library', -62, DOWN),
  atlas: room('library', 62, UP + 0.7),
  museumDesk: room('museum', -8, UP + 0.5),
  cafeTable: room('cafe', -52, DOWN - 0.4),
  floury: { x: 1378, y: 526, face: Math.PI, place: 'bakery' },
  libraryPapers: { x: 925, y: 500, face: UP + 0.5, place: 'library' },
  dish: { x: 662, y: 994, face: 0, place: null },
  bonsai: { x: 430, y: 546, face: Math.PI, place: 'house' },
  slate: { x: 752, y: 600, face: Math.PI, place: null },
  crate: { x: 1160, y: 528, face: 0, place: 'bakery' },
  jar: { x: 382, y: 546, face: Math.PI, place: 'house' },
  porch: { x: 500, y: 525, face: DOWN, place: 'house' },
  bakeryCounter: { x: 1262, y: 500, face: UP, place: 'bakery' },
  bakeryAwning: { x: 1235, y: 500, face: DOWN, place: 'bakery' },
  laneBench: { x: 800, y: 590, face: DOWN, place: null },
  parkBench: { x: 1345, y: 1346, face: DOWN, place: 'park' },
  oakShade: { x: 1130, y: 1310, face: DOWN, place: 'park' },
  oakRoots: { x: 1235, y: 1318, face: UP, place: 'park' },
  oakShelter: { x: 1195, y: 1318, face: DOWN, place: 'park' },
  stallCheese: { x: 1015, y: 858, face: UP, place: 'market' },
  stallFruit: { x: 1228, y: 856, face: UP, place: 'market' },
  plaza: { x: 1120, y: 900, face: DOWN, place: 'market' },
  music: { x: 1112, y: 928, face: UP + 0.6, place: 'market' },
  cart: { x: 1346, y: 958, face: 0.2, place: null },
  feast: { x: 1112, y: 916, face: DOWN, place: 'market' },
  campfire: { x: 1618, y: 1062, face: 0, place: null },
  chalk: { x: 1036, y: 926, face: 0, place: 'market' },
  peg: { x: 1130, y: 814, face: Math.PI, place: 'market' },
  well: { x: 1120, y: 787, face: UP, place: 'market' },
  flowers: { x: 604, y: 915, face: 2.7, place: 'garden' },
  carrots: { x: 654, y: 925, face: 0.1, place: 'garden' },
  cabbages: { x: 604, y: 838, face: 2.8, place: 'garden' },
  dockEnd: { x: 520, y: 1271, face: Math.PI, place: 'pond' },
  dockSide: { x: 600, y: 1276, face: DOWN, place: 'pond' },
  willow: { x: 1660, y: 1238, face: 0, place: null },
  bridge: { x: 1800, y: 892, face: DOWN, place: null },
  riverbank: { x: 1678, y: 965, face: 0.2, place: null },
  cafeBins: { x: 1692, y: 745, face: UP - 0.6, place: 'cafe' },
  cafeStool: { x: 1545, y: 842, face: DOWN, place: 'cafe' },
  hilltop: { x: 2140, y: 610, face: DOWN, place: 'hill' },
  telescope: { x: 2182, y: 606, face: -0.4, place: 'hill' },
  meadow: { x: 1000, y: 720, face: DOWN, place: null },
  woodsWest: { x: 180, y: 1000, face: Math.PI, place: null },
  woodsNorth: { x: 1090, y: 330, face: UP, place: null },
  woodsEast: { x: 2080, y: 1100, face: 0.5, place: null },
  woodsSouth: { x: 1000, y: 1400, face: DOWN, place: null },
} satisfies Record<string, Stand>;
export type SpotId = keyof typeof SPOTS;
export const WOODS: readonly SpotId[] = ['woodsWest', 'woodsNorth', 'woodsEast', 'woodsSouth'];
/** Somewhere dry to wait, roughly in order of how much he likes it. */
export const DRY: readonly SpotId[] = ['homeWindow', 'cafeTable', 'armchair', 'bakeryAwning', 'oakShelter'];
