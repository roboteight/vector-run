/* Your shields, always on screen low down, clear of where you aim: faint while all's well, and at full strength for a moment each time
   you lose one (the one you lost drops off) and all the time on your last. A row of shields, one for each (from Chris). The flat view draws it just above the bottom left buttons; the headset in its
   left display (vr/vr.ts). Nowhere else shows them, and ui/hud.ts has them in words for screen readers. */
import { maxShield } from '../game/upgrades';
import { H, W } from '../config';
import { cv } from '../dom';
import { S } from '../settings';
import { G } from '../state';
import { meterCol } from './meters';

const SHOW = 1.9,
  FADE = 0.35,
  /** how strongly they show when nothing's just hit you */
  REST = 0.88;
/** seconds since the last hit while it's showing, or null */
export function shieldShown(): number | null {
  const t = G.hitAt ? (performance.now() - G.hitAt) / 1000 : 9;
  return t < SHOW ? t : null;
}
/** its colour: green, amber, then red, as the power meters are */
export const shieldCol = (n: number) => meterCol(n <= 1 ? 0.1 : n <= maxShield() / 2 ? 0.4 : 1);

/** one shield, w wide and h high, its top left at (x0, y0) */
function crest(x: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number) {
  x.beginPath();
  x.moveTo(x0 + w / 2, y0);
  x.quadraticCurveTo(x0 + w * 0.76, y0 + h * 0.13, x0 + w, y0 + h * 0.14);
  x.lineTo(x0 + w, y0 + h * 0.5);
  x.quadraticCurveTo(x0 + w * 0.96, y0 + h * 0.82, x0 + w / 2, y0 + h);
  x.quadraticCurveTo(x0 + w * 0.04, y0 + h * 0.82, x0, y0 + h * 0.5);
  x.lineTo(x0, y0 + h * 0.14);
  x.quadraticCurveTo(x0 + w * 0.24, y0 + h * 0.13, x0 + w / 2, y0);
  x.closePath();
}
const CW = 36,
  CH = 44,
  GAP = 10;
/** how wide the row is, at scale 1 */
const rowW = () => maxShield() * (CW + GAP) - GAP;
/** a shield for each you have, whole ones filled and lost ones hollow, centred on cx, the row's top at y; u is its scale (1 on the flat view) */
export function drawShields(x: CanvasRenderingContext2D, cx: number, y: number, u = 1) {
  const t = shieldShown() ?? 9,
    max = maxShield(),
    n = Math.max(0, G.shield),
    w = CW * u,
    h = CH * u,
    x0 = cx - (rowW() * u) / 2,
    col = shieldCol(n);
  x.save();
  x.lineJoin = 'round';
  const a0 = n <= 1 ? 1 : REST + (1 - REST) * Math.max(0, Math.min(1, (SHOW - t) / FADE));
  for (let i = 0; i < max; i++) {
    const bx = x0 + i * (CW + GAP) * u;
    x.globalAlpha = a0;
    crest(x, bx, y, w, h);
    /* (a dark rim, so they read over anything) */
    x.strokeStyle = '#000000d8';
    x.lineWidth = 7 * u;
    x.stroke();
    x.fillStyle = i < n ? col : '#000000b0';
    x.fill();
    x.strokeStyle = i < n ? '#ffffff' : '#a4aebf';
    x.lineWidth = 2.4 * u;
    x.stroke();
    if (i === n && t < 0.9) {
      /* the one just lost: it drops away as it fades (with Reduce motion, only fades) */
      x.globalAlpha = a0 * (1 - t / 0.9);
      x.fillStyle = '#ff5a5a';
      crest(x, bx, y + (S.calm ? 0 : t * t * 22 * u), w, h);
      x.fill();
    }
  }
  x.restore();
}

/** the flat view's: the same size on any screen, just above the left buttons (or at the foot of the picture, where they sit below it) */
export function drawShieldsLow(x: CanvasRenderingContext2D) {
  const b = cv.getBoundingClientRect(),
    /* (on a phone held sideways the buttons are beside the picture, not over it) */
    at = document.querySelector('.btns.l')?.getBoundingClientRect(),
    /* (held sideways, a phone's buttons are at the top and your aiming pad is in this corner: they go beside it) */
    low = at && at.top > b.top + b.height / 2,
    pad = low ? null : document.querySelector('#pad')?.getBoundingClientRect(),
    top = low ? at.top : b.bottom,
    k = W / Math.max(1, b.width),
    u = 0.46 * k,
    foot = Math.min(H, (top - b.top) * k) - 10 * k;
  drawShields(x, (Math.max(0, (pad?.right ?? 0) - b.left) + 14) * k + (rowW() * u) / 2, foot - CH * u, u);
}
