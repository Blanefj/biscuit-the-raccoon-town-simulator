import { reach, type Design } from './crafts';
import { hypot } from './exact';
import { isSolid, PATH_WIDTH, pathDistance, WORLD, type Pt } from './town';

export const CELL = 16;
const COLS = Math.ceil(WORLD.w / CELL);
const ROWS = Math.ceil(WORLD.h / CELL);

/** Cost of entering each cell; 0 means blocked. Grass is dearer than path, so he prefers the lanes. */
const COST = new Float32Array(COLS * ROWS);
for (let r = 0; r < ROWS; r++)
  for (let c = 0; c < COLS; c++) {
    const p = { x: (c + 0.5) * CELL, y: (r + 0.5) * CELL };
    COST[r * COLS + c] = isSolid(p.x, p.y) ? 0 : pathDistance(p) < PATH_WIDTH / 2 ? 1 : 2.2;
  }

const costAt = (c: number, r: number): number =>
  c < 0 || r < 0 || c >= COLS || r >= ROWS ? 0 : COST[r * COLS + c]!;
export const walkable = (p: Pt): boolean => costAt(Math.floor(p.x / CELL), Math.floor(p.y / CELL)) > 0;

/** The eight cells round each one, row by row, or -1 where nobody can go. The town never moves, so this is worked out once. */
const ROUND = new Int32Array(COLS * ROWS * 8).fill(-1);
for (let r = 0; r < ROWS; r++)
  for (let c = 0; c < COLS; c++) {
    let k = (r * COLS + c) * 8;
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        if (dc === 0 && dr === 0) continue;
        const open = costAt(c + dc, r + dr) > 0 && !(dc !== 0 && dr !== 0 && (costAt(c + dc, r) === 0 || costAt(c, r + dr) === 0));
        ROUND[k++] = open ? (r + dr) * COLS + c + dc : -1;
      }
  }
/** Scratch paper for each search, used again and again. */
const BEST = new Float32Array(COLS * ROWS);
const CAME = new Int32Array(COLS * ROWS);
const DONE = new Uint8Array(COLS * ROWS);

function nearestOpen(p: Pt): number {
  const c0 = Math.floor(p.x / CELL);
  const r0 = Math.floor(p.y / CELL);
  let best = -1;
  let bestD = Infinity;
  for (let r = r0 - 6; r <= r0 + 6; r++)
    for (let c = c0 - 6; c <= c0 + 6; c++) {
      const d = (c - c0) * (c - c0) + (r - r0) * (r - r0);
      if (costAt(c, r) > 0 && d < bestD) { bestD = d; best = r * COLS + c; }
    }
  return best;
}

/** Binary min-heap of cell indices keyed by score. */
class Heap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size(): number { return this.ids.length; }
  push(id: number, key: number): void {
    let i = this.ids.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p]! <= key) break;
      this.ids[i] = this.ids[p]!;
      this.keys[i] = this.keys[p]!;
      i = p;
    }
    this.ids[i] = id;
    this.keys[i] = key;
  }
  pop(): number {
    const top = this.ids[0]!;
    const id = this.ids.pop()!;
    const key = this.keys.pop()!;
    const n = this.ids.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let k = 2 * i + 1;
        if (k >= n) break;
        if (k + 1 < n && this.keys[k + 1]! < this.keys[k]!) k++;
        if (this.keys[k]! >= key) break;
        this.ids[i] = this.ids[k]!;
        this.keys[i] = this.keys[k]!;
        i = k;
      }
      this.ids[i] = id;
      this.keys[i] = key;
    }
    return top;
  }
}

/** Something he has built, or is building. */
export type Thing = Pt & { design?: Design };
const across = (t: Thing): number => (t.design ? reach(t.design.parts) : 40) + 12;
/** Is this on the ground that somebody's handiwork stands on? */
export const taken = (p: Pt, things: readonly Thing[]): boolean => things.some((t) => Math.abs(p.x - t.x) < across(t) && p.y > t.y - 14 && p.y < t.y + 8);

/**
 * The cells his things stand on. Crossing one costs more than any way round, so it only ever happens to reach the thing
 * itself, or if there is no other way at all. That is why nobody can be walled in, whatever he builds and wherever.
 */
let clutter = new Set<number>();
const THROUGH = 80;
const dear = (i: number, cost: number): number => (cost > 0 && clutter.has(i) ? cost + THROUGH : cost);

/** Is the straight line open, clear of his things, and never on dearer ground than the route it would replace? */
function clearLine(a: Pt, b: Pt, maxCost: number): boolean {
  const n = Math.ceil(hypot(b.x - a.x, b.y - a.y)) || 1;
  for (let i = 0; i <= n; i++) {
    const col = Math.floor((a.x + ((b.x - a.x) * i) / n) / CELL);
    const row = Math.floor((a.y + ((b.y - a.y) * i) / n) / CELL);
    const c = costAt(col, row);
    if (c === 0 || c > maxCost || clutter.has(row * COLS + col)) return false;
  }
  return true;
}

