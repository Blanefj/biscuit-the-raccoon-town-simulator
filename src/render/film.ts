import { BlurFilter, Container, Filter, GlProgram, Graphics, Matrix, RenderTexture, Rectangle, Sprite, Texture, TexturePool, UniformGroup, type Application, type FilterSystem, type RenderSurface } from 'pixi.js';
import { POND, riverX, RIVER_HALF, LAMPS, WORLD, type Pt } from '../sim/town';
import type { WeatherKind } from '../sim/weather';
import { mix } from './palette';
import { soil, SQUARE } from './soil';
import type { TownView } from './town';

/**
 * A trial look, only there with ?film on the end of the address. The town is drawn in little squares, like an old game,
 * and then lit like a model: long shadows, glowing lamps, sunbeams, specks in the air, and a blur near the top and bottom.
 * The squares come first and the light goes over them smooth. It changes nothing about him.
 */
const { sin, cos, min, max, hypot, exp } = Math;
const SHRINK = 2;
const ramp = (v: number, a: number, b: number): number => max(0, min(1, (v - a) / (b - a)));

const VERTEX = `in vec2 aPosition;
out vec2 vTextureCoord;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
void main(void) {
  vec2 p = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  p.x = p.x * (2.0 / uOutputTexture.x) - 1.0;
  p.y = p.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(p, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
}`;
/**
 * The town in squares. They are fixed to the ground, not the screen, so nothing crawls when the view moves.
 * A square next to something much lighter goes darker, which gives everybody a thin outline.
 */
