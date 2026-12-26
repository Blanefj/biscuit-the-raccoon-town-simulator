import { Container, Graphics } from 'pixi.js';
import type { Neighbour } from '../sim/state';
import { villager, type Species } from '../sim/villagers';
import { ovalPoints, Pen, smooth, type P } from './pen';

const INK = 0x352b3d;
const DETAIL = 3;
const { sin, cos, abs, PI, max } = Math;

interface Look { fur: number; pale: number; dark: number; coat: number; trim: number }
const LOOKS: Record<Species, Look> = {
  hedgehog: { fur: 0xe9c79a, pale: 0xf8e6c6, dark: 0x7d5a4a, coat: 0xfaedd2, trim: 0xd84f3a },
  badger: { fur: 0xf3ead8, pale: 0xffffff, dark: 0x4a4350, coat: 0x6a5b86, trim: 0xe2a53d },
  rabbit: { fur: 0xc99a6c, pale: 0xf6e3c4, dark: 0xa2764f, coat: 0x5f8a5a, trim: 0xe2a53d },
  frog: { fur: 0x84a656, pale: 0xd6dc9a, dark: 0x5f8045, coat: 0x4c7c8e, trim: 0xd84f3a },
};

/** Villagers share one simple body; their heads and coats tell them apart. About 80 units tall. */
export class VillagerView {
  readonly root = new Container();
  private g = new Graphics();
  private pen = new Pen(this.g);
  private species: Species;
  private look: Look;
  private angle = PI / 2;

  constructor(readonly id: Neighbour['id']) {
    this.species = villager(id).species;
    this.look = LOOKS[this.species];
    this.g.scale.set(0.64 / DETAIL);
    this.root.addChild(this.g);
  }

  /** Asleep on their feet, or not quite as they were. */
  private odd: 'entranced' | 'back' | null = null;
  update(dt: number, n: Neighbour, time: number, odd: 'entranced' | 'back' | null = null): void {
    this.odd = odd;
    this.root.visible = !n.home;
    if (n.home) return;
    this.root.position.set(n.x, n.y);
    this.g.rotation = n.down === 'lying' ? -PI / 2 : 0;
    this.g.position.set(n.down === 'lying' ? 16 : 0, n.down === 'lying' ? -8 : 0);
    if (n.down === 'buried') return this.grave();
    if (n.down) { dt = 0; time = 0; this.angle = PI / 2; }
    this.root.zIndex = n.y;
    const turn = Math.atan2(sin(n.heading - this.angle), cos(n.heading - this.angle));
    this.angle += turn * (1 - Math.exp(-dt * 8));
    const y0 = sin(this.angle);
    const ny = y0 + 0.55 * (1 - abs(y0));
    const len = Math.hypot(cos(this.angle), ny);
    const fx = cos(this.angle) / len;
    const fy = ny / len;
    const t = n.down ? 0 : time + n.id.length * 1.7;
    const c = n.walking ? n.travelled * 0.17 : 0;
    const talking = !n.down && n.talking > 0;
    const bob = n.walking ? abs(sin(c)) * 3 : sin(t * 2) * 0.6;

    const { pen: p, look: l } = this;
    this.g.clear();
    p.save().scale(DETAIL);
    p.oval(0, 1, 20, 7, INK, 0.2);
    const shape = (pts: P[], color: number) => p.outline(pts, 3, INK).poly(pts, color);
    for (const side of [-1, 1]) {
      const swing = n.walking ? sin(c + (side > 0 ? PI : 0)) : 0;
      shape(ovalPoints(fx * swing * 7 - fy * side * 7, -2 - max(0, cos(c + (side > 0 ? PI : 0))) * (n.walking ? 4 : 0) + fx * side * 2, 7, 4.4), l.dark);
    }
    if (this.species === 'hedgehog' && fy > 0) this.spines(p, bob, fx);
    shape(smooth([[-15, -6], [-17, -18], [-11, -36 - bob], [11, -36 - bob], [17, -18], [15, -6], [0, -3]], true), l.coat);
    if (fy > 0) {
      p.poly(smooth([[fx * 6 - 4, -35 - bob], [fx * 6 + 4, -35 - bob], [fx * 6 + 7, -7], [fx * 6 - 7, -7]], true), this.species === 'hedgehog' ? l.trim : l.pale, this.species === 'hedgehog' ? 1 : 0.85);
    }
    const talk = talking ? sin(t * 5) * 5 : 0;
    for (const side of [-1, 1]) {
      const x = -fy * side * 14 + fx * 3;
      const hand: P = [x + (talking ? fx * 5 : 0) - fy * side * 2, -17 - bob + fx * side * 3 - (side > 0 ? abs(talk) * 1.6 : 0)];
      p.line([[x * 0.86, -31 - bob], hand], 9, INK).line([[x * 0.86, -31 - bob], hand], 6, l.coat);
      shape(ovalPoints(hand[0], hand[1], 4, 3.8), l.fur);
    }
    shape(ovalPoints(0, -36 - bob, 12, 4.4), l.trim);
    p.save().move(fx * 2, -52 - bob).turn(talking ? sin(t * 2.4) * 0.08 : 0);
    this.head(p, fx, fy, t, talking);
    p.restore();
    if (this.species === 'hedgehog' && fy <= 0) this.spines(p, bob, 0);
    p.restore();
  }

