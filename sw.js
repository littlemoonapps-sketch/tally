// Ține aplicația disponibilă fără internet. Nu atinge datele: acestea sunt în IndexedDB, separat.
// La fiecare actualizare a fișierelor se schimbă doar VERSION.
const VERSION = '1.2.0';
const PREFIX = 'incasari-medic-';
const CACHE = PREFIX + VERSION;
const FILES = ['./', 'index.html', 'theme.js', 'style.css', 'app.js', 'calc.js', 'store.js', 'vault.js', 'faceid.js', 'files.js', 'font.woff2', 'pdf-regular.ttf', 'pdf-bold.ttf', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

async function fill(onlyMissing) {
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map(async (f) => {
    if (onlyMissing && await cache.match(f)) return;
    const r = await fetch(`${f}?v=${VERSION}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${f}: ${r.status}`);
    await cache.put(f, r);
  }));
}

self.addEventListener('install', (e) => e.waitUntil(fill(false)));

// Șterge doar versiunile vechi ale acestei aplicații, nu și cache-ul altor aplicații de pe același domeniu
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', (e) => {
  if (e.data === 'update') self.skipWaiting();
  if (e.data === 'check') e.waitUntil(fill(true).catch(() => {}));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL('./', location).pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  })());
});