const SQUARES = `in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uInputClamp;
uniform highp vec4 uOutputFrame;
uniform highp vec2 uFrom;
uniform highp float uSide;
vec3 at(vec2 square) {
  vec2 p = (square + 0.5) * uSide + uFrom - uOutputFrame.xy;
  return texture(uTexture, clamp(p * uInputSize.zw, uInputClamp.xy, uInputClamp.zw)).rgb;
}
float light(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main(void) {
  if (uSide < 1.5) { finalColor = texture(uTexture, vTextureCoord); return; }
  vec2 q = floor((vTextureCoord * uInputSize.xy + uOutputFrame.xy - uFrom) / uSide);
  vec3 c = at(q);
  float l = light(c);
  float most = max(max(light(at(q + vec2(1.0, 0.0))), light(at(q - vec2(1.0, 0.0)))), max(light(at(q + vec2(0.0, 1.0))), light(at(q - vec2(0.0, 1.0)))));
  c *= 1.0 - 0.42 * smoothstep(0.1, 0.34, most - l);
  // A light edge along the top of things, where the sky catches them.
  c *= 1.0 + 0.16 * smoothstep(0.03, 0.2, abs(light(at(q - vec2(0.0, 1.0))) - l)) * step(light(at(q - vec2(0.0, 1.0))), l);
  finalColor = vec4(c, 1.0);
}`;
/** What is bright enough to glow, and then a wide blur of it, one way and then the other. */
const GLOW = `in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uInputClamp;
uniform highp vec2 uWay;
uniform highp float uFloor;
void main(void) {
  vec3 sum = vec3(0.0);
  float all = 0.0;
  for (int i = -8; i < 9; i++) {
    float k = float(i);
    float w = exp(-k * k / 26.0);
    vec3 s = texture(uTexture, clamp(vTextureCoord + uWay * k * uInputSize.zw, uInputClamp.xy, uInputClamp.zw)).rgb;
    float bright = max(s.r, max(s.g, s.b));
    sum += s * w * (uFloor > 0.0 ? smoothstep(uFloor, 1.0, bright) : 1.0);
    all += w;
  }
  finalColor = vec4(sum / all, 1.0);
}`;
/** Last: blur by how far from him it is up or down the screen, then the glow, then colour, then darker corners. */
const FRAGMENT = `in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uInputClamp;
uniform highp vec4 uOutputFrame;
uniform highp float uFocus;
uniform highp float uBlur;
uniform highp float uDusk;
uniform highp float uTaps;
uniform sampler2D uGlow;
uniform highp vec2 uGlowSize;
uniform highp float uShine;
void main(void) {
  vec2 at = vTextureCoord * uInputSize.xy / uOutputFrame.zw;
  float away = max(0.0, abs(at.y - uFocus) - 0.17);
  float r = uBlur * smoothstep(0.0, 0.42, away);
  vec3 c = texture(uTexture, vTextureCoord).rgb;
  if (r > 0.4) {
    vec3 sum = c;
    float all = 1.0;
    for (int i = 1; i < 26; i++) {
      float k = float(i);
      if (k > uTaps) break;
      float a = k * 2.39996;
      vec2 uv = clamp(vTextureCoord + vec2(cos(a), sin(a)) * sqrt(k / uTaps) * r * uInputSize.zw, uInputClamp.xy, uInputClamp.zw);
      vec3 s = texture(uTexture, uv).rgb;
      float bright = max(s.r, max(s.g, s.b));
      float w = 1.0 + 1.5 * bright * bright * bright * uDusk;
      sum += s * w;
      all += w;
    }
    c = sum / all;
  }
  vec3 g = texture(uGlow, at * uOutputFrame.zw / uGlowSize).rgb * uShine;
  c = 1.0 - (1.0 - min(c, 1.0)) * (1.0 - min(g, 1.0));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.16);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.32);
  c += mix(vec3(-0.004, -0.02, 0.06), vec3(0.045, 0.014, -0.03), smoothstep(0.15, 0.75, l)) * (0.4 + uDusk);
  vec2 q = (at - 0.5) * vec2(0.85, 1.0);
  c *= 1.0 - 0.62 * smoothstep(0.3, 0.86, length(q));
  finalColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

/** The last pass, and the two that find its glow for it. Those are done small, since a blur hides that. */
class Finish extends Filter {
  private across = new UniformGroup({ uWay: { value: new Float32Array(2), type: 'vec2<f32>' }, uFloor: { value: 0.8, type: 'f32' } });
  private down = new UniformGroup({ uWay: { value: new Float32Array(2), type: 'vec2<f32>' }, uFloor: { value: 0, type: 'f32' } });
  private passes = [this.across, this.down].map((glow) => new Filter({ glProgram: GlProgram.from({ vertex: VERTEX, fragment: GLOW, name: 'glow' }), resources: { glow } }));
  spread = 5;
  set floor(v: number) { this.across.uniforms.uFloor = v; }

  constructor(readonly look: UniformGroup<{ uFocus: { value: number; type: 'f32' }; uBlur: { value: number; type: 'f32' }; uDusk: { value: number; type: 'f32' }; uTaps: { value: number; type: 'f32' }; uShine: { value: number; type: 'f32' }; uGlowSize: { value: Float32Array; type: 'vec2<f32>' } }>) {
    super({ glProgram: GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'film' }), resources: { film: look, uGlow: Texture.EMPTY.source }, resolution: 'inherit', antialias: 'off' });
  }
  override apply(system: FilterSystem, input: Texture, output: RenderSurface, clear: boolean): void {
    if (!this.look.uniforms.uShine) { super.apply(system, input, output, clear); return; }
    const [a, b] = [0, 1].map(() => TexturePool.getOptimalTexture({ width: input.frame.width, height: input.frame.height, resolution: 0.25, antialias: false })) as [Texture, Texture];
    this.across.uniforms.uWay[0] = this.spread;
    this.down.uniforms.uWay[1] = this.spread;
    this.passes[0]!.apply(system, input, a, true);
    this.passes[1]!.apply(system, a, b, true);
    this.look.uniforms.uGlowSize[0] = b.source.width;
    this.look.uniforms.uGlowSize[1] = b.source.height;
    this.resources.uGlow = b.source;
    super.apply(system, input, output, clear);
    TexturePool.returnTexture(a);
    TexturePool.returnTexture(b);
  }
}

interface Speck { node: Sprite; seed: number }

export class Film {
  private uniforms = new UniformGroup({ uFocus: { value: 0.5, type: 'f32' }, uBlur: { value: 0, type: 'f32' }, uDusk: { value: 0, type: 'f32' }, uTaps: { value: 25, type: 'f32' }, uShine: { value: 0, type: 'f32' }, uGlowSize: { value: new Float32Array([1, 1]), type: 'vec2<f32>' } });
  private filter = new Finish(this.uniforms);
  private grid = new UniformGroup({ uFrom: { value: new Float32Array(2), type: 'vec2<f32>' }, uSide: { value: 3, type: 'f32' } });
  /** Hard edges and one dot to a point are all that squares need, which saves a phone a lot of work. */
  private squares = new Filter({ glProgram: GlProgram.from({ vertex: VERTEX, fragment: SQUARES, name: 'squares' }), resources: { grid: this.grid }, resolution: 1, antialias: 'off' });
  private grass: Sprite;
  private clouds: Sprite[] = [];
  /** Leaves right in front of the glass, too near to be sharp. */
  private near: Sprite[] = [];
  private area = new Rectangle();
  /** The same, measured in the town. */
  private seen = new Rectangle();
  private casters = new Container();
  private cast = 0;
  /** The drawings the shadows share. One that has been thrown away can't be drawn again. */
  private shared: Graphics['context'][] = [];
  private when = -1;
  private shadows = RenderTexture.create({ width: WORLD.w / SHRINK, height: WORLD.h / SHRINK, antialias: true });
  private ground = new Sprite(this.shadows);
  private people = new Graphics();
  private halos: { from: Sprite; wide: Sprite; core: Sprite | null }[] = [];
  private shine = new Container();
  private specks: Speck[] = [];
  private beams: Sprite[] = [];
  private glints: Sprite[] = [];
  /** How hard it may work: 2 is everything, 1 a rougher blur and edges, 0 no blur at all. It only ever goes down. */
  private effort = Math.min(2, Number(new URLSearchParams(location.search).get('film') || 2));
  private slow = 0;

  constructor(stage: Container, private world: Container, private town: TownView, private movers: readonly Container[]) {
    stage.filters = [this.filter];
    stage.filterArea = this.area;
    const drawn = new Container();
    drawn.addChild(...world.children.slice());
    drawn.filters = [this.squares];
    drawn.filterArea = this.seen;
    world.addChild(drawn);
    const { green, stone } = soil();
    this.grass = new Sprite(green);
    const paved = new Sprite(stone);
    for (const s of [this.grass, paved]) s.scale.set(SQUARE);
    // Over the ground and its snow, and under the water's ripples.
    town.root.addChildAt(this.grass, 2);
    town.root.addChildAt(paved, 3);
    this.ground.scale.set(SHRINK);
    const under = town.root.getChildIndex(town.objects);
    town.root.addChildAt(this.ground, under);
    town.root.addChildAt(this.people, under + 1);
    const add = (tint: number): Sprite => { const s = new Sprite(town.glowTexture); s.anchor.set(0.5); s.tint = tint; s.blendMode = 'add'; s.alpha = 0; this.shine.addChild(s); return s; };
    for (const g of town.glows) {
      const wide = add(g.lamp ? 0xff9d45 : 0xff8f3e);
      wide.position.copyFrom(g.node.position);
      wide.scale.set(g.node.scale.x * (g.lamp ? 1.15 : 1.2));
      const core = g.lamp ? add(0xffe2a8) : null;
      core?.position.copyFrom(g.node.position);
      core?.scale.set(0.24);
      this.halos.push({ from: g.node, wide, core });
    }
    for (let i = 0; i < 40; i++) this.specks.push({ node: add(i % 4 ? 0xffd27a : 0xfff0c0), seed: i });
    for (let i = 0; i < 46; i++) this.glints.push(add(0xffc98a));
    const ray = beamTexture();
    for (let i = 0; i < 6; i++) { const b = add(0xffc27a); b.texture = ray; b.anchor.set(0.5, 0); this.beams.push(b); }
    world.addChild(this.shine);
    for (let i = 0; i < 7; i++) {
      const c = new Sprite(town.glowTexture);
      c.anchor.set(0.5); c.tint = 0x2a2c58; c.scale.set(3.4 + (i % 3), 1.7 + (i % 2) * 0.6);
      town.root.addChild(c);
      this.clouds.push(c);
    }
    const leaf = [0, 1, 2].map(leavesTexture);
    for (let i = 0; i < 6; i++) { const s = new Sprite(leaf[i % 3]!); s.anchor.set(0.5, 1); stage.addChild(s); this.near.push(s); }
  }

  /** The shape of everything that stands up, sharing its drawing, so that a tree that turns has a shadow that turns. */
  private gather(): void {
    for (const c of this.casters.removeChildren()) c.destroy({ children: true });
    this.shared = [];
    const copy = (from: Container): Container | null => {
      if (!from.visible || from.alpha < 0.02) return null;
      const to = from instanceof Graphics ? new Graphics(from.context) : new Container();
      if (from instanceof Graphics) this.shared.push(from.context);
      to.position.copyFrom(from.position); to.scale.copyFrom(from.scale); to.rotation = from.rotation;
      if (!(from instanceof Graphics)) for (const c of from.children) { const k = copy(c as Container); if (k) to.addChild(k); }
      return to;
    };
    for (const o of this.town.objects.children) {
      if (this.movers.includes(o as Container)) continue;
      const c = copy(o as Container);
      if (!c) continue;
      const lean = new Container();
      lean.label = String(o.zIndex);
      lean.addChild(c);
      this.casters.addChild(lean);
    }
    this.casters.tint = 0x000000;
    this.casters.filters = [new BlurFilter({ strength: 0.8, quality: 2, antialias: 'on', resolution: 1 })];
    this.casters.filterArea = new Rectangle(0, 0, WORLD.w, WORLD.h);
    this.cast = this.town.objects.children.length;
  }

  update(app: Application, time: number, hour: number, weather: WeatherKind, cold: boolean, view: { x: number; y: number; w: number; h: number }, zoom: number, him: Pt & { inside: boolean }, folk: readonly (Pt & { hidden: boolean })[]): void {
    const { width, height } = app.screen;
    // If the picture can't keep up, do less.
    this.slow = max(0, this.slow + (app.ticker.elapsedMS > 24 && app.ticker.elapsedMS < 200 ? 1 : -2));
    if (this.slow > 90 && this.effort > 0) { this.effort--; this.slow = 0; }
    this.area.width = width; this.area.height = height;
    this.seen.x = view.x; this.seen.y = view.y; this.seen.width = view.w; this.seen.height = view.h;
    const sun = weather === 'sun' ? 1 : weather === 'cloud' ? 0.4 : 0.12;
    const up = ramp(hour, 6, 7.4) * (1 - ramp(hour, 18.7, 19.8));
    // How low it is: 1 near dawn and dusk, 0 at midday.
    const low = min(1, Math.abs(hour - 12.6) / 5.6);
    const dusk = max(ramp(hour, 16, 18.5), 1 - ramp(hour, 6.5, 8.5));
    const u = this.uniforms.uniforms;
    u.uFocus = max(0.3, min(0.7, ((him.y - 30 - view.y) * zoom) / height));
    u.uBlur = this.effort ? min(13, height / 95) : 0;
    u.uTaps = this.effort > 1 ? 25 : 12;
    u.uDusk = dusk;
    const night = 1 - up;
    // By day only the very brightest things glow, and after dark every lit window does.
    u.uShine = this.effort ? 0.12 + 0.12 * dusk + 0.42 * night : 0;
    this.filter.floor = 0.9 - 0.3 * night;
    // Squares are a whole number of screen dots across, so that they are all the same size. From far off there are none.
    const dots = app.renderer.resolution;
    const side = Math.round(SQUARE * zoom * dots) / dots;
    this.grid.uniforms.uSide = side;
    this.grid.uniforms.uFrom[0] = this.world.x;
    this.grid.uniforms.uFrom[1] = this.world.y;
    this.grass.alpha = cold ? 0.35 : 1;

    // Clouds go over, and their shadows cross the town.
    this.clouds.forEach((c, i) => {
      c.position.set(((i * 613 + time * 11) % (WORLD.w + 1400)) - 700, (i * 467) % WORLD.h);
      c.alpha = (weather === 'sun' ? 0.2 : 0.12) * up;
    });
    // The near leaves slide past faster than the ground does.
    const tall = min(190, height * 0.2);
    this.near.forEach((s, i) => {
      const lap = max(width * 2.4, 1500);
      const x = (((i * lap) / 6 + (i % 2) * 90 - view.x * zoom * 1.35) % lap + lap) % lap - lap * 0.2;
      const off = Math.abs(x / width - 0.5);
      s.scale.set((tall / 256) * (i % 2 ? 1.25 : 1) * (i % 3 ? 1 : -1), tall / 256);
      s.position.set(x, height + tall * (0.12 + 0.5 * max(0, 1 - off / 0.42)));
      s.rotation = sin(time * 0.5 + i) * 0.02;
      s.tint = mix(cold ? 0x71849c : 0x3d5a34, 0x141833, 0.75 * night);
      s.alpha = 0.92;
    });

    // Shadows. They swing round slowly, so they are only drawn now and then.
    const lean = ((hour - 12.6) / 5.6) * 1.55;
    const flat = -(0.2 + 0.22 * low);
    const dark = up * sun;
    this.ground.visible = dark > 0.02;
    this.ground.alpha = 0.42 * dark;
    if (this.ground.visible && (Math.abs(hour - this.when) > 0.02 || this.cast !== this.town.objects.children.length)) {
      if (this.cast !== this.town.objects.children.length || this.when < 0 || this.shared.some((c) => !c.instructions) || Math.abs(hour - this.when) > 0.5) this.gather();
      this.when = hour;
      const m = new Matrix();
      for (const c of this.casters.children) { const foot = Number(c.label); c.setFromMatrix(m.set(1, 0, -lean, flat, foot * lean, foot * (1 - flat))); }
      app.renderer.render({ container: this.casters, target: this.shadows, clear: true, clearColor: [0, 0, 0, 0], transform: new Matrix().scale(1 / SHRINK, 1 / SHRINK) });
    }
    const g = this.people.clear();
    for (const p of [{ ...him, hidden: him.inside }, ...folk]) {
      if (p.hidden) continue;
      const lamp = LAMPS.reduce((a, b) => (hypot(b.x - p.x, b.y - p.y) < hypot(a.x - p.x, a.y - p.y) ? b : a));
      const d = max(1, hypot(lamp.x - p.x, lamp.y - p.y));
      const strong = night * max(0, 1 - d / 260);
      if (dark > 0.02) body(g, p, lean * 62, -flat * 62, 0.36 * dark);
      if (strong > 0.02) body(g, p, ((p.x - lamp.x) / d) * (34 + d * 0.3), ((p.y - lamp.y) / d) * (22 + d * 0.18), 0.4 * strong);
    }

    // Lamps and windows shine into the air as well as onto the ground.
    for (const h of this.halos) { h.wide.alpha = h.from.alpha * (0.08 + 0.09 * night); if (h.core) h.core.alpha = min(1, h.from.alpha * 0.62); }

    // Sunbeams, near dawn and dusk.
    const ray = dark * ramp(low, 0.5, 0.85);
    this.beams.forEach((b, i) => {
      b.visible = ray > 0.02;
      const drift = (((i * 0.19 + time * 0.004) % 1) + 1) % 1;
      b.position.set(view.x + view.w * (drift * 1.7 - (lean > 0 ? 0.55 : 0.15)), view.y - view.h * 0.12);
      b.rotation = lean > 0 ? -0.62 : 0.62;
      b.scale.set((view.w / 256) * (0.32 + (i % 3) * 0.16), (view.h / 256) * 1.6);
      b.alpha = ray * (0.24 + 0.08 * sin(time * 0.3 + i * 2)) * sin(drift * Math.PI);
    });

    // Specks. Bright ones after dark, and dust in the sun before it.
    const air = weather === 'rain' || weather === 'snow' ? 0 : max(ray, ramp(hour, 17.5, 19.5), 1 - ramp(hour, 5, 7));
    // In winter it is frost in the air. Nothing with wings is out.
    for (const { node, seed: i } of this.specks) {
      node.visible = air > 0.02;
      const w = view.w + 80;
      const h = view.h + 80;
      const wrap = (v: number, n: number): number => ((v % n) + n) % n;
      node.position.set(view.x - 40 + wrap(i * 197.3 - view.x + time * (5 + (i % 4) * 2) + sin(time * 0.5 + i) * 26, w), view.y - 40 + wrap(i * 131.9 - view.y - time * (4 + (i % 3) * 2) + cos(time * 0.6 + i * 2) * 20, h));
      node.tint = cold ? 0xe4efff : i % 4 ? 0xffd27a : 0xfff0c0;
      node.scale.set((i % 6 ? 0.03 : 0.058) * (cold ? 0.7 : 1) * (1 + 0.3 * sin(i)));
      node.alpha = air * max(0, 0.45 + 0.55 * sin(time * (0.8 + (i % 4) * 0.2) + i * 1.9));
    }
    // Light catching on the water.
    const wetLight = max(ray, 0.35 * up * sun, 0.4 * night);
    this.glints.forEach((s, i) => {
      const inPond = i % 3 === 0;
      const a = i * 2.4;
      const y = inPond ? POND.y + sin(a) * POND.ry * 0.8 * ((i % 7) / 7 + 0.1) : (i * 67 + time * 9) % WORLD.h;
      const x = inPond ? POND.x + cos(a) * POND.rx * 0.85 * ((i % 5) / 5 + 0.1) : riverX(y) + sin(i * 5.1) * RIVER_HALF * 0.75;
      s.position.set(x, y);
      s.tint = night > 0.6 ? 0xa9c4ff : 0xffcf90;
      s.scale.set(0.2, 0.028);
      s.alpha = wetLight * max(0, sin(time * 1.6 + i * 2.3)) ** 2;
    });
  }
}

/** Somebody's shadow: a soft shape from their feet to where their head falls. */
function body(g: Graphics, p: Pt, dx: number, dy: number, alpha: number): void {
  const n = hypot(dx, dy) || 1;
  const [ox, oy] = [(-dy / n) * 15, (dx / n) * 15 * 0.55];
  g.moveTo(p.x - ox, p.y - oy).bezierCurveTo(p.x - ox * 1.25 + dx * 0.5, p.y - oy * 1.25 + dy * 0.5, p.x - ox + dx * 1.15, p.y - oy + dy * 1.15, p.x + dx * 1.12, p.y + dy * 1.12)
    .bezierCurveTo(p.x + ox + dx * 1.15, p.y + oy + dy * 1.15, p.x + ox * 1.25 + dx * 0.5, p.y + oy * 1.25 + dy * 0.5, p.x + ox, p.y + oy).fill({ color: 0x000000, alpha: alpha * exp(-n / 400) });
}

function beamTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const across = ctx.createLinearGradient(0, 0, 256, 0);
  for (const [k, a] of [[0, 0], [0.35, 0.7], [0.5, 1], [0.65, 0.7], [1, 0]] as const) across.addColorStop(k, `rgba(255,255,255,${a})`);
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, 256, 256);
  const down = ctx.createLinearGradient(0, 0, 0, 256);
  down.addColorStop(0, 'rgba(0,0,0,0)');
  down.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = down;
  ctx.fillRect(0, 0, 256, 256);
  return Texture.from(canvas);
}

/** A clump of leaves, already out of focus. The shape is drawn off to one side, and only its soft shadow lands here. */
function leavesTexture(which: number): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.shadowBlur = 16;
  ctx.shadowOffsetX = 1000;
  for (let i = 0; i < 13; i++) {
    const a = (i / 12 - 0.5) * 2.3;
    const long = 120 + ((i * 53 + which * 37) % 70);
    ctx.shadowColor = i % 3 ? '#cfcfcf' : '#ffffff';
    ctx.save();
    ctx.translate(128 - 1000, 262);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, -long * 0.55, 13 + (i % 3) * 4, long * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return Texture.from(canvas);
}
