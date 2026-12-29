import type { Season } from '../sim/calendar';
import { BLOSSOM, C, mix, TURNED, YEAR } from './palette';
import { smooth, softPoints, type P, type Pen } from './pen';

/** Everything here is drawn around the centre of the object's base: y = 0 is the ground, up is negative. */
export interface Glow { x: number; y: number; r: number; power: number; lamp?: boolean }
export interface Drawing { day: (p: Pen) => void; lit?: (p: Pen) => void; /** What snow does to it. */ snow?: (p: Pen) => void; glows: Glow[]; chimney?: P }

interface Shell { w: number; wall: number; roof: number; color: number; dark: number; walls?: number; inset?: number; rows?: number }
interface Win { x: number; y: number; w: number; h: number; round?: boolean }

function shell(p: Pen, s: Shell): void {
  const h = s.w / 2;
  const walls = s.walls ?? C.wall;
  p.poly([[-h + 4, 0], [h - 4, 0], [h + 40, 11], [h + 36, 20], [-h + 20, 14]], C.ink, 0.13);
  p.poly([[-h, 0], [-h + 3, -s.wall - 4], [h - 3, -s.wall - 4], [h, 0]], walls);
  p.poly([[h - 26, 0], [h - 24, -s.wall], [h - 3, -s.wall], [h, 0]], C.wallShade, 0.5);
  // Uneven stone footing.
  for (let i = 0, x = -h; x < h - 4; i++) {
    const w = Math.min(h - x, 15 + ((i * 7) % 9));
    p.soft(x + 0.6, -9 - (i % 3), w - 1.2, 10 + (i % 3), 3, i % 2 ? C.stone : C.stoneDark);
    x += w;
  }
  for (const x of [-h + 5, h - 5]) p.line([[x, -10], [x * 0.985, -s.wall]], 6, C.timber);
}

function roof(p: Pen, s: Shell): void {
  const h = s.w / 2;
  const eave = -s.wall + 8;
  const top = -s.wall - s.roof;
  const inset = s.inset ?? 24;
  p.poly([[-h + 2, eave - 4], [h - 2, eave - 4], [h - 2, eave + 9], [-h + 2, eave + 9]], C.ink, 0.16);
  const edge = (t: number): P => {
    // t runs 0 at the ridge to 1 at the eave; the slope kicks out slightly at the bottom.
    const spread = h - inset + (inset + 15) * (t * 0.7 + t * t * 0.3);
    return [spread, top + (eave - top) * t];
  };
  const right = [0, 0.25, 0.5, 0.75, 1].map(edge);
  const sag = 5;
  const outline = [
    ...smooth([[-right[0]![0], top], [0, top + sag], [right[0]![0], top]], false),
    ...right.slice(1),
    ...smooth([[right[4]![0], eave], [0, eave + sag], [-right[4]![0], eave]], false),
    ...right.slice(0, 4).reverse().map(([x, y]): P => [-x, y]),
  ];
  p.poly(outline, s.color);
  const rows = s.rows ?? 5;
  for (let i = 1; i <= rows; i++) {
    const t = i / rows;
    const [x, y] = edge(t);
    const n = Math.round((x * 2) / 17);
    for (let k = 0; k < n; k++) {
      const u = (k + (i % 2 ? 0.5 : 0)) / n;
      if (u >= 1) continue;
      const cx = -x + 2 * x * u;
      const cy = y + sag * (1 - (2 * u - 1) ** 2);
      const wide = (2 * x) / n;
      if (cx + wide > x + 2) continue;
      if ((k * 7 + i * 5) % 6 === 0) p.poly([[cx, cy - 9], [cx + wide, cy - 9], [cx + wide * 0.9, cy], [cx + wide * 0.1, cy]], mix(s.color, C.cream, 0.22), 0.6);
      p.curve([[cx, cy - 2.6], [cx + wide / 2, cy], [cx + wide, cy - 2.6]], 1.6, s.dark, 0.6);
    }
  }
  p.curve([[-right[0]![0], top], [0, top + sag], [right[0]![0], top]], 7, s.dark);
  p.curve([[-right[4]![0], eave], [0, eave + sag], [right[4]![0], eave]], 4, s.dark);
}

