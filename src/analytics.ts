/* Google Analytics 4 for vectorrun.net, with consent first.
   Nothing loads until GA_ID is set, and only in production builds served from vectorrun.net (never in
   development, previews or the claude.ai copy). Google's consent mode starts with everything denied, so until a
   visitor chooses Allow only cookieless pings are sent. Their choice is kept in this browser and can be changed
   from the "Cookie settings" button in the footer. Without JavaScript nothing is loaded or asked. */

/** the GA4 measurement ID (G-…) from Admin → Data streams in Google Analytics; empty turns analytics off */
export const GA_ID = 'G-RV5BBXPRKL';

const KEY = 'vr-consent';
type Choice = 'granted' | 'denied';
type Gtag = (...a: unknown[]) => void;
const w = window as unknown as { dataLayer: unknown[]; gtag?: Gtag };

const live = () =>
  import.meta.env.PROD && /^G-[A-Z0-9]+$/.test(GA_ID) && /(^|\.)vectorrun\.net$/.test(location.hostname);

let on = false;

/** a game event (run_start, sector_clear, run_over…); does nothing when analytics is off */
export function track(name: string, params: Record<string, string | number> = {}) {
  if (on) w.gtag!('event', name, params);
}

function stored(): Choice | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}
function choose(c: Choice) {
  try {
    localStorage.setItem(KEY, c);
  } catch {
    /* private mode: the choice lasts for this visit only */
  }
  w.gtag?.('consent', 'update', { analytics_storage: c });
}

/** load Google Analytics (consent denied by default), ask once, and offer the footer button to change it */
export function initAnalytics() {
  if (!live()) return;
  on = true;
  w.dataLayer = w.dataLayer || [];
  /* gtag has to push the arguments object itself, not an array */
  w.gtag = function () {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer.push(arguments);
  };
  const c = stored();
  w.gtag('consent', 'default', {
    analytics_storage: c ?? 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  w.gtag('js', new Date());
  w.gtag('config', GA_ID);
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.append(s);

  for (const b of document.querySelectorAll<HTMLButtonElement>('.cookie-btn')) {
    b.hidden = false;
    b.addEventListener('click', () => ask(b));
  }
  if (!c) ask();
}

/* ---------- the consent bar: fixed at the bottom of the window, never taking focus by itself ---------- */
const CSS = `
#consent{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:70;width:min(640px,calc(100% - 24px));
 display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:14px 16px;background:#030809f5;color:#e6fdff;
 border:2px solid #2ee8ff;border-radius:8px;box-shadow:0 0 22px #2ee8ff40;font:15px/1.45 'Chakra Petch',system-ui,sans-serif}
#consent p{margin:0;flex:1 1 260px}
#consent div{display:flex;gap:10px}
#consent button{font:inherit;font-weight:700;min-height:44px;padding:6px 16px;border-radius:6px;border:2px solid #2ee8ff;cursor:pointer}
#consent .yes{background:#2ee8ff;color:#001418}
#consent .no{background:transparent;color:#2ee8ff}
#consent button:focus-visible{outline:3px solid #fff3e6;outline-offset:2px}
@media (forced-colors:active){#consent,#consent button{border-color:ButtonText}}`;

function ask(from?: HTMLElement) {
  if (document.querySelector('#consent')) return;
  if (!document.querySelector('#consent-css')) {
    const st = document.createElement('style');
    st.id = 'consent-css';
    st.textContent = CSS;
    document.head.append(st);
  }
  const bar = document.createElement('section');
  bar.id = 'consent';
  bar.setAttribute('aria-label', 'Cookie choice');
  bar.innerHTML =
    '<p>Vector Run uses Google Analytics cookies to count visits and see how far people get. Nothing is used for ads.</p>' +
    '<div><button type="button" class="yes">Allow</button><button type="button" class="no">Decline</button></div>';
  const done = (c: Choice) => {
    choose(c);
    bar.remove();
    /* opened from the footer button: put focus back where it was */
    from?.focus();
  };
  bar.querySelector<HTMLButtonElement>('.yes')!.addEventListener('click', () => done('granted'));
  bar.querySelector<HTMLButtonElement>('.no')!.addEventListener('click', () => done('denied'));
  document.body.append(bar);
  /* opened on purpose from the footer: move focus into it; on a first visit, leave focus alone */
  if (from) bar.querySelector<HTMLButtonElement>('.yes')!.focus();
}

/** development only: show the consent bar and the footer button without loading anything (window.__consent()) */
if (import.meta.env.DEV)
  (window as unknown as { __consent: () => void }).__consent = () => {
    for (const b of document.querySelectorAll<HTMLButtonElement>('.cookie-btn')) {
      b.hidden = false;
      b.addEventListener('click', () => ask(b));
    }
    ask();
  };
