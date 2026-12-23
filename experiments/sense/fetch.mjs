// What humanity is doing, as numbers only. One sample of up to 500 edits at the start of each hour, from English
// Wikipedia's public feed. No titles, names or comments are ever asked for.
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
const API = 'https://en.wikipedia.org/w/api.php';
const out = new URL('./hours.json', import.meta.url);
const hours = Number(process.argv[2] ?? 672);
const have = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : [];
const seen = new Set(have.map((h) => h.t));
const end = Math.floor(Date.now() / 3600_000) * 3600_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let done = 0;
let gap = 2000; // grows whenever Wikipedia asks us to slow down
for (let i = hours; i >= 1; i--) {
  const t = end - i * 3600_000;
  if (seen.has(t)) continue;
  const q = new URLSearchParams({ action: 'query', list: 'recentchanges', format: 'json', formatversion: '2', rcstart: new Date(t).toISOString(), rcdir: 'newer', rclimit: '500', rcshow: '!bot', rctype: 'edit|new', rcnamespace: '0', rcprop: 'timestamp|flags|sizes|tags', maxlag: '5' });
  let edits = null;
  for (let tries = 0; tries < 6 && !edits; tries++) {
    const r = await fetch(`${API}?${q}`, { headers: { 'user-agent': 'mossbell-experiment/0.1' }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (r?.status === 429) { gap = Math.min(gap * 1.5, 15_000); console.log('told to slow down, now every', Math.round(gap), 'ms'); await sleep(Math.max(Number(r.headers.get('retry-after') ?? 0) * 1000, 20_000 * (tries + 1))); continue; }
    const j = r?.ok ? await r.json().catch(() => null) : null;
    edits = j?.query?.recentchanges ?? null;
    if (!edits) await sleep(3000 * (tries + 1));
  }
  if (!edits || edits.length < 100) continue;
  const n = edits.length;
  const span = (Date.parse(edits[n - 1].timestamp) - t) / 1000 || 1;
  const share = (f) => edits.filter(f).length / n;
  const sizes = edits.map((e) => Math.abs(e.newlen - e.oldlen)).sort((a, b) => a - b);
  have.push({
    t, // the six things he can feel
    pace: n / span, cutting: share((e) => e.newlen < e.oldlen), fresh: share((e) => e.type === 'new'),
    heft: sizes[n >> 1], undoing: share((e) => e.tags?.some((x) => /revert|rollback|undo/.test(x))), fiddling: share((e) => e.minor),
  });
  if (++done % 10 === 0) { writeFileSync(out, JSON.stringify(have)); console.log(done, new Date(t).toISOString()); }
  await sleep(gap);
}
have.sort((a, b) => a.t - b.t);
writeFileSync(out, JSON.stringify(have));
console.log('hours', have.length);