const SNOW = 0xf6f9fc;
const SNOW_SHADE = 0xccd8e6;
/** Snow along the top half of a roof, slipping a little, and a line of it on the gutter. */
function snowy(s: Shell, front?: (p: Pen) => void): (p: Pen) => void {
  return (p) => {
    const h = s.w / 2;
    const eave = -s.wall + 8;
    const top = -s.wall - s.roof;
    const inset = s.inset ?? 24;
    const edge = (t: number): P => [h - inset + (inset + 15) * (t * 0.7 + t * t * 0.3), top + (eave - top) * t];
    const lip = (t: number, lift: number): P[] => {
      const [x, y] = edge(t);
      const n = 9;
      return Array.from({ length: n + 1 }, (_, i): P => [-x + (2 * x * i) / n, y + lift + (i % 2 ? 9 : -3) + ((i * 7) % 5)]);
    };
    const [x0, y0] = edge(0);
    const [x1] = edge(0.58);
    const cap = (lift: number): P[] => [...smooth([[-x0 - 3, y0 - 3], [0, y0 - 5], [x0 + 3, y0 - 3]], false), ...smooth(lip(0.58, lift).reverse(), false)];
    p.poly(cap(5), SNOW_SHADE).poly(cap(0), SNOW);
    const [x2, y2] = edge(1);
    p.curve([[-x2 + 2, y2 - 3], [-x1 * 0.5, y2 + 1], [0, y2 + 2], [x1 * 0.5, y2 + 1], [x2 - 2, y2 - 3]], 6, SNOW);
    for (let i = 0; i < 9; i++) { const x = -x2 + 12 + i * ((x2 * 2 - 24) / 8); const l = 6 + ((i * 5) % 9); p.poly([[x - 2, y2 + 1], [x + 2, y2 + 1], [x, y2 + 1 + l]], 0xdcebf4, 0.9); }
    front?.(p);
  };
}
/** Snow sitting on something flat. */
export const drift = (p: Pen, x: number, y: number, w: number, h = 5): void => { p.oval(x, y + 1.5, w / 2, h, SNOW_SHADE).oval(x, y, w / 2, h, SNOW); };

function chimney(p: Pen, x: number, y: number, h: number): void {
  p.soft(x - 10, y - h, 20, h, 2, C.stoneDark);
  for (let i = 0; i < h / 9; i++) p.soft(x - 9 + (i % 2) * 8, y - h + 3 + i * 9, 10, 7, 2, C.stone);
  p.soft(x - 13, y - h - 5, 26, 8, 3, C.timberDark);
}

const panePoints = (w: Win): P[] =>
  w.round ? softPoints(w.x - w.w / 2, w.y - w.h, w.w, w.h, Math.min(w.w, w.h) / 2) : softPoints(w.x - w.w / 2, w.y - w.h, w.w, w.h, 4);

function windows(p: Pen, list: readonly Win[], glass: number, frame: boolean): void {
  for (const w of list) {
    if (frame) {
      p.outline(panePoints(w), 6, C.timber);
      if (!w.round) p.soft(w.x - w.w / 2 - 6, w.y + 1, w.w + 12, 5, 2, C.timberDark);
    }
    p.poly(panePoints(w), glass);
    if (frame) p.poly([[w.x - w.w * 0.3, w.y - 3], [w.x + w.w * 0.05, w.y - w.h + 3], [w.x + w.w * 0.25, w.y - w.h + 3], [w.x - w.w * 0.1, w.y - 3]], 0xffffff, 0.25);
    p.line([[w.x, w.y - 1], [w.x, w.y - w.h + 1]], 2, C.timber).line([[w.x - w.w / 2 + 1, w.y - w.h / 2], [w.x + w.w / 2 - 1, w.y - w.h / 2]], 2, C.timber);
  }
}

