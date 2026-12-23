import { Container, Graphics } from 'pixi.js';
import { lies, type Kind, type Lying } from '../sim/aims';
import type { SimState } from '../sim/state';
import { C } from './palette';
import { Pen } from './pen';

/** A small thing, drawn standing on its underside. */
function thing(p: Pen, k: Kind): void {
  if (k === 'bun') p.oval(0, -5, 9, 6, C.mustardDark).oval(0, -6.5, 8, 4.5, C.mustard).line([[-4, -8], [-1, -5.5]], 1.4, C.cream).line([[1, -9], [4, -6.5]], 1.4, C.cream);
  else if (k === 'cheese') p.poly([[-9, 0], [9, 0], [9, -6], [-4, -11], [-9, -5]], C.mustard).poly([[-9, -5], [9, -6], [-4, -11]], C.window).oval(-3, -2.5, 1.6, 1.3, C.mustardDark).oval(4, -3, 1.3, 1, C.mustardDark);
  else if (k === 'berries') p.oval(-3.5, -3, 3.4, 3.4, C.red).oval(3.5, -3, 3.4, 3.4, C.redDark).oval(0, -7.5, 3.4, 3.4, C.red).oval(1, -12, 4, 1.8, C.leafDark, 1, -0.4);
  else if (k === 'carrot') p.poly([[-11, -2], [6, -6], [7, 0]], C.mustardDark).poly([[-11, -2], [6, -6], [6, -2.5]], C.mustard).oval(10, -5, 4.5, 1.8, C.leaf, 1, -0.4).oval(10, -2, 4.5, 1.8, C.leafDark, 1, 0.3);
  else if (k === 'flower') { p.curve([[-8, 0], [-2, -3], [3, -7]], 1.8, C.leafDark); for (let i = 0; i < 5; i++) p.oval(4 + Math.cos(i * 1.257) * 3.8, -9 + Math.sin(i * 1.257) * 3.8, 2.8, 2.8, C.pink); p.oval(4, -9, 2.2, 2.2, C.mustard); }
  else if (k === 'acorn') p.oval(0, -4.5, 4, 5, C.mustardDark).oval(0, -8, 5, 2.8, C.timber).line([[0, -10], [1, -13]], 1.6, C.timberDark);
  else if (k === 'stone') p.oval(0, -4, 8, 5, C.stoneDark).oval(-1, -5, 6.5, 3.6, C.stone);
  else if (k === 'feather') p.oval(0, -4, 11, 2.8, C.plum, 1, -0.35).oval(1, -4.6, 9, 1.4, C.water, 1, -0.35).line([[-12, 0.5], [9, -7.5]], 1, C.cream);
  else if (k === 'button') p.oval(0, -3.5, 5.5, 4.5, C.redDark).oval(0, -4, 4.4, 3.4, C.red).oval(-1.4, -4, 0.8, 0.8, C.ink).oval(1.4, -4, 0.8, 0.8, C.ink);
  else p.poly([[-8, 0], [7, -1], [8, -10], [-7, -9]], C.cream).line([[-4, -6.5], [4, -7]], 1.1, C.ink, 0.6).line([[-4, -4], [2, -4.4]], 1.1, C.ink, 0.6);
}
function planted(p: Pen, l: Lying): void {
  p.oval(0, -1, 13, 5, C.timber, 0.75).oval(-2, -2.5, 8, 3, C.pathEdge, 0.7);
  if (l.stage === 0) return;
  if (l.stage === 1) { p.curve([[0, -2], [1, -8], [0, -13]], 2.2, C.leafDark).oval(-4, -13, 4.5, 2.2, C.leafLight, 1, 0.5).oval(4, -15, 4.5, 2.2, C.leaf, 1, -0.5); return; }
  if (l.kind === 'acorn') { p.line([[0, -2], [0, -34]], 4, C.timber).oval(0, -42, 17, 14, C.leafDark).oval(-4, -46, 11, 9, C.leaf).oval(5, -49, 6, 5, C.leafLight); return; }
  if (l.kind === 'berries') { p.oval(0, -14, 20, 14, C.leafDark).oval(-5, -18, 12, 9, C.leaf).oval(7, -19, 7, 5, C.leafLight); for (const [x, y] of [[-11, -12], [-3, -20], [5, -9], [12, -15], [0, -12]] as const) p.oval(x, y, 2.8, 2.8, C.red); return; }
  if (l.kind === 'carrot') { for (const x of [-6, 0, 6]) p.curve([[x * 0.3, -2], [x, -10], [x * 1.8, -18]], 2.2, x ? C.leaf : C.leafLight).oval(x * 1.8, -19, 4, 2.4, C.leafLight, 1, x * 0.1); p.oval(0, -2.5, 4, 2.6, C.mustard); return; }
  for (const [x, h, c] of [[-9, 17, C.pink], [0, 23, C.cream], [9, 16, C.mustard]] as const) { p.curve([[x * 0.5, -2], [x, -h * 0.6], [x, -h]], 2, C.leafDark); for (let i = 0; i < 5; i++) p.oval(x + Math.cos(i * 1.257) * 3.6, -h + Math.sin(i * 1.257) * 3.6, 2.7, 2.7, c); p.oval(x, -h, 2, 2, C.mustardDark); }
}

/** Everything that has been put down, planted or left for somebody, and what he is carrying. */
export class Litter {
  private shown = new Map<number, { key: string; node: Graphics }>();
  private held = new Graphics();
  private inHand: Kind | null = null;
  constructor(private objects: Container) { objects.addChild(this.held); }
  update(s: SimState, him: { x: number; y: number }): void {
    const { lying, bag } = s.growth.doings;
    for (const l of lying) {
      const key = `${l.kind}${l.buried ? l.stage : 'x'}`;
      const was = this.shown.get(l.id);
      if (was?.key === key) continue;
      was?.node.destroy();
      const node = new Graphics();
      if (l.buried) planted(new Pen(node), l); else thing(new Pen(node), l.kind);
      const at = lies(l);
      node.position.set(at.x, at.y);
      node.zIndex = at.y;
      this.objects.addChild(node);
      this.shown.set(l.id, { key, node });
    }
    for (const [id, v] of this.shown) if (!lying.some((l) => l.id === id)) { v.node.destroy(); this.shown.delete(id); }
    // He holds the newest thing in front of him, unless his paws are busy or he is asleep.
    const b = s.body;
    const now = bag.at(-1) ?? null;
    this.held.visible = !!now && !['sleep', 'dig', 'read', 'eat', 'fish'].includes(b.pose) && !b.inside;
    if (!now || !this.held.visible) return;
    if (now !== this.inHand) { this.inHand = now; this.held.clear(); thing(new Pen(this.held), now); }
    const away = Math.sin(b.heading) < -0.5;
    this.held.position.set(him.x + Math.cos(b.heading) * 15, him.y - 17);
    this.held.zIndex = him.y + (away ? -0.5 : 0.5);
  }
}
