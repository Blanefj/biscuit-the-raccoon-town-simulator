import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { FIND_AT, outThere, type FindKind } from '../sim/beyond';
import type { SimState } from '../sim/state';
import type { Pt } from '../sim/town';
import { C } from './palette';
import { Pen, smooth } from './pen';

/** Where the lane leaves Mossbell. */
export const SIGNPOST: Pt = { x: 2262, y: 902 };
export function signpost(p: Pen): void {
  p.oval(5, 1, 18, 5, C.ink, 0.16).line([[0, 0], [0, -58]], 7, C.timberDark).line([[0, -2], [0, -57]], 4, C.timber);
  p.poly([[-10, -56], [32, -56], [42, -47], [32, -38], [-10, -38]], C.timberDark).poly([[-8, -54], [31, -54], [39, -47], [31, -40], [-8, -40]], C.wallShade);
  p.curve([[0, -47], [8, -49], [14, -45], [22, -48], [28, -46]], 1.8, C.ink);
}
export function drawFind(p: Pen, kind: FindKind): void {
  p.oval(3, 1, 15, 5, C.ink, 0.16);
  if (kind === 'honey') {
    p.poly(smooth([[-11, -2], [-13, -14], [-8, -22], [8, -22], [13, -14], [11, -2], [0, 1]], true), C.mustardDark).poly(smooth([[-8, -4], [-10, -14], [-6, -20], [3, -20], [6, -12], [4, -4]], true), C.mustard);
    p.soft(-10, -27, 20, 7, 3, C.cream).line([[-9, -20], [9, -20]], 2, C.timberDark);
  } else if (kind === 'stone') {
    p.poly(smooth([[-18, 2], [-19, -22], [-9, -44], [8, -46], [18, -24], [17, 2], [0, 5]], true), C.stoneDark).poly(smooth([[-15, 0], [-15, -22], [-7, -40], [5, -41], [11, -22], [10, 0]], true), C.stone);
    p.curve([[-8, -30], [-2, -34], [3, -28], [-2, -24], [-7, -20]], 2, C.plumDark).line([[-9, -12], [5, -13]], 2, C.plumDark).oval(-2, -6, 2, 2, C.plumDark);
  } else if (kind === 'lantern') {
    p.line([[0, 0], [0, -44]], 4, C.timberDark).curve([[0, -43], [9, -47], [15, -40]], 3, C.timberDark);
    p.soft(8, -38, 15, 19, 4, C.plumDark).soft(10, -35, 11, 13, 3, 0x9be8a8);
  } else {
    p.oval(0, -8, 9, 4, C.mustardDark).poly(smooth([[-8, -8], [-6, -18], [0, -23], [6, -18], [8, -8]], true), C.mustard).oval(0, -24, 2.6, 2.6, C.mustardDark);
  }
}
/** Whatever has turned up from outside, lying where he will come across it. */
export class FindsView {
  private nodes = new Map<string, Graphics>();
  private glow: Sprite;
  constructor(private objects: Container, lights: Container, texture: Texture) {
    const post = new Graphics();
    signpost(new Pen(post));
    post.position.set(SIGNPOST.x, SIGNPOST.y);
    post.zIndex = SIGNPOST.y;
    objects.addChild(post);
    this.glow = new Sprite(texture);
    this.glow.anchor.set(0.5);
    this.glow.position.set(FIND_AT.lantern.x + 14, FIND_AT.lantern.y - 26);
    this.glow.scale.set(1.5, 1.2);
    this.glow.tint = 0x9be8a8;
    this.glow.blendMode = 'add';
    lights.addChild(this.glow);
  }
  /** `mine` is what somebody has only left in their own copy of the town. */
  update(s: SimState, lamps: number, mine: readonly FindKind[] = []): void {
    const here = new Set<string>([...outThere(s).map((f) => f.kind), ...mine]);
    this.glow.alpha = here.has('lantern') ? Math.max(0.12, lamps) : 0;
    for (const [k, node] of this.nodes) if (!here.has(k)) { node.destroy(); this.nodes.delete(k); }
    for (const k of here as Set<FindKind>) if (!this.nodes.has(k)) {
      const g = new Graphics();
      drawFind(new Pen(g), k);
      g.position.set(FIND_AT[k].x, FIND_AT[k].y);
      // The bell stands on the rim of the well.
      if (k === 'hush') g.position.set(1142, 744);
      g.zIndex = k === 'hush' ? 766 : FIND_AT[k].y;
      this.objects.addChild(g);
      this.nodes.set(k, g);
    }
  }
}
