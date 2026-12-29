import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Pt } from '../sim/town';
import type { Season } from '../sim/calendar';
import type { WeatherKind } from '../sim/weather';
import { POND, WORLD } from '../sim/town';
import { mix } from './palette';
import { Pen } from './pen';

const { sin, cos, PI } = Math;
const TINT: Record<WeatherKind, number> = { sun: 0xffffff, cloud: 0xdfe0ea, rain: 0xaab2cc, fog: 0xd3d8de, snow: 0xd6dcea };

/** Weather, the butterfly and fireflies: everything that moves through the air. */
export class Air {
  readonly root = new Container();
  private rain = new Graphics();
  private mist = new Container();
  private bugs = new Graphics();
  private wet = 0;
  private white = 0;
  private fog = 0;
  private grey = 0xffffff;
  private wing = { x: 0, y: 0, shown: 0 };

  constructor(soft: Texture) {
    for (let i = 0; i < 26; i++) {
      const s = new Sprite(soft);
      s.anchor.set(0.5);
      s.tint = 0xe9edf0;
      s.scale.set(3.4 + (i % 4) * 0.7, 1.5 + (i % 3) * 0.3);
      this.mist.addChild(s);
    }
    this.root.addChild(this.mist, this.bugs, this.rain);
  }

  /** What the weather does to daylight. */
  get tint(): number { return this.grey; }

  update(dt: number, time: number, weather: WeatherKind, hour: number, view: { x: number; y: number; w: number; h: number }, butterfly: Pt | null, near: Pt, season: Season | null = null): void {
    const ease = 1 - Math.exp(-dt * 0.9);
    this.wet += ((weather === 'rain' ? 1 : 0) - this.wet) * ease;
    this.white += ((weather === 'snow' ? 1 : 0) - this.white) * ease * 0.5;
    this.fog += ((weather === 'fog' ? 1 : 0) - this.fog) * ease * 0.6;
    this.grey = mix(this.grey, TINT[weather], Math.min(1, ease * 1.5));

    this.mist.visible = this.fog > 0.01;
    this.mist.children.forEach((s, i) => {
      s.x = ((i * 397 + time * (9 + (i % 5) * 3)) % (WORLD.w + 900)) - 450;
      s.y = ((i * 251) % WORLD.h) + sin(time * 0.2 + i) * 24;
      s.alpha = this.fog * 0.62;
    });

    const r = new Pen(this.rain.clear());
    if (this.wet > 0.02) {
      const n = Math.min(260, Math.round((view.w * view.h) / 5200));
      for (let i = 0; i < n; i++) {
        const depth = 0.75 + (i % 5) * 0.1;
        const fall = (time * 620 * depth + i * 173.3) % (view.h + 60);
        const x = view.x + ((i * 97.7 - fall * 0.16 + view.w * 3) % view.w);
        const y = view.y + fall - 30;
        r.line([[x, y], [x - 2.6, y + 16 * depth]], 1.5, 0xe4f0f4, 0.5 * this.wet);
        if (i % 3 === 0) {
          // Splashes stay put on the ground for their short life.
          const life = (time * 2.2 + i * 0.37) % 1;
          const seed = Math.floor(time * 2.2 + i * 0.37) * 71 + i * 131;
          r.outline(ring(view.x + ((seed * 13) % view.w), view.y + ((seed * 29) % view.h), 2 + life * 6), 1.2, 0xe4f0f4, (1 - life) * 0.6 * this.wet);
        }
      }
    }

    if (this.white > 0.02) {
      const n = Math.min(300, Math.round((view.w * view.h) / 4600));
      for (let i = 0; i < n; i++) {
        const depth = 0.6 + (i % 5) * 0.13;
        const y = view.y + ((time * 58 * depth + i * 173.3) % (view.h + 40)) - 20;
        const x = view.x + ((i * 97.7 + sin(time * 0.7 + i) * 18 + time * 9 * depth) % view.w + view.w) % view.w;
        r.oval(x, y, 2.6 * depth, 2.6 * depth, 0xffffff, 0.85 * this.white);
      }
    } else if ((season === 'autumn' || season === 'spring') && this.wet < 0.5) {
      // A few leaves coming down, or a few petals.
      for (let i = 0; i < 14; i++) {
        const y = view.y + ((time * (season === 'autumn' ? 34 : 24) + i * 211.7) % (view.h + 40)) - 20;
        const x = view.x + (((i * 197.3 + sin(time * 0.9 + i * 2) * 34 + time * 14) % view.w) + view.w) % view.w;
        r.oval(x, y, 4 * Math.abs(cos(time * 1.7 + i)) + 1, 2.4, season === 'autumn' ? [0xd9893a, 0xc8553a, 0xe0ad45][i % 3]! : 0xf7ccd2, 0.9, sin(time + i));
      }
    }

    const b = new Pen(this.bugs.clear());
    const target = butterfly ?? near;
    this.wing.shown += ((butterfly ? 1 : 0) - this.wing.shown) * (1 - Math.exp(-dt * 3));
    if (this.wing.shown > 0.03) {
      this.wing.x += (target.x + sin(time * 2.3) * 24 - this.wing.x) * (1 - Math.exp(-dt * 2.6));
      this.wing.y += (target.y - 66 + sin(time * 3.7) * 16 - this.wing.y) * (1 - Math.exp(-dt * 2.6));
      const flap = 0.25 + Math.abs(sin(time * 13)) * 0.75;
      b.save().move(this.wing.x, this.wing.y).turn(sin(time * 2) * 0.3);
      for (const s of [-1, 1]) b.oval(s * 5.5 * flap, -3, 6 * flap, 6.5, 0xe2793d, this.wing.shown, s * 0.5).oval(s * 4 * flap, 4, 4 * flap, 4.4, 0xf3b63f, this.wing.shown, -s * 0.4);
      b.line([[0, -6], [0, 6]], 2, 0x352b3d, this.wing.shown).restore();
    } else { this.wing.x = near.x + 160; this.wing.y = near.y - 150; }

    const lit = ((season ?? 'summer') === 'summer' && hour > 20 && hour < 23.8 ? 1 : 0) * (1 - this.wet);
    if (lit > 0.05) for (let i = 0; i < 22; i++) {
      const x = POND.x + cos(i * 2.4) * (130 + (i % 5) * 38) + sin(time * 0.5 + i) * 22;
      const y = POND.y + sin(i * 2.4) * (70 + (i % 4) * 28) - 26 + cos(time * 0.7 + i * 2) * 15;
      const on = Math.max(0, sin(time * 1.3 + i * 1.9)) * lit;
      b.oval(x, y, 7, 7, 0xffe98a, on * 0.22).oval(x, y, 2.3, 2.3, 0xfff3b0, on);
    }
  }
}
const ring = (x: number, y: number, r: number) => Array.from({ length: 12 }, (_, i) => [x + cos((i / 6) * PI) * r, y + sin((i / 6) * PI) * r * 0.45] as const);
