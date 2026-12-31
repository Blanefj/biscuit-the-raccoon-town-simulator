import type { SimState } from '../sim/state';
import { BelowView } from './below';
import { CallingView } from './calling';
import { gloom, lampsOut, shut } from '../sim/calling';
import { Litter } from './litter';
import { windAt } from '../sim/weather';
import { ChalkView } from './chalk';
import { RobotView } from './robot';
import { Creations } from './creations';
import { Container, Graphics, RenderTexture, Sprite, Texture, type Application } from 'pixi.js';
import { CONFIG } from '../config';
import { Rng } from '../sim/rng';
import {
  BEDS, BENCHES, BRIDGE, BUCKET, DOCK, GARDEN, isWater, LAMPS, OAK, pathDistance, PATHS, PATH_WIDTH, place, PLACES, PLANTS, PLAZA,
  POND, riverX, RIVER_HALF, SCARECROW, STALLS, TABLES, TELESCOPE, WELL, WORLD, type PlaceId, type Pt,
} from '../sim/town';
import { placeOf, type Building } from '../sim/spots';
import { furnished, roomKey } from './furnish';
import * as B from './buildings';
import { ROOMS } from './interiors';
import { shelves } from './pieces';
import { FairView } from './fair';
import { CampView } from './camp';
import { C, mix, WHITE, YEAR, type Palette } from './palette';
import { seasonOf, type Season } from '../sim/calendar';
import { SNOWMAN } from '../sim/seasons';
import { ovalPoints, Pen, smooth, softPoints, type P } from './pen';

/** Colour of daylight through the day; everything in town is multiplied by it. */
const SKY: readonly (readonly [number, number])[] = [
  [0, 0x5562a4], [4.8, 0x5a66a6], [6.2, 0xc0b6d8], [7.6, 0xffeed6], [11, 0xffffff], [15.5, 0xfff8e8],
  [18, 0xffdfc4], [19.3, 0xb6a8cd], [20.8, 0x6a74b2], [22, 0x5562a4], [24, 0x5562a4],
];
export function daylight(hour: number): number {
  for (let i = 1; i < SKY.length; i++) {
    const [h1, c1] = SKY[i]!;
    const [h0, c0] = SKY[i - 1]!;
    if (hour <= h1) return mix(c0, c1, (hour - h0) / (h1 - h0));
  }
  return SKY[0]![1];
}
const multiply = (a: number, b: number): number =>
  [16, 8, 0].reduce((out, s) => out | (Math.round((((a >> s) & 255) * ((b >> s) & 255)) / 255) << s), 0);
const ramp = (v: number, a: number, b: number): number => Math.max(0, Math.min(1, (v - a) / (b - a)));
const lampsOn = (h: number): number => (h > 12 ? ramp(h, 18, 19.6) : 1 - ramp(h, 5.6, 6.8));
/** Windows glow in the evening and dim, but never fully, once the village is asleep. */
const windowsOn = (h: number): number => (h > 12 ? ramp(h, 17.5, 19) * (1 - 0.6 * ramp(h, 22.5, 23.8)) : 0.4 * (1 - ramp(h, 5.6, 6.8)));

const LIGHT_SCALE = 4;

export class TownView {
  readonly root = new Container();
  /** Depth-sorted by the y of each thing's feet. Biscuit lives in here too. */
  readonly objects = new Container({ sortableChildren: true });
  private ground = new Graphics();
  /** The same ground under snow, laid over the top as it settles. */
  private white = new Graphics();
  private snowy: Container[] = [this.white];
  private season: Season | null = null;
  /** Everything that has to be drawn again when the season turns. */
  private turns: ((season: Season) => void)[] = [];
  private snowman = new Graphics();
  private water = new Graphics();
  private smoke = new Graphics();
  private chalk = new ChalkView();
  private litter = new Litter(this.objects);
  readonly robot = new RobotView(this.objects);
  private swaying: { node: Container; phase: number; amount: number }[] = [];
  private litPanes: { node: Graphics; lamp: boolean; at: Pt; id: PlaceId | null }[] = [];
  private chimneys: Pt[] = [];
  private lights = new Container();
  readonly glows: { node: Sprite; power: number; lamp: boolean; at: Pt; id: PlaceId | null }[] = [];
  /** A little moonlight that keeps Biscuit readable on the darkest hill. */
  private moon = new Sprite();
  /** Daylight for the grass past the edge of the map, which the light map doesn't cover. */
  private beyond = new Graphics();
  private lightMap = RenderTexture.create({ width: WORLD.w / LIGHT_SCALE, height: WORLD.h / LIGHT_SCALE });
  readonly glowTexture = radialTexture();
  private readonly made = new Creations(this.objects, this.lights, this.glowTexture);
  private readonly camp = new CampView(this.objects, this.lights, this.glowTexture);
  private readonly fair = new FairView(this.objects, this.lights, this.glowTexture);
  private readonly below = new BelowView(this.objects, this.lights, this.glowTexture);
  private readonly calling = new CallingView(this.objects, this.lights, this.glowTexture);
  /** What is on the museum’s shelves. */
  private readonly pieces = new Graphics();
  private filled = -1;
  /** What he has put in his house. */
  private readonly fittings = new Graphics();
  private fitted = '';
  /** A room somebody watching has asked to look into. It makes no difference to him. */
  private peeking: Building | null = null;
  private rooms = {} as Record<Building, { node: Graphics; glow: Sprite; open: number }>;

