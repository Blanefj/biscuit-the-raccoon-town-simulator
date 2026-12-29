import { plain } from '../src/sim/crafts';
import { walkable } from '../src/sim/path';
import { MOODS } from '../src/sim/poses';
import { Simulation } from '../src/sim/simulation';
import { NEEDS, type DiaryEntry, type LifeEvent, type Memory, type SimState } from '../src/sim/state';

const num = (v: unknown, lo: number, hi: number, or: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or);
const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown, most: number): unknown[] => (Array.isArray(v) ? v.slice(-most) : []);
/** Keys such as `chat:otto` and `fish:1#2`, and nothing that could be mistaken for part of an object. */
const tidy = (v: unknown, lo: number, hi: number): Record<string, number> =>
  Object.fromEntries(Object.entries(obj(v)).filter(([k, n]) => /^[a-z][a-zA-Z]*(\.[a-z]+)?(:[a-z0-9]+)?(#\d+)?$/.test(k) && !(k in Object.prototype) && typeof n === 'number' && Number.isFinite(n)).slice(0, 800).map(([k, n]) => [k, num(n, lo, hi, 0)]));

/** Read a life saved by the old page, taking nothing on trust, and check that he can go on living it. */
export function unpack(raw: unknown, now: number): { state: SimState; at: number } | null {
  const outer = obj(raw);
  const s = obj('state' in outer ? outer.state : raw);
  if (s.version !== 1 || typeof s.hours !== 'number' || !Number.isFinite(s.hours) || s.hours < 0 || s.hours > 5e6) return null;
  const base = new Simulation().save();
  const hours = Math.max(9, s.hours);
  const past = (v: unknown): number => num(v, 0, hours, hours);
  const body = obj(s.body);
  const needs = obj(s.needs);
  const at = { x: num(body.x, 0, 2400, 500), y: num(body.y, 0, 1600, 560) };
  const friends = tidy(s.friends, 0, 1);
  const state: SimState = {
    ...base,
    // Whole ticks only, so that he keeps to the same beat as before.
    hours: Math.round(hours * 1200) / 1200, rng: Math.trunc(num(s.rng, -(2 ** 32), 2 ** 32, 7)),
    weather: { kind: 'cloud', until: hours + 1 },
    body: { ...base.body, ...(walkable(at) ? at : {}), mood: MOODS.includes(body.mood as never) ? (body.mood as SimState['body']['mood']) : 'content', travelled: num(body.travelled, 0, 1e9, 0) },
    needs: Object.fromEntries(NEEDS.map((n) => [n, num(needs[n], 0, 1, 0.6)])) as SimState['needs'],
    spirits: num(s.spirits, -1, 1, 0), nextWhim: hours + 0.5,
    lastDone: Object.fromEntries(Object.entries(tidy(s.lastDone, -200, 5e6)).map(([k, v]) => [k, Math.min(v, hours)])),
    timesDone: tidy(s.timesDone, 0, 1e6), tally: tidy(s.tally, 0, 1e6), diaryUsed: tidy(s.diaryUsed, -1e5, 1e6), placeLove: tidy(s.placeLove, -1, 1), foodLove: tidy(s.foodLove, -1, 1),
    friends: { marnie: friends.marnie ?? 0, otto: friends.otto ?? 0, wren: friends.wren ?? 0, fergus: friends.fergus ?? 0, tam: 0 },
    memories: list(s.memories, 120).flatMap((m): Memory[] => { const o = obj(m); const text = plain(o.text, 200); return text ? [{ hours: past(o.hours), act: String(o.act).slice(0, 20), text, value: num(o.value, -1, 1.5, 0) }] : []; }),
    diary: list(s.diary, 120).flatMap((d): DiaryEntry[] => {
      const o = obj(d);
      const text = list(o.text, 12).flatMap((t) => plain(t, 400) ?? []);
      return text.length ? [{ day: Math.trunc(num(o.day, 1, 1e6, 1)), mood: MOODS.includes(o.mood as never) ? (o.mood as DiaryEntry['mood']) : 'content', text, about: list(o.about, 6).map((a) => String(a).slice(0, 30)), sketch: String(o.sketch).slice(0, 30) }] : [];
    }),
    today: [] as LifeEvent[],
  };
  delete (state as Partial<SimState>).growth;
  try {
    // Let a copy of him live a day first. If that goes wrong, he stays where he is.
    const trial = new Simulation(state);
    for (let i = 0; i < 24 * 60 * 2; i++) trial.step(10);
    if (!NEEDS.every((n) => Number.isFinite(trial.state.needs[n]))) return null;
    return { state: new Simulation(state).save(), at: num(outer.at, now - 400 * 86400_000, now, now) };
  } catch { return null; }
}
