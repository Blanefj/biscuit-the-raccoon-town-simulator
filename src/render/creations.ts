import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { sittable, type Colour, type Part, type Shape } from '../sim/crafts';
import type { Growth } from '../sim/growth';
import type { SimState } from '../sim/state';
import { C, mix } from './palette';
import { Pen, type P } from './pen';

const INK: Record<Colour, number> = { red: C.red, mustard: C.mustard, plum: C.plum, moss: C.moss, water: C.water, cream: C.cream, timber: C.timber, stone: C.stone, pink: C.pink, ink: C.ink };
/** Back to front. */
const ORDER: readonly Shape[] = ['post', 'rope', 'wheel', 'box', 'stone', 'bowl', 'board', 'leaf', 'cloth', 'jar', 'bell'];
const dark = (c: number): number => mix(c, C.ink, 0.28);
const pale = (c: number): number => mix(c, C.cream, 0.4);
/** The same small unevenness each time, so that nothing looks machine-made. */
const wob = (i: number, k: number): number => Math.sin(i * 12.9898 + k * 78.233) * 1.6;

/** One part, drawn around the middle of its underside. */
function paint(p: Pen, q: Part, i: number, wear: number, stock: number): void {
  const { w, h } = q;
  const c = mix(INK[q.colour], C.stoneDark, wear * 0.45);
  const l = -w / 2;
  if (q.shape === 'box') {
    p.poly([[l + wob(i, 1), 0], [l + wob(i, 2), -h], [-l + wob(i, 3), -h], [-l + wob(i, 4), 0]], c).rect(l + 1, -h, w - 2, Math.min(4, h / 3), pale(c));
    for (let y = -h + 9; y < -4; y += 9) p.line([[l + 3, y], [-l - 3, y + wob(i, y) * 0.5]], 1.4, dark(c), 0.7);
  } else if (q.shape === 'board') {
    if (h > 11 && w >= 54) {
      // Deep enough to be a roof: slope it and lay it in rows.
      p.poly([[l - 3, 0], [l + 9, -h], [-l - 9, -h], [-l + 3, 0]], c);
      for (let y = -h + 8; y < -3; y += 8) p.line([[l + 4, y], [-l - 4, y]], 1.6, dark(c), 0.7);
      p.line([[l - 3, 0], [-l + 3, 0]], 3, dark(c));
    } else p.soft(l, -h, w, h, Math.min(3, h / 2), c).line([[l + 3, -h + 1.5], [-l - 3, -h + 1.5]], 1.6, pale(c)).oval(l + 6, -h / 2, 1.2, 1.2, dark(c)).oval(-l - 6, -h / 2, 1.2, 1.2, dark(c));
  } else if (q.shape === 'post') {
    p.poly([[l, 1], [l + wob(i, 1) * 0.6, -h], [-l + wob(i, 1) * 0.6, -h], [-l, 1]], c).line([[-l - 1, -1], [-l - 1 + wob(i, 1) * 0.6, -h + 2]], 1.5, dark(c), 0.6);
  } else if (q.shape === 'stone') {
    p.blob([[l, -h * 0.35], [l * 0.7, -h * 0.95], [0, -h], [-l * 0.75, -h * 0.9], [-l, -h * 0.3], [-l * 0.7, 1], [l * 0.7, 1]], c).blob([[l * 0.6, -h * 0.6], [l * 0.3, -h * 0.88], [-l * 0.2, -h * 0.85], [0, -h * 0.65]], pale(c), 0.7);
  } else if (q.shape === 'bowl') {
    p.blob([[l, -h], [l * 0.75, -h * 0.25], [l * 0.35, 0], [-l * 0.35, 0], [-l * 0.75, -h * 0.25], [-l, -h]], c).oval(0, -h, w / 2, Math.max(2.5, h * 0.22), dark(c)).oval(0, -h + 0.6, w / 2 - 3, Math.max(1.8, h * 0.15), C.water);
  } else if (q.shape === 'jar') {
    p.soft(l, -h, w, h, Math.min(w, h) * 0.3, mix(C.waterLight, C.window, 0.5)).oval(0, -h * 0.4, w * 0.2, h * 0.22, C.window).soft(l * 0.75, -h - 2, w * 0.75, 4, 1.5, c);
  } else if (q.shape === 'cloth') {
    const n = Math.max(3, Math.round(w / 13));
    const hem: P[] = Array.from({ length: n * 2 + 1 }, (_, k): P => [-l - (k / (n * 2)) * w, k % 2 ? 2 : -3]);
    p.poly([[l + 4, -h], [-l - 4, -h], ...hem], c);
    for (let k = 1; k < n; k += 2) p.poly([[l + 4 + ((w - 8) * k) / n, -h], [l + 4 + ((w - 8) * (k + 1)) / n, -h], [l + (w * (k + 1)) / n, -3], [l + (w * k) / n, -3]], pale(c), 0.85);
  } else if (q.shape === 'rope') {
    p.line([[0, 0], [0, -h]], Math.min(3.4, w), c).line([[0.8, 0], [0.8, -h]], 0.9, dark(c), 0.6);
  } else if (q.shape === 'leaf') {
    p.curve([[0, 0], [wob(i, 1), -h * 0.5], [0, -h * 0.85]], 2.4, C.leafDark);
    for (const [k, s] of [[0.35, -1], [0.55, 1], [0.8, -1], [0.95, 1]] as const) p.oval(s * w * 0.24, -h * k, w * 0.3, Math.min(6, h * 0.16), s > 0 ? C.leafLight : C.leaf, 1, s * -0.5);
    if (stock >= 1) for (let k = 0; k < Math.min(4, stock); k++) p.oval((k % 2 ? 1 : -1) * w * 0.26, -h * (0.4 + k * 0.15), 2.8, 2.8, C.red);
  } else if (q.shape === 'wheel') {
    const r = Math.min(w, h) / 2;
    for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; p.oval(Math.cos(a) * r * 0.55, -h / 2 + Math.sin(a) * r * 0.55, r * 0.46, r * 0.2, k % 2 ? c : pale(c), 1, a + 0.35); }
    p.oval(0, -h / 2, r * 0.18, r * 0.18, dark(c));
  } else {
    p.line([[0, -h - 5], [0, -h]], 1.4, C.ink).blob([[l * 0.45, -h], [l * 0.6, -h * 0.4], [l, 0], [-l, 0], [-l * 0.6, -h * 0.4], [-l * 0.45, -h]], c).oval(0, 1, 2, 2, dark(c));
  }
}

