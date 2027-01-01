// @vitest-environment node
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../../worker/main.js';
import { rangeOf } from '../../worker/music.js';

/* The accounts server, with a real (in-memory) database and its own stand-in for Google's signing keys */
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
const SITE = 'https://vector-run.test',
  ID = 'test-client';
let env: Record<string, unknown>, keys: CryptoKeyPair, jwk: JsonWebKey;

const b64 = (b: ArrayBuffer | Uint8Array | string) => Buffer.from(b as never).toString('base64url');
async function token(claims = {}, by = keys) {
  const now = Math.floor(Date.now() / 1000),
    body = `${b64(JSON.stringify({ alg: 'RS256', kid: 'k1' }))}.${b64(JSON.stringify({ iss: 'https://accounts.google.com', aud: ID, sub: 'ripley', exp: now + 600, email: 'ripley@example.test', ...claims }))}`;
  return `${body}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', by.privateKey, new TextEncoder().encode(body)))}`;
}
const pair = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']) as Promise<CryptoKeyPair>;

async function ask(path: string, body: unknown = {}, cookie = '', headers: Record<string, string> = {}) {
  const r = await worker.fetch(new Request(SITE + path, { method: 'POST', body: JSON.stringify(body), headers: { origin: SITE, 'content-type': 'application/json', cookie, ...headers } }), env);
  return { status: r.status, body: await r.json(), set: r.headers.get('set-cookie') ?? '' };
}
const signIn = async (claims = {}) => (await ask('/api/signin', { credential: await token(claims) })).set.split(';')[0];

beforeAll(async () => {
  keys = await pair();
  jwk = await crypto.subtle.exportKey('jwk', keys.publicKey);
});
beforeEach(() => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('worker/migrations/0001_accounts.sql', 'utf8'));
  const prepare = (sql: string) => {
    let args: never[] = [];
    const s = {
      bind: (...a: never[]) => ((args = a), s),
      first: async () => db.prepare(sql).get(...args) ?? null,
      run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
    };
    return s;
  };
  env = { GOOGLE_ID: ID, DISCORD_ID: 'test-discord', sqlite: db, DB: { prepare, batch: async (l: { run(): unknown }[]) => Promise.all(l.map((s) => s.run())) } };
  vi.stubGlobal('fetch', async () => Response.json({ keys: [{ ...jwk, kid: 'k1' }] }));
});

describe('signing in', () => {
  it('gives a cookie that scripts and other sites cannot use', async () => {
    const r = await ask('/api/signin', { credential: await token() });
    expect(r.status).toBe(200);
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', '__Host-vr=']) expect(r.set).toContain(flag);
  });
  it('is the same player next time', async () => {
    const a = await ask('/api/load', {}, await signIn()),
      b = await ask('/api/load', {}, await signIn());
    expect(a.body.tag).toBe(b.body.tag);
  });
  it('keeps neither the email address nor the cookie itself', async () => {
    const cookie = await signIn(),
      db = env.sqlite as InstanceType<typeof DatabaseSync>,
      all = JSON.stringify([db.prepare('SELECT * FROM players').all(), db.prepare('SELECT * FROM sessions').all()]);
    expect(all).not.toContain('example.test');
    expect(all).not.toContain(cookie.split('=')[1]);
  });
  it.each([
    ['for another site', { aud: 'someone-else' }],
    ['that has run out', { exp: 1000 }],
    ['not from Google', { iss: 'https://example.test' }],
    ['with no player in it', { sub: '' }],
  ])('refuses a sign-in %s', async (_, claims) => {
    expect((await ask('/api/signin', { credential: await token(claims) })).status).toBe(401);
  });
  it('refuses one signed by anyone else, or not signed', async () => {
    expect((await ask('/api/signin', { credential: await token({}, await pair()) })).status).toBe(401);
    expect((await ask('/api/signin', { credential: 'a.b.c' })).status).toBe(401);
    expect((await ask('/api/signin', {})).status).toBe(401);
  });
});

