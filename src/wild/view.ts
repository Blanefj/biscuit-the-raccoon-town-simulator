import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { crown, trunk } from '../render/buildings';
import { drawFind } from '../render/finds';
import { C, mix } from '../render/palette';
import { ovalPoints, Pen, smooth, type P } from '../render/pen';
import { Rng } from '../sim/rng';
import type { Pt } from '../sim/town';
import type { Beast, Game, HeroKind } from './game';
import { BERRIES, BOARD, BRAZIERS, CHEST, FIRE, GATE, HIVE, HUM_STONE, LAND, MOSS, PAGES, POOL, ROADS, RUIN, TREES, WALLS, WORD_STONE } from './land';

const { sin, cos, abs, PI, max } = Math;
const INK = 0x352b3d;
interface Look { fur: number; pale: number; dark: number; coat: number }
const LOOKS: Record<HeroKind, Look> = {
  fox: { fur: 0xd97b42, pale: 0xfbecd2, dark: 0x5b3a3a, coat: 0x4c7c8e }, otter: { fur: 0x9a6b4c, pale: 0xe8cfae, dark: 0x6b4838, coat: 0xd0533f },
  mole: { fur: 0x6b6474, pale: 0xe9a89a, dark: 0x4a4350, coat: 0xe2a53d }, crow: { fur: 0x453f58, pale: 0x6a628a, dark: 0x2e2940, coat: 0x6f8c55 },
};

