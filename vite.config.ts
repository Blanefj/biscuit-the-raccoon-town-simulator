import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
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
// `base: './'` keeps every asset path relative, so dist/ works from any static host or subfolder.
export default defineConfig(({ mode }) => mode === 'server'
  // The server is bundled whole, so running it needs Node and nothing else.
  ? { publicDir: false, build: { ssr: 'server/main.ts', outDir: 'dist-server', target: 'node22' }, ssr: { noExternal: true } }
  : { base: './', plugins: [offline()], build: { chunkSizeWarningLimit: 1200 }, server: { proxy: { '/api': 'http://localhost:8787' } } });
