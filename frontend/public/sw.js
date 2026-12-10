/* Shared Service Worker for Lasdo Family Futsal (Customer + Admin).
 * Scope: /
 * Security rules:
 * - Never cache /api/* or cross-origin API calls.
 * - Never cache requests carrying Authorization headers.
 * - Only cache safe public static assets (/assets/*, /icons/*, /images/*, manifest, offline fallback).
 * - Navigation uses network-first with /offline.html fallback so private pages are never served stale.
 */
const STATIC_CACHE = 'lasdo-static-v1';
const STATIC_PRECACHE = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(STATIC_PRECACHE))
      .catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'CLEAR_PRIVATE_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
    );
  }
});

function isPublicStaticAsset(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/icons/') ||
    pathname.startsWith('/images/') ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/offline.html'
  );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // Never intercept requests carrying auth credentials.
  if (req.headers && req.headers.has('Authorization')) return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache backend API routes.
  if (url.pathname.startsWith('/api/') || url.pathname === '/health') return;

  // Network-first for HTML navigation, falling back to /offline.html when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(async () => {
        const fallback = await caches.match('/offline.html');
        return (
          fallback ||
          new Response('Offline — Tidak ada koneksi internet.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
      })
    );
    return;
  }

  // Stale-while-revalidate for safe public static assets.
  if (isPublicStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && res.ok && res.type === 'basic') {
              cache.put(req, res.clone());
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});
