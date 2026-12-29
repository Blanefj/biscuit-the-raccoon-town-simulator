import { furniture, keepsakes, SLOTS, type Slot } from '../sim/home';
import type { SimState } from '../sim/state';
import { alive, thingOf } from '../sim/things';
import { C } from './palette';
import { ovalPoints, type Pen } from './pen';
import { piece } from './pieces';

const BLUE = 0x5b8291;
const frame = (p: Pen, fill: number): Pen => p.soft(-14, -11, 28, 22, 2, C.timberDark).soft(-12, -9, 24, 18, 1, fill);
/** Where each place is, in the cutaway of his house. */
const AT: Record<Slot, readonly [number, number]> = { wall: [-31, -51], sill: [10, -36], ceiling: [33, -70], corner: [33, -5], rug: [6, -8], blanket: [-31, -16], shelf: [-73, -47] };
const rug = (p: Pen, a: number, b: number, c: number): void => { p.oval(0, 0, 44, 8, a).oval(0, 0, 34, 5.5, b).oval(0, 0, 24, 3.5, c); };
const cover = (p: Pen, colour: number): Pen => p.soft(-23, -6, 46, 13, 5, colour);

export const LOOKS: Record<string, (p: Pen) => void> = {
  fishdrawing: (p) => p.soft(-13, -10, 26, 20, 1, C.cream).oval(-1, 0, 7, 3.4, BLUE).poly([[5, 0], [10, -3.4], [10, 3.4]], BLUE),
  map: (p) => frame(p, 0xe9ddb4).curve([[-10, 4], [-3, 0], [2, 3], [10, -4]], 1.6, C.pathEdge).oval(-5, -4, 3, 2, C.moss).oval(6, 4, 2.6, 1.8, BLUE).oval(1, -1, 1.4, 1.4, C.red),
  buttons: (p) => { frame(p, C.plumDark); [C.red, C.cream, C.mustard, BLUE, C.pink, C.moss].forEach((c, i) => p.oval(-7 + (i % 3) * 7, -4 + Math.floor(i / 3) * 8, 2.6, 2.6, c)); },
  leafwreath: (p) => { for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; p.oval(Math.cos(a) * 9, Math.sin(a) * 9, 4, 2.4, [0xc8553a, 0xd9893a, 0xe0ad45][i % 3]!, 1, a + 1); } },
  snowflake: (p) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const [x, y] = [Math.cos(a), Math.sin(a)]; p.line([[0, 0], [x * 11, y * 11]], 2, 0xffffff).line([[x * 6 - y * 3, y * 6 + x * 3], [x * 8, y * 8], [x * 6 + y * 3, y * 6 - x * 3]], 1.4, 0xffffff); } },
  oldkite: (p) => p.poly([[0, -13], [9, -2], [0, 11], [-9, -2]], C.red).poly([[0, -13], [9, -2], [0, -2]], C.mustard).line([[0, -13], [0, 11]], 1, C.timberDark).curve([[0, 11], [5, 15], [1, 19], [6, 23]], 1.2, C.plum),
  ribbon: (p) => p.poly([[-5, 2], [0, 5], [-2, 16], [-9, 13]], C.red).poly([[5, 2], [0, 5], [2, 16], [9, 13]], C.red).oval(0, -2, 9, 9, C.red).oval(0, -2, 6.4, 6.4, C.mustard).curve([[-3, -2], [0, -4], [3, -2]], 1.4, C.ink),
  copperpan: (p) => p.oval(-1, 2, 9.5, 9, 0xc9743f).oval(-1, 2, 7, 6.6, 0xe39a62).line([[5, -4], [12, -11]], 3.4, C.timberDark),
  wrongclock: (p) => p.oval(0, 0, 11, 11, C.timber).oval(0, 0, 8.8, 8.8, C.cream).line([[0, 0], [5.4, 1.6]], 1.6, C.ink).line([[0, 0], [1.6, 3.8]], 2, C.ink),
  jamjar: (p) => { for (const [x, c] of [[-4, C.pink], [0, C.mustard], [4, C.cream]] as const) p.line([[x * 0.4, -5], [x, -13]], 1.1, C.leaf).oval(x, -14, 2.6, 2.4, c); p.soft(-4, -8, 8, 8, 2, 0xcfe4e6, 0.9); },
  candle: (p) => p.soft(-4, -5, 8, 5, 1.5, C.plum).soft(-1.6, -11, 3.2, 7, 1, C.cream).oval(0, -13, 1.6, 2.6, C.window),
  toyboat: (p) => p.poly([[-8, -5], [8, -5], [5, 0], [-5, 0]], C.red).line([[0, -5], [0, -16]], 1.3, C.timberDark).poly([[1, -15], [8, -7], [1, -7]], C.cream),
  bottles: (p) => { [C.moss, BLUE, C.timber].forEach((c, i) => p.soft(-10 + i * 7, -8, 6, 8, 2, c, 0.9).soft(-8.4 + i * 7, -12, 2.8, 5, 1, c, 0.9)); },
  brasslamp: (p) => p.oval(0, -1, 5, 1.6, C.mustardDark).line([[0, -1], [0, -8]], 1.8, C.mustardDark).poly([[-6, -8], [-3.4, -14], [3.4, -14], [6, -8]], C.window),
  cactus: (p) => p.soft(-4.4, -5, 8.8, 5, 1.2, 0xc8734a).oval(0, -9, 3.6, 5.4, C.leafDark).oval(-4, -9, 1.6, 2.6, C.leafDark).oval(1, -14.6, 2, 1.6, C.pink),
  songbird: (p) => p.oval(0, -4.6, 5.6, 4, BLUE).oval(-4.6, -8.4, 3, 2.8, BLUE).poly([[-7, -8.8], [-10.4, -7.8], [-7, -7]], C.mustard).oval(-5, -9, 0.7, 0.7, C.ink).poly([[4, -5.4], [10, -8], [9, -3]], C.red),
  paperstars: (p) => { for (const [x, y] of [[-14, 14], [-2, 8], [10, 16]] as const) { p.line([[x, 0], [x, y]], 0.8, C.cream, 0.8); p.poly(Array.from({ length: 10 }, (_, i): [number, number] => { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2; const r = i % 2 ? 2 : 4.6; return [x + Math.cos(a) * r, y + 3 + Math.sin(a) * r]; }), C.window); } },
  sticksmobile: (p) => p.line([[0, 0], [0, 6]], 1, C.cream).line([[-13, 7], [13, 5]], 1.8, C.timber).line([[-12, 7], [-12, 14]], 0.8, C.cream).line([[12, 5], [12, 11]], 0.8, C.cream).oval(-12, 16, 3, 3, C.red).oval(12, 13, 2.6, 2.6, C.mustard).line([[0, 6], [0, 16]], 0.8, C.cream).oval(0, 18, 2.2, 3.2, C.moss),
  lantern: (p) => { p.line([[0, 0], [0, 6]], 1, C.ink).soft(-6, 6, 12, 13, 2.5, 0x8b929c).poly([[-6, 7], [0, 2], [6, 7]], 0x6d747f); for (const [x, y] of [[-3, 10], [0, 13], [3, 10], [-3, 16], [3, 16]] as const) p.oval(x, y, 1.2, 1.2, C.window); },
  herbs: (p) => { p.line([[-15, 1], [15, 1]], 1.4, C.timberDark); for (const x of [-10, 0, 10]) { p.line([[x, 1], [x, 6]], 1, C.timberDark); for (const k of [-3, 0, 3]) p.line([[x, 5], [x + k, 16]], 2.2, k ? C.leaf : C.leafDark); } },
  glassball: (p) => p.line([[0, 0], [0, 7]], 1, C.timberDark).oval(0, 14, 7.4, 7.4, 0x6fae94, 0.95).oval(-2.4, 11.4, 2, 1.6, 0xd8f0e2, 0.8).curve([[-7, 12], [0, 16], [7, 12]], 0.9, C.timberDark).curve([[-3, 7.4], [-3, 14], [-1, 21]], 0.9, C.timberDark).curve([[3, 7.4], [3, 14], [1, 21]], 0.9, C.timberDark),
  stool: (p) => p.line([[-6, -11], [-8, 0]], 2.2, C.timberDark).line([[6, -11], [8, 0]], 2.2, C.timberDark).line([[0, -11], [0, 1]], 2.2, C.timberDark).oval(0, -12, 9.5, 3, C.wall),
  basket: (p) => p.curve([[-7, -9], [0, -17], [7, -9]], 1.8, C.timberDark).poly([[-9, -10], [9, -10], [7, 0], [-7, 0]], 0xc79a5e).line([[-8.4, -6.6], [8.4, -6.6]], 1, C.timberDark, 0.6).line([[-7.8, -3.4], [7.8, -3.4]], 1, C.timberDark, 0.6).oval(-3, -11, 3, 2.4, C.red).oval(3, -11, 3, 2.2, BLUE),
  stoneheap: (p) => p.oval(-5, -3, 5.4, 3.8, C.stoneDark).oval(5, -3, 5.4, 3.6, C.stone).oval(0, -8, 4.8, 3.4, C.stone).oval(1, -12.4, 3, 2.4, C.stoneDark),
  crust: (p) => p.line([[0, 0], [0, -8]], 2.4, C.timberDark).oval(0, 0, 6, 1.8, C.timberDark).soft(-8, -10, 16, 2.6, 1, C.timber).oval(0, -13.4, 7.4, 4.4, 0xc07f3e).curve([[-4, -15], [0, -12.4], [4, -15]], 1.3, 0xefc888),
  bookstack: (p) => { [C.red, BLUE, C.mustard, C.moss, C.plum].forEach((c, i) => p.soft(-9 + (i % 2) * 2, -4 - i * 4, 16 - (i % 3), 3.8, 0.8, c)); },
  potplant: (p) => { for (const [x, y] of [[-9, -20], [9, -21], [-4, -27], [5, -28], [0, -18]] as const) p.line([[0, -8], [x, y]], 1.4, C.leafDark).oval(x, y, 5, 3, x > 0 ? C.leaf : C.leafDark, 1, x > 0 ? -0.6 : 0.6); p.poly([[-6.4, -9], [6.4, -9], [5, 0], [-5, 0]], 0xc8734a); },
  drum: (p) => { p.poly([[-9, -12], [9, -12], [8, 0], [-8, 0]], C.red); for (let i = 0; i < 4; i++) p.line([[-8 + i * 4.4, -11], [-5.8 + i * 4.4, -1], [-3.6 + i * 4.4, -11]], 1, C.cream); p.oval(0, -12, 9, 3, C.cream).line([[4, -14], [12, -19]], 1.5, C.timberDark); },
  roundrug: (p) => rug(p, C.red, C.cream, C.red),
  stripedrug: (p) => { p.soft(-42, -6.5, 84, 13, 3, C.ink); for (let i = 0; i < 7; i++) p.soft(-40 + i * 11.6, -6, 9, 12, 1.5, [C.stone, C.red, C.cream, BLUE, C.mustard, C.plum, C.stone][i]!); },
  mossrug: (p) => { rug(p, C.leafDark, C.leaf, C.leafLight); for (const x of [-30, -16, 4, 18, 31]) p.oval(x, x % 4, 1.6, 1, C.cream); },
  moonrug: (p) => p.oval(0, 0, 44, 8, 0x3f3a63).oval(0, 0, 14, 4.6, C.window).oval(5, -1, 11, 3.6, 0x3f3a63).oval(-28, 1, 1.4, 1, C.cream).oval(28, -2, 1.6, 1.1, C.cream).oval(22, 3, 1.1, 0.8, C.cream).oval(-22, -3, 1.2, 0.9, C.cream),
  searug: (p) => { p.oval(0, 0, 44, 8, BLUE); for (const y of [-3, 1, 5]) p.curve(Array.from({ length: 9 }, (_, i): [number, number] => [-28 + i * 7, y + (i % 2 ? -1.2 : 1.2)]), 1.2, 0xd6ecef); },
  blueblanket: (p) => { cover(p, BLUE); },
  patchquilt: (p) => { cover(p, C.plum); for (let i = 0; i < 8; i++) p.rect(-20 + (i % 4) * 10, -5 + Math.floor(i / 4) * 6, 9, 5, [C.red, C.mustard, C.moss, C.cream, C.pink, BLUE, C.mustard, C.red][i]!); },
  starblanket: (p) => { cover(p, 0x3b3a66); for (const [x, y] of [[-17, -2], [-9, 3], [-2, -2], [7, 2], [14, -3], [18, 3]] as const) p.oval(x, y, 1.2, 1.2, C.window); },
  mustardblanket: (p) => { cover(p, C.mustard); for (let i = 0; i < 9; i++) p.line([[-20 + i * 5, -4], [-18 + i * 5, 5]], 1, C.mustardDark); },
  plank: (p) => { p.soft(-14, 0, 28, 3, 1, C.timberDark).line([[-10, 3], [-10, 6]], 1.6, C.timberDark).line([[10, 3], [10, 6]], 1.6, C.timberDark); },
};

/** Draws everything he has put where he wants it. */
export function furnished(p: Pen, s: SimState): void {
  for (const slot of ['wall', 'shelf', 'sill', 'ceiling', 'rug', 'blanket', 'corner'] as const satisfies readonly Slot[]) {
    const at = s.growth.home.set[slot];
    if (!at) continue;
    p.save().move(...AT[slot]);
    LOOKS[furniture(at.id).id]!(p);
    if (slot === 'shelf') keepsakes(s).forEach((id, i) => { p.save().move(-9 + i * 6.4, 0).scale(0.42); piece(p, thingOf(id), alive(thingOf(id))); p.restore(); });
    p.restore();
  }
  // The pillow goes over the covers.
  p.poly(ovalPoints(-68, -23, 10, 6), 0xffffff);
}
export const roomKey = (s: SimState): string => `${SLOTS.map((k) => s.growth.home.set[k]?.id ?? '').join()} ${keepsakes(s).join()}`;
