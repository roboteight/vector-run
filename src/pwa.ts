/* Installable app: register the service worker (production only, so development never serves stale files)
   and offer an Install button when the browser says the game can be installed. */
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function initPwa() {
  if (import.meta.env.PROD && 'serviceWorker' in navigator && isSecureContext)
    addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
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