  /** A little mound by the river, with a good stone and two flowers. */
  private grave(): void {
    const p = this.pen;
    this.g.clear();
    p.save().scale(DETAIL);
    p.oval(0, 0, 34, 12, INK, 0.2).oval(0, -4, 30, 11, 0x8a6244).oval(-4, -7, 20, 6, 0xa07a57);
    p.oval(-16, -18, 9, 12, INK).oval(-16, -18, 7, 10, 0xb9b4bd);
    for (const [x, c] of [[10, 0xe9a89a], [21, 0xf6e7c1]] as const) p.line([[x, -4], [x + 2, -15]], 2, 0x4f7a4a).oval(x + 2, -17, 5, 5, c).oval(x + 2, -17, 2, 2, 0xe2b765);
    p.restore();
  }

  private spines(p: Pen, bob: number, fx: number): void {
    const pts: P[] = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * PI * 2;
      const r = i % 2 ? 1 : 0.84;
      pts.push([cos(a) * 25 * r - fx * 7, -40 - bob + sin(a) * 30 * r]);
    }
    p.outline(pts, 3, INK).poly(pts, this.look.dark);
    for (let i = 0; i < 9; i++) p.line([[-16 + (i % 3) * 14 - fx * 7, -58 + Math.floor(i / 3) * 15 - bob], [-14 + (i % 3) * 14 - fx * 7, -52 + Math.floor(i / 3) * 15 - bob]], 2, 0xa8826b);
  }

  private head(p: Pen, fx: number, fy: number, t: number, talking: boolean): void {
    const { species: k, look: l } = this;
    const facing = fy > -0.1;
    const shape = (pts: P[], color: number) => p.outline(pts, 3, INK).poly(pts, color);
    if (k === 'rabbit') for (const s of [-1, 1]) {
      shape(ovalPoints(s * 7 - fx * 5, -29, 5.4, 16, s * 0.14 - fx * 0.2 + sin(t * 0.9 + s) * 0.04), l.fur);
      if (facing) p.oval(s * 7 - fx * 5, -28, 2.6, 11, 0xe9a89a, 1, s * 0.14 - fx * 0.2);
    }
    if (k === 'badger') for (const s of [-1, 1]) shape(ovalPoints(s * 14 - fx * 4, -13, 5.5, 5.5), l.dark);
    if (k === 'frog') for (const s of [-1, 1]) shape(ovalPoints(s * 10 + fx * 4, -15, 7.5, 7.5), l.fur);
    const wide = k === 'frog' ? 21 : k === 'hedgehog' ? 16 : 18.5;
    shape(ovalPoints(0, 0, wide, k === 'frog' ? 14.5 : 16.5), facing || k !== 'badger' ? l.fur : l.dark);
    if (!facing) return;
    const x = fx * 7;
    if (k === 'badger') for (const s of [-1, 1]) p.poly(smooth([[x + s * 4, -14], [x + s * 11 - fx * s * 2, -11], [x + s * 11, 3], [x + s * 6, 8], [x + s * 4, 0]], true).map(([a, b]): P => [max(-17, Math.min(17, a)), b]), l.dark);
    if (k !== 'frog') p.oval(fx * 12, 6.5, 8.5, 6, l.pale);
    else p.oval(fx * 4, 6, 14, 6.5, l.pale);
    const blink = t === 0 || this.odd === 'entranced' || (t % 4.7) < 0.14;
    for (const s of [-1, 1]) {
      const ex = k === 'frog' ? s * 10 + fx * 6 : x + s * 7.5 * (1 - abs(fx) * 0.25);
      const ey = k === 'frog' ? -16 : -1.5;
      if (abs(ex) > wide - 1.5 && k !== 'frog') continue;
      if (blink) p.line([[ex - 3, ey], [ex + 3, ey]], 1.8, k === 'badger' ? l.pale : INK);
      else {
        if (k === 'badger' || k === 'frog') p.oval(ex, ey, 4.4, 4.7, 0xffffff);
        p.oval(ex + fx, ey, 2.7, 3.3, this.odd === 'back' ? 0x4f9a94 : 0x2b2130).oval(ex + fx - 0.9, ey - 1.2, 1, 1, 0xffffff);
      }
    }
    if (k === 'frog') p.curve([[fx * 5 - 9, 4], [fx * 5, talking ? 7 + sin(t * 9) * 1.5 : 7], [fx * 5 + 9, 4]], 1.8, INK);
    else {
      p.oval(fx * 16, 3.2, 3.2, 2.4, INK);
      p.curve([[fx * 13 - 3.5, 8], [fx * 13, talking ? 10.5 + sin(t * 9) * 1.5 : 9.5], [fx * 13 + 3.5, 8]], 1.4, INK);
    }
    // One thing each that you can spot from across the plaza.
    if (k === 'hedgehog') shape(smooth([[-13, -12], [-15, -24], [-6, -29], [6, -29], [15, -24], [13, -12], [0, -9]], true), 0xffffff);
    if (k === 'badger') for (const s of [-1, 1]) if (abs(x + s * 7) < 16) p.outline(ovalPoints(x + s * 7.5 * (1 - abs(fx) * 0.25), -1.5, 6, 6), 1.5, l.trim);
    if (k === 'rabbit') { shape(ovalPoints(0, -13, 23, 5), 0xe2b765); shape(smooth([[-12, -14], [-9, -23], [9, -23], [12, -14]], true), 0xe2b765); p.line([[-11, -16], [11, -16]], 3, 0xd84f3a); }
    if (k === 'frog') { shape(smooth([[-13, -19], [-10, -27], [10, -27], [13, -19], [0, -17]], true), 0x3f5272); p.line([[-12, -19.5], [fx * 5, -17], [14 + fx * 5, -18]], 3.2, 0x2f3d58); }
  }
}