function flowerBox(p: Pen, x: number, y: number, w: number, bloom: number): void {
  for (let i = 0; i < w / 6; i++) p.oval(x - w / 2 + 4 + i * 6, y - 2 - (i % 2) * 3, 5, 4.5, i % 3 ? C.leaf : C.leafDark);
  for (let i = 0; i < w / 9; i++) p.oval(x - w / 2 + 5 + i * 9, y - 5 - (i % 2) * 3, 2.6, 2.6, bloom);
  p.soft(x - w / 2, y, w, 7, 2, C.timber);
}

function door(p: Pen, x: number, w: number, h: number, color: number): void {
  p.poly([...softPoints(x - w / 2 - 4, -h - 4, w + 8, h + 14, w / 2)].filter(([, y]) => y <= 0).concat([[x - w / 2 - 4, 0]], []), C.timberDark);
  p.poly([...softPoints(x - w / 2, -h, w, h + 10, w / 2 - 1)].filter(([, y]) => y <= 0).concat([[x - w / 2, 0]]), color);
  for (const k of [-0.18, 0.18]) p.line([[x + w * k, -2], [x + w * k, -h + 8]], 1.4, C.ink, 0.25);
  p.oval(x + w * 0.3, -h * 0.42, 2.4, 2.4, C.mustard);
  p.soft(x - w / 2 - 8, -2, w + 16, 7, 3, C.stone);
}

function awning(p: Pen, x: number, y: number, w: number, drop: number, a: number, b: number): void {
  const n = Math.round(w / 15);
  const step = w / n;
  p.poly([[x - w / 2 + 3, y + drop], [x + w / 2 - 3, y + drop], [x + w / 2 - 6, y + drop + 9], [x - w / 2 + 6, y + drop + 9]], C.ink, 0.16);
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? b : a;
    const x0 = x - w / 2 + i * step;
    const topAt = (u: number) => x + (u - x) * 0.9;
    p.poly([[topAt(x0), y], [topAt(x0 + step), y], [x0 + step, y + drop], [x0, y + drop]], c);
    p.oval(x0 + step / 2, y + drop, step / 2, 5, c);
  }
}

function sign(p: Pen, x: number, y: number, color: number, icon: (p: Pen) => void): void {
  p.line([[x - 12, y - 17], [x + 14, y - 17]], 3, C.timberDark).line([[x - 7, y - 17], [x - 7, y - 10]], 1.5, C.ink).line([[x + 7, y - 17], [x + 7, y - 10]], 1.5, C.ink);
  p.oval(x, y + 3, 17, 15, C.timberDark).oval(x, y + 3, 14.5, 12.5, color);
  p.save().move(x, y + 3);
  icon(p);
  p.restore();
}

const GLASS = 0x8fb7bd;
function lit(list: readonly Win[]): (p: Pen) => void {
  return (p) => windows(p, list, C.window, false);
}
const glowOf = (list: readonly Win[]): Glow[] =>
  list.map((w) => ({ x: w.x, y: w.y - w.h / 2, r: Math.max(w.w, w.h) * 1.5 + 46, power: 0.95 }));

export function house(): Drawing {
  const s: Shell = { w: 188, wall: 74, roof: 82, color: C.moss, dark: C.mossDark, inset: 34 };
  const wins: Win[] = [{ x: -52, y: -22, w: 38, h: 32 }, { x: 0, y: -112, w: 26, h: 26, round: true }];
  const attic = (p: Pen): void => {
    p.poly(smooth([[-25, -92], [-23, -118], [0, -140], [23, -118], [25, -92]], false), C.wall);
    p.curve([[-32, -96], [-20, -126], [0, -145], [20, -126], [32, -96]], 8, C.mossDark);
  };
  return {
    snow: snowy(s, (p) => { attic(p); windows(p, wins.slice(1), GLASS, true); p.curve([[-33, -101], [-21, -131], [0, -150], [21, -131], [33, -101]], 4, SNOW); }),
    chimney: [-58, -190], glows: glowOf(wins), lit: lit(wins),
    day: (p) => {
      chimney(p, -58, -132, 52);
      shell(p, s);
      roof(p, s);
      // One attic window, and a patch he never got round to finishing.
      attic(p);
      p.poly([[48, -118], [72, -114], [69, -95], [46, -99]], C.mustard).line([[50, -108], [68, -105]], 1.5, C.mustardDark);
      windows(p, wins, GLASS, true);
      flowerBox(p, -52, -17, 48, C.red);
      door(p, 40, 42, 54, C.red);
      // Mailbox, stuffed.
      p.line([[108, 6], [108, -20]], 5, C.timber).soft(95, -36, 28, 18, 7, C.plum).poly([[98, -36], [112, -44], [118, -36]], C.cream).poly([[106, -36], [119, -42], [122, -35]], 0xffffff);
      p.soft(-90, -16, 22, 18, 3, C.timber).oval(-79, -17, 11, 4, C.timberDark).oval(-82, -19, 4, 4, C.red).oval(-75, -19, 4, 4, C.mustard);
    },
  };
}