  constructor() {
    this.turns.push((t) => { drawGround(new Pen(this.ground.clear()), YEAR[t], t); this.white.clear(); if (t === 'winter') drawGround(new Pen(this.white), WHITE, 'white'); });
    this.white.alpha = 0;
    this.objects.interactiveChildren = false;
    this.root.addChild(this.ground, this.white, this.water, this.calling.ground, this.below.ground, this.chalk.node, this.objects, this.smoke);
    const shade = new Sprite(this.lightMap);
    shade.scale.set(LIGHT_SCALE);
    shade.blendMode = 'multiply';
    this.root.addChild(shade, this.beyond);
    this.beyond.blendMode = 'multiply';
    const m = 1200;
    this.beyond.rect(-m, -m, WORLD.w + 2 * m, m).rect(-m, WORLD.h, WORLD.w + 2 * m, m).rect(-m, 0, m, WORLD.h).rect(WORLD.w, 0, m, WORLD.h).fill(0xffffff);
    this.lights.scale.set(1 / LIGHT_SCALE);
    this.populate();
    this.snowman.position.set(SNOWMAN.x, SNOWMAN.y);
    this.snowman.zIndex = SNOWMAN.y;
    this.snowman.visible = false;
    snowman(new Pen(this.snowman));
    this.objects.addChild(this.snowman);
    this.turn('summer');
    this.moon.texture = this.glowTexture;
    this.moon.anchor.set(0.5);
    this.moon.scale.set(1.15, 0.95);
    this.moon.tint = 0xa9b4e6;
    this.moon.blendMode = 'add';
    this.lights.addChild(this.moon);
  }

  /** A new season: whatever grows looks different. */
  private turn(to: Season): void {
    if (to === this.season) return;
    this.season = to;
    for (const t of this.turns) t(to);
  }
  /** Something that is only there when there is snow. */
  private cover(on: Container, paint: (p: Pen) => void): void {
    const g = new Graphics();
    paint(new Pen(g));
    g.alpha = 0;
    on.addChild(g);
    this.snowy.push(g);
  }

  private put(at: Pt, d: B.Drawing, depth = at.y): Container {
    const node = new Container();
    node.position.set(at.x, at.y);
    node.zIndex = depth;
    const day = new Graphics();
    d.day(new Pen(day));
    node.addChild(day);
    if (d.snow) this.cover(node, d.snow);
    const id = PLACES.find((q) => q.x === at.x && q.y === at.y)?.id ?? null;
    if (d.lit) {
      const lit = new Graphics();
      d.lit(new Pen(lit));
      node.addChild(lit);
      this.litPanes.push({ node: lit, lamp: d.glows[0]?.lamp ?? false, at, id });
    }
    for (const g of d.glows) {
      const s = new Sprite(this.glowTexture);
      s.anchor.set(0.5);
      s.position.set(at.x + g.x, at.y + g.y);
      s.scale.set((g.r * 2) / 256);
      s.tint = 0xffc478;
      s.blendMode = 'add';
      this.lights.addChild(s);
      this.glows.push({ node: s, power: g.power, lamp: g.lamp ?? false, at, id });
    }
    if (d.chimney) this.chimneys.push({ x: at.x + d.chimney[0], y: at.y + d.chimney[1] });
    this.objects.addChild(node);
    return node;
  }
  private draw(at: Pt, paint: (p: Pen) => void, depth = at.y): Graphics {
    const g = new Graphics();
    paint(new Pen(g));
    g.position.set(at.x, at.y);
    g.zIndex = depth;
    this.objects.addChild(g);
    return g;
  }

