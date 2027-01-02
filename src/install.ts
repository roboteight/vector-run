/* Installing the game. Android and computers: the browser says when it can be installed, and we offer it ourselves, since its own offer is easy
   to miss or never comes. iPhones and iPads never offer, so there we say how. On a phone or tablet a bar offers it, on the home page and over the
   game's main menu, until you install it or say not now; the menu keeps a button for it either way. */
import { track } from './analytics';

interface Offer extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
const KEY = 'vector-run-install';
let offer: Offer | null = null,
  done = false,
  changed = () => {},
  bar: HTMLElement | null = null;

const installed = () => done || matchMedia('(display-mode: standalone), (display-mode: fullscreen) and (not (pointer: fine))').matches || !!(navigator as { standalone?: boolean }).standalone;
/** (an iPad says it's a Mac, but no Mac has a touch screen) */
const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const installable = () => !done && (!!offer || (apple() && !installed()));
const waved = () => {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
};
function away() {
  bar?.remove();
  bar = null;
}

/** install it: the browser's own question, or how to do it on an iPhone or iPad */
export async function install() {
  if (!offer) return showBar(true);
  const o = offer;
  /* (each offer can only be used once; the browser sends another if it's turned down) */
  offer = null;
  away();
  await o.prompt().catch(() => {});
  changed();
}

const STEPS =
  '<p><b>To install Vector Run:</b></p><ol><li>Tap <b>Share</b>, the square with an arrow pointing up. It may be inside the <b>•••</b> menu.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol><p>The app keeps its own progress. To carry yours over, log in here and in the app.</p>';
function showBar(how = false) {
  away();
  bar = document.createElement('div');
  bar.className = 'alert install';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Install Vector Run');
  const key = (name: string, act: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'key key--cyan';
    b.textContent = name;
    b.addEventListener('click', act);
    return b;
  };
  const later = () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* (a private window: it asks again next time) */
    }
    away();
  };
  const words = document.createElement('div');
  words.innerHTML = how ? STEPS : '<p><b>Install Vector Run</b><br>Play full screen, even offline.</p>';
  bar.append(words, ...(how ? [key('Got it', later)] : [key('Install', () => void install()), key('Not now', later)]));
  document.body.append(bar);
  if (how) {
    words.tabIndex = -1;
    words.focus({ preventScroll: true });
  }
}

/** listen for the browser's offer, and make ours. then: it can be installed now, or can't any more */
export function initInstall(then = () => {}) {
  changed = then;
  const ours = () => {
    if (installable() && !installed() && !waved() && matchMedia('(pointer: coarse)').matches) showBar();
  };
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    offer = e as Offer;
    ours();
    changed();
  });
  /* (counted, like the pages you open: how many install it, and how many play it as an app) */
  if (installed()) track('app_open');
  addEventListener('appinstalled', () => {
    track('app_installed');
    done = true;
    offer = null;
    away();
    changed();
  });
  ours();
}
