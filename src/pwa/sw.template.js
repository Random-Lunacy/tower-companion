/*
 * Tower Companion service worker. The build (vite.config.ts) fills in the version and the precache list below.
 *
 * It caches the app itself (HTML, scripts, styles, icons) so the app loads offline. The ROM, drum
 * artwork and saved games live in IndexedDB and are never fetched, so nothing from the game is
 * cached here. A new version waits until the page asks to activate it, so an update never swaps
 * files out from under a game in progress.
 */
const VERSION = '__VERSION__';
const CACHE_PREFIX = 'tower-companion-';
const CACHE = CACHE_PREFIX + VERSION;
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('message', (event) => {
  // only our own pages may activate a waiting version
  if (event.origin !== self.location.origin) return;
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(respond(request));
});

// Everything cached here is a static, content-hashed file, so its Vary header is irrelevant. Honouring
// it breaks offline use: servers often send "Vary: Origin" and the browser adds an Origin header to
// some same-origin requests (such as a crossorigin stylesheet) that our precache requests lacked.
const MATCH = { ignoreVary: true };

async function respond(request) {
  const cache = await caches.open(CACHE);
  if (request.mode === 'navigate') {
    // the app is a single page: any navigation gets the cached shell, and falls back to the network
    const shell = await cache.match(new URL('./index.html', self.registration.scope).href, MATCH);
    if (shell) return shell;
    return fetch(request);
  }
  const hit = await cache.match(request, MATCH);
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
    return response;
  } catch {
    return Response.error();
  }
}
