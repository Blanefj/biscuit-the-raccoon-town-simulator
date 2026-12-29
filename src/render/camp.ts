import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { BOAT, FIRE, TENT } from '../sim/newcomer';
import type { SimState } from '../sim/state';
import { C } from './palette';
import { Pen } from './pen';

/** Tam's tent and fire, and later the boat with a chimney. */
export class CampView {
  private tent = new Graphics();
  private boat = new Graphics();
  private fire = new Graphics();
  private light = new Sprite();
  private pane = new Sprite();
  constructor(objects: Container, lights: Container, glow: Texture) {
    for (const [g, at] of [[this.tent, TENT], [this.boat, BOAT], [this.fire, FIRE]] as const) { g.position.set(at.x, at.y); g.zIndex = at.y; g.visible = false; objects.addChild(g); }
    tent(new Pen(this.tent));
    boat(new Pen(this.boat));
    for (const [l, x, y, w] of [[this.light, FIRE.x, FIRE.y - 8, 0.8], [this.pane, BOAT.x + 4, BOAT.y - 28, 0.5]] as const) {
      l.texture = glow; l.anchor.set(0.5); l.position.set(x, y); l.scale.set(w, w * 0.8); l.tint = 0xffb46a; l.blendMode = 'add'; l.alpha = 0; lights.addChild(l);
    }
  }
  update(s: SimState, time: number, lamps: number): void {
    const stage = s.camp?.stage;
    const here = stage === 'tent' || stage === 'home';
    this.tent.visible = stage === 'tent';
    this.boat.visible = stage === 'home';
    this.boat.y = BOAT.y + Math.sin(time * 0.9) * 1.4;
    this.boat.rotation = Math.sin(time * 0.7) * 0.012;
    const hour = s.hours % 24;
    const lit = here && s.weather.kind !== 'rain' && (hour > 16.5 || hour < 0.5 || (hour > 7 && hour < 9.5));
    this.fire.visible = here;
    const p = new Pen(this.fire.clear());
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; p.oval(Math.cos(a) * 15, Math.sin(a) * 6, 4.4, 3.2, i % 2 ? C.stone : C.stoneDark); }
    p.line([[-10, 1], [9, -4]], 4, C.timberDark).line([[10, 1], [-8, -4]], 4, C.timber);
    const f = Math.sin(time * 9) * 1.6 + Math.sin(time * 14.3) * 1.2;
    if (lit) {
      p.poly([[-8, -2], [-5, -13 - f * 0.5], [0, -25 - f], [5, -14 + f * 0.6], [8, -2]], 0xe8803a).poly([[-4.6, -2], [-2, -10 + f * 0.4], [1, -16 - f * 0.7], [4.6, -2]], 0xffd27a);
      for (let i = 0; i < 4; i++) { const k = (time * 0.28 + i / 4) % 1; p.oval(Math.sin(time + i * 2) * 5 + k * 9, -26 - k * 50, 3 + k * 7, 2.6 + k * 6, 0xffffff, 0.26 * (1 - k)); }
    }
    this.light.alpha = lit ? lamps * (0.62 - 0.36 * Math.min(1, s.snow ?? 0)) * (1 + f * 0.03) : 0;
    this.pane.alpha = stage === 'home' && hour > 16 ? lamps * 0.6 : 0;
  }
}
function tent(p: Pen): void {
  p.oval(2, 3, 50, 12, C.ink, 0.2);
  p.poly([[-44, 0], [-8, -56], [30, -52], [46, -3]], 0xd9a441).poly([[-44, 0], [-8, -56], [14, 3]], 0xefc36a).poly([[-22, 1], [-8, -40], [2, 2]], 0x6b4a34);
  p.poly([[-22, 1], [-8, -40], [-14, 1.6]], 0xf6e7c1).line([[-8, -56], [-8, -63]], 2.4, C.timberDark).poly([[-8, -63], [4, -60], [-8, -56]], C.red);
  p.line([[-44, 0], [-54, 5]], 1.4, C.timberDark).line([[46, -3], [56, 3]], 1.4, C.timberDark).line([[14, 3], [18, -54]], 1.2, 0xb98a3a, 0.7);
  p.soft(24, -9, 15, 10, 2, 0x5b8291).line([[24, -5], [39, -5]], 1.2, C.ink, 0.5);
}
function boat(p: Pen): void {
  p.oval(0, 6, 62, 12, 0x3f6f7c, 0.35);
  p.poly([[-58, -16], [60, -16], [48, 7], [-46, 7]], 0x9a5a3c).poly([[-58, -16], [60, -16], [58, -11], [-56, -11]], 0xf6e7c1).line([[-52, -3], [54, -3]], 1.6, 0x6b3d28, 0.6);
  p.soft(-32, -44, 58, 28, 3, 0x5b8291).poly([[-38, -43], [-32, -53], [27, -53], [33, -43]], 0xd84f3a);
  p.soft(-22, -38, 14, 13, 6, C.window).line([[-15, -38], [-15, -25]], 1.6, C.timberDark).soft(4, -40, 14, 24, 5, 0xe2b765).oval(15, -28, 1.4, 1.4, C.ink);
  p.soft(16, -68, 8, 17, 1.5, C.ink).soft(14, -70, 12, 4, 1.5, C.ink).line([[-46, -16], [-46, -48]], 2.6, C.timberDark).poly([[-46, -48], [-30, -43], [-46, -38]], C.mustard);
  p.curve([[-56, -12], [-70, -4], [-82, 8]], 1.8, C.timberDark);
}