  /** A cutaway of the inside, hidden until he goes in. */
  private room(id: Building, building: Container): void {
    const node = new Graphics();
    ROOMS[id](new Pen(node));
    node.alpha = 0;
    building.addChild(node);
    const glow = new Sprite(this.glowTexture);
    glow.anchor.set(0.5);
    glow.position.set(building.x, building.y - 40);
    glow.scale.set(1.7, 1.15);
    glow.tint = 0xffdca6;
    glow.blendMode = 'add';
    glow.alpha = 0;
    this.lights.addChild(glow);
    this.rooms[id] = { node, glow, open: 0 };
  }

  private populate(): void {
    this.room('house', this.put(place('house'), B.house()));
    this.rooms.house.node.addChild(this.fittings);
    const library = this.put(place('library'), B.library());
    this.room('library', library);
    this.room('museum', library);
    this.rooms.museum.node.addChild(this.pieces);
    this.put(place('bakery'), B.bakery());
    this.room('cafe', this.put(place('cafe'), B.cafe()));
    this.put(STALLS[0]!, B.stall(C.red, [C.red, C.mustard, C.leafLight]));
    this.put(STALLS[1]!, B.stall(C.plum, [C.mustard, C.pink, C.plum]));
    TABLES.forEach((t, i) => this.put(t, B.table(i ? C.mustard : C.red)));
    BENCHES.forEach((b) => this.put(b, B.bench()));
    LAMPS.forEach((l) => this.put(l, B.lamp()));

    for (const t of PLANTS) {
      const node = new Container();
      node.position.set(t.x, t.y);
      node.zIndex = t.y;
      node.scale.set(t.size);
      const leaves = new Graphics();
      const top = new Container();
      top.addChild(leaves);
      if (t.kind !== 'bush') {
        const foot = new Graphics();
        B.trunk(new Pen(foot), t.kind === 'pine');
        node.addChild(foot);
      }
      this.turns.push((season) => B.crown(new Pen(leaves.clear()), t.kind, t.tone, season));
      this.cover(top, (p) => B.capped(p, t.kind));
      node.addChild(top);
      this.objects.addChild(node);
      this.swaying.push({ node: top, phase: t.x * 0.011 + t.tone, amount: t.kind === 'bush' ? 0.012 : 0.02 });
    }

    this.draw(OAK, B.oakTrunk);
    const crown = new Container();
    const leaves = new Graphics();
    crown.position.set(OAK.x, OAK.y);
    crown.zIndex = OAK.y + 1;
    crown.addChild(leaves);
    this.turns.push((season) => B.oakCrown(new Pen(leaves.clear()), season));
    this.cover(crown, (p) => B.capped(p, 'oak'));
    this.objects.addChild(crown);
    this.swaying.push({ node: crown, phase: 0, amount: 0.012 });

    // Garden: fence rails, then rows of vegetables, each at its own depth.
    const G = GARDEN;
    const rail = (x0: number, x1: number, y: number) =>
      this.draw({ x: x0, y }, (p) => {
        const w = x1 - x0;
        for (const h of [-10, -19]) p.line([[0, h], [w, h]], 3.4, C.timber);
        for (let x = 0; x <= w + 1; x += w / Math.round(w / 20)) p.poly([[x - 4, 2], [x - 4, -23], [x, -28], [x + 4, -23], [x + 4, 2]], C.cream).line([[x + 3, 1], [x + 3, -22]], 1.6, C.wallShade);
      });
    rail(G.x, G.x + G.w, G.y);
    rail(G.x, G.x + 100, G.y + G.h);
    rail(G.x + 180, G.x + G.w, G.y + G.h);
    for (let y = G.y + 22; y < G.y + G.h - 8; y += 22)
      for (const x of [G.x, G.x + G.w])
        this.draw({ x, y }, (p) => p.line([[0, -10], [0, -32]], 3, C.timber).poly([[-3, 2], [-3, -23], [0, -28], [3, -23], [3, 2]], C.cream));
    const rows = [GARDEN.y + 48, GARDEN.y + 92, GARDEN.y + 142];
    rows.forEach((y, row) => {
      for (const x0 of [G.x + 26, G.x + 186])
        for (let i = 0; i < 4; i++) {
          const kind = (row + (x0 > G.x + 100 ? 1 : 0)) % 4;
          const g = this.draw({ x: x0 + i * 22, y }, () => {});
          this.turns.push((season) => crop(new Pen(g.clear()), kind, i, season));
        }
    });
    this.draw(SCARECROW, scarecrow);

    // The near rail of the bridge passes in front of anyone crossing; the far one behind.
    for (const y of [BRIDGE.y + 2, BRIDGE.y + BRIDGE.h + 2])
      this.draw({ x: BRIDGE.x, y }, (p) => {
        const arc = (x: number) => -20 - 9 * Math.sin((x / BRIDGE.w) * Math.PI);
        for (let x = 6; x <= BRIDGE.w; x += (BRIDGE.w - 12) / 6) p.line([[x, 3], [x, arc(x) - 4]], 6, C.timberDark);
        const top: P[] = [0, 0.25, 0.5, 0.75, 1].map((k) => [k * BRIDGE.w, arc(k * BRIDGE.w)]);
        p.curve(top, 6.5, C.timber).curve(top.map(([x, y0]): P => [x, y0 + 11]), 3.5, C.timber);
      });
    for (const [x, y] of [[DOCK.x + 6, DOCK.y + 3], [DOCK.x + 6, DOCK.y + DOCK.h + 5], [DOCK.x + 110, DOCK.y + DOCK.h + 5]] as const)
      this.draw({ x, y }, (p) => p.soft(-5, -17, 10, 27, 4, C.timberDark).oval(0, -16, 5, 2.6, C.timber));
    this.draw(BUCKET, (p) => p.soft(-8, -14, 16, 15, 3, C.stoneDark).oval(0, -14, 8, 3, C.waterDeep).curve([[-8, -14], [0, -25], [8, -14]], 1.6, C.ink));
    this.draw(TELESCOPE, telescope);
    this.draw(WELL, well);
    const lid = new Container();
    lid.position.set(WELL.x, WELL.y);
    lid.zIndex = WELL.y + 0.1;
    this.cover(lid, (p) => p.poly([[-41, -64], [-30, -88], [30, -88], [41, -64], [28, -68], [12, -62], [-6, -69], [-24, -63]], 0xf6f9fc));
    this.objects.addChild(lid);

    const rng = new Rng(CONFIG.seed + 9);
    for (let i = 0; i < 44; i++) {
      const a = rng.range(0.15, Math.PI * 1.92);
      const p = { x: POND.x + Math.cos(a) * (POND.rx + 6), y: POND.y + Math.sin(a) * (POND.ry + 6) };
      if (p.x > DOCK.x + 100 && Math.abs(p.y - DOCK.y - 20) < 60) continue;
      const g = this.draw(p, reeds);
      this.swaying.push({ node: g, phase: i, amount: 0.05 });
    }
  }

