import { seasonOf } from '../sim/calendar';
import type { Pose } from '../sim/poses';
import { gloom, speaking } from '../sim/calling';
import type { SimState } from '../sim/state';
import type { BotSound } from '../sim/bot';
import { BRIDGE, DOCK, POND, WELL, riverX, RIVER_HALF, type Pt, type Rect } from '../sim/town';

/** Small sounds that happen at a place, as opposed to the ones that are always there. */
export const CUES = [
  'step', 'woodstep', 'wetstep', 'munch', 'sip', 'dig', 'tap', 'reel', 'plop', 'page', 'snore', 'sniff', 'chirrup', 'hello', 'mumble',
  'door', 'shopbell', 'splash', 'made', 'chimes', 'bird', 'owl', 'frog', 'swish', 'whisper', 'botstep', 'bothello', 'botbeep', 'bottune', 'botalarm', 'botsad', 'winding',
] as const;
export type Cue = (typeof CUES)[number];
export interface Heard { cue: Cue; at: Pt; /** Moves the pitch, so that neighbours don't share a voice. */ pitch?: number }

/** What he does over and over while he holds a pose: the sound, and how many seconds between them. */
const POSE: Partial<Record<Pose, readonly [Cue, number, number]>> = {
  eat: ['munch', 0.7, 1.5], sip: ['sip', 3.5, 6], dig: ['dig', 0.55, 1.1], fish: ['reel', 5, 11], toss: ['plop', 3, 4.5],
  read: ['page', 6, 12], sleep: ['snore', 3.6, 4.4], sniff: ['sniff', 1.2, 2.4], dance: ['step', 0.4, 0.4], cheer: ['chirrup', 1.6, 2.6], wave: ['hello', 9, 9], chat: ['mumble', 1.1, 2.4],
};
/** Marnie is bright, Otto is deep, and Biscuit is somewhere in the middle. */
export const VOICES: Record<string, number> = { marnie: 1.25, otto: 0.62, wren: 1.45, fergus: 0.78, tam: 0.92, biscuit: 1 };
/** What his robot can say. */
const BLEEPS: Record<BotSound, Cue> = { hello: 'bothello', beep: 'botbeep', tune: 'bottune', alarm: 'botalarm', sad: 'botsad' };
/** How far he walks between one paw and the next. */
export const STRIDE = Math.PI / 0.17;

const on = (p: Pt, r: Rect): boolean => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;

/** Listens to the town. It only ever looks at how things are, and never changes them. */
export class Listener {
  private was: { inside: string | null; pose: Pose; feet: number; made: number; walking: number[]; hours: number; said: string | null; tin: number; bleep: number } | null = null;
  private wait = 0;
  private bird = 2;
  private night = 6;
  private wind = 5;
  constructor(private random: () => number = Math.random) {}