/** The hero: a small animal in a cloak, with a wooden spoon. About as tall as the neighbours. */
export class HeroView {
  readonly root = new Container();
  private g = new Graphics();
  private pen = new Pen(this.g);
  private angle = PI / 2;
  constructor() { this.g.scale.set(0.64 / 3); this.root.addChild(this.g); }
  update(dt: number, kind: HeroKind, h: Pick<Game, 'heading' | 'travelled' | 'walking' | 'sneaking' | 'swing' | 'ouch'>, t: number): void {
    const turn = Math.atan2(sin(h.heading - this.angle), cos(h.heading - this.angle));
    this.angle += turn * (1 - Math.exp(-dt * 12));
    const ny = sin(this.angle) + 0.55 * (1 - abs(sin(this.angle)));
    const len = Math.hypot(cos(this.angle), ny);
    const [fx, fy] = [cos(this.angle) / len, ny / len];
    const l = LOOKS[kind];
    const p = this.pen;
    const c = h.walking ? h.travelled * 0.17 : 0;
    const bob = h.walking ? abs(sin(c)) * 3 : sin(t * 2) * 0.6;
    const low = h.sneaking ? 9 : 0;
    this.g.clear();
    this.g.alpha = h.ouch > 0 && sin(t * 40) > 0 ? 0.45 : 1;
    p.save().scale(3);
    p.oval(0, 1, 20, 7, INK, 0.2);
    const shape = (pts: P[], color: number) => p.outline(pts, 3, INK).poly(pts, color);
    for (const s of [-1, 1]) shape(ovalPoints(fx * (h.walking ? sin(c + (s > 0 ? PI : 0)) : 0) * 7 - fy * s * 7, -2 - max(0, cos(c + (s > 0 ? PI : 0))) * (h.walking ? 4 : 0) + fx * s * 2, 7, 4.4), l.dark);
    const tail = (): void => {
      if (kind === 'fox') { shape(smooth([[-fx * 12, -12], [-fx * 26 + 7, -26], [-fx * 32 + fy * 3, -38 + sin(t * 2.4) * 3], [-fx * 34 - 9, -24], [-fx * 20 - 4, -7]], true), l.fur); p.oval(-fx * 32 - 1, -34 + sin(t * 2.4) * 3, 5, 6, l.pale); }
      else if (kind === 'otter') p.curve([[-fx * 10, -10], [-fx * 24, -6], [-fx * 34, -11 + sin(t * 2) * 2]], 10, INK).curve([[-fx * 10, -10], [-fx * 24, -6], [-fx * 34, -11 + sin(t * 2) * 2]], 6.5, l.fur);
      else if (kind === 'crow') shape(smooth([[-fx * 10 - 7, -14], [-fx * 28 - 7, -7], [-fx * 28 + 7, -5], [-fx * 10 + 7, -14]], true), l.dark);
    };
    if (fy > -0.1) tail();
    const top = -36 - bob + low;
    // A cloak, with a hood down the back.
    shape(smooth([[-17, -5], [-19, -18], [-12, top], [12, top], [19, -18], [17, -5], [0, -2]], true), l.coat);
    if (fy > 0) p.line([[fx * 6, top + 6], [fx * 6, -6]], 2, mix(l.coat, INK, 0.45));
    // One good arm, for the spoon.
    const k = h.swing > 0 ? sin((1 - h.swing / 0.42) * PI) : 0;
    const a = this.angle + 0.9 - k * 2.2;
    const hand: P = [cos(a) * (13 + k * 9), -20 - bob + low * 0.5 + sin(a) * 6 - k * 4];
    const tip: P = [hand[0] + cos(a) * (8 + k * 18), hand[1] - 15 + k * 14 + sin(a) * k * 8];
    p.line([hand, tip], 5, INK).line([hand, tip], 2.8, C.timber).oval(tip[0], tip[1], 6.4, 7.4, INK).oval(tip[0], tip[1], 4.6, 5.6, C.wallShade);
    shape(ovalPoints(hand[0], hand[1], 4, 3.8), l.fur);
    shape(ovalPoints(0, top, 12.5, 4.6), mix(l.coat, 0xffffff, 0.25));
    p.save().move(fx * 2, -52 - bob + low);
    this.head(p, kind, l, fx, fy, t, shape);
    p.restore();
    if (fy <= -0.1) tail();
    p.restore();
  }
  private head(p: Pen, k: HeroKind, l: Look, fx: number, fy: number, t: number, shape: (pts: P[], color: number) => void): void {
    const front = fy > -0.1;
    if (k === 'fox') for (const s of [-1, 1]) { shape([[s * 5 - fx * 3, -11], [s * 14 - fx * 4, -27], [s * 17 - fx * 3, -5]], l.fur); if (front) p.poly([[s * 8 - fx * 3, -11], [s * 13 - fx * 4, -22], [s * 14 - fx * 3, -8]], l.dark); }
    if (k === 'otter') for (const s of [-1, 1]) shape(ovalPoints(s * 14 - fx * 4, -10, 4.4, 4.2), l.fur);
    if (k === 'crow') shape([[-4 - fx * 6, -14], [-1 - fx * 12, -24], [4 - fx * 6, -14]], l.fur);
    shape(ovalPoints(0, 0, k === 'mole' ? 16 : 17.5, 16), l.fur);
    if (!front) return;
    const x = fx * 7;
    if (k === 'fox') p.poly(smooth([[x - 13, 3], [x - 3, 1], [x, 7], [x + 3, 1], [x + 13, 3], [x + 6, 12], [x - 6, 12]], true).map(([a, b]): P => [max(-16, Math.min(16, a)), b]), l.pale);
    if (k === 'otter') p.oval(fx * 10, 6.5, 10, 6.5, l.pale);
    if (k === 'crow') { const b = fx * 15; p.outline([[b - 5, 1], [b + 5, 1], [b + fx * 13, 9]], 3, INK).poly([[b - 5, 1], [b + 5, 1], [b + fx * 13, 9]], C.mustard); }
    if (k === 'mole') shape(ovalPoints(fx * 17, 4, 6, 4.6), l.pale);
    for (const s of [-1, 1]) {
      const ex = x + s * 7.5 * (1 - abs(fx) * 0.25);
      if (abs(ex) > 15) continue;
      if (t % 4.3 < 0.14) { p.line([[ex - 3, -2], [ex + 3, -2]], 1.8, k === 'crow' ? 0xffffff : INK); continue; }
      if (k === 'crow') p.oval(ex, -2, 4.4, 4.7, 0xffffff);
      if (k === 'mole') p.outline(ovalPoints(ex, -2, 5.4, 5.4), 1.8, C.mustard).oval(ex, -2, 4.4, 4.4, 0xffffff);
      p.oval(ex + fx, -2, 2.6, 3.2, 0x2b2130).oval(ex + fx - 0.9, -3.2, 1, 1, 0xffffff);
    }
    if (k === 'fox' || k === 'otter') { p.oval(fx * 14, 3, 3.4, 2.5, INK); p.curve([[fx * 12 - 3.5, 8], [fx * 12, 9.6], [fx * 12 + 3.5, 8]], 1.4, INK); }
  }
}

