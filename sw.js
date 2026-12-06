// Small offline service worker. Versioned cache, never touches /api/*.
const VERSION = 'ultimatum-v3';
// Legal pages are fetched network-first and kept in their own cache.
const PAGES = 'ultimatum-pages-v2';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== PAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isStatic = (p) => p.startsWith('/assets/') || p.startsWith('/fonts/') || p.startsWith('/icon') || p === '/manifest.webmanifest';

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (url.pathname === '/privacy.html' || url.pathname === '/support.html') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(url.pathname, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.open(PAGES).then((c) => c.match(url.pathname)).then((r) => r || Response.error()))
    );
    return;
  }

  if (req.mode === 'navigate') {
    // Only the app shell (/) is cached as the shell; other pages just go to the network.
    const isShell = url.pathname === '/app.html';
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && isShell) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put('/app.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/app.html').then((r) => r || caches.match('/offline.html') || Response.error()))
    );
    return;
  }

  if (isStatic(url.pathname)) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
      )
    );
  }
});
