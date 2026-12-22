import { Simulation } from './sim/simulation';
import type { SimState } from './sim/state';
import type { Note, Story } from './wire';

/** The town's address. Empty means the same place this page came from. */
export const SERVER = (import.meta.env.VITE_TOWN_SERVER ?? '').replace(/\/$/, '');
const QUIET_FOR = 16_000;

/**
 * The view from this window. The server sends how things stand every few seconds; in between, this page runs the
 * same rules from the same starting point, so it stays smooth and stays right. Nothing is ever sent back.
 */
export class Live {
  sim: Simulation | null = null;
  story: Pick<SimState, 'diary' | 'memories'> = { diary: [], memories: [] };
  private storyKey = '';
  private fetching = false;
  private source: EventSource | null = null;
  private heard = 0;
  onNote: () => void = () => {};
  onStory: (s: Story) => void = () => {};

  start(): void {
    this.open();
    // Coming back to a page that has been asleep: look afresh rather than trust an old connection.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && performance.now() - this.heard > 7000) this.open(); });
    addEventListener('online', () => this.open());
    setInterval(() => { if (!document.hidden && this.source?.readyState === EventSource.CLOSED) this.open(); }, 5000);
  }
  /** Is what's on screen really happening now? */
  get current(): boolean { return this.sim !== null && performance.now() - this.heard < QUIET_FOR; }

  private open(): void {
    this.source?.close();
    this.source = new EventSource(`${SERVER}/api/life`);
    this.source.onmessage = (e: MessageEvent<string>) => {
      const n = JSON.parse(e.data) as Note;
      // The town has been updated since this page was opened.
      if (n.v !== 2) return this.refresh();
      const growth = n.growth ?? this.sim?.state.growth;
      if (!growth) return;
      this.heard = performance.now();
      this.sim = new Simulation({ ...n.s, growth, diary: [], today: [], tally: {}, diaryUsed: {} });
      this.onNote();
      if (n.story !== this.storyKey) void this.read(n.story);
    };
  }
  private refresh(): void {
    this.source?.close();
    if (sessionStorage.getItem('mossbell.refreshed')) return;
    sessionStorage.setItem('mossbell.refreshed', '1');
    location.reload();
  }
  private async read(key: string): Promise<void> {
    if (this.fetching) return;
    this.fetching = true;
    try {
      const r = await fetch(`${SERVER}/api/diary`);
      if (!r.ok) return;
      const story = (await r.json()) as Story;
      this.story = story;
      this.storyKey = key;
      this.onStory(story);
    } catch { /* the next note asks again */ } finally { this.fetching = false; }
  }
}
