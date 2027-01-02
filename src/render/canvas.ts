/* Canvas resolution, the bloom buffers and cached glow sprites. */
import { H, H0, view, viewFor, W, W0 } from '../config';
import { cv } from '../dom';
import { inp } from '../state';
import { vr } from '../vr/flag';

/** pixels per virtual unit: the canvas renders at the screen's real resolution, up to 2.5× (or less, on a device that can't keep up: pace.ts) */
export let SC = 1;
let cap = 2.5;
export function sharpness(most: number) {
  cap = most;
  fit();
}
/** the view takes the shape of a touch screen; anywhere else, and in the headset, it's 768×448 */
function shape(b: DOMRect) {
  const [w, h] = !vr.on && b.width && b.height && document.querySelector('.touch .play') ? viewFor(b.width, b.height) : [W0, H0];
  if (w === W && h === H) return;
  /* (your aim stays at the same place on the screen) */
  inp.rx *= w / W;
  inp.ry *= h / H;
  view(w, h);
  sm.width = w / 4;
  sm.height = h / 4;
  sm2.width = w / 8;
  sm2.height = h / 8;
}
export function fit() {
  const b = cv.getBoundingClientRect();
  shape(b);
  /* (a bigger view is drawn a little less sharp, so it's no more work than a computer's) */
  const most = Math.max(0.8, cap * Math.sqrt((W0 * H0) / (W * H))),
    want = Math.min(most, Math.max(0.8, (b.width * (window.devicePixelRatio || 1)) / W));
  if (Math.abs(want - SC) > 0.05 || cv.width !== Math.round(W * SC) || cv.height !== Math.round(H * SC)) {
    SC = want;
    cv.width = Math.round(W * SC);
    cv.height = Math.round(H * SC);
  }
}

const mk = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
};
/** quarter- and eighth-size copies of the frame, added back on top for the neon bloom */
export const [sm, smx] = mk(W / 4, H / 4);
export const [sm2, sm2x] = mk(W / 8, H / 8);
new ResizeObserver(fit).observe(cv);
fit();

const GC: Record<string, HTMLCanvasElement> = {};
/** a #rrggbb colour part of the way to white */
const paler = (c: string, k: number) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * (1 - k) + 255 * k).toString(16).padStart(2, '0')).join('');
/** A soft radial glow in colour c, only a little paler at its centre: white centres pile up and hide what's behind (cached per colour). */
export function glow(c: string) {
  if (GC[c]) return GC[c];
  const [s, g] = mk(64, 64),
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, paler(c, 0.35));
  r.addColorStop(0.16, c);
  r.addColorStop(0.42, c + '66');
  r.addColorStop(1, c + '00');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return (GC[c] = s);
}
export const SMOKE = (() => {
  const [s, g] = mk(64, 64),
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(90,62,66,.9)');
  r.addColorStop(0.5, 'rgba(52,34,38,.5)');
  r.addColorStop(1, 'rgba(30,20,22,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return s;
})();
