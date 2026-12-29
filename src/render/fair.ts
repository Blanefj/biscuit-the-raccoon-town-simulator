import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { decked, onToday, visiting, type Feast } from '../sim/fair';
import type { SimState } from '../sim/state';
import { POND, type Pt } from '../sim/town';
import { C } from './palette';
import { Pen, type P } from './pen';
import { VillagerView } from './villager';

const CART: Pt = { x: 1452, y: 930 };
/** Strings of lights and flags, each hung between two poles. */
const PLAZA: readonly (readonly [Pt, Pt])[] = [[{ x: 965, y: 800 }, { x: 1120, y: 742 }], [{ x: 1120, y: 742 }, { x: 1276, y: 800 }]];
const SHORE: readonly (readonly [Pt, Pt])[] = [[{ x: 300, y: POND.y - 150 }, { x: 450, y: POND.y - 162 }], [{ x: 450, y: POND.y - 162 }, { x: 600, y: POND.y - 146 }]];
const HIGH = 74;
const COLOURS = [C.red, C.mustard, C.moss, C.pink, C.plum];

type Sort = Feast | 'music' | 'contest';
/** What hangs on the strings. */
function hung(p: Pen, sort: Sort, i: number): void {
  const c = COLOURS[i % COLOURS.length]!;
  if (sort === 'pumpkins') p.oval(0, 6, 6, 5, 0xe08a3a).oval(0, 6, 2.6, 5, 0xc97028).line([[0, 1], [1, -2]], 1.4, C.leafDark);
  else if (sort === 'contest' || sort === 'birthday') p.poly([[-6, 0], [6, 0], [0, 12]], c);
  else if (sort === 'midsummer') p.oval(-3, 3, 3.4, 2.2, C.leaf, 1, 0.6).oval(3, 3, 3.4, 2.2, C.leafDark, 1, -0.6).oval(0, 5, 3.6, 3.4, i % 2 ? C.pink : C.cream).oval(0, 5, 1.4, 1.3, C.mustard);
  else p.line([[0, 0], [0, 3]], 1, C.ink).oval(0, 8, 5, 5.6, sort === 'midwinter' || sort === 'snowday' ? [C.window, C.cream][i % 2]! : c).oval(0, 8, 2.4, 4, C.window, 0.8);
}

/** Whatever is only in the town for a day. */
export class FairView {
  private strings = new Container();
  private extras = new Graphics();
  private cart = new Graphics();
  private views = { mole: new VillagerView('pim', 'mole'), mouse: new VillagerView('juniper', 'mouse') };
  private glows: Sprite[] = [];
  private shown = '';
  constructor(objects: Container, private lights: Container, private glow: Texture) {
    this.cart.position.set(CART.x, CART.y);
    this.cart.zIndex = CART.y;
    this.extras.zIndex = 951;
    cart(new Pen(this.cart));
    objects.addChild(this.cart, this.extras, this.strings, this.views.mole.root, this.views.mouse.root);
    this.strings.zIndex = 790;
  }

  update(s: SimState, dt: number, time: number, lamps: number): void {
    const v = visiting(s);
    for (const [species, view] of Object.entries(this.views)) {
      const on = v?.guest.species === species;
      view.root.visible = on;
      if (on) view.update(dt, { x: v.x, y: v.y, heading: Math.atan2(v.heading.y, v.heading.x), walking: v.walking, travelled: v.travelled, talking: v.busy ? 1 : 0, home: false }, time);
    }
    this.cart.visible = !!v?.busy && v.guest.id === 'pim';
    const e = onToday(s);
    const h = s.hours % 24;
    const sort: Sort | null = e?.feast ?? decked(s) ?? (e?.kind === 'music' && h > e.from - 1 && h < e.to + 1 ? 'music' : e?.kind === 'contest' && h > 7 && h < e.to + 2 ? 'contest' : null);
    if ((sort ?? '') !== this.shown) this.hang(sort);
    for (const [i, g] of this.glows.entries()) g.alpha = lamps * (0.55 - 0.3 * Math.min(1, s.snow ?? 0)) * (1 + Math.sin(time * 2.3 + i * 2.1) * 0.05);
  }

