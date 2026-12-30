import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { connectLocal, localUrl } from '../keeper/local';
import type { LifeFile } from '../src/timeline';
import { answer, type Answer } from './ask';
import { choose, fingerprint, momentsIn, SAVES, type Moment } from './moments';
import { blind, compare, report, type Run } from './report';

// A test bench for his mind. The same moments of his life every time, asked the way the keeper asks them, with marks.
// It reads his saved life and writes to data/bench. It never touches the town, and it changes nothing that he will do.
const DIR = 'data/bench';
const STORE = `${DIR}/moments.json.gz`;
const [what, ...rest] = process.argv.slice(2);
const flag = (name: string): string | undefined => { const i = rest.indexOf(`--${name}`); return i < 0 ? undefined : rest[i + 1]; };
const named = rest.filter((x, i) => !x.startsWith('--') && !rest[i - 1]?.startsWith('--'));
const fail = (why: string): never => { console.error(why); process.exit(1); };
const safe = (x: string | undefined): string => (x && /^[\w.-]{1,60}$/.test(x) ? x : fail('Give the run a short name, with letters, numbers, dots or dashes.'));
mkdirSync(DIR, { recursive: true });

async function gather(): Promise<Moment[]> {
  const git = (...a: string[]): string => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64_000_000, stdio: ['ignore', 'pipe', 'pipe'] });
  try { git('cat-file', '-e', `${SAVES.at(-1)}^{commit}`); } catch { git('fetch', '--quiet', 'origin', 'life'); }
  const all: Moment[][] = [];
  for (const sha of SAVES) {
    all.push(await momentsIn(JSON.parse(git('show', `${sha}:life.json`)) as LifeFile, sha.slice(0, 7)));
    console.log(`${sha.slice(0, 7)}: ${all.at(-1)!.length} moments`);
  }
  // Read back from the file, so that nothing is different the second time.
  const ms = JSON.parse(JSON.stringify(choose(all))) as Moment[];
  writeFileSync(STORE, gzipSync(JSON.stringify({ rules: __RULES__, moments: ms })));
  return ms;
}
async function moments(): Promise<Moment[]> {
  if (existsSync(STORE)) {
    const kept = JSON.parse(gunzipSync(readFileSync(STORE)).toString('utf8')) as { rules: string; moments: Moment[] };
    if (kept.rules === __RULES__) return kept.moments;
    console.log('the town’s rules have changed, so the moments are being found again');
  }
  return gather();
}
const load = (name: string): Run => {
  const path = `${DIR}/${safe(name)}.jsonl`;
  if (!existsSync(path)) fail(`There is no run called ${name}.`);
  const [head, ...answers] = readFileSync(path, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as unknown);
  return { ...(head as Omit<Run, 'answers'>), answers: answers as Answer[] };
};

switch (what) {
  case 'gather': {
    const ms = await gather();
    console.log(`${ms.length} moments, ${fingerprint(ms)}: ${JSON.stringify(ms.reduce<Record<string, number>>((n, m) => ({ ...n, [m.kind]: (n[m.kind] ?? 0) + 1 }), {}))}`);
    break;
  }
  case 'run': {
    const name = safe(named[0]);
    const url = localUrl(flag('url')) ?? fail('Say where his mind is, such as --url http://127.0.0.1:8081. It has to be on this computer.');
    const only = flag('only')?.split(',');
    const goes = Number(flag('goes') ?? 1);
    // The same mind with other dice, to see how much two runs differ when nothing has changed.
    const luck = flag('luck') ?? '';
    const all = await moments();
    // A big model can take several minutes to come off the disk.
    for (let i = 0; !(await fetch(new URL('/health', url)).then((r) => r.ok, () => false)); i++) {
      if (i === 0) console.log('waiting for his mind to wake up');
      if (i >= 180) fail('It never woke up.');
      await new Promise((r) => setTimeout(r, 5000));
    }
    const { data } = (await (await fetch(new URL('/v1/models', url))).json()) as { data?: { id: string }[] };
    const head = { name, moments: fingerprint(all), asks: __ASKS__, model: data?.[0]?.id.split('/').at(-1) ?? 'an unknown model' };
    const path = `${DIR}/${name}.jsonl`;
    // Carries on from where it was stopped, as long as nothing has changed since.
    const done = new Set<string>();
    if (existsSync(path)) {
      const old = load(name);
      if (old.moments !== head.moments || old.asks !== head.asks || old.model !== head.model) fail(`There is already a run called ${name}, of something else. Pick another name.`);
      for (const a of old.answers) done.add(`${a.id}#${a.go}`);
    } else writeFileSync(path, `${JSON.stringify(head)}\n`);
    const send = connectLocal(url);
    // The first answer reads the model in from the disk, so it doesn’t count. It is about
    // the last moment, or the first would already have been read when its turn came.
    if (all.length) await answer(send, all.at(-1)!);
    const todo = Array.from({ length: goes }, (_, go) => all.filter((m) => !only || only.includes(m.kind)).map((m) => ({ m, go }))).flat().filter(({ m, go }) => !done.has(`${m.id}#${go}`));
    for (const [i, { m, go }] of todo.entries()) {
      const a = await answer(send, m, go, luck);
      appendFileSync(path, `${JSON.stringify(a)}\n`);
      console.log(`${i + 1}/${todo.length} ${m.id} ${Math.round(a.ms / 1000)}s ${a.words.join(' / ') || '(nothing usable)'}`);
    }
    writeFileSync(`${DIR}/${name}.md`, report(load(name)));
    console.log(`written to ${DIR}/${name}.md`);
    break;
  }
  case 'report': console.log(report(load(named[0]!))); break;
  case 'compare': {
    const [a, b] = [load(named[0]!), load(named[1]!)];
    const { sheet, key } = blind(a, b);
    const at = `${DIR}/${a.name}-and-${b.name}`;
    const said = compare(a, b);
    writeFileSync(`${at}.md`, said);
    writeFileSync(`${at}-blind.md`, sheet);
    writeFileSync(`${at}-key.md`, key);
    console.log(`${said}\nThe blind sheet is ${at}-blind.md, and its key is ${at}-key.md`);
    break;
  }
  default: fail('npm run bench -- gather | run NAME --url http://127.0.0.1:PORT [--only talk,page] [--goes 2] [--luck 2] | report NAME | compare NAME NAME');
}
