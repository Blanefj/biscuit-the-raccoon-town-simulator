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

/** Ground taken up by things he has built: still passable, so nobody can ever be walled in, but worth walking round. */
let clutter = new Map<number, number>();
const dear = (i: number, cost: number): number => (cost > 0 && clutter.has(i) ? cost + 9 : cost);

/** Is the straight line open, and never on dearer ground than the route it would replace? */
function clearLine(a: Pt, b: Pt, maxCost: number): boolean {
  const n = Math.ceil(hypot(b.x - a.x, b.y - a.y)) || 1;
  for (let i = 0; i <= n; i++) {
    const col = Math.floor((a.x + ((b.x - a.x) * i) / n) / CELL);
    const row = Math.floor((a.y + ((b.y - a.y) * i) / n) / CELL);
    const c = dear(row * COLS + col, costAt(col, row));
    if (c === 0 || c > maxCost) return false;
  }
  return true;
}

/** Everyone walks the same few routes over and over, so finished ones are kept, along with what stood in the way at the time. */
const KNOWN = new Map<string, readonly Pt[]>();
/** The shortest pleasant walk: waypoints after the start, or [] when unreachable. */
export function findPath(from: Pt, to: Pt, around: readonly Pt[] = []): Pt[] {
  // Only what is anywhere near the walk can matter to it.
  const near = around.filter((p) => p.x > Math.min(from.x, to.x) - 260 && p.x < Math.max(from.x, to.x) + 260 && p.y > Math.min(from.y, to.y) - 260 && p.y < Math.max(from.y, to.y) + 260);
  const key = `${from.x},${from.y},${to.x},${to.y}|${near.map((p) => `${p.x},${p.y}`).join(';')}`;
  let route = KNOWN.get(key);
  if (!route) {
    clutter = new Map();
    for (const p of near) for (let x = -44; x <= 44; x += CELL / 2) for (const y of [-12, -4, 4]) clutter.set(Math.floor((p.y + y) / CELL) * COLS + Math.floor((p.x + x) / CELL), 1);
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
  const g = new Float32Array(COLS * ROWS).fill(Infinity);
  const came = new Int32Array(COLS * ROWS).fill(-1);
  const done = new Uint8Array(COLS * ROWS);
  const open = new Heap();
  g[start] = 0;
  open.push(start, 0);

  while (open.size > 0) {
    const cur = open.pop();
    if (cur === goal) break;
    if (done[cur]) continue;
    done[cur] = 1;
    const c = cur % COLS;
    const r = Math.floor(cur / COLS);
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const cost = costAt(c + dc, r + dr);
        if ((dc === 0 && dr === 0) || cost === 0) continue;
        if (dc !== 0 && dr !== 0 && (costAt(c + dc, r) === 0 || costAt(c, r + dr) === 0)) continue;
        const next = (r + dr) * COLS + c + dc;
        const score = g[cur]! + dear(next, cost) * (dc !== 0 && dr !== 0 ? Math.SQRT2 : 1);
        if (score >= g[next]!) continue;
        g[next] = score;
        came[next] = cur;
        const hx = Math.abs(c + dc - gc);
        const hy = Math.abs(r + dr - gr);
        open.push(next, score + Math.max(hx, hy) + (Math.SQRT2 - 1) * Math.min(hx, hy));
      }
  }
  if (start !== goal && came[goal] === -1) return [];

  const cells: { p: Pt; cost: number }[] = [];
  for (let i = goal; i !== -1; i = came[i]!)
    cells.push({ p: { x: ((i % COLS) + 0.5) * CELL, y: (Math.floor(i / COLS) + 0.5) * CELL }, cost: dear(i, COST[i]!) });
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
