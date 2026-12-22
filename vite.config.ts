import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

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
/** The single file has nothing beside it, so it can't point at icons or a manifest. */
const alone = (): Plugin => ({
  name: 'alone',
  transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/<!-- app -->[\s\S]*?<!-- \/app -->/, '<meta name="viewport" content="width=device-width, initial-scale=1">') },
});

// `base: './'` keeps every asset path relative, so dist/ works from any static host or subfolder.
export default defineConfig(({ mode }) => ({
  base: './',
  publicDir: mode === 'single' ? false : 'public',
  plugins: mode === 'single' ? [alone(), viteSingleFile()] : [offline()],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 1200 },
}));
