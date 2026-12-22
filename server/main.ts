import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Brain } from './brain';
import { connect } from './claude';
import { onItsOwnDisk } from './files';
import { serve } from './http';
import { Ledger, MOST_PER_DAY } from './ledger';
import { Life } from './life';

const env = process.env;
const dir = resolve(env.DATA_DIR ?? 'data');
mkdirSync(dir, { recursive: true });
const life = new Life(dir);

/** Without a key, or if the money can't be tracked, he simply manages on his own ideas. */
function wake(): Brain | null {
  const key = env.ANTHROPIC_API_KEY?.trim();
  // Nothing else in this process should be able to read it, or print it.
  delete env.ANTHROPIC_API_KEY;
  if (!key) { console.log('no API key: he will think for himself'); return null; }
  if (!onItsOwnDisk(dir) && env.PLAIN_DISK_IS_FINE !== 'yes') {
    console.log(`${dir} is not on a disk that survives a restart, so the daily limit could not be kept. The AI stays off.`);
    return null;
  }
  try {
    const ledger = new Ledger(join(dir, 'ledger.json'), env.DAILY_LIMIT ? Number(env.DAILY_LIMIT) : MOST_PER_DAY);
    console.log(`AI on, at most $${ledger.cap.toFixed(2)} a day, $${ledger.spent.toFixed(3)} used today`);
    return new Brain(connect(key), ledger, (env.SEARCH_DOMAINS ?? '').split(',').map((d) => d.trim()).filter(Boolean));
  } catch (e) {
    console.log(`the spending ledger can't be used, so the AI stays off: ${e instanceof Error ? e.message : 'unknown'}`);
    return null;
  }
}
const brain = wake();

const server = serve({ life, pages: resolve(env.PAGES_DIR ?? 'dist'), code: env.MOVE_CODE?.trim(), from: env.MOVE_FROM?.trim().replace(/\/$/, '') });
const port = Number(env.PORT ?? 8787);
server.listen(port, () => console.log(`Mossbell is on port ${port}, day ${Math.floor(life.sim.state.hours / 24) + 1}`));

const beat = setInterval(() => {
  life.tick();
  if (!life.busy) void brain?.consider(life.sim)?.then((used) => { if (used) life.touched(); });
}, 50);

for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => {
  clearInterval(beat);
  life.save();
  process.exit(0);
});
