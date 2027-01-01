/* An optional account: "Sign in with Google", so your progress follows you from one device to another (worker/account.js keeps it). The game never needs
   one: everything is saved in this browser first, as always, and copied to your account if you've signed in. Google's own script is only fetched when
   you open the account screen. Settings stay with each device. */
import { ACCOUNT, FACE } from './face';
import { merge, type Progress } from './game/merge';
import { GOOGLE_ID as ID } from './googleId';
import { readTrophies } from './game/trophies';
import { best, setBest } from './settings';

/** (tests bring their own) */
const GOOGLE_ID: string = import.meta.env.VITE_GOOGLE_ID || ID;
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
}
/** which account this browser last used, and whether it's signed in to it */
const link = (): { tag?: string; on?: boolean } => obj(get(KEY)) ?? {};
export const accountsOn = () => !!GOOGLE_ID;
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

async function takeFace(credential: string) {
  try {
    const part = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'),
      url = new URL(JSON.parse(atob(part)).picture);
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.googleusercontent.com')) return;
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
let waiting = '';
/** Google says who you are: on to the game's own account */
async function arrived(credential: string) {
  await run(async () => {
    const r = await ask('signin', { credential });
    if (!r.ok) throw new Error(`sign-in ${r.status}`);
    const s: Save = await r.json(),
      l = link();
    going = 'saving';
    if (l.tag && l.tag !== s.tag) {
      asks = s;
      return tell();
    }
    put(KEY, { tag: s.tag, on: true });
    tell();
    await meet(s, !l.tag);
  });
  if (!signedIn() && !asks) throw new Error('sign-in');
  if (signedIn()) void takeFace(credential);
  else waiting = credential;
}
/** (asked) add this browser's progress to the account you've just signed in to, or leave it out and take the account's */
export async function settle(add: boolean) {
  const s = asks;
  if (!s) return;
  asks = null;
  put(KEY, { tag: s.tag, on: true });
  put(FACE, null);
  void takeFace(waiting);
  waiting = '';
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
    g.initialize({ client_id: GOOGLE_ID, callback: (r) => void arrived(r.credential).catch(() => failed('signin')) });
    if (el.isConnected) g.renderButton(el, { type: 'standard', theme: 'filled_black', size: 'large', text: 'signin_with', shape: 'rectangular', width: 260 });
  } catch {
    failed('google');
  }
}

export function initAccount() {
  if (!accountsOn()) return;
  if (signedIn()) void load();
  setInterval(() => void sync(), 15000);
  document.addEventListener('visibilitychange', () => void sync());
  addEventListener('online', () => void sync());
}
