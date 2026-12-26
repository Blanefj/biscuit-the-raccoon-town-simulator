import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { DOORSTEP, flood, goneMissing, nightly, phaseOf, speaking } from '../sim/calling';
import { findPath } from '../sim/path';
import { SPOTS } from '../sim/spots';
import { GARDEN, riverX, WELL, WORLD, type Pt } from '../sim/town';
import type { SimState } from '../sim/state';
import { C } from './palette';
import { ovalPoints, Pen, type P } from './pen';

const { sin, cos, PI, max, min } = Math;
const DEEP = 0x1f3a44;
const PALE = 0xdfe6c4;
const GLOW = 0x9ff0c4;
const clamp = (v: number): number => max(0, min(1, v));

/** What the town looks like once the well has begun to wake. All of it is read off the simulation. */
export class CallingView {
  /** On the ground, under everything that stands up. */
  readonly ground = new Graphics();
  private rows: Graphics[] = [];
  private pages = new Graphics();
  private reach = new Graphics();
  private stranger = new Graphics();
  private light: Sprite;
  private water = 0;
  private seen = 0;
  private grown = '';
  private paths = new Map<string, Pt[]>();

  constructor(objects: Container, lights: Container, texture: Texture) {
    for (const y of [48, 92, 142]) { const g = new Graphics(); g.zIndex = GARDEN.y + y + 0.4; this.rows.push(g); objects.addChild(g); }
    this.reach.position.set(WELL.x, WELL.y);
    this.reach.zIndex = WELL.y + 0.3;
    this.stranger.position.set(WELL.x - 58, WELL.y - 26);
    this.stranger.zIndex = WELL.y - 26;
    objects.addChild(this.pages, this.reach, this.stranger);
    this.light = new Sprite(texture);
    this.light.anchor.set(0.5);
    this.light.position.set(WELL.x, WELL.y - 20);
    this.light.tint = GLOW;
    this.light.blendMode = 'add';
    this.light.alpha = 0;
    lights.addChild(this.light);
  }

  update(s: SimState, dt: number, t: number): void {
    const c = s.calling;
    this.ground.clear(); this.reach.clear(); this.stranger.clear(); this.pages.clear();
    this.light.visible = !!c;
    if (!c) return;
    const dark = nightly(s.hours % 24);
    const phase = phaseOf(c);
    this.water += (flood(s) - this.water) * (1 - Math.exp(-dt * 0.5));
    const g = new Pen(this.ground);
    if (this.water > 12) this.pool(g, this.water, t);
    if (dark > 0.05 && c.wake > 0.24 && c.drowned === null) this.swimmer(g, t, dark);
    for (const k of c.tracks) if (s.hours >= k.hours) this.prints(g, k.to, clamp(1 - (s.hours - k.hours) / 14) * 0.6, goneMissing(s, k.to as 'marnie'));
    this.garden(c.drowned === null ? clamp((c.wake - 0.08) * 2.2) : 0.5);
    const page = c.pages.find((x) => !x.found);
    const at = page && (page.at === 'grave' ? s.lost?.grave : SPOTS[page.at]);
    if (at) {
      this.pages.position.set(at.x + 22, at.y + 12);
      this.pages.zIndex = at.y + 12;
      const p = new Pen(this.pages);
      p.oval(1, 1, 13, 5, C.waterDeep, 0.4).poly([[-10, 1], [8, 3], [11, -6], [-7, -8]], C.cream);
      for (const y of [-5, -2.5, 0]) p.line([[-6, y], [6, y + 1]], 0.9, C.ink, 0.45);
    }
    // Nothing below the calling is bright enough to see by.
    const pulse = 0.6 + 0.4 * sin(t * 0.7) * sin(t * 0.31);
    const want = phase === 'calling' || phase === 'taking' ? dark * clamp((c.wake - 0.2) * 1.6) : c.drowned !== null ? dark * 0.35 : 0;
    this.light.alpha = want * pulse * 0.85;
    this.light.scale.set(1.1 + this.water / 130, 0.8 + this.water / 190);
    if (want > 0.05 && c.drowned === null) this.arms(new Pen(this.reach), t, want, clamp((c.wake - 0.4) * 2.2));
    this.seen += ((speaking(s) && c.wake > 0.36 ? 1 : 0) - this.seen) * (1 - Math.exp(-dt * 1.4));
    if (this.seen > 0.02) this.figure(new Pen(this.stranger), t);
  }

