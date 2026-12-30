import { hypot, sin } from './exact';
import { CONFIG } from '../config';
import type { Pose } from './poses';
import { Rng } from './rng';

export interface Pt { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }
/** Somewhere to be: a position, the direction to face (radians, 0 = right, PI/2 = toward us). */
export interface Spot extends Pt { face: number; pose: Pose }

export type PlaceId =
  | 'house' | 'library' | 'bakery' | 'cafe' | 'market' | 'garden' | 'park' | 'pond' | 'hill';

export interface Place extends Pt {
  id: PlaceId;
  name: string;
  about: string;
  /** Opening hours, or null when it never closes. */
  hours: readonly [number, number] | null;
  spot: Spot;
  /** Space kept clear of scattered trees. */
  clear: Rect;
}

export const WORLD = { w: 2400, h: 1600 };
const DOWN = Math.PI / 2;

const building = (x: number, y: number): Rect => ({ x: x - 160, y: y - 250, w: 320, h: 330 });

export const PLACES: readonly Place[] = [
  { id: 'house', name: "Biscuit's house", about: 'Small, crooked and never quite tidy.', hours: null,
    x: 420, y: 470, spot: { x: 500, y: 520, face: DOWN, pose: 'sleep' }, clear: building(420, 470) },
  { id: 'library', name: 'Library', about: 'Quiet shelves and one very good window seat.', hours: [9, 19],
    x: 880, y: 450, spot: { x: 965, y: 500, face: DOWN, pose: 'read' }, clear: building(880, 450) },
  { id: 'bakery', name: 'Bakery', about: 'You can smell it from the bridge.', hours: [6, 16],
    x: 1310, y: 470, spot: { x: 1240, y: 520, face: DOWN - 0.5, pose: 'eat' }, clear: building(1310, 470) },
  { id: 'cafe', name: 'Café', about: 'Two tables, warm mugs, river view.', hours: [8, 21],
    x: 1570, y: 740, spot: { x: 1580, y: 825, face: DOWN, pose: 'wave' }, clear: building(1570, 740) },
  { id: 'market', name: 'Market', about: 'Stalls of fruit, cheese and gossip.', hours: [8, 17],
    x: 1120, y: 850, spot: { x: 1120, y: 880, face: DOWN, pose: 'cheer' }, clear: { x: 940, y: 690, w: 360, h: 300 } },
  { id: 'garden', name: 'Garden', about: 'Cabbages, pumpkins and flowers worth sniffing.', hours: null,
    x: 620, y: 870, spot: { x: 620, y: 890, face: 0.3, pose: 'sniff' }, clear: { x: 440, y: 710, w: 370, h: 320 } },
  { id: 'park', name: 'Park', about: 'Home of the oldest oak in Mossbell.', hours: null,
    x: 1220, y: 1270, spot: { x: 1130, y: 1310, face: DOWN, pose: 'sit' }, clear: { x: 1010, y: 1010, w: 440, h: 440 } },
  { id: 'pond', name: 'Pond', about: 'A dock, lily pads and at least one clever fish.', hours: null,
    x: 430, y: 1290, spot: { x: 520, y: 1271, face: Math.PI, pose: 'fish' }, clear: { x: 160, y: 1110, w: 640, h: 330 } },
  { id: 'hill', name: 'Stargazing hill', about: 'The best sky in the village.', hours: null,
    x: 2140, y: 640, spot: { x: 2140, y: 610, face: DOWN, pose: 'stargaze' }, clear: { x: 1930, y: 440, w: 430, h: 380 } },
];

export function place(id: PlaceId): Place {
  const found = PLACES.find((p) => p.id === id);
  if (!found) throw new Error(`Unknown place: ${id}`);
  return found;
}

// ---- Water ---------------------------------------------------------------
export const RIVER_HALF = 72;
export const riverX = (y: number): number => 1905 - 0.1 * y + 28 * sin(y / 230);
export const POND = { x: 430, y: 1290, rx: 230, ry: 128 };
export const DOCK: Rect = { x: 495, y: 1250, w: 215, h: 42 };
export const BRIDGE: Rect = { x: 1695, y: 858, w: 208, h: 64 };

