import type { Mood, Pose } from '../sim/poses';

/**
 * Biscuit's body as plain numbers. Poses are functions of time that return one of these, and the renderer
 * eases between them, so he never snaps from one stance to another.
 * Units: he stands about 100 tall. Hands are [forward, outward, up].
 */
export interface Rig {
  hip: number; lean: number; bob: number; sway: number;
  /** 0 standing, 1 legs stretched out in front. */
  legsOut: number;
  stride: number; step: number;
  lf: number; lo: number; lu: number;
  rf: number; ro: number; ru: number;
  headF: number; headZ: number; tilt: number; nod: number; look: number;
  tail: number; wag: number;
  ears: number; eyes: number; grin: number; mouth: number; smile: number; brow: number;
  /** How curled up asleep he is; past 0.5 he is drawn lying down. */
  curl: number;
}

export type Prop = 'none' | 'bun' | 'book' | 'rod' | 'flower' | 'leaf' | 'mug';
export const PROP: Partial<Record<Pose, Prop>> = {
  eat: 'bun', read: 'book', fish: 'rod', sniff: 'flower', shelter: 'leaf', scurry: 'leaf', sip: 'mug',
};

const REST: Rig = {
  hip: 14, lean: 0, bob: 0, sway: 0, legsOut: 0, stride: 0, step: 0,
  lf: 3, lo: 17, lu: 21, rf: 3, ro: 17, ru: 21,
  headF: 2, headZ: 0, tilt: 0, nod: 0, look: 0,
  tail: 0.55, wag: 0, ears: 0, eyes: 1, grin: 0, mouth: 0, smile: 0.35, brow: 0, curl: 0,
};

