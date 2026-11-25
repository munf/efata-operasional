/* Service worker: menyimpan tampilan aplikasi di HP supaya tetap bisa dibuka tanpa sinyal.
   Naikkan VERSION setiap kali file aplikasi diubah. */
const VERSION = 'efata-ops-v13';
const SHELL = [
  './', 'index.html', 'css/style.css', 'js/config.js', 'js/store.js', 'js/app.js',
  'manifest.webmanifest', 'assets/logo-efata.png', 'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png',
];
const CDN = [
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(SHELL);
    await Promise.all(CDN.map(u => c.add(new Request(u, { mode: 'cors' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // File aplikasi sendiri: ambil versi terbaru, kalau offline pakai simpanan
  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      try {
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      } catch (err) {
        return (await c.match(req, { ignoreSearch: true })) ||
          (req.mode === 'navigate' ? await c.match('index.html') : Response.error());
      }
    })());
    return;
  }

  // Pustaka CDN & font: pakai simpanan dulu
  if (/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(url.host)) {
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    })());
  }
  // Data Supabase & ubin peta tidak disimpan di sini (data dikelola oleh aplikasi)
});
