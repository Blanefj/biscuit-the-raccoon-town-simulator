import { describe, expect, it } from 'vitest';
import { answer, newChat } from '../src/talk';
import { pull, stageOf, MOURNERS } from '../src/sim/loss';
import { Simulation } from '../src/sim/simulation';
import { firstDay, plan } from '../keeper/plan';
import { Timeline } from '../src/timeline';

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
    let nearest = 0;
    let visited = 0;
    let sat: { x: number; y: number } | null = null;
    for (let i = 0; i < DAY * 14; i++) {
      sim.step();
      if (s.doing?.id !== 'lookin' || s.doing.stage !== 'perform') sat = null;
      else {
        // Where Fergus was when he sat down. The others may carry Fergus away while he is still sitting there.
        const at = sat ??= { ...(s.lost!.grave ?? s.lost!) };
        nearest = Math.max(nearest, Math.hypot(s.body.x - at.x, s.body.y - at.y));
        visited++;
      }
      if (!s.lost!.grave) lay &&= fergus.x === at.x && fergus.y === at.y && fergus.down === 'lying' && !fergus.walking;
    }
    expect(lay).toBe(true);
    // Going to see him means getting there.
    expect(visited).toBeGreaterThan(0);
    expect(nearest).toBeLessThan(80);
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

describe('the keeper', () => {
  it('lets Fergus die once, ahead of time, where every page will see it happen the same way', async () => {
    const now = 1_800_000_000_000;
    const file = firstDay(now);
    const first = await plan(structuredClone(file), { rules: 'x', now, help: () => null });
    const deaths = first.gifts.filter((g) => g.kind === 'death');
    expect(deaths).toHaveLength(1);
    expect(first.state.lost ?? null).toBeNull();
    const page = new Timeline(structuredClone(first));
    while (page.n <= deaths[0]!.n + 100) page.step();
    expect(page.sim.state.lost?.who).toBe('fergus');
    const later = await plan(structuredClone(first), { rules: 'x', now: now + 3600_000, help: () => null });
    expect(later.gifts.filter((g) => g.kind === 'death')).toHaveLength(0);
    expect(later.state.lost?.who).toBe('fergus');
  });
});