  /** Open the front of a building to see in, or shut it again. The library has a second room behind the first. */
  peek(id: PlaceId, museum: boolean): Building | null {
    const rooms: Building[] = id === 'house' ? ['house'] : id === 'library' ? (museum ? ['museum', 'library'] : ['library']) : id === 'cafe' ? ['cafe'] : [];
    this.peeking = rooms[this.peeking ? rooms.indexOf(this.peeking) + 1 : 0] ?? null;
    return this.peeking;
  }

  update(app: Application, dt: number, time: number, hour: number, tint: number, inside: Building | null, asleep: boolean, him: Pt, s: SimState): void {
    this.turn(seasonOf(s) ?? 'summer');
    const lying = Math.min(1, (s.snow ?? 0) * 1.6);
    for (const g of this.snowy) { g.alpha = lying; g.visible = lying > 0.01; }
    this.snowman.visible = !!s.growth.year.snowman;
    this.chalk.update(s);
    this.below.update(s);
    this.calling.update(s, dt, time);
    this.litter.update(s, him, dt, time);
    this.robot.update(s, dt, time);
    // The trees show what sort of day it is for a kite.
    const gust = 0.5 + windAt(s) * 1.4;
    this.made.update(s, dt, time, lampsOn(hour));
    this.camp.update(s, time, lampsOn(hour));
    this.fair.update(s, dt, time, lampsOn(hour));
    this.moon.position.set(him.x, him.y - 30);
    const deep = gloom(s);
    this.moon.alpha = (0.55 - 0.2 * lying) * lampsOn(hour) * (1 - 0.3 * deep);
    const n = s.growth.museum.pieces.length;
    if (n !== this.filled) { this.filled = n; shelves(new Pen(this.pieces.clear()), s); }
    const look = roomKey(s);
    if (look !== this.fitted) { this.fitted = look; furnished(new Pen(this.fittings.clear()), s); }
    if (inside) { if (this.peeking && placeOf(this.peeking) === placeOf(inside)) this.peeking = null; }
    for (const [id, r] of Object.entries(this.rooms)) {
      r.open += ((id === inside || id === this.peeking ? 1 : 0) - r.open) * (1 - Math.exp(-dt * 4));
      r.node.alpha = r.open;
      // He sleeps with the lamp turned low.
      const want = r.open * (asleep ? 0.42 : 1);
      r.glow.alpha += (want - r.glow.alpha) * (1 - Math.exp(-dt * 2));
    }
    for (const s of this.swaying) s.node.skew.x = (Math.sin(time * 1.1 + s.phase) + Math.sin(time * 2.7 + s.phase * 2) * 0.3) * s.amount * gust;
    this.drawWater(time);
    this.drawSmoke(time);
    const lamps = lampsOn(hour);
    const windows = windowsOn(hour);
    // The lamps go out one at a time, starting with the ones nearest the well. The last to go gutter first.
    const out = lampsOut(s);
    const burning = (at: Pt, i: number): number => { const d = Math.hypot(at.x - WELL.x, at.y - WELL.y) - out; return d < 0 ? 0 : d < 130 && out > 0 ? (Math.sin(time * 11 + i * 3) + Math.sin(time * 17.3 + i) > 0.6 ? 0.25 : 0.85) : 1; };
    const home = (id: PlaceId | null): number => (id && shut(s, id) ? 0 : 1);
    this.litPanes.forEach((l, i) => { l.node.alpha = l.lamp ? lamps * burning(l.at, i) : Math.min(1, windows * 1.6) * home(l.id); });
    // Snow throws the light back, so it takes less of it.
    const bright = 1 - 0.34 * lying;
    this.glows.forEach((g, i) => {
      const flicker = 1 + Math.sin(time * 3 + i * 1.7) * 0.025;
      g.node.alpha = (g.lamp ? lamps * burning(g.at, i) : windows * home(g.id)) * g.power * flicker * bright;
    });
    // Ambient light is the clear colour; each lamp and window adds its glow on top, then the lot multiplies the scene.
    const ambient = multiply(multiply(multiply(daylight(hour), tint), CAST[this.season ?? 'summer']), mix(0xffffff, 0x5f8088, deep * 0.85));
    this.beyond.tint = ambient;
    app.renderer.render({ container: this.lights, target: this.lightMap, clear: true, clearColor: ambient });
  }

