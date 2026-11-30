// FitPulse PWA Offline Cache Service Worker (v2 - Auth & Network-First Safe)
const CACHE_NAME = 'fitpulse-v2.2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never intercept cross-origin requests (Firebase Auth, Firestore, Google APIs, Fonts, CDN)
  if (url.origin !== self.location.origin) return;

  // Never intercept Firebase Hosting Auth handler or Vite dev modules
  if (url.pathname.startsWith('/__/') || url.pathname.startsWith('/@') || url.pathname.startsWith('/node_modules/')) {
    return;
  }

  // Network-first strategy with valid Response offline fallback (never resolves undefined)
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && event.request.mode === 'navigate') {
          const cloned = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, cloned)).catch(() => {});
        }
        return networkResponse;
      })
      .catch(async () => {
        if (event.request.mode === 'navigate') {
          const cachedShell = (await caches.match('./index.html')) || (await caches.match('./'));
          return cachedShell || new Response(
            '<!doctype html><meta charset="utf-8"><title>Offline</title><body style="font-family:system-ui;background:#09090b;color:#f4f4f5;padding:32px;text-align:center"><h2>You are offline</h2><p>Reconnect to the internet and reload FitPulse.</p></body>',
            { status: 503, statusText: 'Service Unavailable', headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        }
        const cached = await caches.match(event.request);
        return cached || Response.error();
      })
  );
});
