import { setDate } from './sim/calendar';
import { STEP } from './sim/clock';
import { Simulation } from './sim/simulation';
import type { SimState } from './sim/state';

export const TICK_MS = STEP * 1000;
export const HOUR = 3600_000 / TICK_MS;
/** With no news from his keeper for this long he stops and waits, in the same moment for everyone. */
export const STOP_AFTER = 48 * HOUR;

/** An idea that reaches him from outside, and the exact tick at which it does. */
export type Gift =
  | { n: number; kind: 'interest'; args: Parameters<Simulation['offerInterest']> }
  | { n: number; kind: 'research'; args: Parameters<Simulation['offerFacts']> }
  | { n: number; kind: 'design'; args: Parameters<Simulation['offerDesign']> }
  | { n: number; kind: 'pastime'; args: Parameters<Simulation['offerPastime']> }
  | { n: number; kind: 'reflect'; args: Parameters<Simulation['offerPage']> }
  | { n: number; kind: 'page'; args: Parameters<Simulation['offerTold']> }
  | { n: number; kind: 'note'; args: Parameters<Simulation['offerNote']> }
  | { n: number; kind: 'remember'; args: Parameters<Simulation['offerKeeps']> }
  | { n: number; kind: 'program'; args: Parameters<Simulation['offerProgram']> }
  | { n: number; kind: 'aim'; args: Parameters<Simulation['offerScheme']> }
  | { n: number; kind: 'choice'; args: Parameters<Simulation['offerChoice']> }
  | { n: number; kind: 'guess'; args: Parameters<Simulation['offerGuess']> }
  | { n: number; kind: 'wish'; args: Parameters<Simulation['offerWish']> }
  | { n: number; kind: 'dream'; args: Parameters<Simulation['offerDream']> }
  | { n: number; kind: 'news'; args: Parameters<Simulation['offerNews']> }
  | { n: number; kind: 'talk'; args: Parameters<Simulation['offerTalk']> }
  | { n: number; kind: 'label'; args: Parameters<Simulation['offerLabel']> }
  | { n: number; kind: 'passage'; args: Parameters<Simulation['offerPassage']> }
  | { n: number; kind: 'story'; args: Parameters<Simulation['offerStory']> }
  | { n: number; kind: 'settled'; args: Parameters<Simulation['offerWishOver']> }
  | { n: number; kind: 'death'; args: Parameters<Simulation['offerDeath']> }
  | { n: number; kind: 'well'; args: Parameters<Simulation['offerWell']> }
  | { n: number; kind: 'calling'; args: Parameters<Simulation['offerCalling']> }
  | { n: number; kind: 'post'; args: Parameters<Simulation['offerPost']> }
  | { n: number; kind: 'friend'; args: Parameters<Simulation['offerFriend']> }
  | { n: number; kind: 'robot'; args: Parameters<Simulation['offerRobot']> }
  | { n: number; kind: 'heard'; args: Parameters<Simulation['offerWord']> };

/** What the keeper publishes. From this alone, any page can work out exactly where he is at any moment. */
export interface LifeFile {
  v: 3;
  /** Changes whenever the rules he lives by change. */
  rules: string;
  /** When tick 0 was, by the clock on the wall. */
  start: number;
  /** The tick that `state` is true for. */
  n: number;
  state: SimState;
  gifts: Gift[];
  movedIn: boolean;
}

/** His ideas are checked again here, by the same rules, before he gets them. */
export function give(sim: Simulation, g: Gift): boolean {
  switch (g.kind) {
    case 'interest': return sim.offerInterest(...g.args);
    case 'research': return sim.offerFacts(...g.args);
    case 'design': return sim.offerDesign(...g.args);
    case 'pastime': return sim.offerPastime(...g.args);
    case 'reflect': return sim.offerPage(...g.args);
    case 'page': return sim.offerTold(...g.args);
    case 'note': return sim.offerNote(...g.args);
    case 'remember': return sim.offerKeeps(...g.args);
    case 'program': return sim.offerProgram(...g.args);
    case 'aim': return sim.offerScheme(...g.args);
    case 'choice': return sim.offerChoice(...g.args);
    case 'guess': return sim.offerGuess(...g.args);
    case 'wish': return sim.offerWish(...g.args);
    case 'dream': return sim.offerDream(...g.args);
    case 'news': return sim.offerNews(...g.args);
    case 'talk': return sim.offerTalk(...g.args);
    case 'label': return sim.offerLabel(...g.args);
    case 'passage': return sim.offerPassage(...g.args);
    case 'story': return sim.offerStory(...g.args);
    case 'settled': return sim.offerWishOver(...g.args);
    case 'death': return sim.offerDeath(...g.args);
    case 'well': return sim.offerWell(...g.args);
    case 'calling': return sim.offerCalling(...g.args);
    case 'post': return sim.offerPost(...g.args);
    case 'friend': return sim.offerFriend(...g.args);
    case 'robot': return sim.offerRobot(...g.args);
    case 'heard': return sim.offerWord(...g.args);
  }
}

/** One life, playing out the same way wherever it is played. Always single steps: fusing them would change the outcome. */
export class Timeline {
  readonly sim: Simulation;
  n: number;
  readonly taken: Gift[] = [];
  private queue: Gift[];
  private readonly stop: number;
  constructor(readonly file: LifeFile) {
    this.sim = new Simulation(file.state);
    setDate(this.sim.state, file.start + file.n * TICK_MS - file.state.hours * 60_000);
    this.n = file.n;
    this.stop = file.n + STOP_AFTER;
    this.queue = file.gifts.filter((g) => g.n > file.n).sort((a, b) => a.n - b.n);
  }
  /** The tick for a moment on the clock. */
  tickAt(now: number): number { return Math.max(this.n, Math.min(this.stop, Math.floor((now - this.file.start) / TICK_MS))); }
  stopped(now: number): boolean { return (now - this.file.start) / TICK_MS > this.stop; }
  step(): void {
    this.sim.step();
    this.n++;
    while (this.queue[0] && this.queue[0].n <= this.n) { const g = this.queue.shift()!; if (give(this.sim, g)) this.taken.push(g); }
  }
}
