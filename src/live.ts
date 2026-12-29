import { TICK_MS, Timeline, type LifeFile } from './timeline';

/** owner/name on GitHub. Empty while developing, when the file comes from data/ on this computer. */
export const REPO = import.meta.env.VITE_REPO ?? '';
const LIFE = REPO ? `https://raw.githubusercontent.com/${REPO}/life/life.json` : './life.json';
const LOOK_EVERY = 2 * 60_000;
/** While something the owner said is on its way. GitHub allows sixty of these questions an hour. */
const HURRY_EVERY = 75_000;
const HURRY_FOR = 15 * 60_000;
const WAITING = 'mossbell.waiting';
/** Longest to spend catching up in one frame. */
const BUDGET = 12;

/**
 * The view from this window. A file on GitHub says how he was at one moment, and which ideas will reach him when.
 * This page lives his life forward from there to now by the same rules as every other page. Nothing is ever sent back.
 */
export class Live {
  private life: Timeline | null = null;
  /** A newer file, being lived up to the present before it takes over. */
  private next: Timeline | null = null;
  private looked = -Infinity;
  private looking = false;
  /** This device's clock, less the real time. */
  private wrong = 0;
  missing = false;
  onArrive: () => void = () => {};

  start(): void {
    void this.checkClock();
    void this.look();
    const again = (): void => { if (!document.hidden && performance.now() - this.looked > (this.hurrying ? HURRY_EVERY : this.life ? LOOK_EVERY : 15_000)) void this.look(); };
    setInterval(again, 5000);
    document.addEventListener('visibilitychange', again);
    addEventListener('online', again);
  }
  /** The owner has just sent him something, so watch for it closely. */
  hurry(): void { try { localStorage.setItem(WAITING, String(Date.now() + HURRY_FOR)); } catch { /* at the usual pace, then */ } }
  private get hurrying(): boolean { try { return Number(localStorage.getItem(WAITING)) > Date.now(); } catch { return false; } }
  /** The usual address can hand out a copy some minutes old. Asking which is newest first gets round that. */
  private async newest(): Promise<string> {
    if (!REPO || !this.hurrying) return LIFE;
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}/git/ref/heads/life`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
      const sha = ((await r.json()) as { object?: { sha?: unknown } }).object?.sha;
      return typeof sha === 'string' && /^[0-9a-f]{40}$/.test(sha) ? `https://raw.githubusercontent.com/${REPO}/${sha}/life.json` : LIFE;
    } catch { return LIFE; }
  }
  get now(): number { return Date.now() - this.wrong; }
  get sim(): Timeline['sim'] | null { return this.life?.sim ?? null; }
  get file(): LifeFile | null { return this.life?.file ?? null; }
  /** Has he run out of news and stopped? */
  get stopped(): boolean { return this.life?.stopped(this.now) ?? false; }
  /** How far into the current tick we are, from 0 to 1. */
  get part(): number { return this.stopped ? 1 : Math.min(1, Math.max(0, (this.now - this.life!.file.start) / TICK_MS - this.life!.n)); }

  /** Words that are on their way to him, and how many minutes off they are. */
  get coming(): { said: string | null; minutes: number } | null {
    const t = this.life;
    const g = t?.file.gifts.find((x) => (x.kind === 'heard' || x.kind === 'post') && x.n > t.n);
    // A real letter isn't read out before he has opened it.
    if (g?.kind === 'post') return { said: null, minutes: Math.max(1, Math.ceil(((g.n - t!.n) * TICK_MS) / 60_000)) };
    const said = g?.kind === 'heard' ? (g.args[1] as { said?: unknown }).said : null;
    return g && t && typeof said === 'string' ? { said, minutes: Math.max(1, Math.ceil(((g.n - t.n) * TICK_MS) / 60_000)) } : null;
  }

  /** Live up to the present. False while there is still some way to go. */
  run(beforeStep: () => void): boolean {
    // With nothing on screen yet, hurry.
    const until = performance.now() + (this.life ? BUDGET : 90);
    if (this.next && this.advance(this.next, until)) {
      this.life = this.next;
      this.next = null;
      this.onArrive();
    }
    if (!this.life) return false;
    const behind = this.life.tickAt(this.now) - this.life.n;
    const done = this.advance(this.life, until, beforeStep);
    if (done && behind > 40) this.onArrive();
    return done;
  }
  private advance(t: Timeline, until: number, beforeStep?: () => void): boolean {
    const target = t.tickAt(this.now);
    for (let i = 1; t.n < target; i++) {
      beforeStep?.();
      t.step();
      if (i % 50 === 0 && performance.now() > until) return t.n >= target;
    }
    return true;
  }

  private async look(): Promise<void> {
    if (this.looking) return;
    this.looking = true;
    this.looked = performance.now();
    try {
      const r = await fetch(await this.newest(), { cache: 'no-cache', signal: AbortSignal.timeout(20_000) });
      this.missing = r.status === 404;
      if (!r.ok) return;
      const f = (await r.json()) as LifeFile;
      if (f.v !== 3 || f.rules !== __RULES__) this.refresh();
      if (f.v !== 3 || (this.life && f.start === this.life.file.start && f.n <= this.life.file.n)) return;
      // Already on the way there, and further along than this file starts. Beginning again could go on for ever on a slow phone.
      if (this.next && f.start === this.next.file.start && f.n <= this.next.n) return;
      this.next = new Timeline(f);
    } catch { /* what we have is still good for a day or two */ } finally { this.looking = false; }
  }
  /** The rules have changed since this page was opened, so fetch the new page. Not too often, in case it isn't out yet. */
  private refresh(): void {
    try {
      if (Date.now() - Number(sessionStorage.getItem('mossbell.refreshed') ?? 0) < 15 * 60_000) return;
      sessionStorage.setItem('mossbell.refreshed', String(Date.now()));
      location.reload();
    } catch { /* leave it */ }
  }
  /** Phones keep good time, but some computers don't, and theirs would show him at the wrong moment. */
  private async checkClock(): Promise<void> {
    try {
      const sent = Date.now();
      const r = await fetch(`./?clock=${sent}`, { method: 'HEAD', cache: 'no-store' });
      const real = Date.parse(r.headers.get('date') ?? '');
      const off = (sent + Date.now()) / 2 - (real + 500);
      if (Number.isFinite(off) && Date.now() - sent < 4000 && Math.abs(off) > 3000) this.wrong = off;
    } catch { /* trust the device */ }
  }
}
