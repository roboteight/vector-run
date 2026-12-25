/* The Gyre rolling by on the rail (game/orb.ts), shut tight, and the dust it throws up. */
import { BDEF, look } from '../game/bossShape';
import { asBoss } from '../game/orb';
import { BALL } from '../game/gyreShape';
import { X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import { drawGyre } from './bossGyre';
import { cs } from './camera';
import { Solid } from './solid';

export function drawOrb() {
  const o = G.orb;
  if (!o || !o.b.z) return;
  const b = o.b,
    c = cs(X(b.z) + b.ox, Y(b.z) + b.oy, b.z);
  if (c[2] < 12) return;
  const was = [look.col, look.core] as const,
    S = b.S || 1;
  look.col = BDEF.gyre.col;
  look.core = BDEF.gyre.core;
  /* (coming back from up the line, it grows out of the haze) */
  asBoss(b, () => drawGyre(b, o.way && !o.side ? Math.min(1, o.t / 0.9) : 1));
  /* (dust off the ground behind it) */
  if (!PS.calm && !(o.way && o.t > 4.3)) {
    const m = new Solid((p) => p);
    for (let k = 0; k < 5; k++) {
      const u = (b.t * 1.3 + k / 5) % 1;
      m.glow([X(b.z) + b.ox + Math.sin(k * 2.4) * BALL * S * 0.5, Y(b.z) + b.oy - BALL * S * (0.95 - u * 0.25), b.z - BALL * S * (0.3 + u)], (5 + u * 12) * S, '#c8a878', 0.22 * (1 - u));
    }
    m.paint();
  }
  [look.col, look.core] = was;
}