export function library(): Drawing {
  const s: Shell = { w: 234, wall: 112, roof: 78, color: C.plum, dark: C.plumDark, inset: 20 };
  const wins: Win[] = [-84, 84].flatMap((x): Win[] => [{ x, y: -20, w: 34, h: 36 }, { x, y: -70, w: 34, h: 28 }]);
  wins.push({ x: 0, y: -136, w: 36, h: 36, round: true }, { x: 0, y: -80, w: 40, h: 22 });
  const gable = (p: Pen): void => {
    p.poly([[-46, -104], [-46, -118], [0, -182], [46, -118], [46, -104]], C.cream);
    p.line([[-56, -110], [0, -186], [56, -110]], 10, C.plumDark);
    p.oval(0, -190, 6, 6, C.mustard);
    windows(p, wins.slice(4, 5), GLASS, true);
  };
  return {
    snow: snowy(s, (p) => { gable(p); p.line([[-58, -112], [0, -193], [58, -112]], 5, SNOW); }),
    glows: glowOf(wins), lit: lit(wins),
    day: (p) => {
      shell(p, s);
      roof(p, s);
      p.poly([[-46, 0], [-46, -118], [0, -182], [46, -118], [46, 0]], C.cream);
      p.line([[-56, -110], [0, -186], [56, -110]], 10, C.plumDark);
      p.oval(0, -190, 6, 6, C.mustard);
      windows(p, wins, GLASS, true);
      door(p, 0, 46, 62, C.plum);
      // A book over the door.
      p.poly([[-15, -73], [0, -70], [15, -73], [15, -64], [0, -60], [-15, -64]], C.red);
      for (const x of [-34, 34]) p.soft(x - 4, -58, 8, 58, 3, C.wallShade);
      for (const x of [-78, 78]) for (let i = 0; i < 5; i++) p.oval(x - 16 + i * 8, -4 - (i % 2) * 5, 9, 9, i % 2 ? C.leaf : C.leafDark);
    },
  };
}