  /** What there is to hear since the last look, `dt` seconds ago. `ear` is the middle of what the viewer can see. */
  hear(s: SimState, dt: number, ear: Pt): Heard[] {
    const b = s.body;
    const g = s.growth;
    const d = s.doing;
    const out: Heard[] = [];
    const between = (a: number, z: number): number => a + this.random() * (z - a);
    const was = this.was;
    const wet = s.weather.kind === 'rain';
    const tin = g.robot.works;
    const now = {
      tin: Math.floor((tin?.travelled ?? 0) / 34), bleep: tin?.said?.at ?? 0,
      inside: b.inside, pose: b.pose, feet: Math.floor(b.travelled / STRIDE), hours: s.hours, said: speaking(s),
      made: g.creations.reduce((n, c) => Math.max(n, c.made), -1), walking: s.neighbours.map((n) => Math.floor(n.travelled / STRIDE)),
    };
    this.was = now;
    // After a gap there is no telling what happened, so begin again quietly.
    if (!was || s.hours < was.hours || s.hours - was.hours > 0.1) { this.wait = between(0.3, 1); return out; }

    const under = (p: Pt, inside: boolean): Cue => (inside || on(p, BRIDGE) || on(p, DOCK) ? 'woodstep' : wet ? 'wetstep' : 'step');
    if (now.feet !== was.feet) out.push({ cue: under(b, !!b.inside), at: b });
    s.neighbours.forEach((n, i) => { if (n.walking && !n.home && now.walking[i] !== was.walking[i]) out.push({ cue: under(n, false), at: n, pitch: VOICES[n.id] }); });
    if (now.inside !== was.inside) out.push({ cue: (now.inside ?? was.inside) === 'house' ? 'door' : 'shopbell', at: b });
    if (tin && now.tin !== was.tin) out.push({ cue: 'botstep', at: tin });
    if (tin?.said && now.bleep !== was.bleep) out.push({ cue: BLEEPS[tin.said.sound], at: tin });
    if (now.said && now.said !== was.said) out.push({ cue: 'whisper', at: WELL });
    if (now.made > was.made) out.push({ cue: 'made', at: b });

    if (now.pose !== was.pose) this.wait = b.pose === 'cheer' || b.pose === 'wave' ? 0 : between(0.2, 0.7);
    this.wait -= dt;
    const kind = POSE[b.pose];
    if (kind && this.wait <= 0) {
      this.wait = between(kind[1], kind[2]);
      const working = b.pose === 'dig' && (d?.id === 'build' || d?.id === 'mend' || d?.id === 'mendbot');
      const winding = b.pose === 'dig' && d?.id === 'windbot';
      const splashing = d?.id === 'puddles' && d.stage === 'perform';
      const talk = b.pose === 'chat' && d?.who && this.random() < 0.55 ? s.neighbours.find((n) => n.id === d.who) : null;
      out.push({ cue: winding ? 'winding' : working ? 'tap' : splashing ? 'splash' : kind[0], at: talk ?? b, pitch: talk ? VOICES[talk.id] : VOICES.biscuit });
    }

    // Creatures you hear and never see, scattered about wherever the viewer is looking.
    const hour = s.hours % 24;
    const about = (r: number): Pt => ({ x: ear.x + between(-r, r), y: ear.y + between(-r, r) * 0.6 });
    this.bird -= dt;
    if (this.bird <= 0) {
      const day = hour >= 5 && hour < 19.5;
      // Loudest at first light, and quiet when it's damp.
      this.bird = (hour < 8 ? between(1.2, 4) : between(3, 9)) * (seasonOf(s) === 'winter' ? 3 : 1);
      if (day && !wet && (s.weather.kind !== 'fog' || this.random() < 0.4)) out.push({ cue: 'bird', at: about(620), pitch: between(0.8, 1.25) });
    }
    this.night -= dt;
    if (this.night <= 0) {
      this.night = between(9, 22);
      if (seasonOf(s) !== 'winter' && (hour >= 19.5 || hour < 5) && Math.hypot(ear.x - POND.x, ear.y - POND.y) < 620) out.push({ cue: 'frog', at: { x: POND.x + between(-150, 150), y: POND.y } });
      else if ((hour >= 21.5 || hour < 4) && !wet) out.push({ cue: 'owl', at: about(760) });
    }
    // Anything he made that chimes really does, when the air moves.
    this.wind -= dt;
    if (this.wind <= 0) {
      this.wind = between(4, 11);
      for (const c of g.creations) if (c.powers.includes('chime')) out.push({ cue: 'chimes', at: c });
      if (s.weather.kind === 'cloud' || s.weather.kind === 'rain') out.push({ cue: 'swish', at: about(500) });
    }
    return out;
  }
}

/** The sounds that never stop, each from 0 to 1. */
export interface Bed { rain: number; wind: number; river: number; crickets: number; /** The thing in the well, breathing. */ hum: number; /** 1 out in the open, less under a roof. */ open: number }
export function bed(s: SimState, ear: Pt, zoom: number): Bed {
  const hour = s.hours % 24;
  const kind = s.weather.kind;
  const near = Math.min(1, 0.45 + zoom * 0.4);
  const river = Math.max(0, Math.abs(ear.x - riverX(ear.y)) - RIVER_HALF);
  const pond = Math.max(0, Math.hypot((ear.x - POND.x) / POND.rx, (ear.y - POND.y) / POND.ry) - 1) * 180;
  const water = Math.max(1 / (1 + (river / 190) ** 2), 0.4 / (1 + (pond / 150) ** 2));
  const late = hour >= 20 ? Math.min(1, (hour - 20) / 1.2) : hour < 4.5 ? 1 : Math.max(0, 1 - (hour - 4.5));
  return {
    rain: kind === 'rain' ? 1 : 0,
    wind: { sun: 0.35, cloud: 0.7, rain: 0.6, fog: 0.5, snow: 0.3 }[kind],
    river: water * near,
    // They know before anyone.
    crickets: kind === 'rain' || ['winter', 'spring'].includes(seasonOf(s) ?? '') ? 0 : late * (kind === 'fog' ? 0.5 : 1) * Math.max(0, 1 - gloom(s) * 2.2),
    hum: gloom(s) * near * (0.25 + 0.75 / (1 + (Math.hypot(ear.x - WELL.x, ear.y - WELL.y) / 420) ** 2)),
    open: s.body.inside && Math.hypot(ear.x - s.body.x, ear.y - s.body.y) < 260 ? 0.45 : 1,
  };
}
/** How loud something is from where the viewer is, and how far to one side. */
export function placed(at: Pt, ear: Pt, width: number): { loud: number; pan: number } {
  const reach = Math.max(300, width * 0.6);
  const far = Math.hypot(at.x - ear.x, (at.y - ear.y) * 1.2) / reach;
  return { loud: Math.min(1, 380 / reach + 0.25) / (1 + far ** 3 * 2), pan: Math.max(-0.8, Math.min(0.8, ((at.x - ear.x) / reach) * 0.7)) };
}
