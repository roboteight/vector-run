/* What this browser remembers of your login, small enough for every page of the site to look at: whether you're logged in, and your picture. */
import { tips } from './ui/tip';
export const ACCOUNT = 'vector-run-account',
  FACE = 'vector-run-face';
export const PERSON = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><circle cx="16" cy="11" r="5.5"/><path d="M5.5 27c1-6.5 5-9 10.5-9s9.5 2.5 10.5 9"/></svg>';

const get = (k: string) => {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null');
  } catch {
    return null;
  }
};
/** your Google or Discord picture: a small copy, kept in this browser only until you log out. We don't keep it */
export const face = (): string | null => {
  const f = get(FACE);
  return typeof f === 'string' && f.startsWith('data:image/') ? f : null;
};

/** on the site's pages: your picture beside Play now when you're logged in, and the way to your account */
export function showFace() {
  const nav = document.querySelector('.nav'),
    draw = () => {
      nav?.querySelector('.avatar')?.remove();
      tips(nav ?? undefined);
      if (!nav || !get(ACCOUNT)?.on) return;
      const a = document.createElement('a'),
        pic = face();
      a.className = 'avatar';
      a.href = '/play#account';
      a.setAttribute('aria-label', 'Your account');
      a.dataset.tooltip = 'Your account';
      if (pic) {
        const i = new Image();
        i.alt = '';
        i.src = pic;
        a.append(i);
      } else a.innerHTML = PERSON;
      nav.querySelector('.top-nav__actions')!.append(a);
      tips(nav);
    };
  draw();
  /* (you logged in or out in another tab) */
  addEventListener('storage', (e) => {
    if (!e.key || e.key === ACCOUNT || e.key === FACE) draw();
  });
}
