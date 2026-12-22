import { existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { Away } from '../src/sim/away';
import { STEP } from '../src/sim/clock';
import { Simulation } from '../src/sim/simulation';
import type { LifeEvent, SimState } from '../src/sim/state';
import type { Note, Story } from '../src/wire';
import { readIfThere, writeSafely } from './files';

interface Kept { state: SimState; at: number }
const TICK_MS = STEP * 1000;

/** The one and only Biscuit. Everyone who visits is watching this. */
export class Life {
  sim!: Simulation;
  /** The wall-clock moment he has lived up to. */
  private at = 0;
  private catching: Away | null = null;
  private lastSave = 0;
  private lastCopy = 0;
  private growth = '';
  private told = '';
  private storyText = '';
  private lastSend = 0;
  private lastDoing = '';
  onNote: (n: Note) => void = () => {};
  readonly file: string;
  readonly marker: string;

  constructor(private dir: string, private now: () => number = Date.now) {
    this.file = join(dir, 'life.json');
    this.marker = join(dir, 'moved-in');
    const kept = this.load();
    this.begin(kept ?? { state: new Simulation(undefined, Math.floor(Math.random() * 2 ** 31)).save(), at: now() });
    this.save();
  }
  /** A damaged file falls back to the copy. If both are damaged, stop: starting a new life would write over him. */
  private load(): Kept | null {
    const files = [this.file, `${this.file}.copy`].filter((f) => existsSync(f));
    for (const f of files) {
      try {
        const k = JSON.parse(readIfThere(f)!) as Kept;
        if (k.state.version === 1 && Number.isFinite(k.state.hours) && Number.isFinite(k.at)) return k;
      } catch { /* try the copy */ }
    }
    if (files.length) throw new Error(`His saved life in ${this.dir} can't be read. Nothing was changed.`);
    return null;
  }
  private begin(k: Kept): void {
    this.sim = new Simulation(k.state);
    this.at = Math.min(k.at, this.now());
    this.catching = null;
    this.growth = this.told = '';
  }
  get busy(): boolean { return this.catching !== null; }
  get moved(): boolean { return existsSync(this.marker); }

  /** Replace the stand-in with the life from the old page. Happens once. */
  move(k: Kept): void {
    this.save();
    renameSync(this.file, join(this.dir, 'life-before-move.json'));
    this.begin(k);
    this.save();
    writeSafely(this.marker, new Date(this.now()).toISOString());
  }

  /** Bring him up to now. Called many times a second; a long gap is lived through in slices so the server keeps answering. */
  tick(): void {
    const now = this.now();
    if (now < this.at - 5000) this.at = now;
    if (!this.catching && now - this.at > 4000) {
      this.catching = new Away(this.sim, (now - this.at) / 1000);
      this.at = now;
    }
    if (this.catching) {
      const until = performance.now() + 25;
      while (performance.now() < until) if (this.catching.slice()) { this.catching = null; this.save(); this.tell(true); break; }
      return;
    }
    let happened = false;
    this.sim.onEvent = (_: LifeEvent) => { happened = true; };
    while (now - this.at >= TICK_MS) { this.sim.step(); this.at += TICK_MS; }
    this.sim.onEvent = null;
    const d = this.sim.state.doing;
    const doing = `${d?.id}/${d?.stage}/${d?.step}/${d?.who}`;
    if (happened || doing !== this.lastDoing || now - this.lastSend >= 5000) { this.lastDoing = doing; this.tell(false); }
    if (now - this.lastSave >= 10_000) this.save();
  }

  /** Something outside the ordinary run of things changed him. */
  touched(): void { this.save(); this.tell(true); }
  private tell(full: boolean): void {
    this.lastSend = this.now();
    this.onNote(this.note(full));
  }
  /** What a page needs to carry on by itself for the next few seconds. */
  note(full: boolean): Note {
    const { growth, diary: _d, memories, today: _t, tally: _y, diaryUsed: _u, ...rest } = this.sim.save();
    const text = JSON.stringify(growth);
    const changed = full || text !== this.growth;
    if (!full) this.growth = text;
    return { v: 2, s: { ...rest, memories: memories.slice(-4) }, ...(changed ? { growth } : {}), story: this.storyKey() };
  }
  private storyKey(): string {
    const { diary, memories } = this.sim.state;
    const page = diary.at(-1);
    return `${page?.day ?? 0}${page?.helped ? 'h' : ''}-${memories.at(-1)?.hours ?? 0}-${diary[0]?.day ?? 0}`;
  }
  get story(): string {
    const key = this.storyKey();
    if (key !== this.told) {
      this.told = key;
      const { diary, memories, hours } = this.sim.state;
      this.storyText = JSON.stringify({ key, hours, diary, memories } satisfies Story);
    }
    return this.storyText;
  }

  save(): void {
    const now = this.now();
    // Mid catch-up he hasn't lived up to `at` yet, so the file from before stands until he has.
    if (this.catching) return;
    const text = JSON.stringify({ state: this.sim.save(), at: this.at } satisfies Kept);
    writeSafely(this.file, text);
    this.lastSave = now;
    if (now - this.lastCopy > 3600_000) { writeSafely(`${this.file}.copy`, text); this.lastCopy = now; }
  }
}
