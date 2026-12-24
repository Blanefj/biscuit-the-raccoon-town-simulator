import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { light } from '../sim/deep';
import { WELL } from '../sim/town';
import type { SimState } from '../sim/state';
import { C } from './palette';
import { Pen } from './pen';

const FLAT = 0.5;

/** What there is to see at the well. Nothing here is put on for show: every bit of it is read off the water below. */
export class BelowView {
  /** Damp on the ground, under everything that stands up. */
  readonly ground = new Graphics();
  private water = new Graphics();
  private lying = new Graphics();
  private glow: Sprite;
  private key = '';
  private bright = 0;
  constructor(objects: Container, lights: Container, texture: Texture) {
    this.ground.position.set(WELL.x, WELL.y);
    // The ring of stones hides the bottom of the light, so it sits just in front of the well's own drawing.
    this.water.position.set(WELL.x, WELL.y);
    this.water.zIndex = WELL.y + 0.1;
    this.water.ellipse(0, -24, 23, 6).fill(0xa8f0d0);
    this.lying.position.set(WELL.x + 30, WELL.y + 16);
    this.lying.zIndex = WELL.y + 16;
    objects.addChild(this.water, this.lying);
    this.glow = new Sprite(texture);
    this.glow.anchor.set(0.5);
    this.glow.position.set(WELL.x, WELL.y - 26);
    this.glow.scale.set(0.8, 0.6);
    this.glow.tint = 0xa8f0d0;
    this.glow.blendMode = 'add';
    lights.addChild(this.glow);
  }
  update(s: SimState): void {
    const b = s.below;
    const n = b?.deep ? light(b.deep) : 0;
    // It comes up and dies away slowly, as they gather and scatter.
    this.bright += ((n >= 4 ? Math.min(1, n / 14) : 0) - this.bright) * 0.03;
    this.water.alpha = this.bright * 0.75;
    this.glow.alpha = this.bright * 0.9;
    const wet = b?.damp ?? [];
    const up = (b?.risen ?? []).filter((r) => s.hours - r.hours < 48).slice(-3);
    const key = `${wet.map((d) => d.hours).join()}|${up.map((r) => r.hours).join()}`;
    if (key === this.key) return;
    this.key = key;
    this.ground.clear();
    const p = new Pen(this.ground);
    // Twenty-five squares of water, laid out on the stones in front of the well just as they were below.
    for (const d of wet) for (let i = 0; i < 25; i++) if (d.shape & (1 << i)) p.oval(((i % 5) - 2) * 19, 34 + Math.floor(i / 5) * 19 * FLAT, 6.5, 3.6, C.waterDeep, 0.5);
    this.lying.clear();
    const q = new Pen(this.lying);
    up.forEach((r, i) => {
      const x = i * 14;
      q.oval(x, 0, 11, 4, C.waterDeep, 0.35);
      if (r.what === 'coin') q.oval(x, -2, 4.5, 3, C.mustardDark).oval(x, -2.6, 3.6, 2.2, C.mustard);
      else if (r.what === 'feather') q.oval(x, -3, 9, 2.4, C.plum, 1, -0.3);
      else if (r.what === 'button') q.oval(x, -3, 5, 4, C.redDark).oval(x, -3.4, 4, 3, C.red);
      else if (r.what === 'note') q.poly([[x - 7, 0], [x + 6, -1], [x + 7, -8], [x - 6, -7]], C.cream);
      else q.oval(x, -4, 7, 4.6, r.what === 'acorn' ? C.timber : C.stone);
    });
  }
}
