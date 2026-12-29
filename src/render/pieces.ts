import { thingOf, THINGS, type Look, type Thing } from '../sim/things';
import type { SimState } from '../sim/state';
import { C } from './palette';
import type { Pen } from './pen';

/** Every sort of thing, small enough for a shelf: about 16 across and 12 high, standing on the origin. */
const DRAW: Record<Look, (p: Pen, a: number, b: number) => void> = {
  fish: (p, a, b) => p.oval(-1, -6, 6, 3.2, a).poly([[4, -6], [9, -9], [9, -3]], a).oval(-4, -6.6, 0.8, 0.8, C.ink).line([[0, -9], [3, -9.6]], 1.4, b),
  round: (p, a, b) => p.oval(-1, -6, 6, 4.4, a).poly([[4, -6], [9, -10], [9, -2]], a).oval(-4.4, -6.8, 0.8, 0.8, C.ink).line([[-1, -9.6], [-1, -3]], 1.2, b, 0.7).line([[2, -9], [2, -3.4]], 1.2, b, 0.7),
  long: (p, a, b) => p.curve([[-9, -5], [-3, -7], [3, -4.4], [9, -6.6]], 3.4, a).oval(-8, -5.6, 0.8, 0.8, C.ink).line([[-2, -8.4], [4, -6.6]], 1.1, b),
  wings: (p, a, b) => p.oval(-4, -8, 4.4, 4, a, 1, 0.5).oval(4, -8, 4.4, 4, a, 1, -0.5).oval(-3, -3.6, 3, 2.8, a).oval(3, -3.6, 3, 2.8, a).oval(-5, -8.4, 1.5, 1.5, b).oval(5, -8.4, 1.5, 1.5, b).line([[0, -10], [0, -2]], 1.5, C.ink),
  dragon: (p, a, b) => p.oval(-4.6, -8, 5, 1.6, b, 0.9, 0.2).oval(4.6, -8, 5, 1.6, b, 0.9, -0.2).oval(-4, -5.6, 4.4, 1.4, b, 0.9, -0.2).oval(4, -5.6, 4.4, 1.4, b, 0.9, 0.2).line([[0, -10], [0, 0]], 2, a).oval(0, -10, 1.8, 1.8, a),
  beetle: (p, a, b) => { for (const x of [-1, 1]) for (const y of [-7, -4.6, -2.4]) p.line([[x * 3, y], [x * 6.6, y + 1]], 1, C.ink); p.oval(0, -4.8, 4.4, 4.6, a).oval(0, -9.6, 2.2, 1.8, b).line([[0, -9], [0, -0.6]], 1, b); },
  hopper: (p, a, b) => p.oval(0, -4.6, 6.4, 2.2, a, 1, -0.15).line([[2, -4], [5, -10], [8, -0.4]], 1.5, b).line([[-3, -3.4], [-4, -0.4]], 1.1, b).oval(-5.4, -5.2, 1.9, 1.8, a),
  spider: (p, a, b) => { for (const x of [-1, 1]) for (const y of [-2, 0, 2]) p.line([[0, -5], [x * 5, -7 + y * 1.4], [x * 8, -3 + y * 1.4]], 0.9, C.ink); p.oval(0, -4.4, 3.4, 3.2, a).oval(0, -8, 2, 1.8, a).oval(0, -4.4, 1.1, 1.6, b); },
  spiral: (p, a, b) => p.oval(0, -6, 6, 5.8, a).curve([[5, -6], [0, -1.6], [-4, -6], [0, -9.4], [2.8, -6], [0, -4.4]], 1.3, b),
  coil: (p, a, b) => { p.oval(0, -6.4, 6.6, 6.4, a); for (let i = 0; i < 10; i++) { const r = (i / 10) * Math.PI * 2; p.line([[Math.cos(r) * 3.4, -6.4 + Math.sin(r) * 3.2], [Math.cos(r) * 6, -6.4 + Math.sin(r) * 5.8]], 0.9, b); } p.oval(0, -6.4, 2.6, 2.4, b); },
  cone: (p, a, b) => p.poly([[-7, -2], [7, -4.6], [6, -0.6], [-6, -0.8]], a).line([[2, -3.6], [2.6, -0.8]], 1, b).line([[-2, -2.8], [-1.6, -0.8]], 1, b).oval(6, -2.6, 1.8, 2.1, b),
  clam: (p, a, b) => { p.oval(0, -4.6, 7, 4.4, a); for (const x of [-4, 0, 4]) p.line([[0, -0.8], [x, -8]], 0.9, b); },
  trilobite: (p, a, b) => { p.oval(0, -5.6, 4.4, 5.6, a); for (const y of [-8, -6, -4, -2]) p.line([[-3.6, y], [3.6, y]], 1, b); p.line([[0, -10], [0, -1]], 1, b); },
  leaf: (p, a, b) => { p.soft(-7, -11, 14, 11, 3, a).line([[0, -1.6], [0, -9.6]], 1.1, b); for (const y of [-3, -5.4, -7.6]) p.line([[-4, y - 1.6], [0, y], [4, y - 1.6]], 1, b); },
  star: (p, a, b) => { p.oval(0, -5, 6.6, 5, a); for (let i = 0; i < 5; i++) { const r = -Math.PI / 2 + (i / 5) * Math.PI * 2; p.line([[0, -5.4], [Math.cos(r) * 4.6, -5.4 + Math.sin(r) * 3.6]], 1.2, b); } },
  tooth: (p, a, b) => p.poly([[-5, -10], [5, -10], [0, 0]], a).line([[-5.4, -10], [5.4, -10]], 2.4, b),
  gem: (p, a, b) => p.poly([[-6, -5], [-3, -10], [4, -9.6], [6.6, -4], [2, -0.4], [-4, -0.6]], a).oval(0, -5, 1.6, 1, b).line([[-1.6, -6.6], [1.6, -3.4]], 0.7, b),
  print: (p, a, b) => { p.soft(-8, -11, 16, 11, 3, a).oval(0, -3.6, 3.2, 2.4, b); for (const x of [-3.4, 0, 3.4]) p.oval(x, -7.6, 1.2, 2, b); },
};
/** One piece. A drawing of something alive has a bit of paper behind it. */
export function piece(p: Pen, t: Thing, paper: boolean): void {
  if (paper) p.soft(-10.5, -13.5, 21, 14, 1.5, C.cream);
  DRAW[t.look](p, t.colour, t.mark);
}
/** Everything in the museum, on its own bit of its own shelf. */
export function shelves(p: Pen, s: SimState): void {
  const have = new Set(s.growth.museum.pieces.map((x) => x.id));
  THINGS.forEach((t, i) => {
    if (!have.has(t.id)) return;
    const row = Math.floor(i / 16);
    p.save().move(-92 + (i % 16) * 12.3, -78 + row * 22).scale(0.56);
    piece(p, thingOf(t.id), t.kind === 'fish' || t.kind === 'bug');
    p.restore();
  });
}