/** Mirelings are pond water that has got up and walked. The warden is stones that have. */
function beast(p: Pen, b: Beast, t: number): void {
  const [fx, fy] = [cos(b.heading), sin(b.heading)];
  const asleep = b.asleep > 0;
  if (b.warden) {
    const y = asleep ? 6 : sin(t * 2) * 2;
    const body = b.hurt > 0.3 ? C.cream : C.stone;
    p.oval(0, 2, 34, 11, INK, 0.22);
    for (const s of [-1, 1]) p.oval(s * 14, -6, 11, 9, C.stoneDark);
    p.poly(smooth([[-30, -12 + y], [-27, -50 + y], [0, -58 + y], [27, -50 + y], [30, -12 + y], [0, -4]], true), C.stoneDark).poly(smooth([[-26, -16 + y], [-23, -47 + y], [-3, -54 + y], [18, -46 + y], [20, -16 + y]], true), body);
    for (const s of [-1, 1]) p.oval(s * 34, -26 + y - (b.wait > 1 ? 12 : 0), 11, 14, C.stoneDark).oval(s * 33, -28 + y - (b.wait > 1 ? 12 : 0), 8, 10, body);
    p.oval(fx * 5, -68 + y, 19, 16, C.stoneDark).oval(fx * 5 - 2, -70 + y, 16, 13, body).oval(-10, -44 + y, 9, 4, C.moss).oval(fx * 5 - 6, -81 + y, 10, 4, C.moss);
    for (const s of [-1, 1]) if (asleep) p.line([[fx * 9 + s * 7 - 3, -68 + y], [fx * 9 + s * 7 + 3, -68 + y]], 2, INK); else p.oval(fx * 9 + s * 7, -68 + y, 3.4, 3.8, 0xffd98a);
  } else {
    const hop = asleep ? 0 : abs(sin(t * (b.sees > 0 ? 9 : 4) + b.id)) * (b.sees > 0 ? 7 : 3);
    const w = asleep ? 20 : 15 + hop * -0.3;
    const h = asleep ? 13 : 24 + hop * 0.5;
    const body = b.hurt > 0.3 ? C.waterLight : 0x3f7f83;
    p.oval(0, 1, 17, 6, INK, 0.2).save().move(0, -hop);
    p.poly(smooth([[-w, 0], [-w * 0.9, -h * 0.6], [0, -h * 1.35], [w * 0.9, -h * 0.6], [w, 0], [0, 3]], true), INK).poly(smooth([[-w + 2, -1], [-w * 0.9 + 2, -h * 0.6], [0, -h * 1.35 + 3], [w * 0.9 - 2, -h * 0.6], [w - 2, -1], [0, 1]], true), body, 0.95);
    p.oval(-w * 0.35, -h * 0.8, 3, 5, C.waterLight, 0.6, 0.4);
    for (const s of [-1, 1]) {
      const ex = fx * 5 + s * 5.5;
      if (asleep) p.line([[ex - 3, -h * 0.5], [ex + 3, -h * 0.5]], 1.8, INK);
      else if (fy > -0.6) p.oval(ex, -h * 0.55, 4, 4.5, 0xd9ffe6).oval(ex + fx, -h * 0.55, 1.8, 2.4, INK);
    }
    p.restore();
  }
  const top = b.warden ? -98 : -48;
  if (asleep) p.line([[8, top + 6], [15, top + 6], [8, top + 14], [15, top + 14]], 2.4, C.cream);
  else if (b.sees > 0) p.line([[0, top], [0, top + 9]], 4, C.red).oval(0, top + 14, 2.4, 2.4, C.red);
  if (b.hp < b.most) for (let i = 0; i < b.most; i++) p.oval((i - (b.most - 1) / 2) * 8, top - 8, 3.2, 3.2, INK).oval((i - (b.most - 1) / 2) * 8, top - 8, 2.2, 2.2, i < b.hp ? C.red : C.stoneDark);
}

