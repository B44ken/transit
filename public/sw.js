// Service worker: makes a repeat visit start without waiting on the network.
//
// • The page and network.json are served from the device, then refreshed
//   together in the background, so the next visit has the new version. They
//   are swapped as a pair because a new page may expect a new data format.
// • Next's /_next/static files are content-hashed, so a cached copy is final.
// • Live data (/api/…) and other sites (map tiles, search) go to the network;
//   the browser's HTTP cache already keeps tiles.
//
// ponytail: old /_next/static files are never pruned, so the cache grows by the
// app's JS (~0.5 MB) per deploy that a device sees; prune by build if it matters.

const CACHE = 'transit';
const PAGE = '/';
const DATA = '/data/network.json';

// The visit that installs this isn't served by it, so cache the pair up front.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(refresh));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;

  if (request.mode === 'navigate' && url.pathname === PAGE) {
    event.respondWith(fromDevice(PAGE, event));
  } else if (url.pathname === DATA) {
    event.respondWith(fromDevice(DATA, event));
  } else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(request));
  }
});

/** The cached copy if there is one (refreshing page + data afterwards), else the network. */
async function fromDevice(path, event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(path);
  if (cached) {
    if (path === PAGE) event.waitUntil(refresh(cache));
    return cached;
  }
  const response = await fetch(path);
  if (response.ok) await cache.put(path, response.clone());
  return response;
}

/** Fetch the page and its data, and replace the cached pair only if both arrived. */
async function refresh(cache) {
  const [page, data] = await Promise.all([PAGE, DATA].map((path) => fetch(path, { cache: 'no-cache' })));
  if (!page.ok || !data.ok) return;
  await Promise.all([cache.put(PAGE, page), cache.put(DATA, data)]);
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}
