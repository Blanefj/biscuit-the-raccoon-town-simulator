import { Container, Graphics } from 'pixi.js';
import { asleep, DOORSTEP, leftAt } from '../sim/robot';
import type { SimState } from '../sim/state';
import { C } from './palette';
import { Pen } from './pen';
import { thing } from './litter';

interface Look { step: number; side: number; front: boolean; back: boolean; light: boolean; awake: boolean; key: number; lean: number; arm: number }
/** A tin robot, as high as his knee, standing on its feet. */
export function robot(p: Pen, l: Look): void {
  const body = C.water;
  const shade = C.waterDeep;
  p.oval(0, 0, 15, 5, C.ink, 0.2);
  for (const k of [-1, 1]) { const up = Math.max(0, Math.sin(l.step) * k) * 4; p.line([[k * 5, -10], [k * 5, -3 - up]], 6, C.ink).line([[k * 5, -10], [k * 5, -3 - up]], 3.4, C.stoneDark).soft(k * 5 - 5.5, -4 - up, 11, 5, 2, C.ink).soft(k * 5 - 4.2, -3 - up, 8.4, 2.8, 1.2, C.redDark); }
  p.save().move(0, -8).turn(l.lean);
  // The key in its back goes round as it runs down. From the side it sticks out behind.
  const wide = Math.abs(Math.cos(l.key)) * 5 + 1.5;
  if (!l.front) p.line([[-l.side * 9, -12], [-l.side * 17, -12]], 3, C.ink).oval(-l.side * 19, -12, 3, wide + 1, C.ink).oval(-l.side * 19, -12, 1.8, wide, C.mustard);
  p.line([[10, -16], [15, -9 - l.arm * 8]], 5, C.ink).line([[-10, -16], [-15, -9]], 5, C.ink).line([[10, -16], [15, -9 - l.arm * 8]], 2.6, C.stone).line([[-10, -16], [-15, -9]], 2.6, C.stone);
  p.soft(-12, -22, 24, 23, 4, C.ink).soft(-10.5, -20.5, 21, 20, 3, body).soft(-10.5, -4.5, 21, 4, 2, shade);
  if (l.back) p.oval(0, -11, wide + 1.4, 4, C.ink).oval(0, -11, wide, 2.6, C.mustard);
  else p.soft(-6 + l.side * 2, -16, 12, 8, 1.5, C.ink, 0.85).line([[-3.5 + l.side * 2, -12], [3.5 + l.side * 2, -12]], 2.4, C.cream);
  p.line([[0, -22], [0, -25]], 6, C.ink).soft(-11, -41, 22, 17, 5, C.ink).soft(-9.6, -39.6, 19.2, 14.2, 4, body).line([[0, -41], [0, -46]], 2.4, C.ink);
  p.oval(0, -48, 3.6, 3.6, C.ink).oval(0, -48, 2.4, 2.4, l.light ? C.window : C.redDark);
  if (!l.back) for (const k of [-1, 1]) p.oval(k * 4.4 + l.side * 2.6, -33, 3.6, 3.6, C.ink).oval(k * 4.4 + l.side * 2.6, -33, 2.5, l.awake ? 2.5 : 0.7, l.awake ? C.window : C.stoneDark);
  p.restore();
}
/** As he found it: over on its side, with one leg off. */
function broken(p: Pen, work: number): void {
  p.oval(0, 0, 24, 6, C.ink, 0.2).save().move(8, -1).turn(-1.42 + work * 0.35);
  robot(p, { step: 0, side: 0, front: true, back: false, light: false, awake: false, key: 0, lean: 0, arm: 0 });
  p.restore();
  if (work < 0.6) p.line([[18, 2], [27, 5]], 6, C.ink).line([[18, 2], [27, 5]], 3.4, C.stoneDark).soft(25, 2, 6, 8, 2, C.redDark);
}
/** His robot, wherever it has got to, and anything it has put down. */
export class RobotView {
  private node = new Graphics();
  private glow = new Graphics();
  private at: { x: number; y: number } | null = null;
  private left = new Map<string, Graphics>();
  private went = 0;
  constructor(private objects: Container) {
    this.glow.circle(0, 0, 70).fill({ color: C.window, alpha: 0.12 }).circle(0, 0, 38).fill({ color: C.window, alpha: 0.16 });
    objects.addChild(this.glow, this.node);
  }
  /** What moves about, so that no shadow is left standing where it was. */
  get moving(): Container[] { return [this.glow, this.node]; }
  /** Where it is on the screen just now, for anybody tapping on it. */
  get spot(): { x: number; y: number } { return this.at ?? DOORSTEP; }
  update(s: SimState, dt: number, time: number): void {
    const b = s.growth.robot;
    const w = b.works;
    const to = w ?? DOORSTEP;
    this.at ??= { x: to.x, y: to.y };
    const [dx, dy] = [to.x - this.at.x, to.y - this.at.y];
    const d = Math.hypot(dx, dy);
    // It moves once a second in the life file. On the page it gets there smoothly, unless it has been a long time.
    const go = d > 300 ? d : Math.min(d, dt * Math.max(30, d * 1.4));
    if (d > 0.01) { this.at.x += (dx / d) * go; this.at.y += (dy / d) * go; }
    const walking = d > 1.5;
    if (walking) this.went += go * 0.32;
    this.node.position.set(this.at.x, this.at.y);
    this.node.zIndex = this.at.y;
    const p = new Pen(this.node.clear());
    this.glow.visible = !!w?.light && w.wound > 0;
    // Hardly to be seen by day.
    const hour = s.hours % 24;
    this.glow.alpha = Math.max(0.15, Math.min(1, Math.abs(hour - 12.5) / 2 - 2.5));
    this.glow.position.set(this.at.x, this.at.y - 30);
    this.glow.zIndex = this.at.y + 0.1;
    if (b.mended === null) broken(p, b.work);
    else {
      const face = walking ? Math.atan2(dy, dx) : w!.heading;
      const on = w!.wound > 0 && !asleep(s);
      const dance = on && w!.dancing;
      const side = Math.cos(face);
      const back = Math.sin(face) < -0.75;
      robot(p, { step: walking ? this.went : dance ? time * 9 : 0, side: Math.abs(side) < 0.35 ? 0 : side, front: back || Math.abs(side) < 0.35, back, light: w!.light && on, awake: on || !b.name, key: on ? time * 1.4 : 0.9, lean: dance ? Math.sin(time * 9) * 0.16 : on || !b.name ? 0 : 0.09, arm: w!.holding || dance ? 1 : 0 });
      if (w!.holding) { p.save().move(16, -20).scale(0.85); thing(p, w!.holding); p.restore(); }
    }
    const seen = new Set<string>();
    for (const x of b.left) {
      const key = `${x.what}${x.place}${x.hours}`;
      seen.add(key);
      if (this.left.has(key)) continue;
      const g = new Graphics();
      thing(new Pen(g), x.what);
      const at = leftAt(x);
      g.position.set(at.x, at.y);
      g.zIndex = at.y;
      this.objects.addChild(g);
      this.left.set(key, g);
    }
    for (const [key, g] of this.left) if (!seen.has(key)) { g.destroy(); this.left.delete(key); }
  }
}
