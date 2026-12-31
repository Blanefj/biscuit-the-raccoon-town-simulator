import type { Cue } from './cues';
import type { Note } from './score';

/** Every sound is made here out of simple waves and noise. There are no recordings. */
const hertz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
const between = (a: number, b: number): number => a + Math.random() * (b - a);

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
export function noise(ctx: BaseAudioContext): AudioBuffer {
  let b = noises.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noises.set(ctx, b);
  }
  return b;
}
/** The sound of a small wooden room, for the music to sit in. */
export function room(ctx: BaseAudioContext, seconds = 2.6): AudioBuffer {
  const b = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let soft = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / d.length;
      // Duller as it dies away.
      const k = 0.55 - 0.45 * t;
      soft += ((Math.random() * 2 - 1) - soft) * k;
      d[i] = soft * (1 - t) ** 3.2;
    }
  }
  return b;
}

/** A gain that swells to `loud` and fades away, ready to be fed. */
function swell(ctx: BaseAudioContext, to: AudioNode, at: number, up: number, loud: number, down: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(loud, at + up);
  g.gain.exponentialRampToValueAtTime(0.0001, at + up + down);
  g.connect(to);
  return g;
}
interface Wave { type?: OscillatorType; from: number; to?: number; at: number; for: number }
function wave(ctx: BaseAudioContext, to: AudioNode, w: Wave): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = w.type ?? 'sine';
  o.frequency.setValueAtTime(w.from, w.at);
  if (w.to) o.frequency.exponentialRampToValueAtTime(w.to, w.at + w.for);
  o.connect(to);
  o.start(w.at);
  o.stop(w.at + w.for + 0.05);
  return o;
}
function tone(ctx: BaseAudioContext, to: AudioNode, at: number, from: number, upto: number, secs: number, loud: number, type: OscillatorType = 'sine', up = 0.008): void {
  wave(ctx, swell(ctx, to, at, up, loud, secs), { type, from, to: upto, at, for: secs + up });
}
function hiss(ctx: BaseAudioContext, to: AudioNode, at: number, type: BiquadFilterType, from: number, upto: number, q: number, up: number, secs: number, loud: number): void {
  const n = ctx.createBufferSource();
  n.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(upto, at + up + secs);
  n.connect(f).connect(swell(ctx, to, at, up, loud, secs));
  n.start(at, Math.random() * 3);
  n.stop(at + up + secs + 0.05);
}

export function play(ctx: BaseAudioContext, to: AudioNode, n: Note, at: number): void {
  const f = hertz(n.midi);
  if (n.voice === 'pad') {
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 850;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.034 * n.loud, at + 1.1);
    g.gain.setValueAtTime(0.034 * n.loud, at + Math.max(1.1, n.for - 0.6));
    g.gain.linearRampToValueAtTime(0, at + n.for + 1.4);
    low.connect(g).connect(to);
    for (const off of [0.9975, 1.0025]) wave(ctx, low, { type: 'triangle', from: f * off, at, for: n.for + 1.4 });
  } else if (n.voice === 'bass') {
    tone(ctx, to, at, f, f, Math.max(1.6, n.for), 0.1 * n.loud, 'sine', 0.04);
    // An octave up, faintly, for phones that can't reach the bottom one.
    tone(ctx, to, at, f * 2, f * 2, 1.4, 0.026 * n.loud, 'triangle', 0.03);
  } else if (n.voice === 'pluck') {
    tone(ctx, to, at, f, f, 1.5, 0.1 * n.loud, 'triangle', 0.006);
    tone(ctx, to, at, f * 2, f * 2, 0.6, 0.028 * n.loud, 'sine', 0.004);
    hiss(ctx, to, at, 'bandpass', 1800, 900, 1.5, 0.002, 0.03, 0.02 * n.loud);
  } else {
    // A music box: the bright overtones are gone almost at once.
    tone(ctx, to, at, f, f, 2.4, 0.066 * n.loud, 'sine', 0.003);
    tone(ctx, to, at, f * 2.76, f * 2.76, 0.55, 0.016 * n.loud, 'sine', 0.002);
    tone(ctx, to, at, f * 5.4, f * 5.4, 0.14, 0.006 * n.loud, 'sine', 0.002);
  }
}