  private drawWater(t: number): void {
    const p = new Pen(this.water.clear());
    for (let i = 0; i < 34; i++) {
      const y = (i * 49 + t * 15) % (WORLD.h + 60) - 30;
      const x = riverX(y) + Math.sin(i * 5.1) * RIVER_HALF * 0.66;
      if (y > BRIDGE.y - 12 && y < BRIDGE.y + BRIDGE.h + 16) continue;
      const w = 9 + (i % 4) * 4;
      p.curve([[x - w, y], [x - w / 3, y + 3], [x + w / 3, y - 1], [x + w, y + 2]], 2.4, C.waterLight, 0.45 + 0.25 * Math.sin(t + i));
    }
    for (let i = 0; i < 4; i++) {
      const k = (t * 0.16 + i / 4) % 1;
      const [x, y] = ([[330, 1250], [440, 1350], [290, 1320], [420, 1230]] as const)[i]!;
      p.outline(ovalPoints(x, y, 6 + k * 34, 3 + k * 16), 2, C.waterLight, (1 - k) * 0.6);
    }
  }

  private drawSmoke(t: number): void {
    const p = new Pen(this.smoke.clear());
    this.chimneys.forEach((c, j) => {
      for (let i = 0; i < 6; i++) {
        const k = (t * 0.11 + i / 6 + j * 0.23) % 1;
        p.oval(c.x + k * 34 + Math.sin(k * 7 + j) * 7, c.y - k * 88, 5 + k * 14, 4.5 + k * 11, C.cream, 0.5 * Math.sin(k * Math.PI) ** 0.8);
      }
    });
  }
}

function radialTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.2)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return Texture.from(canvas);
}

function riverShape(pad: number): P[] {
  const left: P[] = [];
  const right: P[] = [];
  for (let y = -40; y <= WORLD.h + 40; y += 20) {
    const wobble = Math.sin(y * 0.031) * 6 + Math.sin(y * 0.071) * 3;
    left.push([riverX(y) - RIVER_HALF - pad + wobble, y]);
    right.push([riverX(y) + RIVER_HALF + pad + Math.sin(y * 0.043) * 6, y]);
  }
  return [...left, ...right.reverse()];
}

