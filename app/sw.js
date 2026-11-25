/* Service worker: menyimpan tampilan aplikasi di HP supaya tetap bisa dibuka tanpa sinyal.
   Naikkan VERSION setiap kali file aplikasi diubah. */
const VERSION = 'efata-ops-v15';
// Foto proyek disimpan terpisah dan TIDAK dihapus saat VERSION naik.
// File foto tidak pernah berubah, jadi kuncinya alamat file tanpa token (?token=…).
const PHOTOS = 'efata-photos';
const PHOTO_MAX = 800;   // jumlah file foto maksimal yang disimpan di HP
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
    for (const k of await caches.keys()) if (k !== VERSION && k !== PHOTOS) await caches.delete(k);
    await self.clients.claim();
  })());
});

let trimming = null;
function trimPhotos() {
  if (trimming) return trimming;
  trimming = (async () => {
    const c = await caches.open(PHOTOS);
    const keys = await c.keys();
    // Yang paling lama disimpan dibuang lebih dulu
    for (let i = 0; i < keys.length - PHOTO_MAX; i++) await c.delete(keys[i]);
  })().catch(() => {}).finally(() => { trimming = null; });
  return trimming;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Foto proyek dari Supabase Storage: pakai simpanan di HP dulu
  if (/\/storage\/v1\/object\/sign\/project-photos\//.test(url.pathname)) {
    const key = url.origin + url.pathname.replace('/object/sign/', '/object/');
    e.respondWith((async () => {
      const c = await caches.open(PHOTOS);
      const hit = await c.match(key);
      if (hit) return hit;
      let res;
      try { res = await fetch(req.url, { mode: 'cors', credentials: 'omit' }); }
      catch (err) { return fetch(req); }
      if (res.ok) e.waitUntil(c.put(key, res.clone()).then(trimPhotos).catch(() => {}));
      return res;
    })());
    return;
  }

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
  // Data Supabase lain & ubin peta tidak disimpan di sini (data dikelola oleh aplikasi)
});