describe('signing in with Discord', () => {
  const CODE = { code: 'once', verifier: 'v'.repeat(43), back: `${SITE}/play` };
  let sent: URLSearchParams, player: Record<string, unknown>;
  beforeEach(() => {
    player = { id: '80351110224678912', username: 'iggy', email: 'iggy@example.test', avatar: 'a_1269' };
    vi.stubGlobal('fetch', async (url: string, o: RequestInit) => {
      if (url.endsWith('/oauth2/token')) {
        sent = new URLSearchParams(o.body as string);
        return sent.get('code') === 'once' ? Response.json({ access_token: 'discord-key' }) : Response.json({ error: 'invalid_grant' }, { status: 400 });
      }
      expect((o.headers as Record<string, string>).authorization).toBe('Bearer discord-key');
      return Response.json(player);
    });
  });
  it('swaps the code, with the number that goes with it and no secret', async () => {
    const r = await ask('/api/signin', CODE);
    expect(r.status).toBe(200);
    expect(Object.fromEntries(sent)).toEqual({ grant_type: 'authorization_code', client_id: 'test-discord', code: 'once', redirect_uri: CODE.back, code_verifier: CODE.verifier });
    expect(r.body.face).toBe('https://cdn.discordapp.com/avatars/80351110224678912/a_1269.png?size=128');
    expect((await ask('/api/load', {}, r.set.split(';')[0])).body.tag).toBe(r.body.tag);
  });
  it('is the same player next time, and never one from Google', async () => {
    const a = await ask('/api/signin', CODE),
      b = await ask('/api/signin', CODE);
    expect(a.body.tag).toBe(b.body.tag);
    vi.stubGlobal('fetch', async () => Response.json({ keys: [{ ...jwk, kid: 'k1' }] }));
    expect((await ask('/api/signin', { credential: await token({ sub: player.id }) })).body.tag).not.toBe(a.body.tag);
  });
  it("keeps no name, email address, picture or key of Discord's", async () => {
    await ask('/api/signin', CODE);
    const db = env.sqlite as InstanceType<typeof DatabaseSync>,
      all = JSON.stringify([db.prepare('SELECT * FROM players').all(), db.prepare('SELECT * FROM sessions').all()]);
    for (const no of ['iggy', 'a_1269', 'discord-key']) expect(all).not.toContain(no);
  });
  it.each([
    ['a used code', { code: 'twice' }],
    ['no number to go with it', { verifier: undefined }],
    ['a number too short to be safe', { verifier: 'short' }],
  ])('refuses %s', async (_, change) => expect((await ask('/api/signin', { ...CODE, ...change })).status).toBe(401));
  it('refuses a reply with no player in it', async () => {
    player = { id: '../x' };
    expect((await ask('/api/signin', CODE)).status).toBe(401);
  });
  it('is refused while the game has no ID with Discord', async () => {
    env.DISCORD_ID = '';
    expect((await ask('/api/signin', CODE)).status).toBe(401);
  });
});

describe('saving', () => {
  it('needs a sign-in', async () => {
    expect((await ask('/api/save', { rev: 0, data: {} })).status).toBe(401);
    expect((await ask('/api/load', {}, `__Host-vr=${'0'.repeat(64)}`)).status).toBe(401);
  });
  it('comes back on another device', async () => {
    const phone = await signIn(),
      mac = await signIn();
    expect((await ask('/api/save', { rev: 0, data: { best: 9 } }, phone)).body).toEqual({ rev: 1 });
    expect((await ask('/api/load', {}, mac)).body).toMatchObject({ rev: 1, data: { best: 9 } });
  });
  it('never writes over a newer save: it hands that one back', async () => {
    const c = await signIn();
    await ask('/api/save', { rev: 0, data: { best: 9 } }, c);
    const late = await ask('/api/save', { rev: 0, data: { best: 1 } }, c);
    expect(late.status).toBe(409);
    expect(late.body).toMatchObject({ rev: 1, data: { best: 9 } });
  });
  it("players never see each other's", async () => {
    await ask('/api/save', { rev: 0, data: { best: 9 } }, await signIn());
    expect((await ask('/api/load', {}, await signIn({ sub: 'laurie' }))).body.data).toEqual({});
  });
  it('refuses nonsense, and anything huge', async () => {
    const c = await signIn();
    expect((await ask('/api/save', { rev: 'x', data: {} }, c)).status).toBe(400);
    expect((await ask('/api/save', { rev: 0, data: [] }, c)).status).toBe(400);
    expect((await ask('/api/save', { rev: 0, data: { a: 'x'.repeat(40000) } }, c)).status).toBe(400);
  });
});

describe('leaving', () => {
  it('signing out ends that cookie', async () => {
    const c = await signIn();
    await ask('/api/signout', {}, c);
    expect((await ask('/api/load', {}, c)).status).toBe(401);
  });
  it('deleting takes everything, on every device', async () => {
    const a = await signIn(),
      b = await signIn();
    await ask('/api/delete', {}, a);
    expect((await ask('/api/load', {}, b)).status).toBe(401);
    expect((env.sqlite as InstanceType<typeof DatabaseSync>).prepare('SELECT count(*) AS n FROM players').get()!.n).toBe(0);
  });
});

describe('who may ask', () => {
  it('only the site itself, and only in JSON', async () => {
    const c = await signIn();
    expect((await ask('/api/load', {}, c, { origin: 'https://example.test' })).status).toBe(403);
    expect((await ask('/api/load', {}, c, { 'content-type': 'text/plain' })).status).toBe(403);
  });
  it('accounts are off, not broken, without a database', async () => {
    env.DB = undefined;
    expect((await ask('/api/load')).status).toBe(503);
  });
});

describe('songs and videos in pieces', () => {
  it.each([
    ['bytes=0-99', [0, 99]],
    ['bytes=900-', [900, 999]],
    ['bytes=-100', [900, 999]],
    ['bytes=500-5000', [500, 999]],
    ['bytes=1000-', 'bad'],
    ['bytes=9-2', null],
    [null, null],
  ])('%s of 1000', (header, want) => expect(rangeOf(header, 1000)).toEqual(want));
});
