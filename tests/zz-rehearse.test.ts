import { execSync } from 'node:child_process';
import { it } from 'vitest';
import { askLocal, connectLocal, localUrl, wish } from '../keeper/local';
import { Simulation } from '../src/sim/simulation';
import { stuckOn } from '../src/sim/wishes';
it('wishes', async () => {
  const f = JSON.parse(execSync('cat ../life/life.json', { encoding: 'utf8', maxBuffer: 1e9 }));
  const ask = askLocal(connectLocal(localUrl(process.env.LOCAL_MIND)!));
  for (const name of ['pastry wheels', 'puppets', 'drums', 'umbrellas', 'lighthouses', 'honey bees', 'riddles', 'maps', 'snowflakes', 'pottery', 'rafts', 'clocks']) {
    const s = new Simulation(structuredClone(f.state)).state;
    const i = { name, theme: 'making' as const, heat: 0.9, since: 0, facts: [], questions: [`How ${name} are made`], tries: 0 };
    s.growth.interests = [i];
    const o = { id: 1, about: name, said: `I wish I could do something with ${name}, and not only read about it.`, at: s.hours };
    s.growth.wishes.open = o;
    const from = Date.now();
    console.log(`T ${name} | stuck ${stuckOn(s, i)} | ${await wish(ask, s, o)} | ${Date.now() - from}ms`);
  }
}, 600_000);