/** The woods. Its ground goes under the town's shade, and everything that stands up is sorted in with the town. */
export class WildView {
  readonly ground = new Graphics();
  /** Light of its own, laid over the dark. */
  readonly glows = new Container();
  private pool = new Graphics();
  private things = new Map<string, { node: Graphics; key: string }>();
  private beasts = new Map<number, Graphics>();
  private flames: { at: Pt; node: Graphics; glow: Sprite }[] = [];
  private lamp: Sprite;
  private trees: { node: Container; at: Pt; tall: number }[] = [];
  private ring = new Graphics();
  constructor(private objects: Container, private soft: Texture) {
    this.paint(new Pen(this.ground));
    this.ground.addChild(this.pool);
    for (const t of TREES) {
      const node = new Container();
      node.position.set(t.x, t.y); node.scale.set(t.size); node.zIndex = t.y;
      if (t.kind !== 'bush') { const g = new Graphics(); trunk(new Pen(g), t.kind === 'pine'); node.addChild(g); }
      const top = new Graphics(); crown(new Pen(top), t.kind, t.tone * 0.6); node.addChild(top);
      objects.addChild(node);
      this.trees.push({ node, at: t, tall: t.kind === 'bush' ? 0 : 125 * t.size });
    }
    for (const w of WALLS) for (let x = 0; x < Math.max(1, Math.round(w.w / 44)); x++) for (let y = 0; y < Math.max(1, Math.round(w.h / 40)); y++) {
      const n = (x * 7 + y * 13 + w.x) % 5;
      const [cw, ch] = [w.w / Math.max(1, Math.round(w.w / 44)), w.h / Math.max(1, Math.round(w.h / 40))];
      this.put({ x: w.x + (x + 0.5) * cw, y: w.y + (y + 1) * ch }, (p) => {
        const tall = 38 + n * 7;
        p.soft(-cw / 2 - 1, -tall, cw + 2, tall + 2, 5, C.stoneDark).soft(-cw / 2 + 1, -tall + 1, cw - 3, 14, 4, mix(C.stone, C.cream, 0.25)).soft(-cw / 2 + 2, -tall + 17, cw - 5, tall - 20, 3, C.stone);
        if (n % 2) p.oval(-3, -tall + 3, cw * 0.36, 5, C.moss);
      });
    }
    this.put(BOARD, (p) => {
      p.oval(4, 1, 30, 7, C.ink, 0.15).line([[-20, 0], [-20, -50]], 6, C.timberDark).line([[20, 0], [20, -50]], 6, C.timberDark).soft(-30, -56, 60, 36, 4, C.timberDark).soft(-27, -53, 54, 30, 3, C.timber);
      for (const [x, y, r] of [[-15, -40, -0.08], [3, -37, 0.06], [18, -42, 0.1]] as const) { p.save().move(x, y).turn(r).rect(-7, -8, 14, 17, C.cream).line([[-4, -3], [4, -3]], 1.2, C.ink, 0.6).line([[-4, 1], [3, 1]], 1.2, C.ink, 0.6).restore(); }
    });
    this.put(FIRE, (p) => { p.oval(0, 2, 32, 12, C.ink, 0.2); for (let i = 0; i < 9; i++) p.oval(cos(i * 0.7) * 25, sin(i * 0.7) * 9, 7, 5, i % 2 ? C.stone : C.stoneDark); p.line([[-13, -1], [12, -6]], 6, C.timberDark).line([[13, 0], [-11, -7]], 6, C.timber); });
    this.put(HIVE, (p) => { p.oval(6, 3, 44, 12, C.ink, 0.16).poly(smooth([[-22, 4], [-15, -30], [-18, -78], [15, -84], [17, -30], [26, 5], [0, 7]], true), C.timber).oval(-1, -80, 18, 7, C.wallShade).oval(-1, -80, 11, 4, C.timberDark); p.oval(2, -40, 13, 16, C.mustardDark); for (let i = 0; i < 4; i++) p.oval(2, -51 + i * 7, 11 - abs(i - 1.5) * 1.6, 4, i % 2 ? C.mustard : C.window); p.oval(2, -36, 3.4, 4, C.ink); });
    this.put(WORD_STONE, (p) => { p.oval(4, 2, 28, 8, C.ink, 0.18).poly(smooth([[-24, 3], [-23, -48], [-10, -66], [14, -62], [24, -40], [23, 3]], true), C.stoneDark).poly(smooth([[-20, 0], [-19, -46], [-9, -61], [8, -58], [15, -38], [14, 0]], true), C.stone); for (let i = 0; i < 4; i++) p.curve([[-13, -48 + i * 11], [-6, -52 + i * 11], [0, -45 + i * 11], [9, -49 + i * 11]], 2.4, C.waterDeep); });
    BRAZIERS.forEach((b) => this.put(b, (p) => p.oval(3, 1, 18, 5, C.ink, 0.16).poly([[-6, 0], [-4, -24], [4, -24], [6, 0]], C.stoneDark).poly(smooth([[-19, -36], [-13, -22], [13, -22], [19, -36]], true), C.stoneDark).oval(0, -36, 18, 5.5, C.stone).oval(0, -36, 13, 3.6, C.ink)));
    for (const at of [{ x: FIRE.x, y: FIRE.y - 4 }, ...BRAZIERS.map((b) => ({ x: b.x, y: b.y - 34 }))]) {
      const node = new Graphics();
      node.position.set(at.x, at.y); node.zIndex = at.y + 40;
      objects.addChild(node);
      this.flames.push({ at, node, glow: this.glow(at, 0xffb45a, 1.5) });
    }
    this.lamp = this.glow(FIRE, 0xb7c0ea, 1.05);
    this.ring.zIndex = 9000;
    objects.addChild(this.ring);
  }
  private glow(at: Pt, tint: number, size: number): Sprite {
    const s = new Sprite(this.soft);
    s.anchor.set(0.5); s.position.set(at.x, at.y); s.scale.set(size, size * 0.8); s.tint = tint; s.blendMode = 'add'; s.alpha = 0;
    this.glows.addChild(s);
    return s;
  }
  private put(at: Pt, draw: (p: Pen) => void): Graphics {
    const g = new Graphics();
    draw(new Pen(g));
    g.position.set(at.x, at.y); g.zIndex = at.y;
    this.objects.addChild(g);
    return g;
  }
  private paint(p: Pen): void {
    const r = new Rng(99);
    for (let i = 0; i < 120; i++) {
      const x = r.range(2430, 3560); const y = r.range(LAND.y - 40, LAND.y + LAND.h + 40); const d = r.range(60, 190);
      // Darker the further you go.
      p.blob(Array.from({ length: 9 }, (_, k): P => { const a = (k / 9) * PI * 2; const q = d * r.range(0.7, 1.15); return [x + cos(a) * q, y + sin(a) * q * 0.6]; }), r.next() < 0.7 ? mix(C.grassDark, C.leafDark, Math.min(0.55, (x - 2430) / 1900)) : C.grassLight, 0.24);
    }
    const roads = ROADS.map((l) => l.map(({ x, y }): P => [x, y]));
    for (const l of roads) p.curve(l, 46, C.pathEdge);
    // Runs into the town's own road without a seam.
    p.oval(roads[0]![0]![0], roads[0]![0]![1], 24, 24, C.path);
    for (const l of roads) p.curve(l, 39, C.path);
    for (const l of roads) p.curve(l.map(([x, y]): P => [x - 3, y - 5]), 12, C.pathLight, 0.35);
    p.poly(ovalPoints(FIRE.x, FIRE.y + 4, 92, 44), C.path);
    p.rect(RUIN.x + 8, RUIN.y + 8, RUIN.w - 16, RUIN.h - 14, mix(C.stone, C.grassDark, 0.45));
    for (let i = 0; i < 90; i++) { const x = RUIN.x + 30 + r.next() * (RUIN.w - 70); const y = RUIN.y + 34 + r.next() * (RUIN.h - 66); p.soft(x, y, r.range(18, 34), r.range(10, 17), 3, r.next() < 0.3 ? C.stoneDark : C.stone, 0.55); }
    p.oval(POOL.x, POOL.y + 4, POOL.rx + 16, POOL.ry + 13, C.mossDark, 0.6).oval(POOL.x, POOL.y, POOL.rx, POOL.ry, C.waterDeep).oval(POOL.x - 8, POOL.y - 6, POOL.rx - 26, POOL.ry - 18, mix(C.waterDeep, C.plumDark, 0.3));
    for (let i = 0; i < 420; i++) { const x = r.range(2420, 3560); const y = r.range(LAND.y, LAND.y + LAND.h); if (Math.hypot((x - POOL.x) / 210, (y - POOL.y) / 110) < 1) continue; p.line([[x - 3, y], [x - 4, y - 7]], 1.6, C.leafDark, 0.6).line([[x + 1, y], [x + 1, y - 9]], 1.6, C.leaf, 0.8); }
  }
  private thing(id: string, at: Pt, key: string, draw: ((p: Pen) => void) | null): void {
    const was = this.things.get(id);
    if (was?.key === key) return;
    was?.node.destroy();
    this.things.set(id, { key, node: this.put(at, draw ?? (() => {})) });
  }

