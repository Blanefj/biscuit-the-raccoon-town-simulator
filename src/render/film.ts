import { BlurFilter, Container, Filter, GlProgram, Graphics, Matrix, RenderTexture, Rectangle, Sprite, Texture, UniformGroup, type Application } from 'pixi.js';
import { POND, riverX, RIVER_HALF, LAMPS, WORLD, type Pt } from '../sim/town';
import type { WeatherKind } from '../sim/weather';
import type { TownView } from './town';

/**
 * How the town is lit, unless ?plain is on the end of the address. The same town, like a little model: long shadows,
 * glowing lamps, sunbeams, specks in the air, and a blur near the top and bottom. It changes nothing about him.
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
/** One pass: blur by how far from him it is up or down the screen, then colour, then darker corners. */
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
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.16);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.32);
  c += mix(vec3(-0.004, -0.02, 0.06), vec3(0.045, 0.014, -0.03), smoothstep(0.15, 0.75, l)) * (0.4 + uDusk);
  vec2 q = (at - 0.5) * vec2(0.85, 1.0);
  c *= 1.0 - 0.62 * smoothstep(0.3, 0.86, length(q));
  finalColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

interface Speck { node: Sprite; seed: number }

export class Film {
  private uniforms = new UniformGroup({ uFocus: { value: 0.5, type: 'f32' }, uBlur: { value: 0, type: 'f32' }, uDusk: { value: 0, type: 'f32' }, uTaps: { value: 25, type: 'f32' } });
  private filter = new Filter({ glProgram: GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'film' }), resources: { film: this.uniforms }, resolution: 'inherit', antialias: 'inherit' });
  private area = new Rectangle();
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

  constructor(stage: Container, world: Container, private town: TownView, private movers: readonly Container[]) {
    stage.filters = [this.filter];
    stage.filterArea = this.area;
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

  update(app: Application, time: number, hour: number, weather: WeatherKind, cold: boolean, view: { x: number; y: number; w: number; h: number }, zoom: number, him: Pt & { inside: boolean }, folk: readonly (Pt & { size?: number; hidden: boolean })[]): void {
    const { width, height } = app.screen;
    // If the picture can't keep up, do less.
    this.slow = max(0, this.slow + (app.ticker.elapsedMS > 24 && app.ticker.elapsedMS < 200 ? 1 : -2));
    if (this.slow > 90 && this.effort > 0) { this.effort--; this.slow = 0; }
    this.area.width = width; this.area.height = height;
    const sun = weather === 'sun' ? 1 : weather === 'cloud' ? 0.4 : 0.12;
    const up = ramp(hour, 6, 7.4) * (1 - ramp(hour, 18.7, 19.8));
    // How low it is: 1 near dawn and dusk, 0 at midday.
    const low = min(1, Math.abs(hour - 12.6) / 5.6);
    const dusk = max(ramp(hour, 16, 18.5), 1 - ramp(hour, 6.5, 8.5));
    const u = this.uniforms.uniforms;
    u.uFocus = max(0.3, min(0.7, ((him.y - 30 - view.y) * zoom) / height));
    u.uBlur = this.effort ? min(13, height / 95) : 0;
    u.uTaps = this.effort > 1 ? 25 : 12;
    this.filter.antialias = this.effort > 1 ? 'inherit' : 'off';
    u.uDusk = dusk;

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
    const night = 1 - up;
    for (const p of [{ ...him, hidden: him.inside }, ...folk]) {
      if (p.hidden) continue;
      const size = 'size' in p && p.size || 1;
      const lamp = LAMPS.reduce((a, b) => (hypot(b.x - p.x, b.y - p.y) < hypot(a.x - p.x, a.y - p.y) ? b : a));
      const d = max(1, hypot(lamp.x - p.x, lamp.y - p.y));
      const strong = night * max(0, 1 - d / 260);
      if (dark > 0.02) body(g, p, lean * 62 * size, -flat * 62 * size, 0.36 * dark);
      if (strong > 0.02) body(g, p, ((p.x - lamp.x) / d) * (34 + d * 0.3) * size, ((p.y - lamp.y) / d) * (22 + d * 0.18) * size, 0.4 * strong);
    }

    // Lamps and windows shine into the air as well as onto the ground.
    for (const h of this.halos) { h.wide.alpha = h.from.alpha * 0.17; if (h.core) h.core.alpha = min(1, h.from.alpha * 0.62); }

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