export function bakery(): Drawing {
  const s: Shell = { w: 212, wall: 78, roof: 76, color: C.red, dark: C.redDark, inset: 28 };
  const wins: Win[] = [{ x: -48, y: -18, w: 74, h: 34 }, { x: -44, y: -106, w: 24, h: 20 }, { x: 34, y: -106, w: 24, h: 20 }];
  const dormers = (p: Pen): void => {
    for (const x of [-44, 34]) {
      p.poly([[x - 19, -98], [x - 19, -124], [x, -140], [x + 19, -124], [x + 19, -98]], C.wall);
      p.line([[x - 24, -120], [x, -142], [x + 24, -120]], 7, C.redDark);
    }
  };
  return {
    snow: snowy(s, (p) => { dormers(p); windows(p, wins.slice(1), GLASS, true); for (const x of [-44, 34]) p.line([[x - 24, -124], [x, -146], [x + 24, -124]], 4, SNOW); }),
    chimney: [74, -206], glows: [...glowOf(wins), { x: 50, y: -10, r: 90, power: 0.5 }], lit: lit(wins),
    day: (p) => {
      chimney(p, 74, -128, 72);
      shell(p, s);
      roof(p, s);
      dormers(p);
      windows(p, wins, GLASS, true);
      for (let i = 0; i < 4; i++) {
        p.oval(-74 + i * 17, -22, 8, 5.5, i % 2 ? 0xd9964c : 0xe9b368);
        p.curve([[-78 + i * 17, -23], [-74 + i * 17, -25.5], [-70 + i * 17, -23]], 1.2, 0xa96d38);
      }
      awning(p, -48, -66, 104, 16, C.cream, C.red);
      door(p, 50, 40, 56, C.timber);
      sign(p, 92, -52, C.cream, (q) => {
        q.curve([[-8, 3], [-5, -5], [0, -7], [5, -5], [8, 3]], 5.5, 0xd9964c);
      });
      p.soft(-108, -14, 20, 16, 3, C.timber);
      for (const [x, r] of [[-104, -0.3], [-98, 0.05], [-92, 0.3]] as const) p.oval(x, -22, 3.4, 13, 0xe9b368, 1, r);
    },
  };
}

export function cafe(): Drawing {
  const s: Shell = { w: 200, wall: 76, roof: 62, color: C.mustard, dark: C.mustardDark, inset: 18, rows: 4 };
  const wins: Win[] = [{ x: -56, y: -20, w: 46, h: 36 }, { x: 58, y: -20, w: 46, h: 36 }];
  return {
    snow: snowy(s),
    chimney: [-66, -152], glows: [...glowOf(wins), { x: 0, y: 10, r: 110, power: 0.45 }], lit: lit(wins),
    day: (p) => {
      chimney(p, -66, -110, 40);
      shell(p, s);
      roof(p, s);
      windows(p, wins, GLASS, true);
      awning(p, -56, -68, 66, 14, C.cream, 0x4f9099);
      awning(p, 58, -68, 66, 14, C.cream, 0x4f9099);
      door(p, 0, 40, 56, 0x4f9099);
      flowerBox(p, -56, -15, 50, C.pink);
      flowerBox(p, 58, -15, 50, C.pink);
      p.soft(-23, -112, 46, 30, 6, C.timberDark).soft(-20, -109, 40, 24, 4, C.cream);
      p.soft(-9, -100, 15, 11, 4, C.red).outline([[6, -98], [11, -96], [11, -92], [6, -91]], 2, C.red);
      for (const x of [-4, 2]) p.curve([[x, -102], [x + 2, -104], [x, -106]], 1.3, C.stoneDark);
    },
  };
}

export function stall(a: number, goods: readonly number[]): Drawing {
  return {
    snow: (p) => drift(p, 0, -97, 108, 5),
    glows: [{ x: 0, y: -40, r: 80, power: 0.35 }],
    day: (p) => {
      p.oval(8, 2, 66, 12, C.ink, 0.13);
      for (const x of [-46, 46]) p.line([[x, 0], [x, -76]], 5, C.timber);
      p.soft(-52, -32, 104, 32, 3, C.timber);
      for (let i = 0; i < 5; i++) p.line([[-42 + i * 21, -28], [-42 + i * 21, -2]], 1.4, C.timberDark, 0.6);
      p.poly([[-54, -30], [54, -30], [48, -44], [-48, -44]], C.wallShade);
      goods.forEach((c, i) => {
        const x = -34 + i * 34;
        p.soft(x - 14, -40, 28, 12, 3, C.timberDark);
        for (let k = 0; k < 6; k++) p.oval(x - 9 + (k % 3) * 9, -40 - Math.floor(k / 3) * 5, 5, 5, k % 2 ? c : mix(c, C.cream, 0.25));
      });
      awning(p, 0, -96, 122, 24, C.cream, a);
    },
  };
}

