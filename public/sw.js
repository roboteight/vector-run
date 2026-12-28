/* Vector Run service worker: makes the game installable and playable offline.
   Pages: network first, so every deploy shows up straight away; the saved copy is only used offline.
   Fonts: fetched from Google once, while this worker installs on the first visit, and kept in a cache of their
   own that outlives deploys, so Google is only asked again after the browser's data is wiped.
   The enemy viewer's still pictures (they keep their names when redrawn): served from the cache and refreshed in
   the background. Everything else: cache first. */
/* the build stamps a fresh id here (scripts/stamp-sw.mjs), so every deploy is a new service worker: the game
   notices it and offers a reload */
const CACHE = 'vector-run-__BUILD__';
/* the game lives at /play; the front page is the landing page */
const CORE = ['/play', '/', '/bestiary', '/instructions', '/site.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png'];
/* the fonts' own cache (kept across deploys), and the Google Fonts stylesheets the pages use */
const FONTS = 'vector-run-fonts';
const FONT_CSS = [
  'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;700&display=swap',
  'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@400;500;700&family=Share+Tech+Mono&display=swap',
];
const isFont = (url) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

/** save each stylesheet and the font files it points to, unless they're saved already (offline, or Google
    unreachable: never mind, the page falls back to system fonts and they're saved the next time they load) */
async function saveFonts() {
  const c = await caches.open(FONTS);
  for (const css of FONT_CSS) {
    try {
      if (await c.match(css)) continue;
      const r = await fetch(css);
      if (!r.ok) continue;
      const text = await r.clone().text();
      await c.put(css, r);
      const files = [...text.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map((m) => m[1]);
      await Promise.all(
        files.map(async (f) => {
          if (await c.match(f)) return;
          const fr = await fetch(f, { mode: 'cors' });
          if (fr.ok) await c.put(f, fr);
        }),
      );
    } catch {
      /* (try again on a later install, or as the page loads them) */
    }
  }
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    Promise.all([caches.open(CACHE).then((c) => c.addAll(CORE)), saveFonts()]).then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== FONTS).map((k) => caches.delete(k))))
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
  if (isFont(url)) {
    /* fonts: from their own cache; only fetched (and saved) if they aren't there */
    e.respondWith(
      caches.open(FONTS).then((c) =>
        c.match(req, { ignoreVary: true }).then(
          (hit) =>
            hit ||
            fetch(req).then((r) => {
              /* (a font fetched without CORS arrives opaque: ok is false, but it's still the font) */
              if (r.ok || r.type === 'opaque') c.put(req, r.clone());
              return r;
            }),
        ),
      ),
    );
    return;
  }
  if (url.origin === self.location.origin && url.pathname.startsWith('/enemies/')) {
    e.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req)
          .then((r) => {
            /* fonts arrive opaque (ok is false), so only skip real errors */
            if (r.ok || r.type === 'opaque') put(req, r.clone());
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
