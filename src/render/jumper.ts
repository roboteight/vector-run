/* A jumper: the figure who throws himself at you off a rooftop, charges strapped to his chest. */
import { ECOL } from '../config';
import { X, Y } from '../level/track';
import { S } from '../settings';
import type { Enemy } from '../types';
import { hidden } from './hide';
import { louvres, Solid } from './solid';

const RED = '#ff3b4d';

export function drawJumper(e: Enemy) {
  const wx = X(e.z) + e.ox,
    wy = Y(e.z) + e.oy,
    k = e.km,
    fly = k?.ph === 'fly',
    t = S.calm ? 0 : e.t,
    sw = k?.ph === 'run' ? Math.sin(t * 14) : 0,
    tilt = fly ? 1.1 : 0.1,
    c = S.pal === 'bone' ? '#ffffff' : ECOL.kami,
    s = 1.15;
  if (hidden(wx, wy + 1, e.z)) {
    e.sx = null;
    return;
  }
  /* (leaning into it: head toward you as he flies) */
  const m = new Solid((p) => [wx + p[0] * s, wy + (p[1] * Math.cos(tilt) + p[2] * Math.sin(tilt)) * s, e.z + (p[2] * Math.cos(tilt) - p[1] * Math.sin(tilt)) * s], e.hit > 0);
  m.block([-0.55, 0.55, -0.35, 0.35], 0, [-0.8, 0.8, -0.4, 0.4], 1.5, c, { dark: 0.12 }, { back: louvres(0.2, 0.8, 0.2, 0.8, 3), front: louvres(0.2, 0.8, 0.2, 0.8, 3) });
  m.box([-0.35, 0.35, -0.35, 0.3], 1.65, 2.35, c, { lit: 0.5 });
  m.lines([[[-0.3, 2.05, -0.38], [0.3, 2.05, -0.38]]], RED, 2.4, 1, 0.5);
  for (const d of [-1, 1]) {
    m.lines(
      [
        fly ? [[d * 0.8, 1.4, 0], [d * 1.7, 1.9, 0], [d * 2.5, 2.5, -0.2]] : [[d * 0.8, 1.4, 0], [d * 1.1, 0.7, sw * d * 0.6], [d * 0.9, 0.3, sw * d]],
        [[d * 0.35, 0, 0], [d * 0.45, -0.9, fly ? 0.3 : sw * d * 0.7], [d * 0.45, -1.7, fly ? 0.7 : sw * d * -0.3]],
      ],
      c,
      2.6,
    );
    /* the charges on his chest */
    m.tube([d * 0.35, 0.3, -0.5], [d * 0.35, 1.2, -0.5], 0.2, 0.2, 6, '#ff5a3d', { lit: 0.6, bias: 0.5 });
  }
  const u = fly ? Math.min(1, k!.t / 1.9) : 0;
  m.glow([0, 0.8, -0.6], 1.5 + u * 2.5, '#ff5a3d', S.calm ? 0.6 : 0.45 + 0.4 * Math.sin(e.t * (8 + u * 26)), 1);
  if (fly) m.glow([0, -1.8, 0.6], 2, '#ffb347', 0.7);
  m.paint();
}
