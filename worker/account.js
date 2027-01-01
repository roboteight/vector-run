/* Optional accounts: "Sign in with Google" or "Sign in with Discord", so that progress can follow a player from one device to another.
   Kept: Google's or Discord's ID number for the player, their progress, and a fingerprint of each sign-in's cookie. Google's reply also has a name, an
   email address and a picture in it, and Discord's a name: none of those is read, kept or logged. Where Discord keeps the picture is passed on to the player's own browser.
   Every request is a POST, so the game's offline worker (public/sw.js), which only looks after GETs, never stores one. */
import { discord } from './discord.js';
import { verify } from './google.js';

const DAY = 864e5,
  STAY = 180 * DAY,
  COOKIE = '__Host-vr',
  /** the largest save taken (a full one is about 3 KB) */
  MOST = 32768;
const say = (status, body, cookie) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...(cookie ? { 'set-cookie': cookie } : {}) },
  });
const bake = (v, secs) => `${COOKIE}=${v}; Path=/; Max-Age=${secs}; HttpOnly; Secure; SameSite=Strict`;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const print = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** the body, if it's JSON and not too big */
async function read(req) {
  if (Number(req.headers.get('content-length') ?? 0) > MOST) return null;
  const t = await req.text();
  if (t.length > MOST) return null;
  try {
    const v = JSON.parse(t || '{}');
    return plain(v) ? v : null;
  } catch {
    return null;
  }
}
/** whose cookie this is */
async function who(req, db) {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(req.headers.get('cookie') ?? '');
  if (!m) return null;
  const hash = await print(m[1]),
    row = await db.prepare('SELECT player FROM sessions WHERE hash = ? AND expires > ?').bind(hash, Date.now()).first();
  return row ? { hash, id: row.player } : null;
}
const saveOf = async (db, id) => {
  const r = await db.prepare('SELECT data, rev FROM players WHERE id = ?').bind(id).first();
  return r ? { tag: id, rev: r.rev, data: JSON.parse(r.data) } : null;
};

export async function account(req, env) {
  const url = new URL(req.url),
    db = env.DB;
  if (!db || !(env.GOOGLE_ID || env.DISCORD_ID)) return say(503, { error: 'off' });
  if (req.method !== 'POST') return say(405, { error: 'method' });
  /* only the game's own pages may ask (a form on another site can't send JSON, and the cookie doesn't travel with it either) */
  if (req.headers.get('origin') !== url.origin || !/^application\/json\b/.test(req.headers.get('content-type') ?? '')) return say(403, { error: 'origin' });
  try {
    return await answer(url.pathname, req, env, db);
  } catch (e) {
    console.error('account', url.pathname, e?.message);
    return say(500, { error: 'server' });
  }
}

async function answer(path, req, env, db) {
  const body = await read(req);
  if (!body) return say(400, { error: 'body' });

  if (path === '/api/signin') {
    const { sub, face } = (body.code ? await discord(body, env) : { sub: env.GOOGLE_ID && (await verify(body.credential, env)) }) ?? {};
    if (!sub) return say(401, { error: 'refused' });
    const now = Date.now();
    /* (both at once, or on two devices at once: still one player) */
    await db.prepare("INSERT INTO players (id, sub, data, rev, seen) VALUES (?, ?, '{}', 0, ?) ON CONFLICT (sub) DO UPDATE SET seen = excluded.seen").bind(crypto.randomUUID(), sub, now).run();
    const { id } = await db.prepare('SELECT id FROM players WHERE sub = ?').bind(sub).first(),
      key = hex(crypto.getRandomValues(new Uint8Array(32)));
    await db.batch([
      db.prepare('DELETE FROM sessions WHERE expires <= ?').bind(now),
      db.prepare('INSERT INTO sessions (hash, player, expires) VALUES (?, ?, ?)').bind(await print(key), id, now + STAY),
    ]);
    return say(200, { ...(await saveOf(db, id)), face }, bake(key, STAY / 1000));
  }

  const me = await who(req, db);
  if (path === '/api/signout') {
    if (me) await db.prepare('DELETE FROM sessions WHERE hash = ?').bind(me.hash).run();
    return say(200, {}, bake('', 0));
  }
  if (!me) return say(401, { error: 'signin' });

  if (path === '/api/load') return say(200, await saveOf(db, me.id));
  if (path === '/api/save') {
    if (!plain(body.data) || !Number.isInteger(body.rev)) return say(400, { error: 'body' });
    /* only on top of the save it was made from: if another device has saved since, that one comes back, to be joined with this */
    const r = await db.prepare('UPDATE players SET data = ?, rev = rev + 1, seen = ? WHERE id = ? AND rev = ?').bind(JSON.stringify(body.data), Date.now(), me.id, body.rev).run();
    return r.meta.changes ? say(200, { rev: body.rev + 1 }) : say(409, await saveOf(db, me.id));
  }
  if (path === '/api/delete') {
    await db.batch([db.prepare('DELETE FROM sessions WHERE player = ?').bind(me.id), db.prepare('DELETE FROM players WHERE id = ?').bind(me.id)]);
    return say(200, {}, bake('', 0));
  }
  return say(404, { error: 'path' });
}
