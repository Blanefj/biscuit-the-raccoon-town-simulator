import { it } from 'vitest'; import { readFileSync } from 'node:fs';
import { askLocal, connectLocal, localUrl, mull, clockOf } from '../keeper/local'; import { plan } from '../keeper/plan';
const url = localUrl(process.env.LOCAL_MIND);
it.runIf(url)('rehearse', async () => {
  const life = JSON.parse(readFileSync('../life/life.json', 'utf8')); const ask = askLocal(connectLocal(url!));
  const told = await plan(life, { rules: __RULES__, now: Date.now(), help: () => null, words: [{ id: 9999, said: process.env.SAID! }] });
  process.stdout.write(`T SAID ${process.env.SAID}\n`); let k = 0;
  await plan(told, { rules: __RULES__, now: Date.now(), help: () => null, mulling: 200_000, mull: async (s, c) => { if (k >= 11) throw new Error('enough'); const a = await mull(ask, s, c); k++;
    process.stdout.write(`T  ${clockOf(s.hours)} [${s.body.mood}] ${c.could.find((x) => x.key === a?.key)?.label} “${a?.thought}”${a?.musing ? ` … ${a.musing}` : ''}\n`); return a; } });
}, 600_000);