  private pool(p: Pen, r: number, t: number): void {
    const edge = (k: number): P[] => Array.from({ length: 40 }, (_, i): P => {
      const a = (i / 40) * PI * 2;
      const d = r * k * (1 + 0.07 * sin(a * 3 + 1) + 0.05 * sin(a * 7 + t * 0.35) + 0.02 * sin(t * 0.9 + a * 2));
      return [WELL.x + cos(a) * d, WELL.y + 6 + sin(a) * d * 0.55];
    });
    p.poly(edge(1.06), C.waterDeep, 0.35).poly(edge(1), DEEP, 0.86);
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.07 + i / 3) % 1;
      p.outline(ovalPoints(WELL.x, WELL.y + 6, r * k * 0.92, r * k * 0.5), 1.6, C.waterLight, (1 - k) * 0.28);
    }
  }
  /** Something long goes up the river at night. */
  private swimmer(p: Pen, t: number, dark: number): void {
    const y0 = WORLD.h + 160 - ((t * 26) % (WORLD.h * 1.9));
    for (let i = 0; i < 9; i++) {
      const y = y0 + i * 17;
      const w = 19 * sin(((i + 1.2) / 10) * PI) + 2;
      p.oval(riverX(y) + sin(t * 1.1 + i * 0.6) * 12, y, w, 15, DEEP, 0.5 * dark);
    }
  }
  /** Three toes, and skin between them. */
  private prints(p: Pen, to: keyof typeof DOORSTEP, alpha: number, back: boolean): void {
    if (alpha <= 0.01) return;
    let way = this.paths.get(to);
    if (!way) this.paths.set(to, (way = [{ x: WELL.x, y: WELL.y + 26 }, ...findPath({ x: WELL.x, y: WELL.y + 26 }, DOORSTEP[to])]));
    let n = 0;
    let carry = 0;
    for (let i = 1; i < way.length; i++) {
      const a = way[i - 1]!;
      const b = way[i]!;
      const long = Math.hypot(b.x - a.x, b.y - a.y);
      const turn = Math.atan2(b.y - a.y, b.x - a.x);
      for (let d = carry; d < long; d += 21, n++) {
        const side = n % 2 ? 6 : -6;
        const x = a.x + ((b.x - a.x) * d) / long - sin(turn) * side;
        const y = a.y + ((b.y - a.y) * d) / long + cos(turn) * side * 0.7;
        p.save().move(x, y).turn(turn + (back ? PI : 0));
        p.poly([[-5, 0], [6, -5.5], [4, -2], [8, 0], [4, 2], [6, 5.5]], DEEP, alpha).oval(-5, 0, 2.6, 2.2, DEEP, alpha);
        p.restore();
        carry = d + 21 - long;
      }
    }
    const door = way.at(-1)!;
    p.oval(door.x, door.y, 25, 9, DEEP, alpha * 0.8);
  }
  /** Wren's beds, gone tall and pale, and all looking one way. */
  private garden(k: number): void {
    const key = k.toFixed(2);
    if (key === this.grown) return;
    this.grown = key;
    this.rows.forEach((g, row) => {
      const p = new Pen(g.clear());
      if (k <= 0.02) return;
      const y = GARDEN.y + [48, 92, 142][row]!;
      for (const x0 of [GARDEN.x + 26, GARDEN.x + 186]) for (let i = 0; i < 4; i++) {
        const x = x0 + i * 22 + 4;
        const h = (16 + ((i * 7 + row * 5) % 4) * 8) * k * 1.5;
        const lean = h * 0.62;
        p.curve([[x, y], [x + 1, y - h * 0.6], [x + lean * 0.5, y - h], [x + lean, y - h * 1.04]], 3.2, C.mossDark).curve([[x, y], [x + 1, y - h * 0.6], [x + lean * 0.5, y - h], [x + lean, y - h * 1.04]], 2, PALE);
        // Each has a face, near enough.
        p.oval(x + lean, y - h * 1.04, 3 + 4 * k, 2.6 + 3.4 * k, C.mossDark).oval(x + lean, y - h * 1.04, 2 + 4 * k, 1.7 + 3.4 * k, PALE).oval(x + lean + 2 * k, y - h * 1.04, 1.1 + k, 1.3 + 1.4 * k, C.ink, 0.8);
      }
    });
  }
  private arms(p: Pen, t: number, lit: number, k: number): void {
    p.oval(0, -24, 22, 6, GLOW, 0.4 * lit);
    if (k <= 0) return;
    for (let i = 0; i < 5; i++) {
      const side = i - 2;
      const out = k * (0.65 + 0.35 * sin(t * 0.45 + i * 2.1));
      const x = side * 9;
      const w = sin(t * 0.8 + i) * 7;
      const far = side * (24 + 10 * (i % 2)) * out + w;
      const pts: P[] = [[x, -24], [x + side * 7 * out, -24 - 44 * out], [x + far, -30 - 34 * out + w], [x + far * 1.25, -10 + 14 * out]];
      p.curve(pts, 7 * out + 1.5, C.ink).curve(pts, 5 * out, DEEP);
      const [ex, ey] = pts[3]!;
      p.oval(ex, ey, 5 * out, 3.6 * out, DEEP);
    }
    // Now and then it looks back.
    const open = clamp(sin(t * 0.23) * 3 - 1.6) * k;
    if (open > 0.02) for (const side of [-1, 1]) p.oval(side * 8, -24, 4.6, 3.4 * open, 0xf4ffe0).oval(side * 8, -24, 1.4, 2.8 * open, C.ink);
  }
  /** Somebody standing on the far side of it. The right shape, and nothing else right. */
  private figure(p: Pen, t: number): void {
    const a = this.seen * 0.92;
    const y = sin(t * 0.6) * 0.8;
    p.poly([[-14, 0], [-11, -26 + y], [-6, -32 + y], [6, -32 + y], [11, -26 + y], [14, 0]], 0x10191f, a);
    p.oval(0, -38 + y, 15, 10.5, 0x10191f, a);
    for (const side of [-1, 1]) p.oval(side * 7.5, -48 + y, 5.4, 5.4, 0x10191f, a).oval(side * 7.5, -48 + y, 1.7, 1.7, GLOW, a);
  }
}
