/* Your shields, always on screen low down, clear of where you aim: faint while all's well, and at full strength for a moment each time
   you lose one (the cell you lost breaks off) and all the time on your last. The number left is written out. The flat view draws it just above the bottom left buttons; the headset just above the radar
   (vr/vr.ts). The small row in the corner is always there (ui/hud.ts). */
import { maxShield } from '../game/upgrades';
import { H, W } from '../config';
import { cv } from '../dom';
import { S } from '../settings';
import { G } from '../state';
import { meterCol } from './meters';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif',
  SHOW = 1.9,
  FADE = 0.35,
  /** how strongly they show when nothing's just hit you */
  REST = 0.75;
/** seconds since the last hit while it's showing, or null */
export function shieldShown(): number | null {
  const t = G.hitAt ? (performance.now() - G.hitAt) / 1000 : 9;
  return t < SHOW ? t : null;
}
/** its colour: green, amber, then red, as the power meters are */
export const shieldCol = (n: number) => meterCol(n <= 1 ? 0.1 : n <= maxShield() / 2 ? 0.4 : 1);

/** centred on cx, its top at y; u is its scale (1 on the flat view) */
export function drawShields(x: CanvasRenderingContext2D, cx: number, y: number, u = 1) {
  const hit = shieldShown(),
    t = hit ?? 9;
  const max = maxShield(),
    n = Math.max(0, G.shield),
    w = 46 * u,
    h = 20 * u,
    g = 8 * u,
    x0 = cx - (max * w + (max - 1) * g) / 2,
    col = shieldCol(n);
  x.save();
  x.globalAlpha = n <= 1 ? 1 : REST + (1 - REST) * Math.max(0, Math.min(1, (SHOW - t) / FADE));
  x.fillStyle = '#000000d8';
  x.fillRect(x0 - 16 * u, y, cx * 2 - 2 * x0 + 32 * u, 78 * u);
  x.strokeStyle = col;
  x.lineWidth = 2 * u;
  x.strokeRect(x0 - 16 * u, y, cx * 2 - 2 * x0 + 32 * u, 78 * u);
  x.font = `800 ${24 * u}px ${FONT}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = '#ffffff';
  x.fillText(n > 1 ? `${hit == null ? '' : 'Hit! '}${n} shields left` : n ? `${hit == null ? '' : 'Hit! '}Last shield` : 'Shields gone', cx, y + 22 * u);
  const a0 = x.globalAlpha;
  for (let i = 0; i < max; i++) {
    const bx = x0 + i * (w + g),
      by = y + 44 * u;
    x.strokeStyle = i < n ? col : '#8a95a8';
    x.strokeRect(bx, by, w, h);
    if (i < n) {
      x.fillStyle = col;
      x.fillRect(bx, by, w, h);
    } else if (i === n && t < 0.9) {
      /* the one just lost: it drops away as it fades (with Reduce motion, only fades) */
      x.globalAlpha = a0 * (1 - t / 0.9);
      x.fillStyle = '#ff5a5a';
      x.fillRect(bx, by + (S.calm ? 0 : t * t * 22 * u), w, h);
      x.globalAlpha = a0;
    }
  }
  x.restore();
}

/** the flat view's: the same size on any screen, just above the left buttons (or at the foot of the picture, where they sit below it) */
export function drawShieldsLow(x: CanvasRenderingContext2D) {
  const b = cv.getBoundingClientRect(),
    top = document.querySelector('.btns.l')?.getBoundingClientRect().top ?? b.bottom,
    k = W / Math.max(1, b.width),
    u = 0.62 * k,
    n = maxShield(),
    foot = Math.min(H, (top - b.top) * k) - 10 * k;
  drawShields(x, 12 * k + ((n * 46 + (n - 1) * 8 + 32) * u) / 2, foot - 78 * u, u);
}
