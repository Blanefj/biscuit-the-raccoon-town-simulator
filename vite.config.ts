import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Writes the service worker with the exact list of files in this build. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const extra = readdirSync('public');
    const files = ['./', ...Object.keys(bundle).filter((f) => f !== 'index.html'), ...extra];
    const hash = createHash('sha256');
    for (const f of Object.values(bundle)) hash.update(f.fileName).update(f.type === 'chunk' ? f.code : f.source);
    for (const f of extra) hash.update(readFileSync(`public/${f}`));
    const source = readFileSync('src/sw.js', 'utf8')
      .replace('__VERSION__', hash.digest('hex').slice(0, 10))
      .replace('__FILES__', JSON.stringify(files));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
});
/** Changes when anything that decides how he lives changes, so that an old page can tell it is out of date. */
const rules = (): string => {
  const hash = createHash('sha256');
  for (const f of ['src/config.ts', 'src/timeline.ts', ...readdirSync('src/sim').sort().map((f) => `src/sim/${f}`)]) hash.update(readFileSync(f));
  return hash.digest('hex').slice(0, 12);
};
/** Changes when the way his mind is asked things changes, so that the test bench never mixes two ways of asking. */
const asks = (): string => {
  const hash = createHash('sha256');
  for (const f of readdirSync('keeper').sort()) hash.update(readFileSync(`keeper/${f}`));
  return hash.digest('hex').slice(0, 12);
};
/** While developing, he is the one that `npm run keep` left in data/. */
const local = (): Plugin => ({
  name: 'local-life',
  configureServer(server) {
    server.middlewares.use('/life.json', (_, res) => { if (existsSync('data/life.json')) res.end(readFileSync('data/life.json')); else { res.statusCode = 404; res.end(); } });
  },
});
// `base: './'` keeps every asset path relative, so dist/ works from any static host or subfolder.
export default defineConfig(({ mode }) => mode === 'keeper'
  // The keeper is bundled whole, so running it needs Node and nothing else.
  ? { define: { __RULES__: JSON.stringify(rules()) }, publicDir: false, build: { ssr: 'keeper/main.ts', outDir: 'dist-keeper', target: 'node22' }, ssr: { noExternal: true } }
  : mode === 'bench'
  ? { define: { __RULES__: JSON.stringify(rules()), __ASKS__: JSON.stringify(asks()) }, publicDir: false, build: { ssr: 'bench/main.ts', outDir: 'dist-bench', target: 'node22' }, ssr: { noExternal: true } }
  : { define: { __RULES__: JSON.stringify(rules()) }, base: './', plugins: [offline(), local()], build: { chunkSizeWarningLimit: 1200 } });