export function lamp(): Drawing {
  return {
    snow: (p) => drift(p, 0, -80, 18, 4),
    glows: [{ x: 0, y: -66, r: 150, power: 1, lamp: true }],
    lit: (p) => p.soft(-6, -73, 12, 15, 4, 0xffeeb8),
    day: (p) => {
      p.oval(3, 1, 11, 4, C.ink, 0.16).line([[0, 0], [0, -56]], 4.5, C.ink).oval(0, -1, 6.5, 3.5, C.ink);
      p.soft(-8, -76, 16, 20, 4, C.ink).soft(-6, -73, 12, 15, 4, 0xd9cfae).poly([[-11, -75], [0, -86], [11, -75]], C.ink);
    },
  };
}

export function table(cloth: number): Drawing {
  return {
    snow: (p) => drift(p, 0, -95, 48, 7),
    glows: [],
    day: (p) => {
      p.oval(5, 2, 42, 11, C.ink, 0.13);
      for (const x of [-34, 34]) p.oval(x, -13, 9, 5, C.timber).line([[x - 5, -11], [x - 6, 1]], 2.5, C.timberDark).line([[x + 5, -11], [x + 6, 1]], 2.5, C.timberDark);
      p.line([[0, 0], [0, -22]], 5, C.timberDark).oval(0, -22, 23, 9, C.timber).oval(0, -24, 23, 9, C.cream);
      p.line([[0, -24], [0, -86]], 3.5, C.timber);
      p.soft(8, -33, 8, 8, 2, C.red).soft(-15, -31, 8, 8, 2, 0x4f9099);
      const top: P = [0, -100];
      for (let i = 0; i < 6; i++) {
        const x0 = -46 + (92 * i) / 6;
        const x1 = -46 + (92 * (i + 1)) / 6;
        const y = (x: number) => -74 + 6 * (1 - (x / 46) ** 2);
        p.poly([top, [x0, y(x0)], [(x0 + x1) / 2, y((x0 + x1) / 2) + 4], [x1, y(x1)]], i % 2 ? C.cream : cloth);
      }
      p.oval(0, -101, 3.5, 3.5, C.timberDark);
    },
  };
}

export function bench(): Drawing {
  return {
    snow: (p) => drift(p, 0, -18, 58, 3.5),
    glows: [],
    day: (p) => {
      p.oval(4, 1, 36, 7, C.ink, 0.13);
      for (const x of [-24, 24]) p.line([[x, 0], [x, -32]], 4.5, C.timberDark);
      for (const y of [-32, -25]) p.soft(-32, y - 3, 64, 6, 2.5, C.timber);
      p.soft(-33, -17, 66, 8, 3, mix(C.timber, C.cream, 0.18));
    },
  };
}

