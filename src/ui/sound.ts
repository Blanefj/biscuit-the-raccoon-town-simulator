import type { SimState } from '../sim/state';
import type { Pt } from '../sim/town';
import { Mixer, type Levels } from '../sound/mixer';

const KEEP = 'mossbell.sound';
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
interface Kept extends Levels { on: boolean }
type Session = { type: string };

/** The sound button and its two sliders. Silent until somebody asks for it. */
export class SoundPanel {
  private kept: Kept = { on: false, music: 0.6, town: 0.7 };
  private ctx: AudioContext | null = null;
  private mixer: Mixer | null = null;
  private state: SimState | null = null;

  constructor(private now: () => number, private onOpen: () => void = () => {}) {
    try {
      const k = JSON.parse(localStorage.getItem(KEEP) ?? '{}') as Partial<Kept>;
      const level = (v: unknown, d: number): number => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
      this.kept = { on: k.on === true, music: level(k.music, 0.6), town: level(k.town, 0.7) };
    } catch { /* start from the beginning */ }
    $('open-sound').addEventListener('click', () => {
      const open = !!$('sound').hidden;
      // The first tap means "let me hear it", so don't make them ask twice.
      if (open && !this.kept.on) this.set({ on: true });
      this.toggle(open);
    });
    $('sound-close').addEventListener('click', () => this.toggle(false));
    $('sound-off').addEventListener('click', () => this.set({ on: !this.kept.on }));
    for (const k of ['music', 'town'] as const) {
      const el = $<HTMLInputElement>(`sound-${k}`);
      el.value = String(Math.round(this.kept[k] * 100));
      el.addEventListener('input', () => this.set({ [k]: Number(el.value) / 100, on: true }));
    }
    addEventListener('keydown', (e) => { if (e.key === 'Escape') this.toggle(false); });
    addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest?.('#sound, #open-sound')) this.toggle(false); }, true);
    // Browsers keep a page silent until it has been touched, and phones hush it again after a call.
    for (const type of ['click', 'touchend', 'keydown']) addEventListener(type, () => { if (this.kept.on) this.wake(); }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) void this.ctx?.suspend(); else if (this.kept.on && this.ctx) this.wake(); });
    setInterval(() => this.score(), 300);
    this.show();
  }

  toggle(open: boolean): void {
    if (open !== $('sound').hidden) return;
    $('sound').hidden = !open;
    $('open-sound').setAttribute('aria-expanded', String(open));
    if (open) this.onOpen();
  }
  private set(to: Partial<Kept>): void {
    Object.assign(this.kept, to);
    try { localStorage.setItem(KEEP, JSON.stringify(this.kept)); } catch { /* it will be forgotten, that's all */ }
    if (this.kept.on) this.wake();
    this.levels();
    this.show();
  }
  private show(): void {
    $('sound-off').textContent = this.kept.on ? 'Turn sound off' : 'Turn sound on';
    $('open-sound').classList.toggle('playing', this.kept.on);
  }
  private levels(): void { this.mixer?.levels(this.kept.on ? this.kept : { music: 0, town: 0 }); }

  private wake(): void {
    if (document.hidden) return;
    try {
      if (!this.ctx) {
        // Play alongside whatever else they are listening to, and stay quiet when the phone is on silent.
        const session = (navigator as Navigator & { audioSession?: Session }).audioSession;
        if (session) session.type = 'ambient';
        this.ctx = new AudioContext({ latencyHint: 'playback' });
        this.mixer = new Mixer(this.ctx);
        this.levels();
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { /* the next touch will try again */ });
    } catch { /* this device can't, and he is just as good to watch in silence */ }
  }
  private get playing(): boolean { return this.kept.on && this.ctx?.state === 'running'; }
  private score(): void {
    const s = this.state;
    if (s && this.playing) this.mixer!.score(this.now() / 1000, { hour: s.hours % 24, weather: s.weather.kind, mood: s.body.mood });
  }
  update(s: SimState, dt: number, view: { x: number; y: number; w: number; h: number }, zoom: number): void {
    this.state = s;
    if (!this.playing) return;
    const ear: Pt = { x: view.x + view.w / 2, y: view.y + view.h / 2 };
    this.mixer!.update(s, dt, ear, view.w, zoom);
  }
}
