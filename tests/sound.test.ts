import { describe, expect, it } from 'vitest';
import { bed, CUES, Listener, placed, type Cue } from '../src/sound/cues';
import { BAR, compose, midi, type Air } from '../src/sound/score';
import { MOODS } from '../src/sim/poses';
import { Simulation } from '../src/sim/simulation';

const DAY: Air = { hour: 11, weather: 'sun', mood: 'content' };
const SCALE = new Set(Array.from({ length: 7 }, (_, d) => midi(d) % 12));

describe('the tune', () => {
  it('is the same for everyone at the same moment', () => {
    for (const bar of [0, 5, 559_000_123]) expect(compose(bar, DAY)).toEqual(compose(bar, DAY));
  });
  it('is never out of key, out of reach or late, whatever the day is like', () => {
    let notes = 0;
    for (let bar = 559_000_000; bar < 559_000_400; bar++) for (const hour of [2, 6, 12, 19]) for (const weather of ['sun', 'rain'] as const) for (const mood of MOODS) for (const n of compose(bar, { hour, weather, mood })) {
      notes++;
      if (!SCALE.has(n.midi % 12) || n.midi < 29 || n.midi > 96 || n.at < 0 || n.at >= BAR || !(n.loud > 0 && n.loud <= 1)) throw new Error(JSON.stringify({ bar, hour, n }));
    }
    expect(notes).toBeGreaterThan(10_000);
  });
  it('does not go round and round', () => {
    const verses = Array.from({ length: 60 }, (_, p) => JSON.stringify(Array.from({ length: 8 }, (_, i) => compose(700_000 + p * 8 + i, DAY).filter((n) => n.loud > 0.45 && n.voice === 'pluck').map((n) => n.midi))));
    expect(new Set(verses.filter((v) => /\d/.test(v))).size).toBeGreaterThan(35);
  });
  it('is quieter at night than at noon', () => {
    const count = (a: Air): number => Array.from({ length: 800 }, (_, i) => compose(i, a).length).reduce((x, y) => x + y);
    expect(count({ ...DAY, hour: 1 })).toBeLessThan(count(DAY) * 0.8);
  });
});

describe('listening to the town', () => {
  const live = (hours: number, seed = 4): { sim: Simulation; heard: Map<Cue, number>; wrong: string[] } => {
    const sim = new Simulation(undefined, seed);
    const ears = new Listener(() => 0.37);
    const heard = new Map<Cue, number>();
    const wrong: string[] = [];
    for (let i = 0; i < hours * 1200; i++) {
      sim.step();
      if (i % 2) continue;
      const s = sim.state;
      for (const h of ears.hear(s, 0.1, s.body)) {
        heard.set(h.cue, (heard.get(h.cue) ?? 0) + 1);
        const hour = s.hours % 24;
        if (h.cue === 'bird' && (hour < 5 || hour >= 19.5 || s.weather.kind === 'rain')) wrong.push('bird');
        if (h.cue === 'snore' && s.body.pose !== 'sleep') wrong.push('snore');
        if (h.cue === 'tap' && !['build', 'mend', 'mendbot'].includes(s.doing?.id ?? '')) wrong.push('tap');
        if (h.cue === 'wetstep' && s.weather.kind !== 'rain') wrong.push('wetstep');
      }
    }
    return { sim, heard, wrong };
  };
  it('changes nothing about his life', () => {
    const plain = new Simulation(undefined, 4);
    for (let i = 0; i < 30 * 1200 / 20 * 20; i++) plain.step();
    expect(live(30).sim.save()).toEqual(plain.save());
  });
  it('hears what is really happening, and only that', () => {
    const { heard, wrong } = live(24 * 5);
    expect(wrong).toEqual([]);
    for (const c of ['step', 'munch', 'snore', 'bird', 'mumble', 'page', 'chirrup'] as const) expect(heard.get(c) ?? 0, c).toBeGreaterThan(3);
    expect([...heard.keys()].every((c) => CUES.includes(c))).toBe(true);
  });
  it('says nothing about a stretch it missed', () => {
    const sim = new Simulation(undefined, 4);
    const ears = new Listener();
    ears.hear(sim.state, 0.1, sim.state.body);
    for (let i = 0; i < 4000; i++) sim.step();
    expect(ears.hear(sim.state, 0.1, sim.state.body)).toEqual([]);
  });
  it('is louder by the river, muffled indoors, and fades with distance', () => {
    const s = new Simulation(undefined, 4).state;
    s.body.inside = null;
    expect(bed(s, { x: 1820, y: 850 }, 1).river).toBeGreaterThan(bed(s, { x: 900, y: 850 }, 1).river * 5);
    expect(bed(s, s.body, 1).open).toBe(1);
    s.body.inside = 'house';
    expect(bed(s, s.body, 1).open).toBeLessThan(1);
    const ear = { x: 1000, y: 800 };
    expect(placed(ear, ear, 800).loud).toBeGreaterThan(placed({ x: 1900, y: 800 }, ear, 800).loud * 4);
    expect(placed({ x: 1300, y: 800 }, ear, 800).pan).toBeGreaterThan(0);
  });
});
