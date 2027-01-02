/**
 * Service Worker PWA - Apotek ONS Farma Enterprise v18.201.0
 * Aturan Emas /gas-pwa-github:
 * - Path aset selalu relatif (./)
 * - Jangan pernah cache endpoint Google Apps Script (script.google.com / script.googleusercontent.com)
 * - Selalu sajikan UI instan dari cache untuk pengalaman bebas lag (<50ms)
 */

const CACHE_VER = '18.201.0';
// SW refresh stamp: ensure updated CSS bundle is refetched cleanly on active clients
const CACHE_NAME = 'ons-farma-pwa-v' + CACHE_VER;
// Precache tepat sesuai URL ber-versi (?v=...) yang dimuat index.html (menghilangkan double-download 100%)
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json?v=' + CACHE_VER,
  './css/tailwind.min.css?v=' + CACHE_VER,
  './css/style.css?v=' + CACHE_VER,
  './vendor/ons-code128.js?v=' + CACHE_VER,
  './js/config.js?v=' + CACHE_VER,
  './js/struk-engine.js?v=' + CACHE_VER,
  './js/api-turbo.js?v=' + CACHE_VER,
  './js/store.js?v=' + CACHE_VER,
  './js/views-auth-dash-pos.js?v=' + CACHE_VER
];
// Ikon bersifat opsional: kegagalan unduh ikon tidak boleh membatalkan instalasi SW.
const OPTIONAL_ASSETS = [
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/ons-farma-app-icon.png',
  './icons/apotek-ons-logo.png'
];
// Modul ERP sekunder (& demo-engine opsional hanya bila mode demo diaktifkan) di-precache non-blocking saat aktivasi
const LAZY_ASSETS = [
  './vendor/ons-xlsx-export.js?v=' + CACHE_VER,
  './vendor/ons-xlsx-lite.js?v=' + CACHE_VER,
  './js/invoice-scanner.js?v=' + CACHE_VER,
  './js/barcode-scanner.js?v=' + CACHE_VER,
  './js/views-procurement-pro.js?v=' + CACHE_VER,
  './js/views-inventory-procurement.js?v=' + CACHE_VER,
  './js/views-clinical-finance-admin.js?v=' + CACHE_VER,
  './js/views-pemeriksaan.js?v=' + CACHE_VER,
  './js/views-omnichannel-crm.js?v=' + CACHE_VER
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // v18.139: aset INTI wajib lengkap. Bila satu saja gagal, instalasi DITOLAK sehingga SW lama (versi
      // sebelumnya yang masih utuh) tetap aktif — mencegah aplikasi offline setengah-terpasang.
      Promise.all(CORE_ASSETS.map((asset) => cache.add(asset))).then(() =>
        Promise.allSettled(
          OPTIONAL_ASSETS.map((asset) =>
            cache.add(asset).catch((err) => {
              console.warn('[SW] Aset opsional dilewati:', asset, err && err.message);
            })
          )
        )
      )
    ).then(() => {})
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
    )).then(() => self.clients.claim()).then(() =>
      caches.open(CACHE_NAME).then((cache) => Promise.allSettled(
        LAZY_ASSETS.map((asset) => cache.match(asset).then((hit) => hit || cache.add(asset).catch(() => null)))
      ))
    )
  );
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  // Bypass mutlak untuk non-GET dan seluruh request lintas-origin (Google Fonts, Drive/lh3, GAS, Fonnte, SatuSehat)
  // agar tidak memicu pelanggaran CSP connect-src di dalam Service Worker.
  let isSameOrigin = false;
  try {
    isSameOrigin = new URL(url).origin === self.location.origin;
  } catch (_) {
    isSameOrigin = url.startsWith(self.location.origin + '/') || url === self.location.origin;
  }
  if (
    event.request.method !== 'GET' ||
    !url.startsWith(self.location.origin) ||
    !isSameOrigin ||
    url.includes('script.google.com') ||
    url.includes('script.googleusercontent.com') ||
    url.includes('api.fonnte.com') ||
    url.includes('satusehat')
  ) {
    return;
  }

  // HTML Navigasi: Network-First ber-batas waktu (1800ms) agar update langsung aktif namun bebas macet di sinyal lambat
  if (url.startsWith(self.location.origin) && event.request.mode === 'navigate') {
    // v18.139: respons navigasi HANYA disimpan dengan kunci './index.html' — URL lengkap yang memuat token
    // (?nota=&sig=, ?erx=, ?doc=, dst.) tidak pernah dijadikan kunci cache.
    const navPath = url.split('#')[0].split('?')[0];
    const scopeBase = (self.registration && self.registration.scope) ? self.registration.scope.split('?')[0] : (self.location.origin + '/');
    const isAppShellNav = navPath === scopeBase || navPath === scopeBase.replace(/\/$/, '') || /\/index\.html$/i.test(navPath);
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        const netPromise = fetch(event.request).then((resp) => {
          if (resp && resp.status === 200 && isAppShellNav && !resp.redirected) {
            cache.put('./index.html', resp.clone());
          }
          return resp;
        });
        netPromise.catch(() => {});
        const timeoutFallback = new Promise((resolve, reject) => {
          setTimeout(() => reject(new Error('sw-nav-timeout')), 1800);
        });
        return Promise.race([netPromise, timeoutFallback]).catch(() =>
          cache.match('./index.html')
            .then((m) => m || cache.match('./'))
            .then((m) => m || netPromise.catch(() => new Response('Offline', { status: 503, statusText: 'Offline', headers: { 'Content-Type': 'text/plain' } })))
        );
      })
    );
    return;
  }

  // Aset Statis (.js, .css, ikon, manifest): Stale-While-Revalidate instan (<5ms) + refresh diam-diam di latar belakang
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(event.request).then((cached) => {
        const cleanUrl = url.split('?')[0];
        const matchPromise = (cached || url.includes('?v=')) ? Promise.resolve(cached) : cache.match(cleanUrl);
        return matchPromise.then((matched) => {
          const networkFetch = fetch(event.request).then((resp) => {
            if (resp && resp.status === 200 && !resp.redirected && url.startsWith(self.location.origin)) {
              cache.put(event.request, resp.clone()).catch(() => {});
            }
            return resp;
          }).catch(() => matched || new Response('', { status: 503, statusText: 'Offline' }));
          if (matched && typeof event.waitUntil === 'function') {
            event.waitUntil(networkFetch.catch(() => {}));
          }
          return matched || networkFetch;
        });
      })
    )
  );
});