  update(g: Game, day: number, dark: number, t: number): void {
    const { k } = g;
    // You can always see yourself, even behind a tree.
    for (const { node, at, tall } of this.trees) if (tall) { const over = at.y > k.y && at.y - k.y < tall && abs(at.x - k.x) < 48; node.alpha += ((over ? 0.4 : 1) - node.alpha) * 0.15; }
    BERRIES.forEach((at, i) => { const ripe = g.ripe('berry', i, day); this.thing(`b${i}`, at, String(ripe), (p) => { p.oval(3, 1, 22, 6, C.ink, 0.14); for (const [x, y, r] of [[-10, -9, 12], [11, -8, 11], [0, -15, 13]] as const) p.oval(x, y, r, r * 0.85, C.pine).oval(x - 2, y - 2, r * 0.75, r * 0.6, C.leaf); if (ripe) for (const [x, y] of [[-12, -10], [-4, -19], [4, -9], [11, -12], [2, -15]] as const) p.oval(x, y, 3.4, 3.4, C.redDark).oval(x - 0.8, y - 0.9, 2.2, 2.2, C.red); }); });
    MOSS.forEach((at, i) => { const ripe = g.ripe('moss', i, day); this.thing(`m${i}`, at, String(ripe), (p) => { p.oval(0, 0, 18, 8, C.mossDark); if (ripe) for (const [x, y] of [[-8, -1], [1, -4], [9, 0], [-1, 3]] as const) p.oval(x, y, 5, 3.6, 0x9be8a8).oval(x - 1, y - 1, 2.4, 1.8, C.cream); }); });
    PAGES.forEach((at, i) => { const ripe = g.ripe('page', i, day); this.thing(`p${i}`, at, String(ripe), ripe ? (p) => p.oval(2, 1, 14, 4, C.ink, 0.15).poly([[-11, 0], [8, 3], [12, -11], [-7, -14]], C.cream).line([[-5, -9], [7, -7]], 1.2, C.ink, 0.6).line([[-6, -5], [6, -3]], 1.2, C.ink, 0.6) : null); });
    this.thing('gate', GATE, String(g.gateOpen), g.gateOpen ? null : (p) => { for (let i = 0; i < 4; i++) p.soft(-48 + i * 25, -56, 21, 57, 5, C.stoneDark).soft(-46 + i * 25, -53, 15, 50, 4, C.stone).line([[-39 + i * 25, -44], [-39 + i * 25, -14]], 2.4, C.waterDeep, 0.8); });
    this.thing('hum', HUM_STONE, String(k.stone), k.stone ? null : (p) => drawFind(p, 'stone'));
    this.thing('chest', CHEST, String(k.chest), (p) => { p.oval(3, 2, 28, 8, C.ink, 0.17).soft(-22, -20, 44, 22, 4, C.timberDark).soft(-19, -17, 38, 16, 3, C.timber); if (k.chest) p.soft(-22, -35, 44, 12, 5, C.timberDark).rect(-18, -23, 36, 5, C.ink); else p.soft(-23, -32, 46, 15, 7, C.timberDark).soft(-20, -30, 40, 10, 5, C.timber).rect(-4, -22, 8, 9, C.mustard); });
    this.pool.clear();
    const w = new Pen(this.pool);
    for (let i = 0; i < 5; i++) w.curve([[POOL.x - 100 + i * 45 + sin(t + i) * 8, POOL.y - 40 + i * 18], [POOL.x - 82 + i * 45 + sin(t + i) * 8, POOL.y - 43 + i * 18], [POOL.x - 64 + i * 45 + sin(t + i) * 8, POOL.y - 40 + i * 18]], 2.4, C.waterLight, 0.5);
    this.flames.forEach((f, i) => {
      const lit = i === 0 || k.braziers[i - 1]!;
      f.node.visible = lit;
      f.glow.alpha = lit ? (0.12 + dark * 0.5) * (1 + sin(t * 7 + i) * 0.06) : 0;
      if (!lit) return;
      const p = new Pen(f.node.clear());
      const h = 27 + sin(t * 9 + i * 2) * 4;
      p.poly(smooth([[-11, 0], [-9, -h * 0.5], [sin(t * 6 + i) * 4, -h], [9, -h * 0.5], [11, 0], [0, 4]], true), 0xe2793d).poly(smooth([[-6, 0], [-5, -h * 0.35], [sin(t * 7) * 2, -h * 0.65], [5, -h * 0.35], [6, 0], [0, 2]], true), C.window);
    });
    this.lamp.position.set(k.x, k.y - 28);
    this.lamp.alpha = dark * (g.sneaking ? 0.14 : 0.26);
    for (const [id, node] of this.beasts) if (!g.beasts.some((b) => b.id === id)) { node.destroy(); this.beasts.delete(id); }
    for (const b of g.beasts) {
      let node = this.beasts.get(b.id);
      if (!node) { node = new Graphics(); this.objects.addChild(node); this.beasts.set(b.id, node); }
      node.visible = Math.abs(b.x - k.x) < 1500;
      if (!node.visible) continue;
      node.position.set(b.x, b.y); node.zIndex = b.y;
      beast(new Pen(node.clear()), b, t);
    }
    this.ring.clear();
    if (g.ring > 0) { const q = 1 - g.ring / 0.9; new Pen(this.ring).outline(ovalPoints(k.x, k.y - 20, 30 + q * 240, 18 + q * 150), 5 * (1 - q) + 1, 0xd9ffe6, 1 - q); }
  }
}