function drawGround(p: Pen, C: Palette, season: Season | 'white'): void {
  const rng = new Rng(CONFIG.seed + 1);
  // Bleeds past the map so an over-wide window never shows a hard edge.
  p.rect(-1200, -1200, WORLD.w + 2400, WORLD.h + 2400, C.grass);
  // Loose washes of lighter and darker green, like watercolour that dried unevenly.
  for (let i = 0; i < 90; i++) {
    const x = rng.range(-60, WORLD.w + 60);
    const y = rng.range(-60, WORLD.h + 60);
    const r = rng.range(50, 190);
    const pts = Array.from({ length: 9 }, (_, k): P => {
      const a = (k / 9) * Math.PI * 2;
      const d = r * rng.range(0.72, 1.15);
      return [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6];
    });
    p.blob(pts, rng.next() < 0.55 ? C.grassLight : C.grassDark, 0.22);
  }

  // Stargazing hill: stacked contours, each a little lighter toward the top.
  const hill = place('hill');
  for (let i = 0; i < 5; i++) {
    const k = i / 4;
    p.oval(hill.x + 4, hill.y - 22 * i + 34, 190 - i * 29, 128 - i * 20, C.grassDark, 0.55);
    p.oval(hill.x, hill.y - 22 * i + 24, 190 - i * 29, 128 - i * 20, mix(C.grass, C.grassLight, 0.25 + k * 0.75));
  }

  p.poly(riverShape(15), C.pathEdge).poly(riverShape(7), C.grassDark).poly(riverShape(0), C.water);
  p.poly(riverShape(-26), C.waterDeep, 0.3).poly(riverShape(-46), C.waterDeep, 0.25);
  const pond = (pad: number): P[] => smooth(Array.from({ length: 16 }, (_, i): P => {
    const a = (i / 16) * Math.PI * 2;
    const k = 1 + Math.sin(i * 2.7) * 0.025;
    return [POND.x + Math.cos(a) * (POND.rx + pad) * k, POND.y + Math.sin(a) * (POND.ry + pad) * k];
  }), true);
  p.poly(pond(16), C.pathEdge).poly(pond(8), C.grassDark).poly(pond(0), C.water).poly(pond(-34), C.waterDeep, 0.28).poly(pond(-66), C.waterDeep, 0.25);
  for (const [x, y, r] of [[300, 1215, 17], [334, 1204, 12], [262, 1246, 14], [380, 1378, 16], [420, 1390, 11], [560, 1210, 15], [600, 1360, 14]] as const) {
    p.oval(x + 1, y + 3, r, r * 0.55, C.waterDeep, 0.8).oval(x, y, r, r * 0.55, C.leaf).poly([[x, y], [x + r, y - 5], [x + r, y + 3]], C.water);
    if (r > 14) for (let i = 0; i < 5; i++) p.oval(x - 3 + Math.cos(i * 1.257) * 3.4, y - 3 + Math.sin(i * 1.257) * 2.2, 3, 2.4, i % 2 ? C.pink : C.cream);
  }

  // Lanes. Drawn edge first across all of them, so that junctions join cleanly.
  const lanes = PATHS.map((line) => smooth(line.map((q): P => [q.x, q.y]), false, 12));
  const lane = (width: number, color: number, alpha = 1) => lanes.forEach((l) => p.line(l, width, color, alpha));
  const plaza = (grow: number, color: number) => p.oval(PLAZA.x, PLAZA.y, PLAZA.rx + grow, PLAZA.ry + grow, color);
  lane(PATH_WIDTH + 9, C.pathEdge);
  plaza(5, C.pathEdge);
  lane(PATH_WIDTH, C.path);
  plaza(0, C.path);
  lane(PATH_WIDTH * 0.45, C.pathLight, 0.55);
  for (let ring = 0; ring < 5; ring++) {
    const n = 12 + ring * 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.3;
      const k = (ring + 0.7) / 5;
      p.oval(PLAZA.x + Math.cos(a) * PLAZA.rx * k, PLAZA.y + Math.sin(a) * PLAZA.ry * k, 10, 5.6, (i * 3 + ring) % 4 ? C.pathLight : C.wallShade, 0.75);
    }
  }

  // Scattered marks: tufts, pebbles, wildflowers.
  for (let i = 0; i < 2100; i++) {
    const x = rng.range(-300, WORLD.w + 300);
    const y = rng.range(-300, WORLD.h + 300);
    const d = pathDistance({ x, y });
    const roll = rng.next();
    if (isWater(x, y, 20)) continue;
    if (d < 18) {
      if (roll < 0.6) p.oval(x, y, rng.range(1.5, 3.4), rng.range(1.2, 2.2), roll < 0.3 ? C.pathEdge : C.stone, 0.7);
      continue;
    }
    if (d < 34) continue;
    if (season === 'white' && roll > 0.3) continue;
    // Flowers are for spring and summer. In autumn there are leaves lying about instead.
    if (season === 'autumn' && roll > 0.62) {
      for (let k = 0; k < 3; k++) p.oval(x + rng.range(-16, 16), y + rng.range(-9, 9), 3.4, 1.9, [0xd9893a, 0xc8553a, 0xe0ad45][k]!, 0.9, rng.range(0, 3));
    } else if (roll < (season === 'winter' ? 1 : season === 'spring' ? 0.62 : 0.8)) {
      const h = rng.range(4, 9);
      const c = roll < 0.4 ? C.grassDark : C.leaf;
      p.line([[x - 3, y - h * 0.7], [x, y], [x, y - h]], 1.5, c, 0.65).line([[x, y], [x + 3.4, y - h * 0.75]], 1.5, c, 0.65);
    } else {
      const bloom = [C.cream, C.pink, C.mustard, C.cream][Math.floor(rng.next() * 4)]!;
      for (let k = 0; k < 4; k++) {
        const fx = x + rng.range(-15, 15);
        const fy = y + rng.range(-9, 9);
        p.line([[fx, fy], [fx, fy - 5]], 1.3, C.leaf).oval(fx, fy - 6, 2.6, 2.4, bloom).oval(fx, fy - 6, 1, 1, C.mustardDark);
      }
    }
  }

  // Garden soil.
  const G = GARDEN;
  p.poly(softPoints(G.x, G.y, G.w, G.h, 6), C.pathLight, 0.8);
  for (const { x, y, w, h } of BEDS) {
    p.soft(x, y, w, h, 9, C.timberDark).soft(x + 2, y + 1, w - 4, h - 4, 8, C.timber);
    for (let k = 0; k < 4; k++) p.curve([[x + 10 + k * 22, y + 18], [x + 17 + k * 22, y + 15], [x + 24 + k * 22, y + 18]], 1.6, C.timberDark);
  }

  // Dock.
  p.rect(DOCK.x + 4, DOCK.y + 12, 140, DOCK.h, C.ink, 0.2);
  for (let x = DOCK.x, i = 0; x < DOCK.x + DOCK.w - 4; x += 15, i++) {
    p.soft(x, DOCK.y + (i % 3) - 1, 13.6, DOCK.h, 2.5, i % 2 ? C.timber : mix(C.timber, C.wall, 0.16));
    p.oval(x + 7, DOCK.y + 5, 1.2, 1.2, C.timberDark).oval(x + 7, DOCK.y + DOCK.h - 6, 1.2, 1.2, C.timberDark);
  }
  // Bridge deck.
  const b = BRIDGE;
  p.rect(b.x + 24, b.y + b.h - 2, b.w - 48, 20, C.ink, 0.24);
  for (let x = b.x, i = 0; x < b.x + b.w - 4; x += 16, i++) {
    const lift = -5 * Math.sin(((x - b.x) / b.w) * Math.PI);
    p.soft(x, b.y + lift, 15, b.h, 2, i % 2 ? C.timber : mix(C.timber, C.wall, 0.18));
  }
}

