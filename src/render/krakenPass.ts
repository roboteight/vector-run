/* The Kraken on its way (game/krakenPass.ts): its shadow or itself, its arms reaching up out of the water, and the boats it smashes. */
import { BDEF, look } from '../game/bossShape';
import { WATER } from '../game/eel';
import { asBoss } from '../game/orb';
import { X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { V3 } from '../types';
import { drawKraken } from './bossKraken';
import { BOATS, boatAtSea } from './boats';
import { C } from './camera';
import { rec } from './record';
import { Solid } from './solid';

const BLUE = '#2f8dff',
  PINK = '#ff4a9d';
type Kr = NonNullable<typeof G.kr>;
function arm(m: Solid, a: Kr['tips'][number], C: string) {
  const { base: p, tip: t, h } = a,
    /* up out of the water, over in an arch, and down to its tip */
    at = (u: number): V3 => {
      const w = 1 - u,
        k = [w * w * w, 3 * w * w * u, 3 * w * u * u, u * u * u],
        q: V3[] = [[p[0], p[1] - 2, p[2]], [p[0], p[1] + h * 1.1, p[2]], [(p[0] + t[0]) / 2, Math.max(p[1], t[1]) + h * 0.5, (p[2] + t[2]) / 2], t];
      return [0, 1, 2].map((i) => q.reduce((s, c, j) => s + c[i] * k[j], 0)) as V3;
    },
    N = rec.on ? 7 : 9,
    P = Array.from({ length: N + 1 }, (_, i) => at(i / N)),
    r = (i: number) => 3.3 * (1 - (i / N) * 0.72);
  for (let i = 0; i < N; i++) {
    if (P[i][1] < p[1] - 1 && P[i + 1][1] < p[1] - 1) continue;
    const c = P[i],
      d = P[i + 1],
      m1: V3 = [c[0] + (d[0] - c[0]) * 0.88, c[1] + (d[1] - c[1]) * 0.88, c[2] + (d[2] - c[2]) * 0.88];
    m.tube(c, m1, r(i), r(i + 1), 6, i % 2 ? BLUE : C, { dark: 0.12, lit: 0.42, lw: 1.2 });
    m.tube(m1, d, r(i + 1) * 0.8, r(i + 1) * 0.8, 5, PINK, { dark: 0.12, lit: 0.46 });
  }
  const e = P[N],
    f = P[N - 1];
  for (const s of [-1, 0, 1]) m.tube(e, [e[0] + (e[0] - f[0]) * 0.9 + s * 2, e[1] + (e[1] - f[1]) * 0.9 - 0.8, e[2] + (e[2] - f[2]) * 0.9 + s], 0.9, 0.08, 4, look.core, { lit: 0.55, bias: 2 });
  m.lines([Array.from({ length: 13 }, (_, i): V3 => [p[0] + Math.cos(i * 0.5236) * 5, p[1] + 0.8, p[2] + Math.sin(i * 0.5236) * 5])], '#cfffff', 1.3, 0.6, 1);
}
function boat(q: Kr['boats'][number]) {
  const s = q.hit ?? 0,
    broke = q.hit != null,
    /* (stern first, and gone in a couple of seconds) */
    a = broke ? Math.min(1.25, s * 1.1) : 0.05,
    down = broke ? s * s * 2.6 : 0,
    x0 = X(q.z) + q.x,
    y0 = Y(q.z) + WATER + 0.3,
    ca = Math.cos(a),
    sa = Math.sin(a),
    K = 1.8;
  if (s < 2.6)
    boatAtSea(q.k, BOATS[q.k].col, rec.on || q.z - C.z < 110 ? 2 : 1, PS.calm ? 0.7 : G.kr!.t, 'civ', ([x, y, z]) => [x0 + x * K, y0 + (y * ca + z * sa) * K - down, q.z + (z * ca - y * sa) * K], () => 0, K);
  if (!broke) return;
  /* what's left floats: broken panels, and smoke off the water */
  const m = new Solid((p) => [x0 + p[0], y0 + p[1], q.z + p[2]]);
  for (let i = 0; i < 7; i++) {
    const g = i * 2.4,
      r = 2 + Math.min(1, s * 1.6) * (3 + (i % 3) * 2.4),
      y = Math.max(0, 9 * s * (1 + (i % 2) * 0.4) - 12 * s * s) + 0.2 + (PS.calm ? 0 : Math.sin(s * 2 + i) * 0.2),
      x = Math.cos(g) * r,
      z = Math.sin(g) * r;
    m.box([x - 0.9, x + 0.9, z - 0.5 - (i % 2), z + 0.5 + (i % 2)], y, y + 0.35, BOATS[q.k].col, { dark: 0.16, lit: 0.44 });
  }
  if (s < 3) for (let i = 0; i < 4; i++) m.glow([Math.sin(i * 2) * 2, 1 + i * 1.6 + s * 2, Math.cos(i * 2) * 2], 3 + i * 1.3, i < 2 ? '#ff8a2a' : '#7a6a60', 0.55 * (1 - s / 3));
  m.paint();
}
export function drawKrak() {
  const o = G.kr;
  if (!o || !o.b.z) return;
  const b = o.b,
    was = [look.col, look.core] as const;
  look.col = BDEF.kraken.col;
  look.core = BDEF.kraken.core;
  const far = o.boats.filter((q) => q.z >= b.z),
    near = o.boats.filter((q) => q.z < b.z && q.z > C.z + 6);
  const body = b.dv !== 'under';
  if (!body) asBoss(b, () => drawKraken(b, o.fade));
  far.sort((p, q) => q.z - p.z).forEach(boat);
  if (body) asBoss(b, () => drawKraken(b, o.kind === 'arrive' ? o.fade : 1));
  if (o.tips.length) {
    const m = new Solid((p) => p);
    for (const a of o.tips) arm(m, a, look.col);
    m.paint();
  }
  near.sort((p, q) => q.z - p.z).forEach(boat);
  [look.col, look.core] = was;
}
/** how near its nearest part is (so the water it's on is drawn first) */
export const krakDepth = () => {
  const o = G.kr!;
  return o.kind === 'arrive' ? o.b.z - C.z : Math.min(o.b.z - 46 * (o.b.S || 1), ...o.boats.filter((q) => q.z > C.z + 6).map((q) => q.z - 8)) - C.z;
};
