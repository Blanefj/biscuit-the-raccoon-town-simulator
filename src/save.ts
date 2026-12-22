import { ACTIVITIES } from './sim/activities';
import type { SimState } from './sim/state';

const KEY = 'mossbell.life.v1';
export interface Saved { state: SimState; /** Wall clock, in ms, that the state is true for. */ at: number }

/** Browsers may refuse storage (private windows, embedded frames); he then simply starts fresh each visit. */
export function load(): Saved | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | SimState | null;
    if (!raw) return null;
    // The first version stored the bare state, with no note of when.
    const saved: Saved = 'state' in raw ? raw : { state: raw, at: Date.now() };
    const { state } = saved;
    if (state.version !== 1 || !Number.isFinite(state.hours) || !Number.isFinite(saved.at) || !state.needs || !state.body) return null;
    if (state.doing && !ACTIVITIES.some((a) => a.id === state.doing!.id)) state.doing = null;
    return saved;
  } catch { return null; }
}
export function store(state: SimState, at: number): void {
  try { localStorage.setItem(KEY, JSON.stringify({ state, at } satisfies Saved)); } catch { /* see above */ }
}
export function forget(): void {
  try { localStorage.removeItem(KEY); } catch { /* see above */ }
}