interface Shown { key: string; nodes: Container[]; moving: { node: Container; part: Part; phase: number }[]; glows: { node: Sprite; power: number }[]; id: number }

/** Draws whatever he has built, and whatever he is in the middle of building. */
export class Creations {
  private shown = new Map<string, Shown>();
  constructor(private objects: Container, private lights: Container, private soft: Texture) {}

  update(s: SimState, dt: number, time: number, lamps: number): void {
    const g: Growth = s.growth;
    const live = new Set<string>();
    for (const c of g.creations) {
      const id = `c${c.id}`;
      live.add(id);
      const key = `${Math.floor(c.wear * 4)}/${Math.floor(c.stock)}/${c.design.name}`;
      if (this.shown.get(id)?.key !== key) this.build(id, key, c, c.design.parts, c.design.parts.length, c.wear, c.quality, c.stock);
      const shown = this.shown.get(id)!;
      const used = (s.doing?.id === 'use' && s.doing.thing === c.id && s.doing.stage === 'perform') || s.neighbours.some((n) => n.visit?.thing === c.id && !n.walking);
      this.move(shown, dt, time, s.weather.kind === 'sun' ? 0.7 : s.weather.kind === 'fog' ? 0.2 : 1.6, used);
      for (const l of shown.glows) l.node.alpha = lamps * l.power * (1 - c.wear * 0.5) * (1 + Math.sin(time * 3 + c.id) * 0.03);
    }
    const p = g.project;
    if (p) {
      live.add('project');
      const left = Object.values(p.needs).reduce((a, b) => a + b, 0);
      const done = Math.floor((1 - left / Math.max(1, p.total)) * p.design.parts.length);
      const key = `${p.design.name}/${p.x}/${done}`;
      if (this.shown.get('project')?.key !== key) this.build('project', key, p, p.design.parts, done, 0, 0.6, 0);
    }
    for (const [id, v] of this.shown) if (!live.has(id)) this.drop(id, v);
  }

