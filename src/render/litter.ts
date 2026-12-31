import { Container, Graphics } from 'pixi.js';
import { lies, type Kind, type Lying } from '../sim/aims';
import type { SimState } from '../sim/state';
import { CAUGHT, flightNow, PAPERS, type KiteShape } from '../sim/kite';
import { DISH, HOME, type Tree } from '../sim/bonsai';
import { SLATE } from '../sim/riddles';
import { onStep, STEP } from '../sim/friend';
import { PEG } from '../sim/hat';
import { ACROSS, MOORING, type Roots } from '../sim/roots';
import { seasonOf } from '../sim/calendar';
import { RIVER_HALF, riverX, WILLOW } from '../sim/town';
import { TABLE } from '../sim/pastry';
import { CRATE, SILL } from '../sim/sourdough';
import { C } from './palette';
import { Pen } from './pen';

/** A small thing, drawn standing on its underside. */
export function thing(p: Pen, k: Kind): void {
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

/** The old willow. It leans out, because it has always wanted to. */
function willow(p: Pen, season: string): void {
  const bare = season === 'winter';
  const [dark, mid, light] = season === 'autumn' ? [C.mustardDark, C.mustard, C.window] : [C.leafDark, C.leaf, C.leafLight];
  p.oval(6, 2, 40, 11, C.ink, 0.16);
  for (const [x, y] of [[-24, 7], [-9, 11], [17, 12]] as const) p.curve([[0, -6], [x * 0.5, 2], [x, y]], 7, C.timberDark);
  p.poly([[-11, 3], [13, 3], [15, -34], [24, -66], [10, -72], [0, -38]], C.timberDark).poly([[-7, 1], [5, 1], [8, -34], [15, -66], [9, -70], [1, -38]], C.timber);
  for (const [x, y] of [[-24, -98], [6, -112], [42, -102], [58, -82]] as const) p.curve([[14, -62], [x * 0.6 + 6, -84], [x, y]], 6, C.timberDark);
  if (!bare) p.oval(12, -106, 54, 27, dark).oval(4, -112, 40, 19, mid).oval(-4, -118, 22, 9, light, 0.8);
  for (let i = 0; i < 13; i++) {
    const x = -44 + i * 9.4;
    const top = -98 - 12 * Math.sin((i / 12) * Math.PI);
    const drop = 42 + ((i * 7) % 5) * 8;
    p.curve([[x, top], [x + 3, top + drop * 0.5], [x - 1, top + drop]], bare ? 1.3 : 5, bare ? C.timber : i % 3 ? mid : light, bare ? 0.8 : 0.95);
  }
}
/** The root on its way over, and in the end a bridge. */
function rootBridge(p: Pen, b: Roots, season: string): void {
  const from = WILLOW.x + 6;
  const far = riverX(ACROSS) + RIVER_HALF + 12;
  // Before anybody helps it, it has got a little way by itself.
  const to = 0.24 + 0.76 * b.reach;
  const half = 5 + 9 * b.girth;
  const at = (k: number, lane: number): [number, number] => [from + (far - from) * k, ACROSS + lane * half * Math.min(1, 0.25 + k * 5) + (k < 0.12 ? (k - 0.12) * 150 : 0) + 3 * Math.sin(k * 9 + lane * 2) - 7 * Math.sin(k * Math.PI)];
  const lanes = b.tied || b.goes.length ? [-1, -0.35, 0.4, 1] : [0.2];
  const run = (lane: number, end: number): [number, number][] => Array.from({ length: 11 }, (_, i) => at((i / 10) * end, lane));
  for (const lane of lanes) p.curve(run(lane, to).map(([x, y]) => [x, y + 7]), 4 + b.girth * 5, C.ink, 0.13);
  if (b.tied && b.girth < 1) {
    // The hazel pole it is leaning on.
    const k = Math.min(1, 0.24 + (0.76 * b.tied) / 4);
    p.line([at(Math.max(0, k - 0.42), 0.1), at(k, 0.1)], 3.4, C.pathEdge);
  }
  lanes.forEach((lane, i) => {
    const end = Math.max(0.12, to - (b.reach >= 1 ? 0 : i * 0.05));
    const w = 2.6 + b.girth * 4.6;
    p.curve(run(lane, end), w + 2, C.timberDark).curve(run(lane, end).map(([x, y]) => [x, y - 0.8]), w, C.timber);
  });
  if (b.girth > 0.15) for (let i = 1; i < 12; i++) { const k = i / 12; p.line([at(k, -1), at(k + (i % 2 ? 0.03 : -0.03), 1)], 1.6 + b.girth * 2.2, i % 3 ? C.timber : C.timberDark); }
  if (b.girth >= 1 && season !== 'winter') for (const k of [0.16, 0.33, 0.58, 0.81]) { const [x, y] = at(k, k > 0.5 ? 1 : -1); p.oval(x, y - 3, 4.5, 2.2, C.leafLight, 1, -0.5).oval(x + 5, y - 5, 4, 2, C.leaf, 1, 0.4); }
  for (let i = 1; i <= b.tied; i++) { const [x, y] = at(Math.min(0.97, 0.24 + (0.76 * (i - 0.5)) / 4), 0); p.line([[x, y - half], [x + 1, y + half]], 3, C.cream).oval(x + 1, y, 2.6, 2.2, C.pathEdge); }
}
/** Fergus's post, with his rope on it. */
function mooring(p: Pen): void {
  p.oval(1, 0, 11, 4, C.ink, 0.18).line([[0, 0], [1, -27]], 11, C.ink).line([[0, -1], [1, -26]], 8, C.timberDark).oval(1, -28, 4.2, 2.2, C.timber);
  for (const y of [-19, -15.5, -12]) p.line([[-5, y], [6, y + 1]], 2.8, C.cream);
  p.curve([[6, -12], [13, -4], [9, 2], [3, 3]], 2.4, C.cream).oval(5, -15, 2.8, 2.8, C.pathEdge);
}
const TAIL: Record<KiteShape['tail'], number> = { none: 0, short: 3, long: 6 };
/** A kite, drawn round its middle. The tail streams behind it. */
function kite(p: Pen, r: KiteShape, t = 0): void {
  const k = { small: 0.75, middling: 1, big: 1.35 }[r.size];
  let [x, y]: [number, number] = [0, 15 * k];
  for (let i = 0; i < TAIL[r.tail]; i++) {
    const to: [number, number] = [Math.sin(t * 3 - i * 0.9) * (2 + i * 1.3), y + 7];
    p.line([[x, y], to], 1.2, C.ink, 0.6);
    p.poly([[to[0] - 4, to[1] - 2.5], [to[0] + 4, to[1] + 2.5], [to[0] + 4, to[1] - 2.5], [to[0] - 4, to[1] + 2.5]], i % 2 ? C.mustard : C.red);
    [x, y] = to;
  }
  p.save().scale(k);
  if (r.shape === 'square') p.poly([[-12, -12], [12, -12], [12, 12], [-12, 12]], C.cream).poly([[-12, -12], [12, -12], [0, 0]], C.red).line([[-12, -12], [12, 12]], 1.4, C.timber).line([[12, -12], [-12, 12]], 1.4, C.timber);
  else if (r.shape === 'fish') p.poly([[-5, 9], [5, 9], [10, 18], [-10, 18]], C.waterDeep).oval(0, -1, 10, 14, C.water).oval(0, 3, 7, 7, C.cream, 0.6).oval(-3.5, -8, 1.8, 1.8, C.ink).oval(3.5, -8, 1.8, 1.8, C.ink);
  else p.poly([[0, -17], [12, -4], [0, 16], [-12, -4]], C.cream).poly([[0, -17], [12, -4], [0, -4]], C.red).poly([[0, 16], [-12, -4], [0, -4]], C.mustard).line([[0, -17], [0, 16]], 1.4, C.timber).line([[-12, -4], [12, -4]], 1.4, C.timber);
  // It was newspaper to begin with, and still is.
  p.line([[-6, 1], [-2, 1]], 0.9, C.ink, 0.35).line([[-6, 3.5], [-1, 3.5]], 0.9, C.ink, 0.35).restore();
}
/** His bonsai, or the seedling it was. Its dish has a crack in it. */
function bonsai(p: Pen, t: Pick<Tree, 'leaves' | 'height' | 'shape' | 'style' | 'water'>): void {
  const h = 15 + t.height * 17;
  p.oval(0, 0, 18, 5, C.ink, 0.18).poly([[-15, -7], [15, -7], [11, 0], [-11, 0]], C.waterDeep).oval(0, -7, 15, 3.4, C.water).oval(0, -7, 12.5, 2.4, t.water < 0.2 ? C.pathEdge : C.timberDark).line([[6, -5], [4, -3], [6, -1]], 0.9, C.ink, 0.6);
  // The more he has shaped it, the more it goes the way he wants.
  const lean = (t.style === 'leaning' ? 13 : t.style === 'clouds' ? 5 : 0) * t.shape;
  const top: [number, number] = [lean, -7 - h];
  p.curve([[-1, -7], [lean * 0.1 - 3 * t.shape, -7 - h * 0.5], top], 2.6 + t.height * 1.6, C.timber);
  p.line([[lean * 0.3, -7 - h * 0.55], [-7, -9 - h * 0.7]], 1.4, C.timber).line([[lean * 0.5, -7 - h * 0.65], [8 + lean * 0.4, -8 - h * 0.8]], 1.4, C.timber);
  if (t.leaves < 0.08) return;
  const k = 0.45 + t.leaves * 0.65;
  const tuft = (x: number, y: number, w: number, v: number): void => { p.oval(x, y, w * k, v * k, C.leafDark).oval(x - 1.5, y - 1.5, w * 0.75 * k, v * 0.7 * k, C.leaf).oval(x - 2.5, y - 2.8, w * 0.4 * k, v * 0.35 * k, C.leafLight); };
  // Before that it is any old bush.
  if (t.shape < 0.45) { tuft(-7, -9 - h * 0.7, 8, 6.5); tuft(8, -9 - h * 0.75, 8, 7); tuft(top[0], top[1], 11, 8); if (t.leaves > 0.75) p.line([[4, top[1] - 5], [7, top[1] - 12]], 1.2, C.leafDark).oval(7, top[1] - 13, 2.6, 1.6, C.leafLight); }
  else if (t.style === 'round') tuft(0, top[1] + 2, 15, 11);
  else if (t.style === 'clouds') { tuft(-8, -8 - h * 0.62, 10, 4.6); tuft(top[0] + 2, top[1] - 1, 12, 5.4); }
  else { tuft(-6, -9 - h * 0.7, 7, 4); tuft(top[0] - 1, top[1], 11, 5); tuft(top[0] + 10, top[1] + 6, 8, 4); }
}
/** An old crate, on its side. */
function box(p: Pen): void {
  p.oval(0, 0, 19, 5, C.ink, 0.18).poly([[-17, 0], [17, 0], [17, -15], [-17, -15]], C.timber).poly([[-17, -15], [17, -15], [14, -20], [-14, -20]], C.pathEdge);
  p.line([[-17, -7.5], [17, -7.5]], 1.4, C.timberDark).line([[-11, -1], [-11, -14]], 1.2, C.timberDark, 0.6).line([[11, -1], [11, -14]], 1.2, C.timberDark, 0.6);
}
/** A glass jar with a cloth on top. The livelier it is, the higher it comes. */
function jar(p: Pen, life: number): void {
  const h = 5 + life * 13;
  p.oval(0, 0, 11, 3.4, C.ink, 0.18).poly([[-9, -1], [9, -1], [9, -21], [-9, -21]], C.waterLight, 0.75).poly([[-8, -2], [8, -2], [8, -2 - h], [-8, -2 - h]], life < 0.1 ? C.stone : C.cream);
  if (life > 0.2) p.oval(0, -2 - h, 8, 2.2, C.cream).oval(-4, -5, 1.4, 1.4, C.wallShade).oval(3, -7, 1.7, 1.7, C.wallShade);
  if (life > 0.5) p.oval(-2, -10, 1.8, 1.8, C.wallShade).oval(5, -12, 1.3, 1.3, C.wallShade).oval(-5, -13, 1.2, 1.2, C.wallShade);
  p.poly([[-11, -19], [11, -19], [9, -25], [-9, -25]], C.red).line([[-9.5, -21], [9.5, -21]], 1.4, C.cream).line([[-6, -18], [-6, -5]], 1.2, C.cream, 0.7);
}
/** A round loaf with a cut across the top. */
function loaf(p: Pen): void {
  p.oval(0, -6, 14, 8, C.mustardDark).oval(-1, -8, 12, 6, C.mustard).line([[-7, -9], [0, -12], [7, -9]], 1.8, C.cream).oval(-5, -6, 1.2, 0.8, C.cream, 0.8).oval(6, -6, 1, 0.8, C.cream, 0.8);
}
/** The old slate on its legs, with chalk on a string. */
function slate(p: Pen, chalk: number, lines: number, answered: boolean): void {
  p.oval(0, 0, 22, 5, C.ink, 0.18).line([[-13, 0], [-9, -44]], 3, C.timberDark).line([[13, 0], [9, -44]], 3, C.timberDark);
  p.poly([[-19, -10], [19, -10], [17, -48], [-17, -48]], C.timber).poly([[-16, -13], [16, -13], [14.5, -45], [-14.5, -45]], C.plumDark);
  for (let i = 0; i < lines; i++) { const y = -40 + i * 6; const w = [10, 7, 11, 6][i % 4]!; p.line([[-11, y], [-11 + w * 0.8, y], [-11 + w * 1.9, y - 0.5]], 1.3, C.cream, 0.15 + chalk * 0.75); }
  if (answered) p.line([[-4, -16.5], [10, -17]], 1.5, C.mustard, 0.3 + chalk * 0.6);
  p.curve([[17, -44], [23, -30], [20, -19]], 0.9, C.cream).line([[20, -19], [20.5, -14]], 2.4, C.cream);
}
const SEEDLING = { leaves: 0.55, height: 0, shape: 0, style: 'round', water: 0.6 } as const;
const HEIGHT = [0, 26, 90, 90, 150, 205] as const;

/** Everything that has been put down, planted or left for somebody, and what he is carrying. */
export class Litter {
  private shown = new Map<number, { key: string; node: Graphics }>();
  private held = new Graphics();
  private dairy = new Graphics();
  private churned = '';
  private inHand: Kind | null = null;
  private papers = new Graphics();
  private flying = new Graphics();
  private resting = new Graphics();
  private rested = '';
  private potted = new Graphics();
  private board = new Graphics();
  private wrote = '';
  private pruned = '';
  private floury = new Graphics();
  private peg = new Graphics();
  private pegged = '';
  private envelope = new Graphics();
  private span = new Graphics();
  private old = new Graphics();
  private grown = '';
  private starter = new Graphics();
  private crate = new Graphics();
  private loaf = new Graphics();
  private rose = '';
  private floured = '';
  private up = 0;
  constructor(private objects: Container) {
    objects.addChild(this.held, this.dairy, this.papers, this.flying, this.resting, this.floury, this.peg, this.envelope, this.span, this.old, this.potted, this.board, this.starter, this.crate, this.loaf);
    this.crate.position.set(CRATE.x, CRATE.y);
    this.crate.zIndex = CRATE.y;
    box(new Pen(this.crate));
    this.loaf.visible = false;
    loaf(new Pen(this.loaf));
    this.floury.position.set(TABLE.x, TABLE.y);
    this.floury.zIndex = TABLE.y;
    this.peg.position.set(PEG.x, PEG.y);
    this.peg.zIndex = PEG.y;
    this.span.zIndex = ACROSS - 22;
    this.old.position.set(WILLOW.x, WILLOW.y);
    this.old.zIndex = WILLOW.y;
    const post = new Graphics();
    post.position.set(MOORING.x, MOORING.y);
    post.zIndex = MOORING.y;
    objects.addChild(post);
    mooring(new Pen(post));
    this.envelope.position.set(STEP.x, STEP.y);
    this.envelope.zIndex = STEP.y;
    this.envelope.visible = false;
    new Pen(this.envelope).oval(0, 0, 17, 5, C.ink, 0.18).poly([[-15, -1], [15, -3], [14, -21], [-16, -19]], C.ink).poly([[-13.5, -2.6], [13.5, -4.4], [12.6, -19.4], [-14.4, -17.6]], C.cream).line([[-14, -17.5], [-0.5, -9.5], [12.4, -19.2]], 1.4, C.ink, 0.6).oval(-0.6, -9.6, 2.8, 2.6, C.red);
    this.papers.position.set(PAPERS.x, PAPERS.y);
    this.papers.zIndex = PAPERS.y;
    const p = new Pen(this.papers);
    p.oval(0, 0, 17, 5, C.ink, 0.18);
    for (let i = 0; i < 4; i++) p.poly([[-14 + (i % 2) * 2, -i * 4], [13 + (i % 2) * 2, -i * 4], [13 + (i % 2) * 2, -4 - i * 4], [-14 + (i % 2) * 2, -4 - i * 4]], i % 2 ? C.stone : C.cream);
    p.line([[0, 0], [0, -16]], 1.6, C.timber).line([[-9, -14], [-3, -14]], 1, C.ink, 0.5).line([[4, -14], [10, -14]], 1, C.ink, 0.5);
  }
  /** His kite: on its string, up the oak, under it, or by Fergus. */
  private kites(s: SimState, him: { x: number; y: number }, dt: number, t: number): void {
    const k = s.growth.kites;
    const d = s.doing;
    const out = !!k.kite && d?.id === 'fly' && (d.stage === 'perform' || d.stage === 'react') && !s.aside;
    const f = out ? flightNow(s) : null;
    const g = this.flying.clear();
    this.up += ((f && d!.stage === 'perform' ? HEIGHT[f.q]! : 0) - this.up) * (1 - Math.exp(-dt * 0.9));
    const carried = !!k.kite && !s.body.inside && d?.id === 'fly' && !out && s.body.pose !== 'sleep';
    if (carried) { g.position.set(him.x + Math.cos(s.body.heading) * 14, him.y - 26); g.zIndex = him.y + 0.6; kite(new Pen(g), k.kite!.r, t); }
    else if (f && k.kite) {
      // One without enough tail goes round and round, and every so often comes down on its nose.
      const wild = f.q === 2;
      const h = f.q === 1 ? this.up * Math.abs(Math.sin(t * 1.6)) : wild ? this.up * (0.55 + 0.45 * Math.sin(t * 0.8)) : this.up + Math.sin(t * 0.9) * Math.min(9, this.up * 0.08);
      const x = 46 + this.up * 0.85 + Math.sin(t * 0.6) * Math.min(16, this.up * 0.12) + (wild ? Math.cos(t * 3) * 20 : 0);
      g.position.set(him.x, him.y);
      g.zIndex = him.y + 200;
      const p = new Pen(g);
      const y = -14 - h;
      p.curve([[9, -24], [x * 0.55, y * 0.42 - 6], [x, y]], 1, C.cream, 0.85).move(x, y).turn(f.q === 0 ? 1.4 : wild ? t * 3 : 0.3 + Math.sin(t * 0.9) * 0.14);
      kite(p, k.kite.r, t);
    }
    const key = `${k.oak ? `${JSON.stringify(k.oak.r)}${k.oak.down}` : ''}|${k.left && s.lost?.grave ? JSON.stringify(k.left.r) : ''}`;
    if (key === this.rested) return;
    this.rested = key;
    this.resting.clear();
    const p = new Pen(this.resting);
    this.resting.zIndex = 5000;
    if (k.oak) { p.save().move(CAUGHT.x + (k.oak.down ? 28 : 0), k.oak.down ? 1292 : CAUGHT.y).turn(k.oak.down ? 1.2 : -0.6); kite(p, k.oak.r); p.restore(); }
    if (k.left && s.lost?.grave) { p.save().move(s.lost.grave.x + 34, s.lost.grave.y - 14).turn(0.35); kite(p, k.left.r); p.restore(); }
  }
  /** His jug by the front door, and any cheeses he has to show for it. */
  private crock(s: SimState): void {
    const d = s.growth.dairy;
    const wheels = Math.min(3, d.tries.filter((t) => t.q >= 4).length);
    const key = `${!!d.batch}.${wheels}`;
    if (key === this.churned) return;
    this.churned = key;
    this.dairy.clear();
    this.dairy.position.set(550, 538);
    this.dairy.zIndex = 538;
    const p = new Pen(this.dairy);
    if (d.batch) p.oval(0, 0, 13, 4, C.ink, 0.2).poly([[-10, -2], [10, -2], [8, -20], [-8, -20]], C.cream).oval(0, -20, 9, 3, C.stone).oval(0, -23, 4, 2.5, C.timber).line([[-9, -10], [9, -10]], 2, C.water);
    for (let i = 0; i < wheels; i++) p.oval(22 + i * 17, -3, 8, 4.5, C.mustardDark).oval(22 + i * 17, -6, 8, 4, C.mustard);
  }
  /** A post by the well with a peg on it, whatever hangs there, and what has been put down beside it. */
  private post(s: SimState): void {
    const h = s.growth.hat;
    const key = `${h.up?.c.brim ?? ''}${h.up?.c.dye ?? ''}${h.fallen}${h.worn === 1}|${h.beside.map((x) => x.who).join()}`;
    if (key === this.pegged) return;
    this.pegged = key;
    this.peg.clear();
    const p = new Pen(this.peg);
    p.oval(1, 0, 10, 3.5, C.ink, 0.18).line([[0, 0], [0, -40]], 7, C.ink).line([[0, -1], [0, -39]], 4.4, C.timber).line([[0, -30], [8, -33]], 4.4, C.ink).line([[0, -30], [8, -33]], 2.2, C.timberDark);
    for (const { who } of h.beside) {
      if (who === 'marnie') p.oval(-17, -4, 7, 5, C.ink).oval(-17, -4, 5.6, 3.8, C.mustardDark).oval(-14, -4, 2.6, 3.6, C.cream);
      else if (who === 'otto') p.save().move(18, 0).turn(-0.2).rect(-4.5, -14, 9, 14, C.ink).rect(-3.2, -12.8, 6.4, 11.6, C.cream).line([[0, -13], [2, -19]], 1.8, C.red).restore();
      else if (who === 'wren') p.curve([[-9, 2], [-7, -6], [-10, -14]], 2, C.leafDark).oval(-5, -8, 4, 2, C.leaf, 1, -0.5).oval(-12, -11, 4, 2, C.leafLight, 1, 0.5).oval(-9, -16, 3, 2.2, C.leaf);
      else if (who === 'tam') p.oval(10, 0, 5.5, 3.6, C.ink).oval(10, 0, 4.2, 2.4, C.pathEdge).oval(10, 0, 1.7, 1, C.ink).line([[14, 0], [19, 3]], 2.4, C.pathEdge);
    }
    if (!h.up) return;
    const green = h.up.c.dye === 'moss' ? 0x7f9a4e : 0x57a05a;
    const wide = h.up.c.brim === 'wide' ? 13.5 : 10.5;
    p.save();
    if (h.fallen) p.move(34, 6).turn(0.45); else p.move(9, -31).turn(h.worn === 1 ? -0.3 : 0.12);
    // The same shape as his, only smaller, and the green he remembers.
    p.poly([[-9.5, 1], [-8, -12], [8, -12], [9.5, 1]], C.ink).poly([[-7.6, 0], [-6.4, -10.3], [6.4, -10.3], [7.6, 0]], green).line([[-wide, 1], [wide, 1.6]], 5.4, C.ink).line([[-wide + 0.6, 1], [wide - 0.6, 1.6]], 2.8, 0x3f6f46).line([[-7, -3], [7, -2.6]], 2, C.cream);
    p.restore();
  }
  /** Marnie’s old table, and whatever he has on it. */
  private table(s: SimState): void {
    const p = s.growth.pastry;
    const at = s.doing?.id === 'pastry' && s.doing.stage !== 'walk' && s.doing.stage !== 'decide';
    const goods = p.share ? 3 : 0;
    const key = `${at && s.doing!.step > 0}|${p.wheel?.w.disc ?? ''}${p.wheel?.w.edge ?? ''}|${goods}`;
    if (key === this.floured) return;
    this.floured = key;
    this.floury.clear();
    const pen = new Pen(this.floury);
    pen.oval(0, 0, 26, 6, C.ink, 0.18).line([[-18, -2], [-18, -16]], 4, C.timberDark).line([[18, -2], [18, -16]], 4, C.timberDark).poly([[-25, -16], [25, -16], [22, -23], [-22, -23]], C.timber);
    pen.oval(-6, -20, 9, 2.5, C.cream, 0.8).line([[8, -21], [19, -19]], 4, C.pathEdge);
    if (at && s.doing!.step > 0 && p.wheel) {
      const metal = p.wheel.w.disc === 'metal' ? C.stone : p.wheel.w.disc === 'stone' ? C.stoneDark : C.timber;
      pen.poly([[-18, -20], [2, -20], [0, -22], [-16, -22]], C.mustard).line([[-4, -25], [6, -30]], 2.4, C.timberDark).oval(-5, -24, 4, 4, metal).oval(-5, -24, 1, 1, C.ink);
    }
    for (let i = 0; i < goods; i++) pen.oval(-12 + i * 11, -26, 5, 3, C.mustardDark).line([[-15 + i * 11, -26], [-9 + i * 11, -27]], 1.2, C.mustard);
  }
  /** The tiny tree: by the garden gate until he fetches it, in his paws on the way, and then by his front door. */
  private tree(s: SimState, him: { x: number; y: number }): void {
    const { tree } = s.growth.bonsai;
    const d = s.doing;
    const carried = !tree && d?.id === 'pot' && d.step === 1 && d.stage === 'walk';
    const down = !tree && d?.id === 'pot' && d.step === 1 && !carried;
    const at = carried ? { x: him.x + Math.cos(s.body.heading) * 14, y: him.y } : tree || down ? HOME : DISH;
    this.potted.position.set(at.x, carried ? at.y - 12 : at.y);
    this.potted.zIndex = carried ? him.y + 0.6 : at.y;
    const key = tree ? `${Math.round(tree.leaves * 12)}|${Math.round(tree.height * 12)}|${Math.round(tree.shape * 12)}|${tree.style}|${tree.water < 0.2}` : 'seedling';
    if (key === this.pruned) return;
    this.pruned = key;
    bonsai(new Pen(this.potted.clear()), tree ?? SEEDLING);
  }
  /** The jar: on its crate by the bakery until he fetches it, in his paws on the way, and then by his front door. And any bread he is taking to somebody. */
  private bread(s: SimState, him: { x: number; y: number }): void {
    const { jar: mine, share } = s.growth.sourdough;
    const d = s.doing;
    const second = !mine && d?.id === 'jar' && d.step === 1;
    const carried = second && d.stage === 'walk';
    const at = carried ? { x: him.x + Math.cos(s.body.heading) * 14, y: him.y } : mine || second ? SILL : CRATE;
    // The top of the crate is a little way up.
    this.starter.position.set(at.x, at.y - (carried ? 12 : at === CRATE ? 17 : 0));
    this.starter.zIndex = carried ? him.y + 0.6 : at.y + 0.1;
    const key = mine ? `${Math.round(mine.life * 10)}` : 'new';
    if (key !== this.rose) { this.rose = key; jar(new Pen(this.starter.clear()), mine?.life ?? 0.4); }
    this.loaf.visible = !!share && d?.id === 'chat' && d.stage !== 'decide' && !s.body.inside && !s.aside;
    if (!this.loaf.visible) return;
    this.loaf.position.set(him.x + Math.cos(s.body.heading) * 15, him.y - 17);
    this.loaf.zIndex = him.y + (Math.sin(s.body.heading) < -0.5 ? -0.5 : 0.7);
  }
  private riddle(s: SimState): void {
    const { found, up } = s.growth.riddles;
    const answered = !!up?.guesses.some((x) => x.until <= s.hours);
    const key = up ? `${Math.round(up.chalk * 6)}|${answered}` : `${found}`;
    if (key === this.wrote) return;
    this.wrote = key;
    this.board.position.set(SLATE.x, SLATE.y);
    this.board.zIndex = SLATE.y;
    // Until he leans on it, somebody else's is still there.
    slate(new Pen(this.board.clear()), up ? up.chalk : 0.5, up ? 4 : found ? 0 : 3, answered);
  }
  private roots(s: SimState): void {
    const b = s.growth.roots;
    const season = seasonOf(s) ?? 'summer';
    const key = `${season}|${b.goes.length > 0}.${b.tied}.${Math.round(b.reach * 60)}.${Math.round(b.girth * 30)}`;
    if (key === this.grown) return;
    this.grown = key;
    willow(new Pen(this.old.clear()), season);
    rootBridge(new Pen(this.span.clear()), b, season);
  }
  update(s: SimState, him: { x: number; y: number }, dt: number, time: number): void {
    this.roots(s);
    this.table(s);
    this.post(s);
    this.tree(s, him);
    this.riddle(s);
    this.bread(s, him);
    this.envelope.visible = onStep(s);
    this.crock(s);
    this.kites(s, him, dt, time);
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
    this.held.visible = !!now && s.doing?.id !== 'fly' && !['sleep', 'dig', 'read', 'eat', 'fish'].includes(b.pose) && !b.inside;
    if (!now || !this.held.visible) return;
    if (now !== this.inHand) { this.inHand = now; this.held.clear(); thing(new Pen(this.held), now); }
    const away = Math.sin(b.heading) < -0.5;
    this.held.position.set(him.x + Math.cos(b.heading) * 15, him.y - 17);
    this.held.zIndex = him.y + (away ? -0.5 : 0.5);
  }
}
