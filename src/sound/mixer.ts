import type { SimState } from '../sim/state';
import type { Pt } from '../sim/town';
import { bed, Listener, placed, type Bed } from './cues';
import { BAR, compose, type Air } from './score';
import { noise, play, room, sound } from './voices';

export interface Levels { music: number; town: number }

/** Joins the tune, the weather and the small sounds together. Works the same live or faster than real time, for checking. */
export class Mixer {
  private music: GainNode;
  private town: GainNode;
  /** The tune falls back when something else is making a noise. */
  private hush: GainNode;
  private outside: BiquadFilterNode;
  private beds: Record<'rain' | 'wind' | 'river' | 'crickets' | 'hum', GainNode>;
  private listener = new Listener();
  private bar: number | null = null;
  private drops = 0;

  constructor(private ctx: BaseAudioContext, to: AudioNode = ctx.destination) {
    // Nothing should ever be startling, whatever happens to coincide.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14; limit.knee.value = 10; limit.ratio.value = 6; limit.attack.value = 0.005; limit.release.value = 0.25;
    limit.connect(to);
    this.music = ctx.createGain();
    this.town = ctx.createGain();
    this.music.gain.value = this.town.gain.value = 0;
    const echo = ctx.createConvolver();
    echo.buffer = room(ctx);
    const some = ctx.createGain();
    some.gain.value = 0.5;
    this.hush = ctx.createGain();
    this.music.connect(this.hush);
    this.hush.connect(limit);
    this.hush.connect(some).connect(echo).connect(limit);
    this.town.connect(limit);
    const faint = ctx.createGain();
    faint.gain.value = 0.12;
    this.town.connect(faint).connect(echo);

    // Weather and water, all from the same noise, through one filter that closes when he goes indoors.
    this.outside = ctx.createBiquadFilter();
    this.outside.type = 'lowpass';
    this.outside.frequency.value = 9000;
    this.outside.connect(this.town);
    const layer = (parts: readonly (readonly [BiquadFilterType, number, number, number])[], sway: number, depth: number): GainNode => {
      const g = ctx.createGain();
      g.gain.value = 0;
      const rock = ctx.createGain();
      rock.connect(g).connect(this.outside);
      const slow = ctx.createOscillator();
      const by = ctx.createGain();
      slow.frequency.value = sway;
      by.gain.value = depth;
      slow.connect(by).connect(rock.gain);
      slow.start();
      parts.forEach(([type, freq, q, loud], i) => {
        const n = ctx.createBufferSource();
        n.buffer = noise(ctx);
        n.loop = true;
        n.playbackRate.value = 1 - i * 0.13;
        const f = ctx.createBiquadFilter();
        f.type = type; f.frequency.value = freq; f.Q.value = q;
        const l = ctx.createGain();
        l.gain.value = loud;
        n.connect(f).connect(l).connect(rock);
        n.start(0, i * 1.1);
      });
      return g;
    };
    this.beds = {
      rain: layer([['bandpass', 5200, 0.5, 0.05], ['lowpass', 520, 0.4, 0.06]], 0.11, 0.18),
      wind: layer([['bandpass', 300, 0.6, 0.12]], 0.07, 0.6),
      river: layer([['bandpass', 620, 0.8, 0.12], ['bandpass', 1900, 1.2, 0.045]], 0.35, 0.22),
      crickets: this.crickets(),
      hum: this.hum(),
    };
  }

