import type { Graphics } from 'pixi.js';

export type P = readonly [number, number];

/**
 * A soft-edged drawing tool on top of Pixi Graphics. Every shape is sampled to a smooth polygon here,
 * so transforms nest predictably and curves stay smooth at any zoom.
 */
export class Pen {
  private m = [1, 0, 0, 1, 0, 0];
  private stack: number[][] = [];
  constructor(readonly g: Graphics) {}

  save(): this { this.stack.push([...this.m]); return this; }
  restore(): this { this.m = this.stack.pop() ?? [1, 0, 0, 1, 0, 0]; return this; }
  move(x: number, y: number): this {
    const [a, b, c, d, e, f] = this.m as [number, number, number, number, number, number];
    this.m = [a, b, c, d, a * x + c * y + e, b * x + d * y + f];
    return this;
  }
  turn(r: number): this {
    const [a, b, c, d, e, f] = this.m as [number, number, number, number, number, number];
    const s = Math.sin(r);
    const k = Math.cos(r);
    this.m = [a * k + c * s, b * k + d * s, c * k - a * s, d * k - b * s, e, f];
    return this;
  }
  scale(x: number, y = x): this {
    const [a, b, c, d, e, f] = this.m as [number, number, number, number, number, number];
    this.m = [a * x, b * x, c * y, d * y, e, f];
    return this;
  }

  private flat(pts: readonly P[]): number[] {
    const [a, b, c, d, e, f] = this.m as [number, number, number, number, number, number];
    const out: number[] = [];
    for (const [x, y] of pts) out.push(a * x + c * y + e, b * x + d * y + f);
    return out;
  }
  private get unit(): number { return Math.hypot(this.m[0]!, this.m[1]!); }

  poly(pts: readonly P[], color: number, alpha = 1): this {
    this.g.poly(this.flat(pts), true).fill({ color, alpha });
    return this;
  }
  outline(pts: readonly P[], width: number, color: number, alpha = 1): this {
    this.g.poly(this.flat(pts), true).stroke({ width: width * this.unit, color, alpha, join: 'round' });
    return this;
  }
  line(pts: readonly P[], width: number, color: number, alpha = 1): this {
    this.g.poly(this.flat(pts), false).stroke({ width: width * this.unit, color, alpha, cap: 'round', join: 'round' });
    return this;
  }
  curve(pts: readonly P[], width: number, color: number, alpha = 1): this {
    return this.line(smooth(pts, false), width, color, alpha);
  }
  blob(pts: readonly P[], color: number, alpha = 1): this {
    return this.poly(smooth(pts, true), color, alpha);
  }
  oval(x: number, y: number, rx: number, ry: number, color: number, alpha = 1, rot = 0): this {
    return this.poly(ovalPoints(x, y, rx, ry, rot), color, alpha);
  }
  rect(x: number, y: number, w: number, h: number, color: number, alpha = 1): this {
    return this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], color, alpha);
  }
  /** A rectangle with softened corners. */
  soft(x: number, y: number, w: number, h: number, r: number, color: number, alpha = 1): this {
    return this.poly(softPoints(x, y, w, h, r), color, alpha);
  }
}

export function softPoints(x: number, y: number, w: number, h: number, r: number): P[] {
  const out: P[] = [];
  const corners = [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]] as const;
  for (const [cx, cy, a0] of corners)
    for (let i = 0; i <= 5; i++) {
      const a = a0 + (i / 5) * (Math.PI / 2);
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  return out;
}

export function ovalPoints(x: number, y: number, rx: number, ry: number, rot = 0, n = Math.min(72, 22 + Math.round(Math.max(rx, ry) / 4))): P[] {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return Array.from({ length: n }, (_, i): P => {
    const a = (i / n) * Math.PI * 2;
    const u = Math.cos(a) * rx;
    const v = Math.sin(a) * ry;
    return [x + u * c - v * s, y + u * s + v * c];
  });
}

/** Catmull-Rom through the given points. */
export function smooth(pts: readonly P[], closed: boolean, steps = 7): P[] {
  const n = pts.length;
  const at = (i: number): P => (closed ? pts[(i + n) % n]! : pts[Math.max(0, Math.min(n - 1, i))]!);
  const out: P[] = [];
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const f = (k: 0 | 1) =>
        0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
          (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  if (!closed) out.push(at(n - 1));
  return out;
}

/** A tube of varying width along a centre line. */
export function tube(center: readonly P[], width: (t: number) => number, from = 0, to = 1): P[] {
  const n = center.length - 1;
  const at = (t: number): P => {
    const i = Math.min(n - 1, Math.floor(t * n));
    const k = t * n - i;
    const a = center[i]!;
    const b = center[i + 1]!;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const left: P[] = [];
  const right: P[] = [];
  const steps = Math.max(3, Math.round((to - from) * 26));
  for (let i = 0; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps;
    const p = at(t);
    const a = at(Math.max(0, t - 0.03));
    const b = at(Math.min(1, t + 0.03));
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = width(t);
    const nx = (-(b[1] - a[1]) / len) * w;
    const ny = ((b[0] - a[0]) / len) * w;
    left.push([p[0] + nx, p[1] + ny]);
    right.push([p[0] - nx, p[1] - ny]);
  }
  return [...left, ...right.reverse()];
}