/** Winter light is a little blue, and autumn's a little gold. */
const CAST: Record<Season, number> = { spring: 0xfffdf8, summer: 0xffffff, autumn: 0xfff4e2, winter: 0xf0f4ff };

function snowman(p: Pen): void {
  const white = 0xf8fafc;
  const shade = 0xcfdbe8;
  p.oval(5, 1, 30, 9, C.ink, 0.14);
  for (const [y, r] of [[-16, 21], [-44, 15.5], [-66, 11.5]] as const) p.oval(1.5, y + 2, r, r * 0.92, shade).oval(-1, y, r * 0.95, r * 0.88, white);
  p.line([[-13, -47], [-33, -58]], 2.6, C.timberDark).line([[-27, -55], [-31, -64]], 1.8, C.timberDark).line([[13, -47], [32, -53]], 2.6, C.timberDark).line([[27, -51], [34, -46]], 1.8, C.timberDark);
  p.oval(-4, -69, 1.7, 2, C.ink).oval(4, -69, 1.7, 2, C.ink).poly([[-1, -66], [13, -63], [-1, -62]], 0xe2803a);
  for (const y of [-49, -42]) p.oval(0, y, 1.9, 1.9, C.ink);
  p.curve([[-11, -57], [0, -54], [11, -57]], 5, C.mustard).line([[7, -56], [10, -43]], 5, C.mustard);
}