  private build(id: string, key: string, at: { x: number; y: number }, all: readonly Part[], done: number, wear: number, quality: number, stock: number): void {
    const old = this.shown.get(id);
    if (old) this.drop(id, old);
    const back = new Container();
    const front = new Container();
    // A roof passes in front of whoever is under it.
    back.zIndex = at.y;
    front.zIndex = at.y + 9;
    const lean = (0.6 - quality) * 0.09 * (Math.round(at.x) % 2 ? 1 : -1) + wear * 0.05;
    for (const n of [back, front]) { n.position.set(at.x, at.y); n.rotation = lean; }
    const shown: Shown = { key, nodes: [back, front], moving: [], glows: [], id: at.x };
    const ground = new Graphics();
    const half = Math.max(...all.map((q) => Math.abs(q.x) + q.w / 2));
    const pen = new Pen(ground);
    pen.oval(3, 1, half + 5, 9, C.ink, 0.15);
    if (done < all.length) {
      // Pegs, a pile of bits, and his plan on a stick.
      for (const x of [-half, half]) pen.line([[x, 2], [x, -11]], 3, C.timber);
      pen.line([[-half, -7], [half, -7]], 1.3, C.cream).line([[half + 13, 2], [half + 13, -24]], 3, C.timberDark).soft(half + 2, -38, 23, 17, 2, C.cream).line([[half + 6, -32], [half + 20, -32]], 1.2, C.waterDeep).line([[half + 6, -27], [half + 15, -27]], 1.2, C.waterDeep);
      pen.save().move(-half - 14, 0).turn(0.2).soft(-11, -6, 24, 6, 2, C.timber).restore().soft(-half - 24, -9, 21, 5, 2, C.timberDark);
    }
    back.addChild(ground);
    // Built from the ground up.
    const inPlace = new Set([...all].sort((a, b) => a.y - b.y).slice(0, done));
    [...all].filter((q) => inPlace.has(q)).sort((a, b) => ORDER.indexOf(a.shape) - ORDER.indexOf(b.shape)).forEach((q, i) => {
      const node = new Graphics();
      const over = (q.shape === 'board' || q.shape === 'cloth') && q.w >= 54 && q.y >= 48;
      const hangs = q.shape === 'cloth' || q.shape === 'bell' || q.shape === 'board' ? q.h : q.shape === 'wheel' ? q.h / 2 : 0;
      node.position.set(q.x, -q.y - hangs);
      node.pivot.set(0, -hangs);
      paint(new Pen(node), q, i + at.x, wear, stock);
      (over ? front : back).addChild(node);
      if (q.moves || q.shape === 'leaf') shown.moving.push({ node, part: q, phase: i * 1.3 + at.x });
      if (q.shape === 'jar') {
        const light = new Sprite(this.soft);
        light.anchor.set(0.5);
        light.position.set(at.x + q.x, at.y - q.y - q.h / 2);
        light.scale.set(1.25);
        light.tint = 0xffc478;
        light.blendMode = 'add';
        light.alpha = 0;
        this.lights.addChild(light);
        shown.glows.push({ node: light, power: 0.85 });
      }
    });
    this.objects.addChild(back, front);
    this.shown.set(id, shown);
  }
  private drop(id: string, v: Shown): void {
    for (const n of v.nodes) n.destroy({ children: true });
    for (const l of v.glows) l.node.destroy();
    this.shown.delete(id);
  }
  private move(v: Shown, dt: number, time: number, wind: number, used: boolean): void {
    for (const { node, part, phase } of v.moving) {
      if (part.shape === 'wheel') node.rotation += dt * wind * 1.6;
      else if (part.shape === 'cloth') node.skew.x = Math.sin(time * (1 + wind) + phase) * 0.07 * wind;
      else if (part.shape === 'bell') node.rotation = Math.sin(time * 3.2 + phase) * (used ? 0.35 : 0.08 * wind);
      else if (part.shape === 'leaf') node.skew.x = Math.sin(time * 1.4 + phase) * 0.05;
      else node.position.x = part.x + (used ? Math.sin(time * 2.4) * 7 : Math.sin(time * 0.9 + phase) * 0.8);
    }
  }
}
/** How far up something lifts whoever is sitting on it. */
export function perch(parts: readonly Part[]): number {
  const seat = sittable(parts);
  return seat ? (seat.y + seat.h) * 0.6 : 0;
}
