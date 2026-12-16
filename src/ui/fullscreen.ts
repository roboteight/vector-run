/* Full screen: the cockpit visor fills the display, with the game screen kept at its own shape in the middle.
   G, the header's Full screen button or the menu's button toggles it; Escape (handled by the browser) leaves it.
   Leaving it in the middle of a run pauses, since the screen jumps size under you. Browsers that can't put a page
   element full screen (iPhone Safari) never see the controls. */
import { $, announce } from '../dom';
import { mode } from '../state';

type FsDoc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void; webkitFullscreenEnabled?: boolean };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };
const d = document as FsDoc;

export const fsAble = () => !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
export const isFs = () => !!(d.fullscreenElement || d.webkitFullscreenElement);

export function toggleFs() {
  if (!fsAble()) return;
  if (isFs()) {
    if (d.exitFullscreen) d.exitFullscreen().catch(() => {});
    else d.webkitExitFullscreen?.();
    return;
  }
  const v = $('.visor') as FsEl;
  if (v.requestFullscreen) v.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  else v.webkitRequestFullscreen?.();
}

export function initFullscreen(onLeaveInPlay: () => void) {
  const btn = $<HTMLButtonElement>('#fs'),
    opt = $<HTMLButtonElement>('#o-fs');
  if (!fsAble()) {
    /* the Options button stays, and says why it can't */
    opt.addEventListener('click', () => {
      $('#o-disp').textContent = "This browser can't show the game full screen. On an iPhone, Add to Home Screen gives it the whole display.";
    });
    return;
  }
  btn.hidden = false;
  btn.addEventListener('click', toggleFs);
  opt.addEventListener('click', toggleFs);
  const sync = () => {
    const on = isFs();
    btn.setAttribute('aria-pressed', String(on));
    opt.setAttribute('aria-pressed', String(on));
    for (const b of document.querySelectorAll<HTMLButtonElement>('#mb [data-a="fs"]')) b.textContent = on ? 'Exit full screen' : 'Full screen';
    announce(on ? 'Full screen. Press G or Escape to leave.' : 'Full screen off.');
    if (on) $('#screen').focus({ preventScroll: true });
    else if (mode === 'play') onLeaveInPlay();
  };
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  /* G works everywhere on the page, menus included, but not while typing in a field */
  addEventListener('keydown', (e) => {
    if ((e.key !== 'g' && e.key !== 'G') || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.target as Element).closest?.('input, select, textarea')) return;
    e.preventDefault();
    toggleFs();
  });
}
