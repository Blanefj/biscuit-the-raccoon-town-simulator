import type { Building } from '../sim/spots';
import { C, mix } from './palette';
import { softPoints, type Pen } from './pen';

/** Cutaway rooms shown in place of the front wall while Biscuit is indoors. Same origin as the building. */
function box(p: Pen, w: number, h: number, wall: number, floor: number): void {
  const x = -w / 2 + 9;
  p.rect(x, -h, w - 18, h - 2, wall);
  for (let i = 0; i < (w - 18) / 14; i++) p.line([[x + 7 + i * 14, -h], [x + 7 + i * 14, -22]], 1.5, mix(wall, C.cream, 0.35), 0.5);
  p.rect(x, -22, w - 18, 22, floor);
  for (const y of [-15, -8]) p.line([[x, y], [x + w - 18, y]], 1.2, C.timberDark, 0.35);
  p.line([[x, -22], [x + w - 18, -22]], 3, C.timberDark, 0.6);
  p.rect(x, -h, w - 18, 9, C.ink, 0.2);
}

export const ROOMS: Record<Building, (p: Pen) => void> = {
  house: (p) => {
    box(p, 188, 70, 0xc9b27c, C.timber);
    // Bed, unmade. The rug, the covers and whatever he has hung up are his to change, and `furnish.ts` draws them.
    p.soft(-82, -34, 6, 32, 2, C.timberDark).soft(-80, -16, 72, 13, 3, C.timberDark).soft(-78, -21, 70, 11, 5, C.cream);
    // Window and pantry shelves.
    p.outline(softPoints(-6, -62, 32, 26, 4), 4, C.timberDark).soft(-6, -62, 32, 26, 4, 0x8fb7bd).line([[10, -62], [10, -36]], 2, C.timberDark);
    for (const y of [-55, -40]) {
      p.soft(46, y, 40, 4, 1, C.timberDark);
      [C.red, C.mustard, C.moss, C.plum].forEach((c, i) => p.soft(49 + i * 9, y - 9 + (i % 2) * 2, 7, 9 - (i % 2) * 2, 2, c));
    }
    p.soft(50, -28, 34, 22, 2, C.timberDark).soft(52, -26, 14, 18, 1, C.wallShade).soft(68, -26, 14, 18, 1, C.wallShade);
  },
  library: (p) => {
    box(p, 234, 104, 0x7a6b92, C.timber);
    for (const [x, w] of [[-104, 30], [-28, 66], [70, 34]] as const) {
      p.soft(x, -94, w, 72, 2, C.timberDark);
      for (let r = 0; r < 4; r++) {
        p.rect(x + 3, -90 + r * 17, w - 6, 14, 0x3f3350);
        for (let i = 0; i * 5 < w - 11; i++) p.soft(x + 4 + i * 5, -89 + r * 17 + ((i * 3 + r) % 4), 4, 13 - ((i * 3 + r) % 4), 1, [C.red, C.mustard, C.moss, 0x5b8291, C.cream, C.pink][(i * 5 + r * 3) % 6]!);
      }
    }
    p.oval(-60, -7, 42, 8, C.mustardDark, 0.8);
    p.soft(-84, -44, 44, 38, 10, C.redDark).soft(-80, -22, 38, 14, 5, C.red);
    p.line([[-96, -6], [-96, -62]], 2.5, C.ink).poly([[-106, -56], [-101, -70], [-91, -70], [-86, -56]], C.window);
    p.soft(44, -30, 40, 5, 2, C.timberDark).line([[50, -26], [48, -4]], 3, C.timberDark).line([[78, -26], [80, -4]], 3, C.timberDark).poly([[48, -32], [64, -35], [80, -32], [80, -38], [64, -41], [48, -38]], C.cream);
  },
  // What is on the shelves changes, so the pieces themselves are drawn by the town.
  museum: (p) => {
    box(p, 234, 104, 0x5f7f86, C.timber);
    for (const y of [-78, -56, -34]) p.soft(-98, y, 196, 4, 1, C.timberDark);
    p.oval(0, -8, 60, 8, C.mustardDark, 0.7);
    p.soft(-34, -26, 40, 5, 2, C.timber).line([[-28, -22], [-30, -4]], 3, C.timberDark).line([[0, -22], [2, -4]], 3, C.timberDark);
  },
  cafe: (p) => {
    box(p, 200, 72, 0x9cc0b4, C.timber);
    p.soft(12, -34, 76, 30, 3, C.timberDark).soft(8, -39, 84, 7, 3, C.wall);
    p.soft(20, -56, 22, 17, 4, C.stoneDark).oval(31, -58, 8, 4, C.red);
    for (let i = 0; i < 3; i++) p.oval(56 + i * 12, -42, 5, 3.5, i % 2 ? 0xe9b368 : 0xd9964c);
    p.soft(16, -66, 70, 3, 1, C.timberDark);
    for (let i = 0; i < 5; i++) p.soft(20 + i * 13, -73, 7, 7, 2, [C.red, C.cream, C.mustard, C.plum, C.cream][i]!);
    p.outline(softPoints(-46, -62, 30, 28, 4), 4, C.timberDark).soft(-46, -62, 30, 28, 4, 0x8fb7bd);
    p.line([[-80, -4], [-80, -22]], 4, C.timberDark).oval(-80, -23, 14, 5, C.timber).soft(-85, -31, 7, 7, 2, C.red);
  },
};
