import type { Growth } from './sim/growth';
import type { SimState } from './sim/state';

/** What the server tells everyone watching. It only ever goes one way. */
export interface Note {
  v: 2;
  s: Omit<SimState, 'growth' | 'diary' | 'today' | 'tally' | 'diaryUsed'>;
  /** Left out when nothing about it has changed. */
  growth?: Growth;
  /** Changes when there is something new to read in the diary. */
  story: string;
}
export interface Story { key: string; hours: number; diary: SimState['diary']; memories: SimState['memories'] }
