import { Container, Graphics } from 'pixi.js';
import type { Mood, Pose } from '../sim/poses';
import { Pen, smooth, tube, type P } from './pen';
import { applyMood, blend, poseRig, PROP, type Prop, type Rig } from './rig';

const FUR = 0x9a8f93;
const FUR_LIGHT = 0xb5a9a6;
const FUR_DARK = 0x6e6169;
const CREAM = 0xfbeed7;
const MASK = 0x453a49;
const PAW = 0x4d4150;
const INK = 0x352b3d;
const SCARF = 0xd84f3a;
const SCARF_DARK = 0xad3b38;
const BAG = 0xc98a3d;
const EAR = 0xd69a92;
/** Drawn large and scaled down, so he stays crisp when the camera comes close. */
const DETAIL = 5;
const LINE = 1.5;

const { sin, cos, PI, abs, max, min } = Math;
const clamp = (v: number, lo = 0, hi = 1): number => max(lo, min(hi, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Rounds off both ends of a limb. */
const capped = (w: number, t: number, end = 0.16): number => {
  const k = clamp(min(t, 1 - t) / end);
  return w * Math.sqrt(max(0.02, 1 - (1 - k) ** 2));
};

type Drawable = { depth: number; draw: () => void };

export class BiscuitView {
  readonly root = new Container();
  private g = new Graphics();
  private pen = new Pen(this.g);
  private rig: Rig = poseRig('idle', 0, 0);
  private pose: Pose = 'idle';
  private since = 0;
  private time = Math.random() * 20;
  private angle = PI / 2;
  private started = false;
  // Forward (fx, fy) on the ground, already nudged toward the viewer.
  private fx = 0;
  private fy = 1;

  constructor(readonly size = 0.64) {
    this.g.scale.set(size / DETAIL);
    this.root.addChild(this.g);
  }

  update(dt: number, pose: Pose, mood: Mood, heading: number, gait: number): void {
    this.time += dt;
    if (pose !== this.pose) { this.pose = pose; this.since = 0; }
    this.since += dt;
    const target = applyMood(poseRig(pose, this.since, gait), mood, this.time);
    const k = this.started ? 1 - Math.exp(-dt * 9) : 1;
    this.rig = blend(this.rig, target, k);
    const turn = Math.atan2(sin(heading - this.angle), cos(heading - this.angle));
    this.angle += turn * (this.started ? 1 - Math.exp(-dt * 8) : 1);
    this.started = true;
    // Cheat side views toward us, as an illustrator would, so his face stays readable.
    const y = sin(this.angle);
    const x = cos(this.angle);
    const ny = y + 0.62 * (1 - abs(y));
    const len = Math.hypot(x, ny);
    this.fx = x / len;
    this.fy = ny / len;
    this.draw();
  }

  /** Body space (forward, right, up) to the page. */
  private at(f: number, r: number, z: number): P {
    return [this.fx * f - this.fy * r, (this.fy * f + this.fx * r) * 0.45 - z];
  }
  private depth(f: number, r: number): number { return this.fy * f + this.fx * r; }

  private filled(pts: P[], color: number): void {
    this.pen.outline(pts, LINE * 2, INK).poly(pts, color);
  }

  private draw(): void {
    const { pen, rig: r } = this;
    this.g.clear();
    pen.save().scale(DETAIL);
    if (r.curl > 0.5) this.drawAsleep(r);
    else this.drawUpright(r);
    pen.restore();
  }

  // ---- Upright: standing, walking, sitting ------------------------------------
  private drawUpright(r: Rig): void {
    const { pen } = this;
    const lift = r.legsOut > 0.5 ? r.bob * 0.3 : r.bob;
    pen.oval(0, 1, 23 - lift * 0.5, 8, INK, 0.2);
    pen.save().move(r.sway, 0);
    const hip = r.hip + max(lift, 0);
    const parts: Drawable[] = [];

    for (const side of [-1, 1] as const) {
      const phase = sin(r.step + (side > 0 ? PI : 0));
      const raise = max(0, cos(r.step + (side > 0 ? PI : 0))) * 5 * r.stride;
      const footF = lerp(1 + phase * 10 * r.stride, 21, r.legsOut);
      const footUp = lerp(raise + max(0, lift - 2) * 0.8 * (1 - r.stride), 3, r.legsOut);
      const spread = lerp(8, 11, r.legsOut);
      parts.push({ depth: this.depth(footF * 0.3, side * 8) + (r.legsOut > 0.5 ? 8 : -30), draw: () => this.leg(side, hip, footF, spread, footUp, r.legsOut) });
    }
    parts.push({ depth: 0, draw: () => this.torso(r, hip) });
    parts.push({ depth: this.depth(-12, 0), draw: () => this.tail(r, hip) });

    const head = this.at(r.headF + r.lean, 0, hip + 49 + r.headZ);
    parts.push({ depth: 4, draw: () => {
      this.scarf(r, hip);
      pen.save().move(head[0], head[1]).turn(r.tilt + this.fx * r.nod * 0.012);
      this.head(r);
      pen.restore();
    } });

    const left: [number, number, number] = [r.lf + r.lean * 0.6, -r.lo, r.lu + hip - 14];
    const right: [number, number, number] = [r.rf + r.lean * 0.6, r.ro, r.ru + hip - 14];
    // A raised arm passes beside his head, so it is kept behind the face unless he is holding something there.
    const armDepth = (h: [number, number, number], up: number) => {
      const d = this.depth(h[0], h[1]);
      return h[2] > 45 && h[0] < 8 ? d * 0.15 : up >= 28 ? d : min(d, 3.5);
    };
    parts.push({ depth: armDepth(left, r.lu), draw: () => this.arm(-1, hip, r, left) });
    parts.push({ depth: armDepth(right, r.ru), draw: () => this.arm(1, hip, r, right) });
    const prop = PROP[this.pose] ?? 'none';
    if (prop !== 'none') {
      const mid: [number, number, number] = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2, (left[2] + right[2]) / 2];
      const grow = clamp(this.since * 5);
      const hand = prop === 'flower' ? left : mid;
      const front = this.depth(hand[0], hand[1]);
      parts.push({ depth: prop === 'leaf' ? 50 : front + (front > 0 ? 6 : -2), draw: () => this.prop(prop, hand, grow, r) });
    }
    parts.sort((a, b) => a.depth - b.depth).forEach((p) => p.draw());
    pen.restore();
  }

  private leg(side: number, hip: number, f: number, spread: number, up: number, out: number): void {
    const a = this.at(0, side * 8, hip + 5);
    const b = this.at(f, side * spread, up + 3);
    this.filled(tube(smooth([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - out * 2], b], false), (t) => capped(lerp(7.4, 5.4, t), t, 0.35)), FUR_DARK);
    const toe = this.at(f + 3.5, side * spread, up + 2.4 + out * 3);
    const pts = ovalOf(toe, 6 + abs(this.fx) * 1.8, 4.6 + out * 1.4);
    this.filled(pts, PAW);
    // Soft pads show when he sits with his feet toward us.
    if (out > 0.6 && this.fy > 0.35) this.pen.oval(toe[0], toe[1] + 0.5, 2.8, 2.2, EAR, 0.9);
  }

  private torso(r: Rig, hip: number): void {
    const { pen } = this;
    const squash = r.legsOut * 1.5;
    const rows: [number, number][] = [[-3, 11], [2, 17 + squash], [10, 19 + squash], [19, 17], [28, 13], [34, 9]];
    const mid = rows.map(([z]) => this.at((r.lean * z) / 34, 0, hip + z));
    const pts: P[] = [
      ...rows.map(([, w], i): P => [mid[i]![0] + w, mid[i]![1]]),
      ...rows.map(([, w], i): P => [mid[i]![0] - w, mid[i]![1]]).reverse(),
    ];
    const outline = smooth(pts, true);
    this.filled(outline, FUR);
    if (this.fy > -0.1) {
      const c = this.at(9 + r.lean * 0.3, 0, hip + 13);
      const face = clamp(this.fy + 0.15);
      pen.oval(c[0] * 0.95, c[1], 11.5 * lerp(0.6, 1, face), 14, CREAM);
      for (const dy of [-5, 1]) pen.curve([[c[0] - 2.5, c[1] + dy], [c[0], c[1] + dy + 1.8], [c[0] + 2.5, c[1] + dy]], 0.9, FUR_LIGHT);
    }
    // Satchel: strap from his left shoulder, bag on the right hip, usually with something edible in it.
    const s0 = this.at(this.fy > 0 ? 6 : -6, -11, hip + 28);
    const s1 = this.at(this.fy > 0 ? 9 : -9, 3, hip + 17);
    const bag = this.at(1, 19, hip + 6);
    if (this.depth(1, 19) > -9) {
      pen.curve([s0, s1, bag], 2.6, 0x8a5a3a);
      const loaf = (dx: number, tilt: number) => {
        this.filled(ovalOf([bag[0] + dx, bag[1] - 7], 2.9, 8.5, tilt), 0xe9b368);
        pen.line([[bag[0] + dx - 1.4, bag[1] - 11], [bag[0] + dx + 1.4, bag[1] - 10]], 0.9, 0xb97b3c);
      };
      loaf(1.5, 0.25);
      this.filled(ovalOf([bag[0], bag[1] + 0.5], 7.4, 6.8), BAG);
      pen.blob([[bag[0] - 7, bag[1] - 2], [bag[0], bag[1] - 6], [bag[0] + 7, bag[1] - 2], [bag[0], bag[1] + 2.5]], 0xdca254);
      pen.oval(bag[0], bag[1] + 1.6, 1.3, 1.3, INK);
    } else pen.curve([s0, s1, bag], 2.6, 0x8a5a3a);
  }

  private tail(r: Rig, hip: number): void {
    const out = 0.45 + abs(this.fy) * 0.75;
    const side = r.wag * 9;
    const u = r.tail;
    // A drooping tail trails out along the ground instead of folding up on itself.
    const low = clamp(1 - u * 1.4);
    // He carries it to one side when seen from the front or back, so it never hides behind him.
    const line = smooth([
      this.at(-9, 0, hip + 4),
      this.at(-20, 13 * out + side * 0.4, hip - 1 + u * 7),
      this.at(-29 - low * 2, (25 + low * 4) * out + side * 0.8, max(6, hip - 2 + u * 23)),
      this.at(-31 - low * 8, (32 + low * 12) * out + side * 1.2, max(7, hip - 3 + u * 45)),
      this.at(-25 - low * 20, (33 + low * 24) * out + side * 1.7, max(9, hip - 4 + u * 62)),
    ], false);
    this.ringed(line, 9.6);
  }

  private ringed(line: P[], fat: number): void {
    const width = (t: number) => (t < 0.18 ? fat * Math.sqrt(max(0.01, 1 - (1 - t / 0.18) ** 2)) * lerp(0.7, 1, t / 0.18) : t > 0.8 ? fat * Math.sqrt(max(0, 1 - ((t - 0.8) / 0.2) ** 2)) : fat);
    this.filled(tube(line, width), FUR_LIGHT);
    for (const [a, b] of [[0.14, 0.26], [0.37, 0.49], [0.6, 0.72], [0.84, 1]] as const) this.pen.poly(tube(line, width, a, b), FUR_DARK);
  }

  private arm(side: number, hip: number, r: Rig, hand: [number, number, number]): void {
    const a = this.at(r.lean * 0.7, side * 11, hip + 27);
    const b = this.at(...hand);
    // Hands reached in front come close together; elbows still bow outward.
    const reach = clamp(Math.hypot(hand[0], hand[2] - hip - 7) / 26);
    const e = this.at(hand[0] * 0.4 - 1, side * max(lerp(17, 19, reach), abs(hand[1]) * 0.86), (hip + 27 + hand[2]) / 2 - 3);
    this.filled(tube(smooth([a, e, b], false), (t) => capped(lerp(5.8, 4.2, t), t)), FUR);
    this.filled(ovalOf(b, 4.9, 4.6), PAW);
  }

  private scarf(r: Rig, hip: number): void {
    const { pen } = this;
    const c = this.at(r.lean * 0.9 + 1, 0, hip + 30);
    const knot = this.at(r.lean + 8, 9, hip + 29);
    const showKnot = this.depth(8, 9) > -4;
    const flap = sin(this.time * 2.3) * 1.2 + r.stride * sin(r.step * 2) * 1.5;
    if (showKnot) {
      const x = knot[0];
      const y = knot[1];
      this.filled(smooth([[x - 3, y], [x + 3, y], [x + 5 + flap, y + 13], [x - 3 + flap, y + 14]], true), SCARF_DARK);
      pen.line([[x - 1.6 + flap, y + 10], [x + 3.6 + flap, y + 9.4]], 1.6, CREAM);
    }
    this.filled(ovalOf([c[0], c[1]], 15.5, 6.4), SCARF);
    pen.curve([[c[0] - 11, c[1] + 2.6], [c[0], c[1] + 4.8], [c[0] + 11, c[1] + 2.6]], 1.2, SCARF_DARK);
    if (showKnot) this.filled(ovalOf(knot, 3.9, 3.7), SCARF);
  }

  // ---- Head ---------------------------------------------------------------------
  private head(r: Rig): void {
    const { pen } = this;
    const save: [number, number] = [this.fx, this.fy];
    if (r.look !== 0) {
      const c = cos(r.look);
      const s = sin(r.look);
      this.fx = save[0] * c - save[1] * s;
      this.fy = save[0] * s + save[1] * c;
    }
    const { fx, fy } = this;
    const wide = lerp(24.5, 28.5, abs(fy));
    const facing = fy > -0.12;
    const drop = r.nod;

    // Side on, the nearer ear sits in front of his skull; otherwise both tuck in behind it.
    const nearEar = facing && abs(fx) > 0.7 ? Math.sign(fx) : 0;
    for (const side of [-1, 1] as const) if (side !== nearEar) this.ear(side, r, facing);

    // Skull with cheek ruffs. Kept as radius-by-angle so face markings can be clipped to it.
    const radius = (a: number): number => {
      const base = (wide * 20.5) / Math.hypot(20.5 * cos(a), wide * sin(a));
      const ruff = (at: number, width: number, amount: number) => {
        const d = Math.atan2(sin(a - at), cos(a - at)) / width;
        return amount * Math.exp(-d * d);
      };
      const back = fx > 0 ? PI : 0;
      const near = (at: number) => (abs(fy) > 0.8 || abs(cos(at) - cos(back)) < 1 ? 1 : 0.45);
      return base + ruff(0.36, 0.17, 4.6) * near(0.36) + ruff(PI - 0.36, 0.17, 4.6) * near(PI - 0.36) +
        ruff(0.78, 0.15, 2.6) * near(0.78) + ruff(PI - 0.78, 0.15, 2.6) * near(PI - 0.78);
    };
    const skull = Array.from({ length: 72 }, (_, i): P => {
      const a = (i / 72) * PI * 2;
      const d = radius(a);
      return [cos(a) * d, sin(a) * d];
    });
    this.filled(skull, FUR);
    // A tuft that will not lie flat.
    for (const [x, h, lean] of [[-4, 5, -2.5], [0.5, 8, 1], [4.5, 5, 4]] as const) {
      const pts: P[] = [[x - 3, -18.6], [x + lean, -20 - h], [x + 3, -18.6]];
      pen.line(pts, LINE * 2, INK).poly([[x - 3, -17], ...pts, [x + 3, -17]], FUR);
    }
    pen.poly(skull.map(([x, y]): P => [x * 0.955, y * 0.95]), FUR);

    if (nearEar !== 0) this.ear(nearEar, r, facing);

    const clip = (pts: P[]): P[] =>
      pts.map(([x, y]): P => {
        const d = Math.hypot(x, y);
        const limit = radius(Math.atan2(y, x)) * 0.985;
        return d > limit ? [(x / d) * limit, (y / d) * limit] : [x, y];
      });

    if (!facing) {
      pen.poly(clip(ovalOf([-fx * 6, -7], 4.5, 13)), FUR_DARK, 0.55);
      this.fx = save[0]; this.fy = save[1];
      return;
    }

    /** A point on the face: azimuth from the nose, height above the middle. Returns how squarely we see it. */
    const spot = (az: number, z: number): { x: number; y: number; seen: number } => ({
      x: fx * cos(az) * 22 - fy * sin(az) * 28,
      y: -z + drop + (fy * cos(az) + fx * sin(az)) * 1.5,
      seen: fy * cos(az) + fx * sin(az),
    });
    const eyes = ([-1, 1] as const).map((side) => {
      const s = spot(side * 0.44, 1);
      // Which way is "outward" on the page for this side.
      const outward = -side * (fy >= 0 ? 1 : -1);
      return { ...s, side, outward, w: clamp(s.seen * 0.75 + 0.42, 0, 1) };
    }).filter((e) => e.seen > -0.02).sort((a, b) => a.seen - b.seen);

    for (const e of eyes) {
      pen.poly(clip(ovalOf([e.x + e.outward * 3.2 * e.w, e.y - 4.5], 11.5 * e.w, 8.6, e.outward * 0.32)), CREAM);
      pen.poly(clip(ovalOf([e.x + e.outward * 5 * e.w, e.y + 8.5], 10.5 * e.w, 7, -e.outward * 0.35)), CREAM);
    }
    for (const e of eyes) {
      const x = e.x;
      const o = e.outward * e.w;
      pen.poly(clip(smooth([[x - o * 8.5, e.y - 4], [x + o * 1, e.y - 7.4], [x + o * 9, e.y - 2.4], [x + o * 14.5, e.y + 6.2], [x + o * 6, e.y + 7.6], [x - o * 6, e.y + 5]], true)), MASK);
    }
    // Forehead stripe running down to the nose.
    const top = spot(0, 17);
    const bridge = spot(0, 2);
    pen.poly(clip(smooth([[top.x - 4.6, top.y - drop], [top.x + 4.6, top.y - drop], [bridge.x + 3.4, bridge.y], [bridge.x - 3.4, bridge.y]], true)), FUR_DARK);

    // Muzzle pokes out past the skull in profile.
    const m: P = [fx * 20, 9.2 + drop * 1.15];
    if (abs(fx) > 0.45) this.pen.outline(ovalOf(m, 11, 7.6), LINE * 1.4, INK, 1);
    pen.oval(m[0], m[1], 11.4, 8, CREAM);
    const inner = [m[0] - fx * 5, m[1] + 0.4] as P;
    pen.poly(clip(ovalOf(inner, 11.4, 7.6)), CREAM);

    for (const e of eyes) this.eye(e, r);

    const n: P = [fx * 26, 4.6 + drop * 1.3];
    const lip = n[1] + 5.4;
    const lx = fx * 23;
    if (r.mouth > 0.06) {
      const h = 1.5 + r.mouth * 5;
      pen.poly(smooth([[lx - 4.4, lip], [lx, lip - 0.6], [lx + 4.4, lip], [lx + 2.6, lip + h], [lx - 2.6, lip + h]], true), 0x7a2f3a);
      if (r.mouth > 0.3) pen.oval(lx, lip + h * 0.74, 2.3, h * 0.27, 0xe9857d);
    } else {
      const s = r.smile * 2.4;
      pen.curve([[lx - 5, lip + 0.4 - s * 0.5], [lx - 2.5, lip + s * 0.7], [lx, lip - 0.6], [lx + 2.5, lip + s * 0.7], [lx + 5, lip + 0.4 - s * 0.5]], 1.25, INK);
    }
    pen.blob([[n[0] - 4.2, n[1] - 1.6], [n[0], n[1] - 2.9], [n[0] + 4.2, n[1] - 1.6], [n[0] + 1.4, n[1] + 2.6], [n[0] - 1.4, n[1] + 2.6]], INK);
    pen.oval(n[0] - 1.2, n[1] - 1.2, 1.3, 0.8, 0xffffff, 0.65);
    this.fx = save[0]; this.fy = save[1];
  }

  private ear(side: number, r: Rig, facing: boolean): void {
    const { pen, fx, fy } = this;
    const base: P = [-fx * 5 - fy * side * 17.5, -12 + fx * side * 1.5];
    const outward = -side * fy;
    const flick = beatFlick(this.time + side * 2.3);
    const droop = clamp(r.ears, -0.4, 1);
    pen.save().move(base[0], base[1] + 2 + droop * 2.5).turn(outward * (0.42 + droop * 0.75) - fx * 0.12 + flick * 0.22 * side);
    const w = lerp(8.2, 9.2, abs(fy));
    const h = 14.5 - droop * 2.5;
    // His right ear has a small nick in it. Nobody knows the story.
    const shape: P[] = side > 0
      ? [[-w, 6], [-w * 0.88, -h * 0.5], [-w * 0.42, -h * 0.9], [-w * 0.02, -h * 0.76], [w * 0.36, -h * 0.94], [w * 0.88, -h * 0.5], [w, 6]]
      : [[-w, 6], [-w * 0.88, -h * 0.5], [-w * 0.4, -h * 0.94], [w * 0.4, -h * 0.94], [w * 0.88, -h * 0.5], [w, 6]];
    this.filled(smooth(shape, true), facing ? CREAM : FUR_DARK);
    if (facing) pen.poly(smooth(shape.map(([x, y]): P => [x * 0.66, y * 0.7 + 1]), true), EAR);
    pen.restore();
  }

  private eye(e: { x: number; y: number; w: number; outward: number }, r: Rig): void {
    const { pen } = this;
    const blink = blinkAt(this.time);
    const open = r.eyes * (1 - blink) * (1 - clamp(r.grin * 1.6));
    const w = e.w;
    if (open < 0.16) {
      // Closed: an upward arc when smiling, a downward one when dozing or blinking.
      const d = r.grin > 0.5 ? -3 : 3.2;
      pen.curve([[e.x - 4.8 * w, e.y - d * 0.4], [e.x, e.y + d * 0.7], [e.x + 4.8 * w, e.y - d * 0.4]], 1.9, CREAM);
    } else {
      const h = 6 * clamp(open, 0.2, 1.12);
      pen.oval(e.x, e.y + (6 - h) * 0.35, 5.3 * w, h, CREAM);
      const px = e.x + this.fx * 1.2;
      const py = e.y + (6 - h) * 0.35 + clamp(r.nod * 0.3, -1.6, 1.4);
      const ph = min(4.7, h * 0.88);
      pen.oval(px, py, 4.1 * w, ph, 0x2b2130);
      pen.oval(px - 1.3 * w, py - ph * 0.38, 1.45 * w, min(1.6, ph * 0.4), 0xffffff);
      pen.oval(px + 1.5 * w, py + ph * 0.42, 0.7 * w, min(0.8, ph * 0.25), 0xffffff, 0.8);
    }
    if (abs(r.brow) > 0.12) {
      // Positive lifts the inner end (worried or intrigued); negative presses it down (cross).
      const y = e.y - 10 - max(0, r.brow) * 1.5;
      const inner = -r.brow * 2.4;
      pen.curve([[e.x - e.outward * 4.5 * w, y + inner], [e.x + e.outward * 4 * w, y - inner * 0.5]], 2.2, FUR_DARK, clamp(abs(r.brow) * 2));
    }
  }

  // ---- Things he holds --------------------------------------------------------------
  private prop(kind: Prop, hand: [number, number, number], grow: number, r: Rig): void {
    const { pen } = this;
    const [x, y] = this.at(...hand);
    pen.save().move(x, y).scale(max(0.01, grow));
    if (kind === 'bun') {
      this.filled(ovalOf([0, -2], 7, 5.4), 0xe9b368);
      pen.oval(0, -4, 5, 2.6, 0xf6cf8f);
      pen.curve([[-3.6, -3], [0, -5.4], [3.6, -3]], 1.1, 0xb97b3c).curve([[-2, -0.8], [0.6, -2.6], [3, -0.6]], 1.1, 0xb97b3c);
    } else if (kind === 'mug') {
      pen.outline(ovalOf([7, -2], 3.4, 4), 2.6, INK);
      this.filled([[-6, -9], [6, -9], [5.4, 4], [-5.4, 4]], SCARF);
      pen.oval(0, -9, 5.6, 2, CREAM);
      for (const dx of [-2, 2]) pen.curve([[dx, -13], [dx + sin(this.time * 2 + dx) * 2, -17], [dx, -22]], 1.3, CREAM, 0.6);
    } else if (kind === 'book') {
      const w = lerp(8, 13, abs(this.fy));
      this.filled([[-w, -8], [0, -5.6], [w, -8], [w, 5], [0, 7.6], [-w, 5]], C_BOOK);
      pen.line([[0, -5.6], [0, 7.6]], 1.4, 0x3f5d6b);
      if (this.fy > 0) pen.oval(w * 0.5, -1, 2.6, 2.6, 0xe2a53d);
    } else if (kind === 'flower') {
      pen.curve([[0, 9], [1, 0], [0, -7]], 1.6, 0x5c7f4e);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2 - PI / 2;
        pen.oval(cos(a) * 3.4, -9 + sin(a) * 3.4, 2.8, 2.8, 0xf3b63f);
      }
      pen.oval(0, -9, 2.3, 2.3, 0x9b5b34);
    } else if (kind === 'leaf') {
      this.filled(smooth([[-34, 5], [-22, -9], [0, -15], [22, -9], [34, 5], [18, 1], [0, 3], [-18, 1]], true), 0x6d9159);
      pen.curve([[0, 2], [0, -14]], 1.4, 0x4d7355).curve([[0, -5], [-18, -5], [-28, 1]], 1.1, 0x4d7355).curve([[0, -5], [18, -5], [28, 1]], 1.1, 0x4d7355);
    }
    pen.restore();
    if (kind === 'rod') {
      const bend = -r.lean - 1;
      const tip: P = [x + this.fx * 50, y - 40 + this.fy * 12 - bend];
      const line = smooth([[x - this.fx * 5, y + 4], [x + this.fx * 24, y - 23], tip], false);
      pen.line(line, 3.4, INK).line(line, 1.9, 0xb98249);
      const float: P = [tip[0] + this.fx * 10, 14 + this.fy * 14 + sin(this.time * 2.2) * 1.2 + bend * 0.9];
      pen.curve([tip, [(tip[0] + float[0]) / 2 + 1, (tip[1] + float[1]) / 2 + 3], float], 0.8, 0xffffff, 0.9);
      pen.oval(float[0], float[1] + 1.5, 6 + bend, 2, 0xffffff, 0.35);
      this.filled(ovalOf(float, 2.4, 2.9), SCARF);
    }
  }

  // ---- Asleep: a comma of fur with his tail for a blanket ----------------------------
  private drawAsleep(r: Rig): void {
    const { pen } = this;
    const b = r.bob;
    pen.oval(2, 1, 37, 9, INK, 0.2);
    this.filled(smooth([[-22, -2], [-24, -15], [-8, -26 - b], [12, -28 - b], [30, -19 - b * 0.6], [34, -6], [22, 1], [0, 2]], true), FUR);
    this.filled(ovalOf([25, -1], 7, 4.4), PAW);
    pen.save().move(-17, -17 - b * 0.4).turn(-0.16);
    const keep: [number, number] = [this.fx, this.fy];
    this.fx = -0.28; this.fy = 0.96;
    this.head({ ...r, look: 0, eyes: 0, grin: 0, mouth: 0, smile: 0.55, nod: 2.5, brow: 0, ears: 0.35 });
    [this.fx, this.fy] = keep;
    pen.restore();
    const w = r.wag * 5;
    this.ringed(smooth([[33, -9], [30, 1], [14, 2.5], [-3, 3], [-19, 1 - w * 0.3], [-33, -4 - w]], false), 7.8);
    // Slow little breaths.
    for (let i = 0; i < 3; i++) {
      const k = (this.time * 0.28 + i / 3) % 1;
      const s = 2.2 + k * 3.6;
      const x = 6 + k * 16 + sin(k * 7) * 3;
      const y = -38 - k * 34;
      pen.line([[x - s, y - s], [x + s, y - s], [x - s, y + s], [x + s, y + s]], 1.9, CREAM, sin(k * PI));
    }
  }
}

const C_BOOK = 0x5b8291;

function ovalOf(c: P, rx: number, ry: number, rot = 0): P[] {
  const n = 28;
  const cs = cos(rot);
  const sn = sin(rot);
  return Array.from({ length: n }, (_, i): P => {
    const a = (i / n) * PI * 2;
    const u = cos(a) * rx;
    const v = sin(a) * ry;
    return [c[0] + u * cs - v * sn, c[1] + u * sn + v * cs];
  });
}
/** Blinks at uneven intervals, now and then twice. */
function blinkAt(t: number): number {
  for (const [every, offset] of [[4.1, 0], [6.7, 2.2], [6.7, 2.5]] as const) {
    const k = (t + offset) % every;
    if (k < 0.15) return 1;
  }
  return 0;
}
function beatFlick(t: number): number {
  const k = ((t % 5.3) + 5.3) % 5.3;
  return k < 0.5 ? sin((k / 0.5) * PI * 3) : 0;
}