const { sin, cos, max, abs, PI } = Math;
/** Rises to 1 and falls back once per `every` seconds, spending `len` seconds doing it. */
function beat(t: number, every: number, len: number, offset = 0): number {
  const k = (((t + offset) % every) + every) % every;
  return k < len ? sin((k / len) * PI) : 0;
}
const ease = (x: number): number => { const k = max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

/** `t` is seconds in this pose; `gait` is distance walked. */
export function poseRig(pose: Pose, t: number, gait: number): Rig {
  const breath = sin(t * 2.1) * 0.7;
  const r: Rig = { ...REST, bob: breath, headZ: breath * 0.4, wag: sin(t * 1.3) * 0.25 };
  // Two uneven beats, so the small glances do not look like a metronome.
  const glance = beat(t, 7.3, 2.2) - beat(t, 9.1, 2, 4);
  switch (pose) {
    case 'idle':
      r.look = glance * 0.55; r.tilt = glance * 0.07; r.sway = sin(t * 0.8) * 0.6;
      break;
    case 'walk': {
      const c = gait * 0.155;
      r.stride = 1; r.step = c;
      r.bob = abs(sin(c)) * 3.2 - 1; r.sway = sin(c) * 1.5; r.lean = 3.5; r.headF = 4;
      r.tilt = sin(c) * 0.045; r.headZ = -abs(sin(c - 0.5)) * 1.3;
      r.lf = 3 - sin(c) * 9; r.rf = 3 + sin(c) * 9; r.lu = 23; r.ru = 23;
      r.wag = sin(c - 0.8) * 0.7; r.tail = 0.5;
      break;
    }
    case 'sit':
      r.hip = 5; r.legsOut = 1; r.lean = -1;
      r.lf = 9; r.lo = 9; r.lu = 13; r.rf = 9; r.ro = 9; r.ru = 13;
      r.look = glance * 0.6; r.tilt = glance * 0.1; r.tail = 0.3;
      break;
    case 'sleep':
      r.curl = 1; r.eyes = 0; r.hip = 5; r.bob = sin(t * 1.25) * 1.3; r.wag = beat(t, 6, 0.8) * 0.5;
      break;
    case 'eat': {
      const chew = sin(t * 11);
      const bite = beat(t, 3.4, 0.9);
      r.lf = r.rf = 15 + bite * 2; r.lo = r.ro = 6; r.lu = r.ru = 33 + bite * 9;
      r.nod = 1.5 + bite * 1.5; r.mouth = bite > 0.1 ? bite * 0.8 : 0;
      r.headZ += bite > 0.1 ? -1 : chew * 0.6; r.smile = 0.7; r.grin = 1 - ease(bite * 4);
      r.ears = 0.1; r.wag = sin(t * 5) * 0.5;
      break;
    }
    case 'fish': {
      const tug = beat(t, 6.5, 1.3, 2);
      r.hip = 5; r.legsOut = 1; r.lean = -1 - tug * 4;
      r.lf = 16 - tug * 5; r.lo = 4; r.lu = 24 + tug * 8; r.rf = 12 - tug * 5; r.ro = 5; r.ru = 21 + tug * 8;
      r.nod = 1.5 - tug; r.brow = tug * 0.5; r.mouth = tug > 0.3 ? 0.35 : 0; r.tail = 0.35 + tug * 0.45; r.ears = -tug * 0.3;
      break;
    }
    case 'read':
      r.hip = 5; r.legsOut = 1;
      r.lf = r.rf = 15; r.lo = r.ro = 9; r.lu = 24 + beat(t, 5.5, 0.6) * 4; r.ru = 24;
      r.nod = 3; r.look = sin(t * 1.15) * 0.16; r.eyes = 0.75; r.smile = 0.25; r.tail = 0.35;
      break;
    case 'sniff': {
      const s = max(0, sin(t * 9)) * ease(sin(t * 0.9) * 2);
      r.lean = 8; r.headF = 9; r.headZ = -5 + s * 0.8; r.nod = 2 - s * 1.2; r.hip = 12;
      r.lf = 21; r.lo = 3; r.lu = 29; r.rf = 6; r.ro = 15; r.ru = 15;
      r.eyes = 0; r.grin = 0; r.smile = 0.6; r.ears = 0.15; r.tail = 0.85; r.wag = sin(t * 2.4) * 0.5;
      break;
    }
    case 'cheer': {
      const hop = abs(sin(t * 5.2));
      r.bob = hop * 9; r.lf = r.rf = 2; r.lo = r.ro = 35; r.lu = r.ru = 47 + hop * 8;
      r.grin = 1; r.mouth = 0.9; r.smile = 1; r.tail = 1; r.wag = sin(t * 10) * 0.6; r.ears = -0.25; r.nod = -1;
      break;
    }
    case 'wave':
      r.lf = 5; r.lo = 35 + sin(t * 8) * 4; r.lu = 50 - sin(t * 8) * 1.5; r.ru = 20;
      r.tilt = 0.09; r.smile = 0.9; r.mouth = 0.45; r.tail = 0.8; r.wag = sin(t * 4) * 0.4;
      break;
    case 'stargaze':
      r.hip = 5; r.legsOut = 1; r.lean = -7; r.nod = -5; r.headF = -2;
      r.lf = r.rf = -9; r.lo = r.ro = 18; r.lu = r.ru = 5;
      r.look = sin(t * 0.35) * 0.3; r.mouth = 0.18; r.smile = 0.4; r.brow = 0.6; r.tail = 0.2;
      break;
    case 'run': {
      const c = gait * 0.115;
      r.stride = 1.5; r.step = c; r.bob = abs(sin(c)) * 6 - 1; r.lean = 8; r.headF = 7; r.tilt = sin(c) * 0.05;
      r.lf = r.rf = 17; r.lo = 11; r.ro = 11; r.lu = 40 + sin(c) * 5; r.ru = 40 - sin(c) * 5;
      r.wag = sin(c - 0.8); r.tail = 0.75; r.smile = 0.9; r.mouth = 0.6; r.ears = 0.15;
      break;
    }
    case 'scurry': {
      const c = gait * 0.16;
      r.stride = 1.1; r.step = c; r.bob = abs(sin(c)) * 2.6 - 1; r.sway = sin(c); r.lean = 5; r.headZ = -4;
      r.lf = 3; r.lo = 29; r.lu = 66; r.rf = 3; r.ro = 29; r.ru = 66;
      r.ears = 0.7; r.smile = -0.2; r.brow = 0.5; r.tail = 0.25; r.wag = sin(c) * 0.5;
      break;
    }
    case 'chat': {
      const talk = ease(sin(t * 0.75) * 2 + 0.4);
      r.lf = 5 + talk * 8; r.lo = 17 + talk * 5; r.lu = 21 + talk * (12 + sin(t * 6) * 5);
      r.mouth = talk * max(0, sin(t * 9)) * 0.6; r.tilt = sin(t * 1.1) * 0.08; r.nod = (1 - talk) * abs(sin(t * 2.4)) * 1.8;
      r.smile = 0.7; r.tail = 0.65; r.wag = sin(t * 3) * 0.4;
      break;
    }
    case 'sip': {
      const s = beat(t, 6, 2.2);
      r.hip = 5; r.legsOut = 1; r.lf = r.rf = 14; r.lo = r.ro = 5; r.lu = r.ru = 24 + s * 13;
      r.nod = 1 - s * 2.5; r.eyes = 1 - s; r.grin = s < 0.05 && t % 6 < 3.6 ? 0.9 : 0; r.smile = 0.7; r.tail = 0.4; r.look = glance * 0.4;
      break;
    }
    case 'dig': {
      const c = t * 10;
      r.hip = 10; r.lean = 12; r.headF = 11; r.headZ = -12; r.nod = 4;
      r.lf = 22 + sin(c) * 5; r.rf = 22 - sin(c) * 5; r.lo = r.ro = 8; r.lu = 9 + max(0, cos(c)) * 8; r.ru = 9 + max(0, -cos(c)) * 8;
      r.tail = 1; r.wag = sin(t * 6) * 0.8; r.smile = 0.2; r.brow = -0.3; r.bob = abs(sin(c)) * 1.2;
      break;
    }
    case 'dance': {
      const c = t * 4.6;
      const arm = sin(c * 0.5);
      r.bob = abs(sin(c)) * 5; r.sway = sin(c * 0.5) * 7; r.tilt = sin(c * 0.5) * 0.16;
      r.lf = r.rf = 5; r.lo = r.ro = 32; r.lu = 34 + arm * 17; r.ru = 34 - arm * 17;
      r.stride = 0.6; r.step = c; r.grin = 1; r.smile = 1; r.tail = 0.9; r.wag = sin(c * 0.5) * 1.1;
      break;
    }
    case 'peer':
      r.lean = 7; r.headF = 8; r.brow = 0.6; r.ears = -0.3; r.look = sin(t * 0.8) * 0.5; r.tilt = sin(t * 0.8 + 1) * 0.12;
      r.lf = 9; r.lo = 8; r.lu = 32; r.tail = 0.75; r.wag = sin(t * 2) * 0.4; r.nod = 1;
      break;
    case 'toss': {
      const k = (t % 4.4) / 4.4;
      const wind = ease(k / 0.45) * (1 - ease((k - 0.45) / 0.07));
      const throwing = ease((k - 0.45) / 0.07) * (1 - ease((k - 0.6) / 0.25));
      r.lf = 3 - wind * 14 + throwing * 24; r.lo = 17 + wind * 7 - throwing * 6; r.lu = 21 + wind * 16 + throwing * 13;
      r.lean = -wind * 4 + throwing * 8; r.nod = throwing; r.brow = -wind * 0.4 + throwing * 0.6; r.tail = 0.6 + throwing * 0.3;
      break;
    }
    case 'shelter':
      r.hip = 9; r.headZ = -5; r.lf = 3; r.lo = 29; r.lu = 65; r.rf = 3; r.ro = 29; r.ru = 65;
      r.ears = 0.8; r.smile = -0.25; r.brow = 0.5; r.look = glance * 0.7; r.tail = 0.05;
      r.sway = sin(t * 26) * 0.35;
      break;
  }
  return r;
}

/** Mood is laid over whatever he is doing: posture, face and tail all shift with it. */
export function applyMood(r: Rig, mood: Mood, t: number): Rig {
  const o = { ...r };
  switch (mood) {
    case 'content': break;
    case 'joyful':
      o.bob += abs(sin(t * 4)) * 1.5 * (r.legsOut > 0.5 ? 0.3 : 1); o.smile += 0.6; o.tail += 0.35;
      o.wag += sin(t * 7) * 0.35; o.ears -= 0.15; o.grin = max(o.grin, beat(t, 5, 1.6)); o.headZ += 1;
      break;
    case 'curious':
      o.lean += 3; o.headF += 3; o.tilt += 0.13; o.brow += 0.7; o.ears -= 0.3; o.tail += 0.2; o.look += sin(t * 0.9) * 0.2;
      break;
    case 'hungry':
      o.nod += 2; o.brow += 0.45; o.smile -= 0.45; o.tail -= 0.1; o.mouth = max(o.mouth, 0.16); o.ears += 0.15;
      if (r.stride === 0 && r.lf < 5 && r.lu < 30) { o.lf = o.rf = 14; o.lo = o.ro = 5; o.lu = o.ru = 20 + sin(t * 3); }
      break;
    case 'sleepy':
      o.eyes *= 0.42 - 0.3 * beat(t, 5.5, 1.8); o.nod += 2.5 + beat(t, 5.5, 1.8) * 3; o.headZ -= 3; o.lean += 2;
      o.ears += 0.45; o.tail -= 0.45; o.smile -= 0.25; o.wag *= 0.3;
      if (r.stride > 0) o.tilt += sin(r.step * 0.5) * 0.09;
      break;
    case 'lonely':
      o.nod += 3; o.headZ -= 3; o.lean += 3; o.ears += 0.7; o.tail -= 0.5; o.smile -= 0.95; o.brow += 0.95; o.eyes *= 0.85; o.wag *= 0.2;
      break;
    case 'grumpy':
      o.brow -= 1; o.smile -= 0.95; o.ears += 0.5; o.headZ -= 2; o.headF += 2; o.tail += 0.1; o.eyes *= 0.72; o.wag += sin(t * 9) * 0.3 * beat(t, 3, 1);
      o.grin = 0;
      break;
    case 'afraid':
      o.ears += 0.95; o.brow += 1.1; o.headZ -= 5; o.headF -= 2; o.lean -= 2; o.tail -= 0.6; o.smile -= 0.8; o.eyes *= 1.18; o.grin = 0; o.wag *= 0.15;
      o.sway += sin(t * 27) * 0.4; o.look += (beat(t, 2.6, 0.9) - beat(t + 1.3, 2.6, 0.9)) * 0.6;
      if (r.stride === 0 && r.lf < 5 && r.lu < 30) { o.lf = o.rf = 12; o.lo = o.ro = 4; o.lu = o.ru = 27; }
      break;
  }
  return o;
}

export function blend(a: Rig, b: Rig, k: number): Rig {
  const out = { ...a };
  for (const key of Object.keys(out) as (keyof Rig)[]) out[key] = a[key] + (b[key] - a[key]) * k;
  // The stride phase is a running count, not a stance: easing it would make his feet lag behind.
  out.step = b.step;
  return out;
}
