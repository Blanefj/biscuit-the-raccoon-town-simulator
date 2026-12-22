import { createHash, timingSafeEqual } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Life } from './life';
import { unpack } from './move';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const SAFE = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
const MOST_WATCHERS = 1500;
const MOST_BYTES = 1_500_000;

export interface Options {
  life: Life;
  /** Folder with the built page. */
  pages: string;
  /** Lets the owner move his saved life in, once. Without it the door does not exist. */
  code?: string;
  /** The old page's address, the only other site allowed to use that door. */
  from?: string;
}

/** Everything here is for looking. The single exception is the one-time move, which needs the owner's private code. */
export function serve({ life, pages, code, from }: Options): Server {
  // Files are read once and looked up by exact name, so no address can reach outside the folder.
  const files = new Map<string, { type: string; body: Buffer; zip: Buffer | null; forever: boolean }>();
  for (const f of readdirSync(pages, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const full = join(f.parentPath, f.name);
    const body = readFileSync(full);
    const name = `/${full.slice(pages.length).replaceAll('\\', '/').replace(/^\/+/, '')}`;
    const type = TYPES[extname(f.name)] ?? 'application/octet-stream';
    files.set(name, { type, body, zip: /text|json/.test(type) ? gzipSync(body) : null, forever: name.startsWith('/assets/') });
  }
  files.set('/', files.get('/index.html')!);

  const watching = new Set<ServerResponse>();
  const post = (res: ServerResponse, text: string): void => {
    // Someone whose connection has stalled gets dropped, and their page picks up again by itself.
    if (res.writableLength > 1_000_000) { watching.delete(res); res.destroy(); return; }
    res.write(text);
  };
  life.onNote = (n) => {
    if (watching.size === 0) return;
    const text = `data: ${JSON.stringify(n)}\n\n`;
    for (const res of watching) post(res, text);
  };

  const door = code && code.length >= 16 ? createHash('sha256').update(code).digest() : null;
  const open = (): boolean => door !== null && !life.moved;
  let wrong = 0;
  let wrongFrom = 0;

  const json = (res: ServerResponse, status: number, body: string): void => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(body); };
  const say = (res: ServerResponse, status: number, message: string): void => json(res, status, JSON.stringify({ message }));

  const moveIn = (req: IncomingMessage, res: ServerResponse): void => {
    if (!open()) return say(res, 404, 'There is nothing here.');
    if (Date.now() - wrongFrom > 3600_000) { wrong = 0; wrongFrom = Date.now(); }
    if (wrong >= 10) return say(res, 429, 'Too many wrong codes. Try again in an hour.');
    const given = createHash('sha256').update((req.headers.authorization ?? '').replace(/^Bearer /, '')).digest();
    if (!timingSafeEqual(given, door!)) { wrong++; return say(res, 403, 'That code isn’t right.'); }
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => { size += c.length; if (size <= MOST_BYTES) chunks.push(c); });
    req.on('end', () => {
      if (size > MOST_BYTES) return say(res, 413, 'That is too big to be Biscuit.');
      if (!open()) return say(res, 404, 'There is nothing here.');
      if (life.busy) return say(res, 503, 'He is in the middle of catching up. Try again in a moment.');
      let kept: ReturnType<typeof unpack> = null;
      try { kept = unpack(JSON.parse(Buffer.concat(chunks).toString('utf8')), Date.now()); } catch { /* not a life */ }
      if (!kept) return say(res, 422, 'That doesn’t look like a saved Biscuit. Nothing was changed.');
      life.move(kept);
      console.log(`moved in on day ${Math.floor(kept.state.hours / 24) + 1}`);
      say(res, 200, 'He has moved in.');
    });
  };

  const server = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0]!;
    for (const [k, v] of Object.entries(SAFE)) res.setHeader(k, v);
    if (path === '/api/move') {
      if (from && req.headers.origin === from) {
        res.setHeader('Access-Control-Allow-Origin', from);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
      }
      if (req.method === 'POST') return moveIn(req, res);
      if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); return say(res, 405, 'You can only watch.'); }
    if (path.startsWith('/api/')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      if (path === '/api/health') return json(res, 200, JSON.stringify({ ok: true, day: Math.floor(life.sim.state.hours / 24) + 1, catchingUp: life.busy, awaiting: open() }));
      if (path === '/api/diary') return json(res, 200, life.story);
      if (path !== '/api/life') return say(res, 404, 'There is nothing here.');
      if (watching.size >= MOST_WATCHERS) return say(res, 503, 'The town is full. Try again soon.');
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
      if (req.method === 'HEAD') { res.end(); return; }
      res.write(`retry: 2500\n\ndata: ${JSON.stringify(life.note(true))}\n\n`);
      watching.add(res);
      res.on('close', () => watching.delete(res));
      return;
    }
    const f = files.get(path);
    if (!f) return say(res, 404, 'There is nothing here.');
    const zip = f.zip && /\bgzip\b/.test(String(req.headers['accept-encoding']));
    res.writeHead(200, { 'Content-Type': f.type, 'Cache-Control': f.forever ? 'public, max-age=31536000, immutable' : 'no-cache', ...(f.zip ? { Vary: 'Accept-Encoding' } : {}), ...(zip ? { 'Content-Encoding': 'gzip' } : {}) });
    res.end(req.method === 'HEAD' ? undefined : zip ? f.zip : f.body);
  });
  server.requestTimeout = 30_000;
  return server;
}
