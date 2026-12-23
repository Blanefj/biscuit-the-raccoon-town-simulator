import { describe, expect, it } from 'vitest';
import { answer, newChat } from '../src/talk';
import { pull, stageOf, MOURNERS } from '../src/sim/loss';
import { Simulation } from '../src/sim/simulation';

const DAY = 20 * 60 * 24;

describe('losing a neighbour', () => {
  const sim = new Simulation(undefined, 7);
  for (let i = 0; i < DAY; i++) sim.step();
  const s = sim.state;

  it('tells nobody', () => {
    expect(sim.offerDeath('nobody')).toBe(false);
    expect(sim.offerDeath('fergus')).toBe(true);
    expect(sim.offerDeath('marnie')).toBe(false);
    for (const who of MOURNERS) expect([stageOf(s.lost, who), pull(s, who)]).toEqual([0, null]);
  });
  it('is noticed in time, by each in their own way, and he stays where he fell', () => {
    const fergus = s.neighbours.find((n) => n.id === 'fergus')!;
    const at = { x: fergus.x, y: fergus.y };
    let lay = true;
    for (let i = 0; i < DAY * 14; i++) {
      sim.step();
      if (!s.lost!.grave) lay &&= fergus.x === at.x && fergus.y === at.y && fergus.down === 'lying' && !fergus.walking;
    }
    expect(lay).toBe(true);
    for (const who of MOURNERS) expect(stageOf(s.lost, who), who).toBe(4);
    expect(s.lost!.grave!.by.length).toBeGreaterThan(1);
    expect(fergus.down).toBe('buried');
  });
  it('can be asked about, and survives saving', () => {
    expect(answer('Where is Fergus?', s, newChat())).toMatch(/river|died/);
    const again = new Simulation(JSON.parse(JSON.stringify(sim.save())));
    for (let i = 0; i < 2000; i++) { sim.step(); again.step(); }
    expect(again.state.lost).toEqual(sim.state.lost);
    expect(again.state.body).toEqual(sim.state.body);
  });
});
