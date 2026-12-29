import { CONFIG } from '../config';
import { STEP } from './clock';
import type { Simulation } from './simulation';
import type { LifeEvent, SimState } from './state';
import { villager, townsfolk, type VillagerId } from './villagers';

/** Ticks fused into one while nobody is watching. Must divide a second's worth of ticks exactly. */
export const COARSE = 10;
export const AWAY_CAP_SECONDS = CONFIG.time.maxAwayDays * 24 * 3600;

export interface RecapLine { text: string; when: string }
export interface Recap { days: number; lines: RecapLine[]; habits: string[]; pages: number }

const TIERS = [0.12, 0.35, 0.65] as const;
const tier = (f: number): number => TIERS.filter((t) => f >= t).length;

/** Lives through the time you were gone, a slice at a time, so the page can keep breathing. */
export class Away {
  private left: number;
  private readonly total: number;
  private readonly before: SimState;
  private readonly events: LifeEvent[] = [];

  constructor(private sim: Simulation, seconds: number) {
    this.total = this.left = Math.round(Math.max(0, Math.min(AWAY_CAP_SECONDS, seconds)) / STEP);
    this.before = sim.save();
    sim.onEvent = (e) => this.events.push(e);
  }
  get progress(): number { return this.total === 0 ? 1 : 1 - this.left / this.total; }

  /** Run one slice (about two in-game minutes). Returns true when caught up. */
  slice(): boolean {
    for (let i = 0; i < 12 && this.left > 0; i++) {
      // Single steps until the count lines up, and again for the remainder.
      const k = this.left >= COARSE && this.sim.aligned(COARSE) ? COARSE : 1;
      this.sim.step(k);
      this.left -= k;
    }
    if (this.left > 0) return false;
    this.sim.onEvent = null;
    return true;
  }

  recap(): Recap {
    return summarise(this.before, this.sim.state, this.events);
  }
}

const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** Everything said here comes from the event list or from comparing before with after. */
export function summarise(before: SimState, after: SimState, events: readonly LifeEvent[]): Recap {
  const today = Math.floor(after.hours / 24);
  const when = (hours: number): string => {
    const d = today - Math.floor(hours / 24);
    return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : `Day ${Math.floor(hours / 24) + 1}`;
  };
  const lines: (RecapLine & { value: number; hours: number })[] = [];

  // Friendships that moved up a step say more than any single chat.
  const closer: { name: string; best: boolean; hours: number }[] = [];
  for (const v of townsfolk(after)) {
    const was = tier(before.friends[v.id] ?? 0);
    const now = tier(after.friends[v.id]);
    if (now < 2 || now === was) continue;
    const crossed = [...events].reverse().find((e) => e.who === v.id);
    if (crossed) closer.push({ name: v.name, best: now === 3, hours: crossed.hours });
  }
  for (const best of [true, false]) {
    const who = closer.filter((c) => c.best === best);
    if (who.length === 0) continue;
    const names = who.map((c) => c.name);
    const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}`;
    lines.push({ text: `He’s ${best ? 'best' : 'good'} friends with ${list} now.`, when: '', value: 1.2, hours: Math.max(...who.map((c) => c.hours)) });
  }

  const groups = new Map<string, LifeEvent[]>();
  for (const e of events) {
    if (!e.note || e.extra === 'friends') continue;
    const list = groups.get(e.note) ?? [];
    list.push(e);
    groups.set(e.note, list);
  }
  const usedActs = new Map<string, number>();
  const notable = [...groups].map(([note, list]) => {
    const last = list[list.length - 1]!;
    // A thing that keeps happening is a habit, not news.
    return { note, list, last, value: Math.abs(last.joy) + last.rarity * 1.2 + (list.some((e) => e.first) ? 0.25 : 0) - Math.min(1.2, (list.length - 1) * 0.12) };
  }).sort((a, b) => b.value - a.value);
  for (const { note, list, last, value } of notable) {
    if ((usedActs.get(last.id) ?? 0) >= 1) continue;
    usedActs.set(last.id, 1);
    const text = list.length === 1 ? note : `${note.replace(/\.$/, '')}. It happened ${times(list.length)}.`;
    lines.push({ text, when: when(last.hours), value, hours: last.hours });
  }
  const best = lines.sort((a, b) => b.value - a.value).slice(0, 4).sort((a, b) => a.hours - b.hours);

  const count = (id: string): number => events.filter((e) => e.id === id).length;
  const habits: string[] = [];
  const add = (n: number, one: string, many: string): void => { if (n > 0) habits.push(n === 1 ? one : many.replace('#', String(n))); };
  // He sometimes gets up for a snack and goes back to bed; that is still one night.
  add(new Set(events.filter((e) => e.id === 'sleep').map((e) => Math.floor((e.hours - 12) / 24))).size, 'slept one night', 'slept # nights');
  add(count('bun'), 'ate a bun', 'ate # buns');
  add(events.filter((e) => e.id === 'fish' && e.outcome === 1).length, 'caught a fish', 'caught # fish');
  add(count('cocoa'), 'drank a cocoa', 'drank # cocoas');
  add(count('read'), 'read at the library', 'read at the library # times');
  const chats = new Map<VillagerId, number>();
  for (const e of events) if (e.who) chats.set(e.who, (chats.get(e.who) ?? 0) + 1);
  const favourite = [...chats].sort((a, b) => b[1] - a[1])[0];
  if (favourite) habits.push(`chatted with ${villager(favourite[0]).name}${favourite[1] > 1 ? ` ${times(favourite[1])}` : ''}`);

  return {
    days: (after.hours - before.hours) / 24,
    lines: best.map(({ text, when: w }) => ({ text, when: w })),
    habits,
    pages: after.diary.filter((d) => d.day > (before.diary.at(-1)?.day ?? 0)).length,
  };
}

/** The same, for someone who has only the diary and his memories to go by. */
export function recapFrom(story: { hours: number; diary: SimState['diary']; memories: SimState['memories'] }, since: number): Recap {
  const today = Math.floor(story.hours / 24);
  const found = new Map<string, { value: number; hours: number; n: number }>();
  for (const m of story.memories) if (m.hours > since) {
    const was = found.get(m.text);
    found.set(m.text, { value: Math.abs(m.value), hours: m.hours, n: (was?.n ?? 0) + 1 });
  }
  const lines = [...found].map(([text, f]) => ({ text, ...f, value: f.value - (f.n - 1) * 0.15 })).sort((a, b) => b.value - a.value).slice(0, 4).sort((a, b) => a.hours - b.hours);
  return {
    days: (story.hours - since) / 24, habits: [], pages: story.diary.filter((d) => d.day > Math.floor(since / 24)).length,
    lines: lines.map((l) => { const d = today - Math.floor(l.hours / 24); return { text: l.text, when: d === 0 ? 'Today' : d === 1 ? 'Yesterday' : `Day ${Math.floor(l.hours / 24) + 1}` }; }),
  };
}