function crop(p: Pen, kind: number, i: number, season: Season): void {
  // Cabbages stand through the winter. The tall ones and the pumpkins don't.
  if (season === 'winter' && kind !== 0 && kind !== 3) { p.oval(0, -1, 6, 2.6, C.timberDark, 0.7).line([[0, 0], [1, -6]], 1.6, C.timber); return; }
  if (season === 'spring' && kind !== 3) { for (const x of [-4, 4]) p.curve([[0, 0], [x * 0.4, -5], [x, -9]], 2, C.leafLight); return; }
  if (kind === 0) {
    p.oval(0, -4, 10, 6, C.leafDark).oval(-4, -7, 6, 6, C.leafLight).oval(4, -7, 6, 6, C.leaf).oval(0, -8, 5, 5, C.grassLight);
  } else if (kind === 1) {
    for (const x of [-5, 5, 0]) p.oval(x, -7, 5.5, 7, x ? C.mustardDark : C.mustard);
    p.curve([[0, -13], [1, -17], [4, -18]], 2.4, C.leafDark);
  } else if (kind === 2) {
    const h = 34 + (i % 2) * 7;
    p.line([[0, 0], [0, -h]], 2.6, C.leaf).oval(-5, -h * 0.4, 6, 2.6, C.leaf, 1, 0.5).oval(5, -h * 0.55, 6, 2.6, C.leaf, 1, -0.5);
    for (let k = 0; k < 9; k++) p.oval(Math.cos(k * 0.7) * 6.5, -h + Math.sin(k * 0.7) * 6.5, 3.6, 3.6, C.mustard);
    p.oval(0, -h, 4.6, 4.6, C.timberDark);
  } else {
    for (const x of [-4, 0, 4]) p.curve([[0, 0], [x, -8], [x * 2, -14]], 2, C.leafLight);
    p.oval(0, -1, 4, 3.4, C.red);
  }
}

function scarecrow(p: Pen): void {
  p.line([[0, 2], [0, -48]], 4, C.timber).line([[-26, -36], [26, -36]], 4, C.timber);
  p.blob([[-13, -40], [13, -40], [15, -12], [0, -8], [-15, -12]], C.plum).soft(3, -26, 9, 9, 1, C.mustard);
  p.oval(-22, -36, 9, 6, C.plum).oval(22, -36, 9, 6, C.plum);
  p.oval(0, -52, 11, 10, C.wall).oval(-4, -53, 1.5, 1.5, C.ink).oval(4, -53, 1.5, 1.5, C.ink).curve([[-4, -48], [0, -46], [4, -48]], 1.3, C.ink);
  p.oval(0, -60, 19, 4.5, C.mustardDark).blob([[-10, -60], [-6, -76], [6, -74], [10, -60]], C.mustard);
}

function telescope(p: Pen): void {
  p.oval(2, 1, 20, 6, C.ink, 0.16);
  for (const x of [-13, 0, 13]) p.line([[0, -28], [x, x ? 0 : 4]], 3, C.timberDark);
  p.save().move(0, -32).turn(-0.62).soft(-22, -6, 44, 12, 4, C.mustard).soft(14, -8, 12, 16, 3, C.mustardDark).soft(-29, -4, 9, 8, 2, C.ink).restore();
}

function well(p: Pen): void {
  p.oval(4, 2, 40, 11, C.ink, 0.15);
  p.soft(-32, -24, 64, 26, 9, C.stoneDark);
  for (let i = 0; i < 8; i++) p.soft(-30 + (i % 4) * 15 + (i > 3 ? 4 : 0), i > 3 ? -10 : -20, 13, 8, 3, C.stone);
  p.oval(0, -24, 32, 10, C.stone).oval(0, -24, 24, 6.5, C.waterDeep);
  for (const x of [-27, 27]) p.line([[x, -22], [x, -66]], 5, C.timber);
  p.line([[0, -62], [0, -40]], 1.6, C.ink).soft(-7, -42, 14, 11, 3, C.timberDark);
  p.poly([[-44, -60], [-30, -86], [30, -86], [44, -60]], C.moss).line([[-44, -60], [44, -60]], 4, C.mossDark).line([[-37, -73], [37, -73]], 1.8, C.mossDark, 0.7);
}

function reeds(p: Pen): void {
  p.curve([[0, 3], [-2, -14], [-7, -27]], 2.2, C.leafDark).curve([[2, 3], [3, -14], [8, -24]], 2.2, C.leaf).curve([[0, 3], [1, -20], [1, -32]], 1.8, C.leaf);
  p.oval(1, -32, 2.8, 6.5, C.timberDark);
}

