/* Keeps the whole app on the device. FILES and VERSION are filled in by vite.config.ts at build time. */
const CACHE = 'mossbell-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mossbell-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // Where he is now must never come out of a cupboard.
  if (new URL(request.url).pathname.endsWith('/life.json')) return;
  // The page itself: newest when online, saved copy when not. Everything else is named by its contents.
  if (request.mode === 'navigate') e.respondWith(fetch(request).catch(() => caches.match(new URL(request.url).pathname.endsWith('/wild.html') ? './wild.html' : './', { cacheName: CACHE })));
  else e.respondWith(caches.match(request).then((hit) => hit ?? fetch(request)));
});
