import { Rng } from '../sim/rng';
import { isSolid, WORLD, type Plant, type Pt, type Rect } from '../sim/town';

/** The wild country joins on to the town's east side, so anybody can walk from one into the other. */
export const EDGE = WORLD.w - 24;
export const LAND: Rect = { x: 0, y: -160, w: 3570, h: 1920 };
export const ROADS: readonly (readonly Pt[])[] = ([
  [[2085, 850], [2190, 915], [2310, 920], [2460, 918], [2620, 900], [2800, 820], [2960, 690], [3130, 590], [3210, 520], [3210, 420]],
  [[2620, 900], [2660, 1060], [2790, 1190], [2990, 1260], [3230, 1290]],
] as const).map((l) => l.map(([x, y]) => ({ x, y })));
export const FIRE: Pt = { x: 2590, y: 990 };
export const BOARD: Pt = { x: 2520, y: 862 };
export const POOL = { x: 2720, y: 1500, rx: 190, ry: 90 };
export const HIVE: Pt = { x: 3330, y: 1230 };
export const BRAZIERS: readonly Pt[] = [{ x: 2790, y: 430 }, { x: 3420, y: 800 }, { x: 2930, y: 1130 }];
export const RUIN: Rect = { x: 3000, y: 90, w: 430, h: 380 };
export const GATE: Pt = { x: 3210, y: 470 };
export const WORD_STONE: Pt = { x: 3080, y: 210 };
export const HUM_STONE: Pt = { x: 3350, y: 230 };
export const CHEST: Pt = { x: 3210, y: 160 };
export const BERRIES: readonly Pt[] = [{ x: 2560, y: 640 }, { x: 2700, y: 620 }, { x: 2900, y: 930 }, { x: 3080, y: 880 }, { x: 3150, y: 1120 }, { x: 2480, y: 1210 }, { x: 3020, y: 1420 }, { x: 3300, y: 640 }];
export const MOSS: readonly Pt[] = [{ x: 2560, y: 1400 }, { x: 2900, y: 1590 }, { x: 2660, y: 1630 }, { x: 2950, y: 1460 }];
export const PAGES: readonly Pt[] = [{ x: 2520, y: 330 }, { x: 3450, y: 1520 }];

const far = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);
const inside = (p: Pt, r: Rect, pad = 0): boolean => p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad;
const along = (p: Pt, a: Pt, b: Pt): number => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
};
export const roadDistance = (p: Pt): number => Math.min(...ROADS.flatMap((l) => l.slice(1).map((b, i) => along(p, l[i]!, b))));
const pool = (p: Pt, pad = 0): boolean => Math.hypot((p.x - POOL.x) / (POOL.rx + pad), (p.y - POOL.y) / (POOL.ry + pad)) < 1;

/** Everything that wants open ground round it. */
const CLEAR: readonly Pt[] = [FIRE, BOARD, HIVE, GATE, ...BRAZIERS, ...BERRIES, ...MOSS, ...PAGES];
export const TREES: readonly Plant[] = (() => {
  const r = new Rng(4711);
  const out: Plant[] = [];
  for (let i = 0; i < 4000 && out.length < 150; i++) {
    const bush = out.length > 112;
    const p = { x: r.range(2410, 3560), y: r.range(-130, 1750) };
    if (roadDistance(p) < (bush ? 44 : 66) || pool(p, 34) || inside(p, RUIN, 50) || CLEAR.some((c) => far(p, c) < (bush ? 50 : 78))) continue;
    if (!bush && roadDistance({ x: p.x, y: p.y - 80 }) < 46) continue;
    // A crown would hide whatever is behind it.
    if (!bush && CLEAR.some((c) => p.y > c.y && p.y - c.y < 190 && Math.abs(p.x - c.x) < 78)) continue;
    if (out.some((q) => Math.hypot(q.x - p.x, (q.y - p.y) * 1.3) < (bush ? 50 : 84))) continue;
    out.push({ ...p, size: r.range(0.9, 1.35), kind: bush ? 'bush' : r.next() < 0.62 ? 'pine' : 'round', tone: r.next() });
  }
  return out;
})();

const WALL = 22;
export const WALLS: readonly Rect[] = [
  { x: RUIN.x, y: RUIN.y, w: RUIN.w, h: WALL }, { x: RUIN.x, y: RUIN.y, w: WALL, h: RUIN.h }, { x: RUIN.x + RUIN.w - WALL, y: RUIN.y, w: WALL, h: RUIN.h },
  { x: RUIN.x, y: RUIN.y + RUIN.h - WALL, w: 168, h: WALL }, { x: RUIN.x + RUIN.w - 178, y: RUIN.y + RUIN.h - WALL, w: 178, h: WALL },
];
const GATE_RECT: Rect = { x: RUIN.x + 160, y: RUIN.y + RUIN.h - WALL, w: 100, h: WALL };
const POSTS: readonly (Pt & { r: number })[] = [{ ...FIRE, r: 22 }, { ...BOARD, r: 16 }, { ...HIVE, r: 24 }, ...BRAZIERS.map((b) => ({ ...b, r: 15 })), { ...WORD_STONE, r: 22 }, { ...HUM_STONE, r: 16 }, { ...CHEST, r: 20 }];

export function blocked(p: Pt, gateOpen: boolean): boolean {
  if (p.x < EDGE) return isSolid(p.x, p.y);
  if (p.x > LAND.x + LAND.w - 24 || p.y < LAND.y + 24 || p.y > LAND.y + LAND.h - 24) return true;
  if (pool(p) || WALLS.some((w) => inside(p, w, 9)) || (!gateOpen && inside(p, GATE_RECT, 9))) return true;
  if (POSTS.some((o) => far(p, o) < o.r)) return true;
  return TREES.some((t) => Math.hypot(t.x - p.x, (t.y - p.y) * 1.3) < (t.kind === 'bush' ? 22 : 16) * t.size);
}
