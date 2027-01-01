/* Installable app: register the service worker (production only, so development never serves stale files), so
   the browser can offer to install the game, and tell the player when a new version has arrived, never in the
   middle of a run. */
import { announce } from './dom';
import { S } from './settings';
import { mode } from './state';

export function initPwa() {
  if (import.meta.env.PROD && 'serviceWorker' in navigator && isSecureContext)
    addEventListener('load', () =>
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          watchUpdates(reg);
          saveVoices();
        })
        .catch(() => {}),
    );
}

/** the service worker, once it's looking after this page; null where there isn't one (the dev server, or a private window) */
async function worker(): Promise<ServiceWorker | null> {
  const sw = navigator.serviceWorker;
  if (!sw || !(await sw.getRegistration().catch(() => undefined))) return null;
  await sw.ready;
  return sw.controller ?? new Promise((r) => sw.addEventListener('controllerchange', () => r(sw.controller), { once: true }));
}
const ask = (what: 'save-voices' | 'save-music' | 'drop-music') => worker().then((w) => (w?.postMessage(what), !!w));
/** once it's installed, have every voice clip saved, so they're all there offline (about 8 MB, so not for someone just
    visiting: they get each one as they hear it), and the music too if that's been asked for */
function saveVoices() {
  const installed = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || !!(navigator as { standalone?: boolean }).standalone,
    go = () => {
      if (installed()) void ask('save-voices');
      if (S.musSave) void ask('save-music');
    };
  addEventListener('appinstalled', () => void ask('save-voices'));
  go();
  /* (an update arrived while it was open: fetch what changed) */
  navigator.serviceWorker.addEventListener('controllerchange', go);
}

/** Options: download the music, or let it go again. say: how it's getting on, for the note under the box (done: worth reading out) */
export async function musicOffline(on: boolean, say: (t: string, done?: boolean) => void) {
  say(on ? 'Starting the download…' : 'Removing the music…');
  if (!(await ask(on ? 'save-music' : 'drop-music'))) say(on ? "Downloads aren't available here. They work on the live site, outside private windows." : 'The music streams from the site.', true);
}
/** hear how the download is going, whoever asked for it */
export function musicNews(say: (t: string, done?: boolean, part?: number) => void) {
  navigator.serviceWorker?.addEventListener('message', (e: MessageEvent<{ music?: { n?: number; of?: number; failed?: true; gone?: true } }>) => {
    const m = e.data?.music;
    if (!m) return;
    if (m.failed) say("The download stopped. It'll carry on next time you open the game online.", true);
    else if (m.gone) say('Removed. The music streams from the site.', true);
    else if (m.n === m.of) say('All the music is saved for offline play.', true);
    else say(`Downloading: ${m.n} of ${m.of} songs`, false, m.n! / m.of!);
  });
}

/** check for a new version now and then, and when the player comes back to the tab; each deploy ships a new
    service worker, which takes over straight away, so a change of controller means a new version is live */
function watchUpdates(reg: ServiceWorkerRegistration) {
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (had) updateReady();
    had = true;
  });
  const check = () => reg.update().catch(() => {});
  setInterval(check, 15 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
}

let shown = false;
/** show the update bar, waiting until the player isn't mid-run */
function updateReady() {
  if (shown) return;
  if (mode === 'play') {
    setTimeout(updateReady, 2000);
    return;
  }
  const bar = document.querySelector<HTMLElement>('#update');
  if (!bar) return;
  shown = true;
  bar.hidden = false;
  /* a newly shown region isn't always read out, so say it through the game's announcer too */
  announce('A new version of Vector Run is ready. Use the Reload now button at the bottom of the page.');
  bar.querySelector<HTMLButtonElement>('.reload')!.addEventListener('click', () => location.reload());
  bar.querySelector<HTMLButtonElement>('.later')!.addEventListener('click', () => (bar.hidden = true));
}

/** for testing the bar by hand in development: window.__update() */
if (import.meta.env.DEV) (window as unknown as { __update: () => void }).__update = updateReady;
