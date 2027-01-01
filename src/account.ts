/* An optional account: "Sign in with Google" or "Sign in with Discord", so your progress follows you from one device to another (worker/account.js keeps it). The game never needs
   one: everything is saved in this browser first, as always, and copied to your account if you've signed in. Google's own script is only fetched when
   you open the account screen. Settings stay with each device. */
import { DISCORD_ID as DID } from './discordId';
import { ACCOUNT, FACE } from './face';
import { merge, type Progress } from './game/merge';
import { GOOGLE_ID as ID } from './googleId';
import { readTrophies } from './game/trophies';
import { best, setBest } from './settings';

/** (tests bring their own) */
const GOOGLE_ID: string = import.meta.env.VITE_GOOGLE_ID || ID,
  DISCORD_ID: string = import.meta.env.VITE_DISCORD_ID || DID;
const KEY = ACCOUNT,
  KEYS = {
    reached: 'vector-run-reached',
    won: 'vector-run-won',
    shot: 'vector-run-shot-down',
    stars: 'vector-run-stars',
    solo: 'vector-run-stars-solo',
    trophies: 'vector-run-trophies',
    endless: 'vector-run-endless',
    cp: 'vector-run-checkpoint',
    cpAt: 'vector-run-checkpoint-at',
  } as const;
const get = (k: string) => {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null');
  } catch {
    return null;
  }
};
const put = (k: string, v: unknown) => {
  try {
    if (v == null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage blocked */
  }
};
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : undefined);

/** what this browser has */
function mine(): Progress {
  const p: Record<string, unknown> = {};
  for (const [k, key] of Object.entries(KEYS)) p[k] = get(key) ?? undefined;
  const t = obj(p.trophies) as Partial<NonNullable<Progress['trophies']>> | undefined;
  return {
    best,
    reached: typeof p.reached === 'string' ? p.reached : undefined,
    won: p.won ? 1 : undefined,
    shot: obj(p.shot) as Progress['shot'],
    stars: obj(p.stars) as Progress['stars'],
    solo: obj(p.solo) as Progress['solo'],
    trophies: { got: t?.got ?? {}, stats: t?.stats ?? {} },
    endless: obj(p.endless) as Progress['endless'],
    cp: (obj(p.cp) as Progress['cp']) ?? null,
    cpAt: Number(p.cpAt) || 0,
  };
}
/** make this browser the same as that. True if anything was different */
function keep(p: Progress): boolean {
  const was = JSON.stringify(mine());
  for (const [k, key] of Object.entries(KEYS)) put(key, p[k as keyof typeof KEYS]);
  if (best !== (p.best ?? 0)) setBest(p.best ?? 0);
  readTrophies();
  return JSON.stringify(mine()) !== was;
}

interface Save {
  tag: string;
  rev: number;
  data: Progress;
  /** where Discord keeps your picture */
  face?: string;
}
type By = 'Google' | 'Discord';
/** which account this browser last used, and whether it's signed in to it */
const link = (): { tag?: string; on?: boolean; by?: By } => obj(get(KEY)) ?? {};
export const googleOn = () => !!GOOGLE_ID;
export const discordOn = () => !!DISCORD_ID;
export const accountsOn = () => googleOn() || discordOn();
/** who you signed in with */
export const signedBy = (): By => link().by ?? 'Google';
export const signedIn = () => accountsOn() && !!link().on;

/** how saving is going, for the account screen */
export type Going = 'saving' | 'saved' | 'offline' | 'out';
export let going: Going = 'saving';
let tell: () => void = () => {},
  changed: () => void = () => {},
  rev = 0,
  last = '',
  busy: Promise<void> | null = null,
  /** signed in to one account, where the progress in this browser came from another: you're asked what to do with it */
  asks: Save | null = null;
export const asking = () => !!asks;
/** `state`: what the account screen says has changed. `progress`: something came in from another device */
export function onAccount(state: () => void, progress: () => void) {
  tell = state;
  changed = progress;
}
const now = (g: Going) => {
  if (going === g) return;
  going = g;
  tell();
};