type Maker = (ctx: BaseAudioContext, to: AudioNode, at: number, pitch: number) => void;
const FOOT = (freq: number, loud: number): Maker => (c, to, t, p) => {
  const f = freq * p * between(0.88, 1.12);
  hiss(c, to, t, 'lowpass', f * 4, f * 1.6, 0.6, 0.004, 0.07, loud);
  tone(c, to, t, f * 0.42, f * 0.24, 0.07, loud * 0.8, 'sine', 0.003);
};
const VOICE: Record<Cue, Maker> = {
  step: FOOT(330, 0.1),
  woodstep: (c, to, t, p) => { const f = between(150, 190) * p; tone(c, to, t, f, f * 0.7, 0.09, 0.13, 'triangle', 0.002); hiss(c, to, t, 'bandpass', 900, 500, 1, 0.002, 0.04, 0.05); },
  wetstep: (c, to, t, p) => { FOOT(300, 0.08)(c, to, t, p); hiss(c, to, t + 0.02, 'bandpass', 1500, 2600, 1.2, 0.02, 0.09, 0.06); },
  munch: (c, to, t) => { for (let i = 0; i < 3; i++) hiss(c, to, t + i * between(0.05, 0.08), 'bandpass', between(1100, 2100), 800, 1.4, 0.004, 0.045, 0.13); },
  sip: (c, to, t) => { hiss(c, to, t, 'bandpass', 1500, 3200, 3, 0.18, 0.12, 0.1); tone(c, to, t + 0.55, 420, 230, 0.16, 0.05, 'sine', 0.03); },
  dig: (c, to, t) => { hiss(c, to, t, 'bandpass', between(500, 800), between(1300, 1900), 0.9, 0.05, 0.14, 0.15); },
  tap: (c, to, t) => { const f = between(620, 760); for (const d of Math.random() < 0.5 ? [0] : [0, 0.17]) { tone(c, to, t + d, f, f * 0.8, 0.06, 0.14, 'triangle', 0.001); hiss(c, to, t + d, 'bandpass', 2200, 1200, 1, 0.001, 0.03, 0.09); } },
  reel: (c, to, t) => { if (Math.random() < 0.5) for (let i = 0; i < 9; i++) hiss(c, to, t + i * 0.065, 'bandpass', 3400, 3000, 6, 0.001, 0.018, 0.16); else VOICE.plop(c, to, t, 1.5); },
  plop: (c, to, t, p) => { tone(c, to, t, 300 * p, 820 * p, 0.09, 0.13, 'sine', 0.008); tone(c, to, t + 0.11, 480 * p, 1100 * p, 0.06, 0.06, 'sine', 0.006); hiss(c, to, t, 'bandpass', 900, 2200, 0.8, 0.01, 0.16, 0.05); },
  page: (c, to, t) => { hiss(c, to, t, 'bandpass', 1800, 5200, 0.7, 0.13, 0.16, 0.075); hiss(c, to, t + 0.27, 'bandpass', 3200, 1700, 0.8, 0.01, 0.07, 0.06); },
  snore: (c, to, t) => { hiss(c, to, t, 'bandpass', 300, 480, 2.4, 0.8, 0.5, 0.13); hiss(c, to, t + 1.8, 'bandpass', 1300, 700, 1.6, 0.35, 0.9, 0.05); },
  sniff: (c, to, t) => { for (let i = 0; i < 2 + Math.round(Math.random()); i++) hiss(c, to, t + i * 0.17, 'bandpass', 1500, 2700, 1.6, 0.05, 0.06, 0.12); },
  chirrup: (c, to, t, p) => { for (let i = 0; i < 4; i++) tone(c, to, t + i * 0.075, (560 + i * 95) * p, (760 + i * 110) * p, 0.06, 0.07, 'triangle', 0.012); },
  hello: (c, to, t, p) => { tone(c, to, t, 520 * p, 690 * p, 0.12, 0.08, 'triangle', 0.02); tone(c, to, t + 0.17, 700 * p, 560 * p, 0.17, 0.08, 'triangle', 0.02); },
  // Talking, from a long way down.
  whisper: (c, to, t) => { for (let i = 0, at = t; i < 6; i++) { const l = between(0.16, 0.34); hiss(c, to, at, 'bandpass', between(700, 1500), between(500, 1100), 5, l * 0.4, l * 0.7, 0.16); at += l + between(0.03, 0.14); } tone(c, to, t, 92, 61, 2.4, 0.07, 'sine', 0.5); },
  // Talking, with no words in it.
  mumble: (c, to, t, p) => {
    const mouth = c.createBiquadFilter();
    mouth.type = 'bandpass'; mouth.Q.value = 1.6;
    mouth.connect(to);
    let at = t;
    for (let i = 0, n = 3 + Math.floor(Math.random() * 5); i < n; i++) {
      const long = between(0.07, 0.15);
      const f = between(215, 300) * p * (i === n - 1 ? 0.85 : 1);
      mouth.frequency.setValueAtTime(between(520, 1300) * Math.sqrt(p), at);
      tone(c, mouth, at, f, f * between(0.88, 1.14), long, 0.15, 'sawtooth', 0.02);
      at += long + between(0.02, 0.07);
    }
  },
  door: (c, to, t) => { tone(c, to, t, 210, 290, 0.22, 0.03, 'sawtooth', 0.05); tone(c, to, t + 0.34, 120, 70, 0.12, 0.2, 'sine', 0.003); hiss(c, to, t + 0.34, 'lowpass', 900, 300, 0.7, 0.002, 0.08, 0.12); },
  shopbell: (c, to, t) => { for (const [d, f] of [[0, 1975], [0.11, 2350], [0.25, 1975]] as const) { tone(c, to, t + d, f, f, 0.7, 0.036, 'sine', 0.002); tone(c, to, t + d, f * 2.7, f * 2.7, 0.2, 0.01, 'sine', 0.002); } },
  splash: (c, to, t) => { hiss(c, to, t, 'bandpass', 700, 2600, 0.6, 0.012, 0.32, 0.22); for (let i = 0; i < 4; i++) tone(c, to, t + between(0.05, 0.4), between(600, 900), between(1100, 1800), 0.05, 0.05, 'sine', 0.005); },
  made: (c, to, t) => { [77, 81, 84, 89].forEach((m, i) => play(c, to, { voice: 'bell', at: 0, for: 2, midi: m, loud: 1.5 }, t + i * 0.13)); },
  chimes: (c, to, t) => { const notes = [84, 86, 89, 91, 93]; for (let i = 0; i < 4; i++) play(c, to, { voice: 'bell', at: 0, for: 2, midi: notes[Math.floor(Math.random() * 5)]!, loud: between(0.3, 0.7) }, t + i * between(0.15, 0.4)); },
  bird: (c, to, t, p) => {
    const kind = Math.floor(Math.random() * 4);
    const f = 2900 * p;
    if (kind === 0) for (let i = 0; i < 3; i++) tone(c, to, t + i * 0.13, f * 1.15, f * 0.85, 0.08, 0.03, 'sine', 0.015);
    else if (kind === 1) { tone(c, to, t, f, f * 1.22, 0.16, 0.028, 'sine', 0.04); tone(c, to, t + 0.26, f * 0.92, f * 0.86, 0.26, 0.028, 'sine', 0.04); }
    else if (kind === 2) for (let i = 0; i < 8; i++) tone(c, to, t + i * 0.062, f * (i % 2 ? 1.16 : 0.98), f * 1.05, 0.045, 0.022, 'sine', 0.01);
    // Somewhere further off, a wood pigeon.
    else for (const [d, l, g] of [[0, 0.2, 1], [0.3, 0.42, 1.12], [0.85, 0.36, 1], [1.4, 0.18, 0.94]] as const) tone(c, to, t + d, 455 * g, 430 * g, l, 0.034, 'sine', 0.07);
  },
  owl: (c, to, t) => { for (const [d, l] of [[0, 0.32], [0.75, 0.12], [0.98, 0.12], [1.24, 0.6]] as const) tone(c, to, t + d, 372, 340, l, 0.05, 'sine', 0.07); },
  frog: (c, to, t) => { for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) tone(c, to, t + k * 0.42 + i * 0.032, 330 + i * 14, 250, 0.024, 0.05, 'triangle', 0.004); },
  botstep: (c, to, t) => { for (let i = 0; i < 3; i++) tone(c, to, t + i * 0.22, 1500, 900, 0.03, 0.03, 'triangle', 0.003); },
  bothello: (c, to, t) => { tone(c, to, t, 620, 640, 0.12, 0.05, 'square', 0.01); tone(c, to, t + 0.14, 930, 950, 0.16, 0.05, 'square', 0.01); },
  botbeep: (c, to, t) => { tone(c, to, t, 880, 880, 0.12, 0.05, 'square', 0.01); },
  bottune: (c, to, t) => { [523, 659, 784, 659, 1047].forEach((f, i) => tone(c, to, t + i * 0.17, f, f, 0.15, 0.045, 'square', 0.01)); },
  botalarm: (c, to, t) => { for (let i = 0; i < 4; i++) tone(c, to, t + i * 0.2, i % 2 ? 700 : 1050, i % 2 ? 700 : 1050, 0.16, 0.05, 'square', 0.01); },
  botsad: (c, to, t) => { tone(c, to, t, 520, 470, 0.25, 0.05, 'square', 0.02); tone(c, to, t + 0.28, 390, 300, 0.45, 0.05, 'square', 0.02); },
  winding: (c, to, t) => { for (let i = 0; i < 5; i++) tone(c, to, t + i * 0.09, 2100, 1300, 0.025, 0.05, 'triangle', 0.002); },
  swish: (c, to, t) => { hiss(c, to, t, 'bandpass', 900, 1500, 0.5, 1.1, 1.8, 0.035); },
};
export const sound = (ctx: BaseAudioContext, to: AudioNode, cue: Cue, at: number, pitch = 1): void => VOICE[cue](ctx, to, at, pitch);
