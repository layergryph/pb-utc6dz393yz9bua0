// Offline support. Online: ask the server for the newest copy every time (cache: 'no-cache' revalidates, so a
// stale browser-cached index.html can't pair with a newer app.js). Offline: serve the saved copy.
const CACHE = 'pocket-budget-v12';
const FILES = ['./', 'index.html', 'engine.js', 'goals.js', 'store.js', 'demo-data.js', 'app.js', 'manifest.webmanifest', 'logo-160.png', 'logo-400.png', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || caches.match('index.html'))));
});