const ask = (path: string, body: object = {}) =>
  fetch(`/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'same-origin',
    /* (so that a save on the way out still gets there) */
    keepalive: path === 'save',
  });
function out() {
  put(KEY, { ...link(), on: false });
  put(FACE, null);
  last = '';
  now('out');
  tell();
}

/** join what came from the account with what's here, and send it back if that added anything */
async function meet(s: Save, first: boolean) {
  for (let tries = 0; tries < 4; tries++) {
    rev = s.rev;
    const all = merge(mine(), s.data, first);
    if (keep(all)) changed();
    last = JSON.stringify(mine());
    if (s.rev && last === JSON.stringify(s.data)) return now('saved');
    const r = await ask('save', { rev, data: JSON.parse(last) });
    if (r.ok) {
      rev = (await r.json()).rev;
      return now('saved');
    }
    if (r.status === 401) return out();
    if (r.status !== 409) return now('offline');
    s = await r.json();
    first = false;
  }
}
/** one thing at a time; a dropped connection is only ever "try again later" */
function run(f: () => Promise<void>): Promise<void> {
  const p = (busy ?? Promise.resolve()).then(f).catch(() => now('offline'));
  busy = p;
  void p.finally(() => busy === p && (busy = null));
  return p;
}
/** fetch what the account has, and join it with what's here */
const load = () =>
  run(async () => {
    if (!signedIn() || asks) return;
    const r = await ask('load');
    if (r.status === 401) return out();
    if (!r.ok) return now('offline');
    await meet(await r.json(), false);
  });
/** save anything new */
export const sync = () => {
  if (!signedIn() || asks || busy) return busy ?? Promise.resolve();
  /* (not met since the page opened, or the connection dropped then) */
  if (!last || going === 'offline') return load();
  if (JSON.stringify(mine()) === last) return Promise.resolve();
  now('saving');
  return run(() => meet({ tag: '', rev, data: JSON.parse(last) }, false));
};

/** (Google's is in what it sends the page) */
const googleFace = (credential: string): string => JSON.parse(atob(credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).picture;
async function takeFace(where: () => string | undefined) {
  try {
    const url = new URL(where()!);
    if (url.protocol !== 'https:' || !(url.hostname.endsWith('.googleusercontent.com') || url.hostname === 'cdn.discordapp.com')) return;
    const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) return;
    const b = await createImageBitmap(await r.blob()),
      c = document.createElement('canvas');
    c.width = c.height = 96;
    c.getContext('2d')!.drawImage(b, 0, 0, 96, 96);
    if (!signedIn()) return;
    put(FACE, c.toDataURL('image/jpeg', 0.85));
    tell();
  } catch {
    /* no picture, or it wouldn't load: the plain icon stays */
  }
}
/** (held until you've said what to do with this browser's progress) */
let waiting: { by: By; face: () => string | undefined } | null = null;
/** Google or Discord says who you are: on to the game's own account */
async function arrived(by: By, proof: { credential: string } | { code: string; verifier: string; back: string }) {
  let face = () => ('credential' in proof ? googleFace(proof.credential) : undefined) as string | undefined;
  await run(async () => {
    const r = await ask('signin', proof);
    if (!r.ok) throw new Error(`sign-in ${r.status}`);
    const s: Save = await r.json(),
      l = link();
    if (s.face) face = () => s.face;
    going = 'saving';
    if (l.tag && l.tag !== s.tag) {
      asks = s;
      return tell();
    }
    put(KEY, { tag: s.tag, on: true, by });
    tell();
    await meet(s, !l.tag);
  });
  if (!signedIn() && !asks) throw new Error('sign-in');
  if (signedIn()) void takeFace(face);
  else waiting = { by, face };
}
/** (asked) add this browser's progress to the account you've just signed in to, or leave it out and take the account's */
export async function settle(add: boolean) {
  const s = asks;
  if (!s) return;
  asks = null;
  put(KEY, { tag: s.tag, on: true, by: waiting?.by });
  put(FACE, null);
  if (waiting) void takeFace(waiting.face);
  waiting = null;
  if (!add && keep(s.data)) changed();
  tell();
  await run(() => meet(s, add));
}
export async function signOut() {
  await sync();
  asks = null;
  /* (out here, whatever happens to the message: the cookie can't be used by anything else) */
  const r = await ask('signout').catch(() => null);
  out();
  return !!r?.ok;
}
/** everything the account holds. What's in this browser stays */
export async function forget() {
  const r = await ask('delete').catch(() => null);
  if (!r?.ok) return false;
  put(KEY, null);
  put(FACE, null);
  last = '';
  now('out');
  tell();
  return true;
}

/* ---------- Google's button ---------- */
interface Gis {
  initialize: (o: { client_id: string; callback: (r: { credential: string }) => void }) => void;
  renderButton: (el: HTMLElement, o: Record<string, string | number>) => void;
}
const gis = () => (window as unknown as { google?: { accounts?: { id?: Gis } } }).google?.accounts?.id;
let script: Promise<void> | null = null;
const fetchGis = () =>
  (script ??= new Promise<void>((ok, no) => {
    if (gis()) return ok();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => {
      script = null;
      s.remove();
      no(new Error('no Google'));
    };
    document.head.append(s);
  }));
/** put Google's own button in there. `failed` if it, or signing in, doesn't work */
export async function googleButton(el: HTMLElement, failed: (why: 'google' | 'signin') => void) {
  try {
    await fetchGis();
    const g = gis();
    if (!g) throw new Error('no Google');
    g.initialize({ client_id: GOOGLE_ID, callback: (r) => void arrived('Google', { credential: r.credential }).catch(() => failed('signin')) });
    if (el.isConnected) g.renderButton(el, { type: 'standard', theme: 'filled_black', size: 'large', text: 'signin_with', shape: 'rectangular', width: 260 });
  } catch {
    failed('google');
  }
}

/* ---------- Discord ---------- */
const ASKED = 'vector-run-discord',
  /** how long you have to say yes there */
  MINUTES = 15,
  b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  random = () => b64(crypto.getRandomValues(new Uint8Array(32))),
  /** where Discord sends you back to: one of the addresses set down there */
  backTo = () => `${location.origin}/play`;
/** off to Discord, which sends you back here with a one-time code. The code is no use without `verifier`, which stays in this browser until then */
export async function toDiscord() {
  const verifier = random(),
    state = random(),
    sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  localStorage.setItem(ASKED, JSON.stringify({ verifier, state, at: Date.now() }));
  await sync();
  const q = { response_type: 'code', client_id: DISCORD_ID, scope: 'identify', redirect_uri: backTo(), state, code_challenge: b64(new Uint8Array(sum)), code_challenge_method: 'S256' };
  location.assign(`https://discord.com/oauth2/authorize?${new URLSearchParams(q)}`);
}
let back: { code: string; verifier: string } | 'no' | 'failed' | null = null;
/** you've just come back from Discord (and it hasn't been dealt with yet) */
export const fromDiscord = () => !!back;
/** first thing, before anything else looks at the address: take Discord's answer out of it */
export function catchDiscord() {
  const u = new URL(location.href),
    code = u.searchParams.get('code'),
    state = u.searchParams.get('state'),
    no = u.searchParams.get('error');
  if (!discordOn() || !state || !(code || no)) return;
  for (const k of ['code', 'state', 'error', 'error_description', 'iss']) u.searchParams.delete(k);
  history.replaceState(null, '', u.pathname + u.search + u.hash);
  const was = obj(get(ASKED)) as { verifier: string; state: string; at: number } | undefined;
  put(ASKED, null);
  /* (an answer to a question this browser never asked is someone else's) */
  if (was?.state !== state || !(Date.now() - was.at < MINUTES * 60000)) back = 'failed';
  else back = code ? { code, verifier: was.verifier } : 'no';
}
/** finish signing in. Says what went wrong, if it did: you said no there, or it didn't work */
export async function finishDiscord(): Promise<'no' | 'failed' | null> {
  const b = back;
  if (!b || typeof b === 'string') return (back = null), b;
  try {
    await arrived('Discord', { ...b, back: backTo() });
    return null;
  } catch {
    return 'failed';
  } finally {
    back = null;
    tell();
  }
}

export function initAccount() {
  if (!accountsOn()) return;
  if (signedIn()) void load();
  setInterval(() => void sync(), 15000);
  document.addEventListener('visibilitychange', () => void sync());
  addEventListener('online', () => void sync());
}