/** Crowns are drawn apart from trunks so they can sway. Origin is the foot of the tree. */
const PUFFS = [[-26, -62, 25], [26, -60, 24], [-15, -92, 25], [17, -90, 24], [0, -72, 32], [0, -108, 20]] as const;
const OAK_PUFFS = [[-92, -138, 48], [94, -136, 46], [-58, -196, 54], [62, -194, 52], [0, -150, 62], [2, -232, 48], [-118, -168, 30], [120, -170, 30]] as const;
/** A tree with nothing on. */
function bare(p: Pen, tone: number): void {
  const lean = (tone - 0.5) * 8;
  const limbs: P[][] = [[[0, -46], [-8, -66], [-27, -84]], [[0, -46], [9, -68], [29, -82]], [[0, -46], [1 + lean, -80], [lean, -122]], [[-4, -58], [-20, -62], [-36, -60]], [[4, -60], [18, -60], [36, -56]], [[0, -84], [-12, -98], [-18, -116]], [[1, -82], [14, -98], [20, -114]]];
  limbs.forEach((l, i) => p.curve(l, i < 3 ? 6 : 4, C.timber));
  for (const l of limbs) { const [x, y] = l[2]!; for (const [dx, dy] of [[-9, -9], [1, -12], [9, -7]] as const) p.line([[x * 0.86, y * 0.96], [x + dx, y + dy]], 2, C.timber); }
}
/** Snow on the tops of things that grow. */
export function capped(p: Pen, kind: 'round' | 'pine' | 'bush' | 'oak'): void {
  if (kind === 'pine') {
    for (let i = 0; i < 4; i++) {
      const y = -20 - i * 25;
      const w = 40 - i * 8.5;
      p.poly(smooth([[-w * 0.92, y - 3], [-w * 0.4, y - 23], [0, y - 43], [w * 0.4, y - 23], [w * 0.92, y - 3], [w * 0.5, y - 10], [w * 0.2, y - 4], [-w * 0.1, y - 12], [-w * 0.5, y - 5]], true), i % 2 ? SNOW : mix(SNOW, SNOW_SHADE, 0.35));
    }
  } else if (kind === 'bush') for (const [x, y, w] of [[-13, -20, 22], [12, -17, 20], [0, -27, 26]] as const) drift(p, x, y, w, 5);
  else {
    // On bare branches it only sits along the top.
    const limbs: P[][] = kind === 'oak'
      ? [[[-36, -128], [-62, -150], [-100, -158]], [[70, -128], [84, -150], [112, -152]], [[4, -152], [-10, -186], [-40, -214]], [[20, -152], [32, -190], [58, -212]]]
      : [[[-4, -58], [-12, -70], [-27, -87]], [[4, -58], [12, -72], [29, -85]], [[-10, -61], [-22, -65], [-36, -63]], [[8, -63], [18, -63], [36, -59]], [[-3, -88], [-12, -101], [-18, -118]]];
    for (const l of limbs) p.curve(l, kind === 'oak' ? 5 : 3.2, SNOW);
  }
}
export function crown(p: Pen, kind: 'round' | 'pine' | 'bush', tone: number, season: Season = 'summer'): void {
  const C = YEAR[season];
  if (kind === 'round' && season === 'winter') return bare(p, tone);
  if (kind === 'pine') {
    for (let i = 0; i < 4; i++) {
      const y = -20 - i * 25;
      const w = 40 - i * 8.5;
      p.poly(smooth([[-w, y], [-w * 0.4, y - 22], [0, y - 42], [w * 0.4, y - 22], [w, y], [w * 0.5, y + 6], [0, y + 3], [-w * 0.5, y + 6]], true), mix(C.pine, C.leaf, tone * 0.3 + i * 0.05));
      p.poly(smooth([[-w * 0.8, y - 1], [-w * 0.3, y - 21], [-2, y - 36], [-w * 0.12, y - 8]], true), C.leaf, 0.4);
    }
    return;
  }
  // About half of them have blossom, and in autumn each one turns in its own way.
  const pink = season === 'spring' && kind === 'round' && tone > 0.45;
  const base = pink ? BLOSSOM.base : season === 'autumn' ? mix(TURNED[Math.floor(tone * 3.99)]!, C.leaf, kind === 'bush' ? 0.6 : 0.12) : mix(C.leaf, tone > 0.72 ? C.mustard : C.leafLight, tone > 0.72 ? 0.42 : tone * 0.5);
  const dark = pink ? BLOSSOM.dark : mix(base, C.leafDark, 0.6);
  const light = pink ? BLOSSOM.light : mix(base, tone > 0.72 || season === 'autumn' ? C.cream : C.leafLight, 0.45);
  if (kind === 'bush') {
    p.oval(3, 1, 26, 7, C.ink, 0.14);
    for (const [x, y, r] of [[-13, -9, 13], [13, -8, 12], [0, -14, 16]] as const) p.oval(x, y, r, r * 0.86, dark);
    for (const [x, y, r] of [[-14, -12, 10], [11, -11, 9], [-2, -18, 12]] as const) p.oval(x, y, r, r * 0.8, base);
    for (const [x, y] of [[-14, -15], [-4, -23], [9, -14], [3, -13]] as const) p.curve([[x - 3, y + 1], [x, y - 1], [x + 3, y + 1]], 1.6, light);
    return;
  }
  const puffs = PUFFS;
  for (const [x, y, r] of puffs) p.oval(x + 1, y + 5, r + 1, r * 0.94, dark);
  for (const [x, y, r] of puffs) p.oval(x - 2, y - 1, r * 0.92, r * 0.84, base);
  for (const [x, y, r] of puffs) p.oval(x - r * 0.28, y - r * 0.38, r * 0.5, r * 0.38, light, 0.55);
  for (const [x, y] of [[-32, -58], [-10, -66], [14, -58], [30, -66], [-20, -88], [6, -84], [22, -94], [-2, -112]] as const)
    p.curve([[x - 4, y + 1.5], [x, y - 1], [x + 4, y + 1.5]], 1.8, dark, 0.75);
}
export function trunk(p: Pen, pine: boolean): void {
  p.oval(9, 2, pine ? 30 : 38, 10, C.ink, 0.14);
  p.poly(smooth([[-9, 2], [-5, -16], [-6, -52], [6, -52], [5, -16], [10, 2], [0, 4]], true), C.timber).line([[2, -4], [2, -34]], 2, C.timberDark, 0.6);
}

