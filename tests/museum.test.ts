import { describe, expect, it } from 'vitest';
import { ACTIVITIES } from '../src/sim/activities';
import { setDate } from '../src/sim/calendar';
import { available } from '../src/sim/mind';
import { canHunt, decideOn, handOver, labelWords, look, openRoom, putAway, sitOver, turnUp } from '../src/sim/museum';
import { Rng } from '../src/sim/rng';
import { Simulation } from '../src/sim/simulation';
import { about, inSeason, THINGS, thingOf, whenText } from '../src/sim/things';
import { writeLabel } from '../keeper/labels';

const at = (iso: string): Simulation => { const sim = new Simulation(); setDate(sim.state, Date.parse(iso) - sim.state.hours * 60_000); sim.state.growth.year.seen = [{ season: 'winter', hours: 0 }]; return sim; };
const quiet = (): void => {};
const act = (id: string) => ACTIVITIES.find((a) => a.id === id)!;
const sitting = (sim: Simulation, thing: string) => {
  const s = sim.state;
  Object.assign(s.growth.museum, { since: 0, find: { id: thing, hours: s.hours } });
  s.doing = { id: 'donate', who: null, stage: 'perform', step: 0, left: 20, total: 20, spot: 'museumDesk', reason: '', tempted: [], outcome: 0, chased: 0, thing: null };
  sitOver(s);
  return s.growth.museum.now!;
};

describe('things to find', () => {
  it('has a proper label for each, and somewhere in the year to find it', () => {
    expect(new Set(THINGS.map((t) => t.id)).size).toBe(THINGS.length);
    for (const t of THINGS) {
      expect(labelWords(t.label), t.id).toBe(true);
      expect(whenText(t).length).toBeGreaterThan(5);
      expect(!!t.size, t.id).toBe(t.kind === 'fish');
      const months = Array.from({ length: 12 }, (_, m) => at(`2027-${String(m + 1).padStart(2, '0')}-15T16:00Z`).state);
      expect(months.some((s) => inSeason(s, t)), t.id).toBe(true);
    }
  });
  it('keeps each to its own months, hours and weather', () => {
    const june = at('2027-06-15T16:00Z').state, jan = at('2027-01-15T16:00Z').state;
    june.hours = jan.hours = 24 * 3 + 21;
    expect(about(june, thingOf('glowworm'))).toBe(true);
    expect(about(jan, thingOf('glowworm'))).toBe(false);
    expect(about(jan, thingOf('burbot'))).toBe(true);
    june.hours = 24 * 3 + 12;
    expect(about(june, thingOf('glowworm'))).toBe(false);
    expect(about(new Simulation().state, thingOf('perch'))).toBe(false);
  });
  it('makes the rare ones rare', () => {
    const s = at('2027-06-15T16:00Z').state;
    s.hours = 24 * 3 + 21;
    const r = new Rng(5);
    const got: Record<string, number> = {};
    for (let i = 0; i < 4000; i++) { const t = turnUp(s, r, 'bug'); if (t) got[t.id] = (got[t.id] ?? 0) + 1; }
    expect(got.woodlouse!).toBeGreaterThan(8 * got.glowworm!);
    expect(got.glowworm).toBeGreaterThan(0);
  });
});

describe('his museum', () => {
  it('waits for Otto, and for a town with a date', () => {
    const sim = at('2027-05-15T16:00Z');
    const said: string[] = [];
    expect(canHunt(sim.state, 'bugs')).toBe(false);
    expect(openRoom(new Simulation().state, quiet, quiet)).toBe(false);
    expect(openRoom(sim.state, (_i, what) => said.push(what), quiet)).toBe(true);
    expect(openRoom(sim.state, quiet, quiet)).toBe(false);
    expect(said[0]).toMatch(/Otto/);
    sim.state.hours = 24 * 3 + 12;
    sim.state.weather = { kind: 'sun', until: 1e9 };
    expect(available(sim.state, act('bugs'))).toBe(true);
    expect(available(sim.state, act('donate'))).toBe(false);
  });
  it('puts one thing in his pocket, and no more until he has settled it', () => {
    const s = at('2027-05-15T16:00Z').state;
    s.growth.museum.since = 0;
    s.hours = 24 * 3 + 12;
    const r = new Rng(1);
    for (let i = 0; i < 80 && !s.growth.museum.find; i++) look(s, r, 'comb', quiet, quiet);
    expect(thingOf(s.growth.museum.find!.id).kind).toBe('shell');
    expect(canHunt(s, 'bugs')).toBe(false);
  });
  it('lets him decide, from what he could do, and in his own words', () => {
    const sim = at('2027-05-15T16:00Z');
    const now = sitting(sim, 'perch');
    expect(decideOn(sim.state, now.id, 'pike', 'museum', 'It has stripes like me.')).toBe(false);
    expect(decideOn(sim.state, now.id, 'perch', 'river', 'It has stripes like me.')).toBe(false);
    expect(decideOn(sim.state, now.id, 'perch', 'museum', 'See https://x.y for more')).toBe(false);
    expect(decideOn(sim.state, now.id, 'perch', 'museum', 'It has stripes like me.')).toBe(true);
    putAway(sim.state, new Rng(1), quiet, quiet);
    expect(sim.state.growth.museum).toMatchObject({ find: null, now: null, pieces: [{ id: 'perch', words: 'It has stripes like me.' }] });
  });
  it('manages without any help', () => {
    const sim = at('2027-05-15T16:00Z');
    sitting(sim, 'ammonite');
    putAway(sim.state, new Rng(1), quiet, quiet);
    expect(sim.state.growth.museum.pieces[0]!.words).toBe(thingOf('ammonite').label);
  });
  it('hands over what he meant for somebody, to nobody else', () => {
    const { state: s } = at('2027-05-15T16:00Z');
    Object.assign(s.growth.museum, { since: 0, gift: { id: 'fern', who: 'marnie', words: 'For you.' } });
    handOver(s, 'wren', quiet, quiet);
    expect(s.growth.museum.gift).not.toBeNull();
    handOver(s, 'marnie', quiet, quiet);
    expect(s.growth.museum).toMatchObject({ gift: null, given: [{ id: 'fern', who: 'marnie' }] });
  });
  it('fills up a little at a time', () => {
    const sim = at('2027-06-15T16:00Z');
    sim.state.growth.museum.since = 0;
    for (let i = 0; i < 24 * 60 * 30; i++) sim.step(20);
    const m = sim.state.growth.museum;
    expect(m.pieces.length + m.home.length + m.given.length).toBeGreaterThan(1);
    expect(m.pieces.length).toBeLessThan(20);
    expect(new Set(m.pieces.map((p) => p.id)).size).toBe(m.pieces.length);
  });
  it('asks his own mind for the label, and won’t take rubbish', async () => {
    const sim = at('2027-05-15T16:00Z');
    const now = sitting(sim, 'ladybird');
    let asked = '';
    const say = (label: string, fate = 'museum') => async (q: { user: string }): Promise<unknown> => { asked = q.user; return { fate, label }; };
    expect(await writeLabel(say('It didn\'t mind being counted'), sim.state, now)).toEqual({ fate: 'museum', words: 'It didn’t mind being counted.' });
    expect(asked).toContain('a ladybird');
    expect(await writeLabel(say('Biscuit found it.'), sim.state, now)).toBeNull();
    expect(await writeLabel(say('It is red.', 'eat it'), sim.state, now)).toBeNull();
  });
});