  /** Low notes that don't agree, and a breath going in and out over them. */
  private hum(): GainNode {
    const { ctx } = this;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(this.town);
    for (const [type, pitch, loud, sway] of [['sine', 55, 0.13, 0.05], ['sine', 58.3, 0.11, 0.083], ['triangle', 110.6, 0.03, 0.061], ['sine', 164.2, 0.014, 0.037]] as const) {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.value = pitch;
      const a = ctx.createGain();
      a.gain.value = loud;
      const l = ctx.createOscillator();
      const d = ctx.createGain();
      l.frequency.value = sway; d.gain.value = loud * 0.6;
      l.connect(d).connect(a.gain);
      l.start();
      o.connect(a).connect(g);
      o.start();
    }
    const n = ctx.createBufferSource();
    n.buffer = noise(ctx); n.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = 1.1;
    const b = ctx.createGain();
    b.gain.value = 0.05;
    const l = ctx.createOscillator();
    const d = ctx.createGain();
    l.frequency.value = 0.17; d.gain.value = 0.05;
    l.connect(d).connect(b.gain);
    l.start();
    n.connect(f).connect(b).connect(g);
    n.start();
    return g;
  }
  /** Two of them, not quite together. */
  private crickets(): GainNode {
    const { ctx } = this;
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(this.outside);
    for (const [pitch, trill, call] of [[4150, 26, 0.71], [4480, 29, 0.53]] as const) {
      const o = ctx.createOscillator();
      o.frequency.value = pitch;
      const a = ctx.createGain();
      a.gain.value = 0.5;
      const c = ctx.createGain();
      c.gain.value = 0;
      for (const [rate, target, type, depth] of [[trill, a, 'sine', 0.5], [call, c, 'square', 0.009]] as const) {
        const l = ctx.createOscillator();
        l.type = type;
        l.frequency.value = rate;
        const d = ctx.createGain();
        d.gain.value = depth;
        // Rounded off, so that the calls don't click.
        const r = ctx.createBiquadFilter();
        r.type = 'lowpass';
        r.frequency.value = type === 'square' ? 9 : 200;
        l.connect(d).connect(r).connect(target.gain);
        l.start();
      }
      const lift = ctx.createConstantSource();
      lift.offset.value = 0.009;
      lift.connect(c.gain);
      lift.start();
      o.connect(a).connect(c).connect(g);
      o.start();
    }
    return g;
  }

  levels(l: Levels, over = 0.4): void {
    const t = this.ctx.currentTime;
    // Squared, because ears hear in proportion.
    this.music.gain.setTargetAtTime(l.music ** 2 * 1.5, t, over);
    this.town.gain.setTargetAtTime(l.town ** 2 * 1.5, t, over);
  }

  /** Write out any bars that are about to begin. `now` is the shared time in seconds. */
  score(now: number, air: Air, at = this.ctx.currentTime, ahead = 1.2): void {
    const upto = Math.floor((now + ahead) / BAR);
    // First time, or after a gap: join in where everybody else is.
    if (this.bar === null || upto - this.bar > 2 || upto < this.bar - 2) this.bar = Math.floor(now / BAR) - 1;
    while (this.bar < upto) {
      this.bar++;
      const start = at + this.bar * BAR - now;
      for (const n of compose(this.bar, air)) {
        const t = start + n.at;
        if (t >= at) play(this.ctx, this.music, n, t);
      }
    }
  }

  /** Call as often as the picture is drawn. */
  update(s: SimState, dt: number, ear: Pt, width: number, zoom: number, at = this.ctx.currentTime): void {
    const b: Bed = bed(s, ear, zoom);
    for (const k of ['rain', 'wind', 'river', 'crickets', 'hum'] as const) this.beds[k].gain.setTargetAtTime(b[k], at, k === 'rain' ? 2 : 0.8);
    this.hush.gain.setTargetAtTime(1 - Math.min(0.85, b.hum * 1.3), at, 3);
    this.outside.frequency.setTargetAtTime(b.open === 1 ? 9000 : 700, at, 0.25);
    for (const h of this.listener.hear(s, dt, ear)) {
      const { loud, pan } = placed(h.at, ear, width);
      if (loud > 0.04) this.cue(h.cue, loud, pan, at, h.pitch);
    }
    // Single drops you can pick out from the rest.
    if (b.rain > 0 && (this.drops -= dt) <= 0) {
      this.drops = 0.06 + Math.random() * 0.3;
      this.cue('plop', 0.04 + Math.random() * 0.06, Math.random() * 1.4 - 0.7, at, 1.6 + Math.random() * 1.6);
    }
  }
  private cue(cue: Parameters<typeof sound>[2], loud: number, pan: number, at: number, pitch?: number): void {
    const g = this.ctx.createGain();
    g.gain.value = loud * 2.4;
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(this.town);
    sound(this.ctx, g, cue, at + 0.01, pitch);
  }
}