/** The old oak in the park: the biggest thing in Mossbell. */
export function oakTrunk(p: Pen): void {
  p.oval(22, 8, 120, 28, C.ink, 0.15);
  p.poly(smooth([[-58, 12], [-30, -6], [-24, -60], [-60, -120], [-40, -126], [-8, -92], [2, -150], [22, -150], [20, -92], [62, -124], [76, -112], [32, -58], [32, -8], [62, 12], [24, 6], [2, 16], [-22, 6]], true), C.timber);
  for (const pts of [[[-12, -4], [-10, -50], [-20, -84]], [[8, 0], [10, -60], [12, -120]], [[22, -10], [22, -50], [40, -86]]] as P[][]) p.curve(pts, 2.6, C.timberDark, 0.6);
  p.oval(4, -40, 9, 12, C.timberDark).oval(4, -39, 6, 9, C.ink);
}
export function oakCrown(p: Pen, season: Season = 'summer'): void {
  if (season === 'winter') {
    const limbs: P[][] = [[[-46, -122], [-70, -150], [-116, -164]], [[72, -122], [92, -150], [128, -160]], [[8, -148], [-14, -190], [-52, -226]], [[18, -148], [34, -194], [70, -224]], [[12, -150], [10, -200], [4, -252]], [[-56, -136], [-76, -178], [-88, -200]], [[80, -134], [92, -180], [104, -200]]];
    limbs.forEach((l, i) => p.curve(l, i < 5 ? 10 : 7, C.timber));
    for (const l of limbs) { const [x, y] = l[2]!; const [mx, my] = l[1]!; for (const [dx, dy] of [[-20, -12], [-6, -22], [10, -20], [20, -8]] as const) p.line([[x * 0.94, y * 0.97], [x + dx, y + dy]], 2.6, C.timber).line([[mx, my], [mx + dx * 1.2, my + dy * 1.1]], 2.6, C.timber); }
    return;
  }
  const S = YEAR[season];
  const puffs = OAK_PUFFS;
  const base = season === 'autumn' ? mix(0xc9742f, S.leafLight, 0.2) : mix(S.leaf, S.leafLight, 0.25);
  for (const [x, y, r] of puffs) p.oval(x + 2, y + 9, r + 2, r * 0.92, (season === 'autumn' ? 0x964f2c : S.leafDark));
  for (const [x, y, r] of puffs) p.oval(x - 3, y - 2, r * 0.93, r * 0.83, base);
  for (const [x, y, r] of puffs) p.oval(x - r * 0.25, y - r * 0.38, r * 0.55, r * 0.4, (season === 'autumn' ? 0xe3a04a : S.leafLight), 0.6);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4;
    const d = Math.sqrt(i / 46);
    const x = Math.cos(a) * d * 128;
    const y = -178 + Math.sin(a) * d * 70;
    p.curve([[x - 5, y + 2], [x, y - 1.5], [x + 5, y + 2]], 2.2, i % 3 ? (season === 'autumn' ? 0x964f2c : S.leafDark) : (season === 'autumn' ? 0xe3a04a : S.leafLight), 0.7);
  }
}
