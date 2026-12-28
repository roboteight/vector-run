/* The special-weapon revolver: on a swap, a six-chamber cylinder pops up above the special buttons and
   turns, always the same way, until the chosen weapon sits at the top, then fades. Every chamber shows its
   ammunition, so you can see what's in the box, and each is a button: pick the one you want instead of going round. It stays
   up while you're pointing at it. (Swap and Q still go round one at a time.) */
import { SPEC, SPECIALS } from '../config';
import { $ } from '../dom';
import { S } from '../settings';
import { G } from '../state';
import type { SpecialKind } from '../types';

/* small line icons, like the pickup diamonds */
export const ICON: Record<SpecialKind, string> = {
  seek: 'M12 3l3 5v9h-6V8zM9 14l-3 5M15 14l3 5',
  swarm: 'M4 17l3-7 3 7M10.5 13l3-7 3 7M17 17l3-7 3 7',
  laser: 'M2 12h20M5 7h14M5 17h14',
  flame: 'M12 3c4 4 5 7 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3 0-6 1-9z',
  cryo: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5',
  nuke: 'M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 9l-3-6h6zM9.4 13.5l-6.4 2.6 3 5zM14.6 13.5l6.4 2.6-3 5z',
};
const STEP = 360 / SPECIALS.length;

let el: HTMLElement | null = null,
  cyl: HTMLElement,
  turn = 0,
  at = -1,
  timer: number | undefined;
const chambers: Record<string, { box: HTMLButtonElement; n: HTMLElement }> = {};
let pick: (k: SpecialKind) => void = () => {};
/** what picking a chamber does */
export const onPick = (f: typeof pick) => (pick = f);

function build() {
  el = $('#h-rev');
  cyl = document.createElement('div');
  cyl.className = 'cyl';
  SPECIALS.forEach((k, i) => {
    const box = document.createElement('button'),
      n = document.createElement('b');
    box.type = 'button';
    box.className = 'ch';
    box.addEventListener('click', () => pick(k));
    box.style.setProperty('--a', `${i * STEP}deg`);
    box.innerHTML = `<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg><i>${SPEC[k].name}</i></span>`;
    box.firstElementChild!.append(n);
    cyl.append(box);
    chambers[k] = { box, n };
  });
  el.append(cyl);
  for (const e of ['pointerover', 'focusin']) el.addEventListener(e, () => clearTimeout(timer));
  for (const e of ['pointerout', 'focusout']) el.addEventListener(e, () => !el!.hidden && fadeIn(1400));
}
/** put it away after a while */
function fadeIn(ms: number) {
  el!.classList.remove('out');
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    el!.classList.add('out');
    timer = window.setTimeout(() => (el!.hidden = true), 350);
  }, ms);
}

/** for the headset, which draws its own (vr/vr.ts): how far round the cylinder is to turn, and when it was last shown (0: put away) */
export const rev = { turn: 0, at: 0 };
export const REV_T = 3500;
/** which chamber is at a place on the headset's wheel, from its middle (y down), as parts of its radius; -1 for none */
export function chamberAt(x: number, y: number, turned: number): number {
  const i = SPECIALS.findIndex((_, n) => {
    const t = ((n * STEP + turned - 90) * Math.PI) / 180;
    return Math.hypot(x - Math.cos(t) * 0.67, y - Math.sin(t) * 0.67) < 0.32;
  });
  return i;
}
/** show the cylinder turning to the selected special */
export function showRevolver() {
  if (!G.ssel) return;
  if (!el) build();
  const i = SPECIALS.indexOf(G.ssel);
  /* turn forward only, like a revolver: the chamber at index i comes to the top */
  if (at < 0) turn = -i * STEP;
  else turn -= ((((i - at) % SPECIALS.length) + SPECIALS.length) % SPECIALS.length) * STEP;
  at = i;
  rev.turn = turn;
  rev.at = performance.now();
  const calm = S.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
  el!.classList.toggle('calm', calm);
  cyl.style.setProperty('--t', `${turn}deg`);
  for (const k of SPECIALS) {
    const c = chambers[k];
    c.n.textContent = G.sp[k] ? `×${G.sp[k]}` : 'empty';
    c.box.classList.toggle('empty', !G.sp[k]);
    c.box.classList.toggle('on', k === G.ssel);
    c.box.disabled = !G.sp[k];
    c.box.setAttribute('aria-pressed', String(k === G.ssel));
    c.box.setAttribute('aria-label', `${SPEC[k].name}, ${G.sp[k] || 'none'} left`);
  }
  el!.hidden = false;
  fadeIn(REV_T);
}
/** hide it straight away (new run, pause) */
export function hideRevolver() {
  if (el) el.hidden = true;
  rev.at = 0;
  at = -1;
}
