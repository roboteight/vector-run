/* Installable app: register the service worker (production only, so development never serves stale files),
   offer an Install button when the browser says the game can be installed, and tell the player when a new version
   has arrived, never in the middle of a run. */
import { announce } from './dom';
import { mode } from './state';
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function initPwa() {
  if (import.meta.env.PROD && 'serviceWorker' in navigator && isSecureContext)
    addEventListener('load', () =>
      navigator.serviceWorker
        .register('/sw.js')
        .then(watchUpdates)
        .catch(() => {}),
    );
  const btn = document.querySelector<HTMLButtonElement>('#install');
  if (!btn) return;
  let ask: InstallPrompt | null = null;
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ask = e as InstallPrompt;
    btn.hidden = false;
  });
  btn.addEventListener('click', async () => {
    if (!ask) return;
    await ask.prompt();
    await ask.userChoice;
    ask = null;
    btn.hidden = true;
  });
  addEventListener('appinstalled', () => (btn.hidden = true));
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
