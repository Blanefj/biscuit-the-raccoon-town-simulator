import { Texture } from 'pixi.js';
import { BRIDGE, DOCK, GARDEN, isWater, PATHS, PATH_WIDTH, PLAZA, POND, WORLD } from '../sim/town';

/** World units to one square of the trial look. Biscuit comes out about forty squares tall. */
export const SQUARE = 2;
/** Distances to the lanes are only worked out this often, and guessed in between. */
const COARSE = 8;
const EDGE = PATH_WIDTH / 2;

/** How far it is to the edge of the paving, less than nothing once on it. The plaza has its own edge, and isn't a wide lane. */
export function offPaving(x: number, y: number): number {
  let best = Infinity;
  for (const line of PATHS) for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, y - a.y - dy * t));
  }
  return Math.min(best - EDGE, (Math.hypot((x - PLAZA.x) / PLAZA.rx, (y - PLAZA.y) / PLAZA.ry) - 1) * PLAZA.ry);
}

/** The same number from 0 to 1 for the same square every time. */
export function speckle(x: number, y: number, salt = 0): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(salt + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Soft, slow patches, also from 0 to 1. */
export function patches(x: number, y: number, size: number, salt: number): number {
  const [u, v] = [x / size, y / size];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const ease = (t: number): number => t * t * (3 - 2 * t);
  const [a, b] = [ease(u - i), ease(v - j)];
  const row = (n: number): number => speckle(i, n, salt) * (1 - a) + speckle(i + 1, n, salt) * a;
  return row(j) * (1 - b) + row(j + 1) * b;
}

/** Cobbles, each a little out of line with the next: how light or dark one square of paving is, from -1 to 1. */
export function paving(x: number, y: number): number {
  const [i, j] = [Math.floor(x / 6), Math.floor(y / 5)];
  let [near, next, stone] = [Infinity, Infinity, 0];
  let up = 0;
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
    const cx = (a + 0.5 + (b & 1) * 0.5 - 0.25 + (speckle(a, b, 21) - 0.5) * 0.5) * 6;
    const cy = (b + 0.5 + (speckle(a, b, 22) - 0.5) * 0.4) * 5;
    const d = Math.hypot((x + 0.5 - cx) / 1.2, y + 0.5 - cy);
    if (d < near) { next = near; near = d; stone = speckle(a, b, 7); up = cy - y; } else if (d < next) next = d;
  }
  if (next - near < 0.9) return -0.7;
  return (stone - 0.5) * 0.5 + (up > 1.2 ? 0.35 : up < -0.6 ? -0.15 : 0);
}

/**
 * Two pictures to lay over the painted ground, one dot to a square. `green` is blades and patches of grass, and `stone` is
 * the paving, the ragged edge of the lanes and the bank above the pond. They only darken and lighten, so they suit any season.
 */
export function soil(): { green: Texture; stone: Texture } {
  const w = WORLD.w / SQUARE;
  const h = WORLD.h / SQUARE;
  const cols = Math.ceil(WORLD.w / COARSE) + 2;
  const rows = Math.ceil(WORLD.h / COARSE) + 2;
  const far = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) far[j * cols + i] = offPaving(i * COARSE, j * COARSE);
  const lane = (x: number, y: number): number => {
    const [u, v] = [x / COARSE, y / COARSE];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [u - i, v - j];
    const at = j * cols + i;
    return (far[at]! * (1 - a) + far[at + 1]! * a) * (1 - b) + (far[at + cols]! * (1 - a) + far[at + cols + 1]! * a) * b;
  };
  const green = new ImageData(w, h);
  const stone = new ImageData(w, h);
  const dot = (on: ImageData, x: number, y: number, tone: number, strength: number): void => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const k = (y * w + x) * 4;
    on.data.set(tone < 0 ? (on === green ? [26, 52, 50] : [38, 34, 74]) : [255, 248, 214], k);
    on.data[k + 3] = Math.min(1, Math.abs(tone) * strength) * 255;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [wx, wy] = [x * SQUARE + 1, y * SQUARE + 1];
    // The planks of the bridge and the dock are painted already.
    if ([BRIDGE, DOCK].some((r) => wx > r.x - 2 && wx < r.x + r.w && wy > r.y - 6 && wy < r.y + r.h + 2)) continue;
    if (isWater(wx, wy)) {
      // The bank stands up out of the water on the far side, so we see its face and then the shade under it.
      let deep = 0;
      while (deep < 10 && Math.abs(wx - POND.x) < POND.rx + 20 && isWater(wx, wy - (deep + 1) * SQUARE)) deep++;
      if (deep < 10 && Math.abs(wx - POND.x) < POND.rx + 20) dot(stone, x, y, -1, deep < 6 ? 0.62 - 0.12 * (paving(x, y) + deep * 0.1) : 0.28);
      continue;
    }
    if (wx > GARDEN.x && wx < GARDEN.x + GARDEN.w && wy > GARDEN.y && wy < GARDEN.y + GARDEN.h) { dot(green, x, y, speckle(x, y) - 0.5, 0.22); continue; }
    const d = lane(wx, wy);
    const ragged = 1 + (speckle(x >> 1, y >> 1, 5) - 0.5) * 7;
    if (d < ragged) {
      const plaza = Math.hypot((wx - PLAZA.x) / PLAZA.rx, (wy - PLAZA.y) / PLAZA.ry) < 1;
      // Some of the stones have sunk, away from the middle where people walk.
      const worn = d > -EDGE * 0.65 && patches(x, y, 26, 9) > 0.62 ? 0.35 : 1;
      dot(stone, x, y, paving(x, y), (plaza ? 0.3 : 0.36) * worn);
      if (d > ragged - 4) dot(stone, x, y, -1, 0.26);
      continue;
    }
    const patch = patches(x, y, 34, 1) * 0.65 + patches(x, y, 11, 2) * 0.35 - 0.5;
    dot(green, x, y, Math.round(patch * 9) / 9 + (speckle(x, y) - 0.5) * 0.22, 0.42);
  }
  // Blades go over the top, in tufts, thicker where the grass is dark.
  for (let j = 0; j < h; j += 3) for (let i = 0; i < w; i += 3) {
    const x = i + Math.floor(speckle(i, j, 11) * 3);
    const y = j + Math.floor(speckle(i, j, 12) * 3);
    const [wx, wy] = [x * SQUARE + 1, y * SQUARE + 1];
    if (speckle(i, j, 13) > 0.04 + patches(x, y, 30, 4) * 0.4 || isWater(wx, wy, 12) || lane(Math.min(wx, WORLD.w - 1), Math.min(wy, WORLD.h - 1)) < 3) continue;
    if (wx > GARDEN.x && wx < GARDEN.x + GARDEN.w && wy > GARDEN.y && wy < GARDEN.y + GARDEN.h) continue;
    const tall = 2 + Math.floor(speckle(i, j, 14) * 3);
    for (let k = 0; k < tall; k++) dot(green, x, y - k, k === tall - 1 ? 1 : -1, k === tall - 1 ? 0.24 : 0.2);
    dot(green, x + 1, y, -1, 0.14);
  }
  const picture = (d: ImageData): Texture => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d')!.putImageData(d, 0, 0);
    const t = Texture.from(canvas);
    t.source.scaleMode = 'nearest';
    return t;
  };
  return { green: picture(green), stone: picture(stone) };
}