/** Is there nothing at all between these two? Then nobody needs to work out a way round. */
export const straight = (a: Pt, b: Pt, things: readonly Thing[]): boolean => {
  if (hypot(b.x - a.x, b.y - a.y) > 260) return false;
  clutter = new Set();
  return clearLine(a, b, 9) && !things.some((t) => t.x > Math.min(a.x, b.x) - 120 && t.x < Math.max(a.x, b.x) + 120 && t.y > Math.min(a.y, b.y) - 30 && t.y < Math.max(a.y, b.y) + 30);
};

/** Everyone walks the same few routes over and over, so finished ones are kept, along with what stood in the way at the time. */
const KNOWN = new Map<string, readonly Pt[]>();
/** The shortest pleasant walk: waypoints after the start, or [] when unreachable. */
export function findPath(from: Pt, to: Pt, around: readonly Thing[] = []): Pt[] {
  // Only what is anywhere near the walk can matter to it.
  const near = around.filter((p) => p.x > Math.min(from.x, to.x) - 260 && p.x < Math.max(from.x, to.x) + 260 && p.y > Math.min(from.y, to.y) - 260 && p.y < Math.max(from.y, to.y) + 260);
  const key = `${from.x},${from.y},${to.x},${to.y}|${near.map((p) => `${p.x},${p.y},${across(p)}`).join(';')}`;
  let route = KNOWN.get(key);
  if (!route) {
    clutter = new Set();
    for (const t of near)
      for (let r = Math.floor((t.y - 14) / CELL); r <= Math.floor((t.y + 8) / CELL); r++)
        for (let c = Math.floor((t.x - across(t)) / CELL); c <= Math.floor((t.x + across(t)) / CELL); c++)
          if (taken({ x: (c + 0.5) * CELL, y: (r + 0.5) * CELL }, [t])) clutter.add(r * COLS + c);
    route = search(from, to);
    if (KNOWN.size > 3000) KNOWN.clear();
    KNOWN.set(key, route);
  }
  return route.map((p) => ({ x: p.x, y: p.y }));
}

/** A* over the grid, then straightened. */
function search(from: Pt, to: Pt): Pt[] {
  const start = nearestOpen(from);
  const goal = nearestOpen(to);
  if (start < 0 || goal < 0) return [];
  const gc = goal % COLS;
  const gr = Math.floor(goal / COLS);
  const g = BEST.fill(Infinity);
  const came = CAME.fill(-1);
  const done = DONE.fill(0);
  const open = new Heap();
  g[start] = 0;
  open.push(start, 0);

  while (open.size > 0) {
    const cur = open.pop();
    if (cur === goal) break;
    if (done[cur]) continue;
    done[cur] = 1;
    const on = g[cur]!;
    for (let k = 0; k < 8; k++) {
      const next = ROUND[cur * 8 + k]!;
      if (next < 0) continue;
      const slant = k === 0 || k === 2 || k === 5 || k === 7;
      let score: number;
      if (clutter.size === 0) score = on + COST[next]! * (slant ? Math.SQRT2 : 1);
      else {
        // Whoever is using something got there from the front, and goes back the same way.
        const behind = (k > 4 && clutter.has(next) && !clutter.has(cur)) || (k < 3 && clutter.has(cur) && !clutter.has(next)) ? THROUGH : 0;
        score = on + dear(next, COST[next]!) * (slant ? Math.SQRT2 : 1) + behind;
      }
      if (score >= g[next]!) continue;
      g[next] = score;
      came[next] = cur;
      const hx = Math.abs((next % COLS) - gc);
      const hy = Math.abs(Math.floor(next / COLS) - gr);
      open.push(next, score + Math.max(hx, hy) + (Math.SQRT2 - 1) * Math.min(hx, hy));
    }
  }
  if (start !== goal && came[goal] === -1) return [];

  const cells: { p: Pt; cost: number }[] = [];
  for (let i = goal; i !== -1; i = came[i]!)
    cells.push({ p: { x: ((i % COLS) + 0.5) * CELL, y: (Math.floor(i / COLS) + 0.5) * CELL }, cost: COST[i]! });
  cells.reverse();
  // Swap the end cells' centres for the exact points, so the straightening below checks the real line.
  if (walkable(from)) cells[0]!.p = { x: from.x, y: from.y };
  if (walkable(to)) cells[cells.length - 1]!.p = { x: to.x, y: to.y };

  const out: Pt[] = [];
  let anchor = 0;
  while (anchor < cells.length - 1) {
    let far = anchor + 1;
    let maxCost = Math.max(cells[anchor]!.cost, cells[far]!.cost);
    for (let j = anchor + 2; j < cells.length; j++) {
      maxCost = Math.max(maxCost, cells[j]!.cost);
      if (clearLine(cells[anchor]!.p, cells[j]!.p, maxCost)) far = j;
      else if (j - far > 6) break;
    }
    out.push(cells[far]!.p);
    anchor = far;
  }
  return out;
}
