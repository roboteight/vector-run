import { S } from '../settings';
import { inp } from '../state';

/** target markers stay faint, so you can see the machine and its guns firing, and come up as a reticle nears them (either
    hand's, in the headset). Always solid with Bright target markers on */
const CLEAR = 130,
  FAINT = 0.16;
export function nearAim(x: number, y: number, r: number, least = FAINT): number {
  if (S.marks) return 1;
  let d = inp.dual ? Infinity : Math.hypot(inp.rx - x, inp.ry - y);
  if (inp.dual) for (const i of [0, 1]) d = Math.min(d, Math.hypot(inp.ax[i] - x, inp.ay[i] - y));
  const k = Math.max(0, Math.min(1, 1 - (d - r) / CLEAR));
  return least + (1 - least) * k * k * (3 - 2 * k);
}