const inside = (p: Pt, r: Rect, pad = 0): boolean =>
  p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad;

export function isWater(x: number, y: number, pad = 0): boolean {
  if (Math.abs(x - riverX(y)) < RIVER_HALF + pad) return true;
  return hypot((x - POND.x) / (POND.rx + pad), (y - POND.y) / (POND.ry + pad)) < 1;
}

// ---- Paths ---------------------------------------------------------------
export const PATH_WIDTH = 46;
export const PLAZA = { x: 1120, y: 865, rx: 165, ry: 88 };
export const PATHS: readonly (readonly Pt[])[] = (
  [
    [[420, 490], [440, 560], [540, 612], [700, 622], [880, 594], [1090, 612], [1310, 582], [1430, 650], [1470, 780], [1570, 836], [1700, 884], [1900, 892], [2040, 850], [2110, 760], [2140, 650]],
    [[880, 470], [880, 594]],
    [[1310, 490], [1310, 582]],
    [[1090, 612], [1112, 720], [1120, 860]],
    [[1120, 880], [960, 905], [830, 980], [740, 1040], [755, 1150], [735, 1245], [690, 1271]],
    [[740, 1035], [650, 1010], [620, 970], [620, 900]],
    [[1120, 900], [1118, 1040], [1090, 1180], [1130, 1310]],
    [[1095, 1160], [950, 1190], [840, 1180], [755, 1160]],
  ] as const
).map((line) => line.map(([x, y]) => ({ x, y })));

function segmentDistance(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}
export function pathDistance(p: Pt): number {
  let best = Infinity;
  for (const line of PATHS)
    for (let i = 1; i < line.length; i++) best = Math.min(best, segmentDistance(p, line[i - 1]!, line[i]!));
  const e = hypot((p.x - PLAZA.x) / PLAZA.rx, (p.y - PLAZA.y) / PLAZA.ry);
  return Math.min(best, Math.max(0, (e - 1) * PLAZA.ry));
}

// ---- Solid things ----------------------------------------------------------
export const STALLS: readonly Pt[] = [{ x: 1015, y: 832 }, { x: 1228, y: 828 }];
export const GARDEN: Rect = { x: 480, y: 775, w: 280, h: 185 };
export const OAK: Pt = { x: 1220, y: 1270 };
export const TABLES: readonly Pt[] = [{ x: 1490, y: 832 }, { x: 1655, y: 800 }];
export const BENCHES: readonly Pt[] = [{ x: 1345, y: 1330 }, { x: 800, y: 575 }];
/** On the lane into the market, with room to get past between it and the stalls. */
export const WELL: Pt = { x: 1120, y: 765 };
/** An old willow, where the ferry used to cross. */
export const WILLOW: Pt = { x: 1668, y: 1206 };
export const TELESCOPE: Pt = { x: 2210, y: 590 };
export const SCARECROW: Pt = { x: GARDEN.x + 140, y: GARDEN.y + 36 };
/** The beds of vegetables, on either side of the garden path. */
export const BEDS: readonly Rect[] = [30, 74, 124].flatMap((y) => [12, 172].map((x) => ({ x: GARDEN.x + x, y: GARDEN.y + y, w: 96, h: 26 })));
export const BUCKET: Pt = { x: DOCK.x + 78, y: DOCK.y + 14 };
export const LAMPS: readonly Pt[] = [
  { x: 610, y: 580 }, { x: 1010, y: 560 }, { x: 1430, y: 590 }, { x: 960, y: 960 }, { x: 1290, y: 935 },
  { x: 1675, y: 850 }, { x: 1935, y: 940 }, { x: 800, y: 1110 }, { x: 1060, y: 1230 }, { x: 725, y: 1310 },
];

