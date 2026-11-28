// Service worker. BUILD and ASSETS are prepended by scripts/build.mjs.
// Strategy: precache the whole build under a cache named by BUILD, serve
// everything cache-first. A new build means new sw.js bytes, so the browser
// installs it in the background; it waits until the user taps
// "Update available" (message 'skipWaiting'), then old caches are dropped.
/* global BUILD, ASSETS */
const CACHE = 'car-log-' + BUILD;

self.addEventListener('install', (event) => {
  // cache: 'reload' bypasses the HTTP cache, so a stale index.html held by
  // GitHub Pages' max-age never ends up in a new build's cache.
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('car-log-') && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(
      caches
        .open(CACHE)
        .then((c) => c.match('index.html'))
        .then((r) => r || fetch(req)),
    );
    return;
  }
  event.respondWith(
    caches
      .open(CACHE)
      .then((c) => c.match(req, { ignoreSearch: true }))
      .then((r) => r || fetch(req)),
  );
});
