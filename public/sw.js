/* Vector Run service worker: makes the game installable and playable offline.
   Pages: network first, so every deploy shows up straight away; the saved copy is only used offline.
   Fonts: our own files, saved with the game.
   The enemy viewer's still pictures (they keep their names when redrawn): served from the cache and refreshed in
   the background. Everything else: cache first.
   Voices: kept in a cache of their own that lasts from one version to the next, each under its name and a mark of what's
   in it, so an update only fetches the lines that changed. Once the game is installed, it asks for them all to be saved.
   Music: only saved if you ask for it in Options. Kept the same way. */
/* the build stamps a fresh id here (scripts/stamp-sw.mjs), so every deploy is a new service worker: the game
   notices it and offers a reload */
const CACHE = 'vector-run-__BUILD__';
/* the voice clips and songs, each with its mark: filled in by the build (scripts/stamp-sw.mjs) */
const VOICES = 'vector-run-voices',
  VOICE = {/*VOICE*/},
  MUSIC = 'vector-run-music',
  SONG = {/*SONG*/},
  key = (list, path) => (list[path] ? `${path}?h=${list[path]}` : null);
/* the game lives at /play; the front page is the landing page */
const CORE = ['/play', '/', '/bestiary', '/instructions', '/site.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png',
  '/guns3d.js', '/guns/mk1.webp', '/guns/mk2.webp', '/guns/mk3.webp', '/guns/mk4.webp',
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
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== VOICES && k !== MUSIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/* a redirected response can't be handed back for a navigation, so store a clean copy */
const clean = (r) => (r.redirected ? new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers }) : r);
const put = (req, res) => caches.open(CACHE).then((c) => c.put(req, res));

/** save every file in a list that isn't yet, a few at a time, and drop the ones that have changed or gone. told: how many are done, as it goes */
async function saveAll(name, list, told = () => {}) {
  const c = await caches.open(name),
    want = new Set(Object.keys(list).map((p) => key(list, p))),
    have = new Set();
  for (const r of await c.keys()) {
    const u = new URL(r.url),
      k = u.pathname + u.search;
    if (want.has(k)) have.add(k);
    else await c.delete(r);
  }
  const todo = Object.keys(list).filter((p) => !have.has(key(list, p)));
  let ok = true;
  told(have.size, want.size);
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let p; ok && (p = todo.shift()); ) {
        try {
          const r = await fetch(p, { cache: 'no-cache' });
          if (r.status !== 200) throw new Error(`${r.status}`);
          await c.put(key(list, p), r);
          have.add(p);
          told(have.size, want.size);
        } catch {
          /* (offline, or no room: the next visit carries on from here) */
          ok = false;
        }
      }
    }),
  );
  return ok;
}
/** whether the music has been downloaded: null until we've looked */
let music = null;
caches.has(MUSIC).then((h) => (music ??= h));
self.addEventListener('message', (e) => {
  const say = (o) => e.source?.postMessage({ music: o });
  if (e.data === 'save-voices') e.waitUntil(saveAll(VOICES, VOICE));
  if (e.data === 'save-music') {
    music = true;
    e.waitUntil(saveAll(MUSIC, SONG, (n, of) => say({ n, of })).then((ok) => ok || say({ failed: true })));
  }
  if (e.data === 'drop-music') {
    music = false;
    e.waitUntil(caches.delete(MUSIC).then(() => say({ gone: true })));
  }
});
/** a saved song, or just the piece of it asked for (players ask for songs in pieces) */
async function song(req, k) {
  const hit = await caches.open(MUSIC).then((c) => c.match(k)),
    m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') ?? '');
  if (!hit) return fetch(req);
  if (!m) return hit;
  const all = await hit.blob(),
    a = +m[1],
    b = m[2] ? Math.min(+m[2], all.size - 1) : all.size - 1;
  if (a > b) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${all.size}` } });
  return new Response(all.slice(a, b + 1), {
    status: 206,
    headers: { 'content-type': 'audio/mpeg', 'accept-ranges': 'bytes', 'content-length': `${b - a + 1}`, 'content-range': `bytes ${a}-${b}/${all.size}` },
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          const res = clean(r);
          /* (without anything after the ?: coming back from Discord, that's a one-time code) */
          if (res.ok) put(url.pathname, res.clone());
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('/play')),
        ),
    );
    return;
  }
  const sk = url.origin === self.location.origin && music !== false && key(SONG, url.pathname);
  if (sk) {
    e.respondWith(song(req, sk));
    return;
  }
  /* the soundtrack (unless it's been downloaded) and the front page's videos stream in pieces (range requests, which can't be cached whole here): left to the browser */
  if (url.origin === self.location.origin && /^\/music\/|^\/clips\/.*\.mp4$/.test(url.pathname)) return;
  const vk = url.origin === self.location.origin && key(VOICE, url.pathname);
  if (vk) {
    e.respondWith(
      caches.open(VOICES).then((c) =>
        c.match(vk).then(
          (hit) =>
            hit ||
            fetch(req, { cache: 'no-cache' }).then((r) => {
              if (r.ok) c.put(vk, r.clone());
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
