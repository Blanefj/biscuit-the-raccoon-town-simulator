import { describe, expect, it } from 'vitest';
import { setDate } from '../src/sim/calendar';
import { byTheFire, canVisit, stepCamp, STORIES, WHO } from '../src/sim/newcomer';
import { walkable } from '../src/sim/path';
import { Simulation } from '../src/sim/simulation';
import type { SimState } from '../src/sim/state';
import { townsfolk, villager } from '../src/sim/villagers';

const DAY = 24;
const morning = (days: number): number => days * DAY + 8;
/** A town with a date, that has been going for this many days. */
function town(days = 60): { sim: Simulation; s: SimState; said: string[]; step: () => boolean } {
  const sim = new Simulation();
  for (let i = 0; i < 400; i++) sim.step();
  const s = sim.state;
  setDate(s, Date.parse('2027-04-10T16:00Z') - s.hours * 60000);
  s.growth.year.seen = [{ season: 'spring', hours: 0 }];
  s.hours = morning(days);
  s.weather.kind = 'sun';
  const said: string[] = [];
  return { sim, s, said, step: () => stepCamp(s, (_id, what) => { said.push(what); }, () => undefined) };
}
/** Living in the tent, met, and coming up to making up their mind. */
function camping(days: number): ReturnType<typeof town> {
  const t = town();
  t.step();
  t.s.camp!.met = true;
  t.s.hours = morning(60 + days) + 1.2;
  t.s.body.pose = 'idle';
  return t;
}
const like = (s: SimState, him: number, them: number): void => {
  s.friends.tam = him;
  for (const m of Object.values(s.folk!)) m!.friends.tam = them;
};

describe('somebody new', () => {
  it('is not there to begin with, or in a town with no date', () => {
    const { s, step } = town(3);
    expect(step()).toBe(false);
    expect(townsfolk(s)).toHaveLength(4);
    s.hours = morning(200);
    delete s.epoch;
    expect(step()).toBe(false);
  });
  it('comes on a dry morning, and not while somebody is missing', () => {
    const { s, step } = town();
    s.weather.kind = 'rain';
    expect(step()).toBe(false);
    s.weather.kind = 'sun';
    expect(step()).toBe(true);
    expect(s.camp?.stage).toBe('tent');
    expect(townsfolk(s).at(-1)?.id).toBe(WHO);
    expect(step()).toBe(false);
  });
  it('is met once he goes to look', () => {
    const { s, said, step } = town();
    step();
    Object.assign(s.body, { x: 600, y: 500, inside: null, pose: 'idle' });
    step();
    expect(s.camp!.met).toBe(false);
    expect(canVisit(s)).toBe(true);
    Object.assign(s.body, { x: 1618, y: 1062 });
    step();
    expect(s.camp!.met).toBe(true);
    expect(said).toHaveLength(1);
  });
  it('stays if he and the town have come to like them', () => {
    const { s, said, step } = camping(40);
    like(s, 0.5, 0.5);
    step();
    expect(s.camp!.stage).toBe('home');
    expect(said.at(-1)).toContain('isn’t going');
  });
  it('waits a while, then goes, if they have not', () => {
    for (const [him, them] of [[0.1, 0.9], [0.9, 0]] as const) {
      const { s, step } = camping(40);
      like(s, him, them);
      step();
      expect(s.camp!.stage).toBe('tent');
      s.hours += 45 * DAY;
      s.doing = null;
      step();
      expect(s.camp!.stage).toBe('gone');
      expect(townsfolk(s).some((v) => v.id === WHO)).toBe(false);
      expect(canVisit(s)).toBe(false);
    }
  });
  it('can come back a long time after', () => {
    const { s, step } = camping(90);
    like(s, 0.1, 0);
    s.doing = null;
    step();
    expect(s.camp!.stage).toBe('gone');
    s.hours = morning(60 + 90 + 1300);
    expect(step()).toBe(true);
    expect(s.neighbours.filter((n) => n.id === WHO)).toHaveLength(1);
    expect(s.camp).toMatchObject({ stage: 'tent', met: false, back: true });
  });
  it('tells him one thing an evening, and never the same twice', () => {
    const { s } = camping(1);
    s.hours += 11;
    const said: string[] = [];
    for (let i = 0; i < STORIES.length + 3; i++) byTheFire(s, (_id, what) => { said.push(what); }, () => undefined);
    expect(said).toHaveLength(STORIES.length);
    expect(new Set(said).size).toBe(STORIES.length);
  });
  it('has places to stand that can be stood on', () => {
    for (const [, at] of villager(WHO).day) expect(walkable(at), JSON.stringify(at)).toBe(true);
  });
  it('lives the same life after a save, before and after they come', () => {
    // The clock was moved by hand, so start again from there and let the ticks catch up with it.
    const copy = (x: Simulation): Simulation => new Simulation(JSON.parse(JSON.stringify(x.save())) as SimState);
    const sim = copy(town().sim);
    while (!sim.aligned(20)) sim.step();
    const early = copy(sim);
    for (let i = 0; i < 120; i++) { sim.step(20); early.step(20); }
    expect(sim.state.camp?.stage).toBe('tent');
    expect(early.save()).toEqual(sim.save());
    const two = copy(sim);
    for (let i = 0; i < 1500; i++) { sim.step(20); two.step(20); }
    expect(two.save()).toEqual(sim.save());
  });
});
