// 항상 최신 파일을 먼저 받고, 인터넷이 없을 때만 저장해 둔 화면을 엽니다.
const CACHE = 'lab-booking-1';
const FILES = ['./', 'config.js', 'store.js', 'app.js', 'firebase-store.js', 'manifest.webmanifest', 'icon-192.png'];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('lab-booking-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
    return res;
  }).catch(async () => (await caches.match(r)) || (r.mode === 'navigate' ? await caches.match('./') : null) || Response.error()));
});