export const SOLID_RECTS: readonly Rect[] = [
  { x: 325, y: 385, w: 190, h: 85 },
  { x: 762, y: 365, w: 236, h: 85 },
  { x: 1202, y: 385, w: 216, h: 85 },
  { x: 1470, y: 655, w: 200, h: 85 },
  ...STALLS.map((s) => ({ x: s.x - 55, y: s.y - 32, w: 110, h: 34 })),
  ...TABLES.map((t) => ({ x: t.x - 40, y: t.y - 16, w: 80, h: 20 })),
  ...BENCHES.map((b) => ({ x: b.x - 32, y: b.y - 14, w: 64, h: 16 })),
  { x: WELL.x - 32, y: WELL.y - 18, w: 64, h: 18 },
  { x: TELESCOPE.x - 13, y: TELESCOPE.y - 10, w: 26, h: 12 },
  { x: SCARECROW.x - 6, y: SCARECROW.y - 6, w: 12, h: 8 },
  // The edges of a bed are only soil, and he has to get close enough to sniff.
  ...BEDS.map((b) => ({ x: b.x + 6, y: b.y + 6, w: b.w - 12, h: b.h - 12 })),
  // The letterbox outside his house.
  { x: 522, y: 462, w: 12, h: 12 },
  // Garden fence, with a gate in the middle of the near side.
  { x: GARDEN.x - 6, y: GARDEN.y - 8, w: GARDEN.w + 12, h: 14 },
  { x: GARDEN.x - 6, y: GARDEN.y, w: 12, h: GARDEN.h },
  { x: GARDEN.x + GARDEN.w - 6, y: GARDEN.y, w: 12, h: GARDEN.h },
  { x: GARDEN.x, y: GARDEN.y + GARDEN.h - 8, w: 100, h: 14 },
  { x: GARDEN.x + 180, y: GARDEN.y + GARDEN.h - 8, w: 100, h: 14 },
];

export interface Plant extends Pt { size: number; kind: 'round' | 'pine' | 'bush'; tone: number }

/** Trees and bushes are scattered by seed, but never on a path, in water or in front of a building. */
export const PLANTS: readonly Plant[] = (() => {
  const rng = new Rng(CONFIG.seed);
  const out: Plant[] = [];
  for (let tries = 0; tries < 2600 && out.length < 120; tries++) {
    const bush = out.length > 74;
    const p = { x: rng.range(20, WORLD.w - 20), y: rng.range(70, WORLD.h + 30) };
    const edge = Math.min(p.x, WORLD.w - p.x, p.y, WORLD.h - p.y);
    // Woods thicken toward the edges of the map, so the village sits in a clearing.
    if (!bush && edge > 190 && rng.next() > 0.22) continue;
    if (isWater(p.x, p.y, bush ? 18 : 44) || pathDistance(p) < (bush ? 42 : 66)) continue;
    // A crown rises about 130px above its trunk, so it must not cover the path behind it either.
    if (!bush && pathDistance({ x: p.x, y: p.y - 80 }) < 60) continue;
    if (PLACES.some((q) => inside(p, q.clear, bush ? -30 : 34))) continue;
    if (out.some((q) => hypot(q.x - p.x, (q.y - p.y) * 1.3) < (bush ? 46 : 78))) continue;
    out.push({ ...p, size: rng.range(0.82, 1.25), kind: bush ? 'bush' : rng.next() < 0.3 ? 'pine' : 'round', tone: rng.next() });
  }
  return out;
})();

export function isSolid(x: number, y: number): boolean {
  const p = { x, y };
  if (x < 24 || y < 60 || x > WORLD.w - 24 || y > WORLD.h - 24) return true;
  if (hypot(x - BUCKET.x, (y - BUCKET.y + 6) * 1.2) < 13) return true;
  if (inside(p, BRIDGE, -8) || inside(p, DOCK, -4)) return false;
  if (isWater(x, y, 12)) return true;
  if (SOLID_RECTS.some((r) => inside(p, r, 6))) return true;
  if (hypot(x - OAK.x, (y - OAK.y) * 1.8) < 60) return true;
  if (hypot(x - WILLOW.x, (y - WILLOW.y) * 1.3) < 17) return true;
  if (LAMPS.some((l) => hypot(l.x - x, l.y - y) < 13)) return true;
  return PLANTS.some((t) => hypot(t.x - x, (t.y - y) * 1.3) < (t.kind === 'bush' ? 28 : 18) * t.size);
}
