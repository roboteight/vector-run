/* Vector Run service worker: makes the game installable and playable offline.
   Pages: network first, so every deploy shows up straight away; the saved copy is only used offline.
   Fonts: our own files, saved with the game.
   The enemy viewer's still pictures (they keep their names when redrawn): served from the cache and refreshed in
   the background. Everything else: cache first. */
/* the build stamps a fresh id here (scripts/stamp-sw.mjs), so every deploy is a new service worker: the game
   notices it and offers a reload */
const CACHE = 'vector-run-__BUILD__';
/* the game lives at /play; the front page is the landing page */
const CORE = ['/play', '/', '/bestiary', '/instructions', '/site.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png',
  '/fonts/fonts.css', '/fonts/chakra-petch-400.woff2', '/fonts/chakra-petch-500.woff2', '/fonts/chakra-petch-700.woff2', '/fonts/share-tech-mono-400.woff2'];
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/* a redirected response can't be handed back for a navigation, so store a clean copy */
const clean = (r) => (r.redirected ? new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers }) : r);
const put = (req, res) => caches.open(CACHE).then((c) => c.put(req, res));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          const res = clean(r);
          if (res.ok) put(req, res.clone());
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('/play')),
        ),
    );
    return;
  }
  /* the soundtrack and the front page's videos stream in pieces (range requests, which can't be cached whole here): left to the browser */
  if (url.origin === self.location.origin && /^\/music\/|^\/clips\/.*\.mp4$/.test(url.pathname)) return;
  if (url.origin === self.location.origin && url.pathname.startsWith('/enemies/')) {
    e.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req)
          .then((r) => {
            if (r.ok) put(req, r.clone());
            return r;
          })
          .catch(() => hit);
        return hit || net;
      }),
    );
    return;
  }
  if (url.origin === self.location.origin)
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((r) => {
            if (r.ok) put(req, r.clone());
            return r;
          }),
      ),
    );
});