  private hang(sort: Sort | null): void {
    this.shown = sort ?? '';
    for (const c of this.strings.removeChildren()) c.destroy();
    for (const g of this.glows) g.destroy();
    this.glows = [];
    this.extras.clear();
    if (!sort) return;
    const g = new Graphics();
    this.strings.addChild(g);
    const p = new Pen(g);
    let n = 0;
    for (const [a, b] of sort === 'contest' ? SHORE : PLAZA) {
      for (const q of [a, b]) p.oval(q.x, q.y, 6, 2.4, C.ink, 0.18).line([[q.x, q.y], [q.x, q.y - HIGH]], 3.4, C.timberDark).oval(q.x, q.y - HIGH, 3, 3, C.mustard);
      const at = (k: number): P => [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - HIGH + 4 + Math.sin(k * Math.PI) * 17];
      p.curve(Array.from({ length: 9 }, (_, i) => at(i / 8)), 1.4, C.ink, 0.8);
      for (let i = 1; i < 8; i++) { const [x, y] = at(i / 8); p.save().move(x, y); hung(p, sort, n++); p.restore(); }
      if (sort !== 'contest') for (const k of [0.25, 0.75]) {
        const [x, y] = at(k);
        const l = new Sprite(this.glow);
        l.anchor.set(0.5);
        l.position.set(x, y + 26);
        l.scale.set(0.62, 0.5);
        l.tint = sort === 'pumpkins' ? 0xffa95e : 0xffd9a0;
        l.blendMode = 'add';
        this.lights.addChild(l);
        this.glows.push(l);
      }
    }
    const x = new Pen(this.extras);
    if (sort === 'pumpkins') for (const [px, py, r] of [[1010, 950, 14], [1036, 956, 10], [1262, 950, 13]] as const) pumpkin(x, px, py, r);
    if (sort === 'birthday') cake(x, 1120, 948);
  }
}

function pumpkin(p: Pen, x: number, y: number, r: number): void {
  p.oval(x, y + 1, r * 1.1, r * 0.35, C.ink, 0.2).oval(x, y - r * 0.8, r, r * 0.85, 0xc97028).oval(x, y - r * 0.8, r * 0.62, r * 0.85, 0xe08a3a).line([[x, y - r * 1.6], [x + 2, y - r * 2]], 2.4, C.leafDark);
  for (const s of [-1, 1]) p.poly([[x + s * r * 0.2, y - r * 0.85], [x + s * r * 0.6, y - r * 0.85], [x + s * r * 0.4, y - r * 1.2]], C.window);
  p.curve([[x - r * 0.45, y - r * 0.4], [x, y - r * 0.55], [x + r * 0.45, y - r * 0.4]], 2, C.window);
}
function cake(p: Pen, x: number, y: number): void {
  p.oval(x, y + 1, 24, 7, C.ink, 0.2).line([[x - 15, y], [x - 15, y - 17]], 3, C.timberDark).line([[x + 15, y], [x + 15, y - 17]], 3, C.timberDark).oval(x, y - 18, 24, 7, C.cream);
  p.soft(x - 11, y - 31, 22, 13, 3, 0xc98f58).soft(x - 11, y - 33, 22, 7, 3, C.pink).line([[x, y - 33], [x, y - 42]], 2, C.cream).oval(x, y - 44, 1.8, 3, C.window);
}
/** Pim's cart: a striped top, and more on it than there is room for. */
function cart(p: Pen): void {
  p.oval(0, 2, 52, 11, C.ink, 0.2);
  p.soft(-42, -40, 84, 26, 3, C.timber).line([[-42, -30], [42, -30]], 1.4, C.timberDark, 0.7).line([[-42, -22], [42, -22]], 1.4, C.timberDark, 0.7);
  p.line([[-38, -40], [-38, -86]], 3.4, C.timberDark).line([[38, -40], [38, -86]], 3.4, C.timberDark);
  p.soft(-30, -54, 14, 14, 2, C.plum).oval(-6, -47, 8, 7, 0x6fae94).soft(6, -58, 9, 18, 2, C.red).oval(27, -48, 7, 8, C.mustard).line([[-23, -54], [-23, -64]], 2, C.leafDark).oval(-23, -66, 4, 4, C.pink);
  for (let i = 0; i < 8; i++) p.poly([[-48 + i * 12, -84], [-36 + i * 12, -84], [-39 + i * 10.6, -100], [-42 + i * 10.6 + (i ? 0 : 2), -100]], i % 2 ? C.cream : C.plum).oval(-42 + i * 12, -84, 6, 4, i % 2 ? C.cream : C.plum);
  for (const x of [-27, 27]) { p.oval(x, -9, 13, 13, C.timberDark).oval(x, -9, 9.4, 9.4, C.wall); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; p.line([[x - Math.cos(a) * 10, -9 - Math.sin(a) * 10], [x + Math.cos(a) * 10, -9 + Math.sin(a) * 10]], 2, C.timberDark); } p.oval(x, -9, 2.8, 2.8, C.timberDark); }
}
