/* The Ice caves' ice: stalactites, stalagmites and what comes down in the cave-in (game/caveIce.ts). */
import { F, FAR, H, HIT, W } from '../config';
import { caveWay, CHUNKS, chunkAt, FOOT, LUMP, middle, roofAt, rootOf } from '../game/caveIce';
import { X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { CaveIce, V3 } from '../types';
import { cs, toScr } from './camera';
import { lump } from './ice';
import { seams, Solid } from './solid';

const ICE = '#a9a4ff',
  DEEP = '#6f78ff',
  WHITE = '#e2dfff';

/** a tapering spike of ice in three lengths with ridges round it, d: which way it points */
function icicle(q: CaveIce, r: number, d: 1 | -1, fine: boolean) {
  const at = rootOf(q),
    b = q.bit,
    lost = b ? 1 - Math.max(0, b.hp) / b.max : 0,
    m = new Solid((p) => [at[0] + p[0], at[1] + p[1] * d, at[2] + p[2]], !!b && b.hit > 0),
    bend = (k: number): V3 => [Math.sin(q.a) * k * k * 1.6, q.h * k, Math.cos(q.a) * k * k * 1.6],
    K = [0, 0.3, 0.68, 1],
    R = [r, r * 0.66, r * 0.34, 0.06];
  for (let i = 0; i < 3; i++) m.tube(bend(K[i]), bend(K[i + 1]), R[i], R[i + 1], 7, i === 2 ? WHITE : i ? ICE : DEEP, { dark: 0.12, lit: 0.36 + i * 0.09, det: fine && i < 2 ? seams(0.4, 0.75) : undefined });
  /* smaller ones grown round its root */
  if (fine)
    for (let i = 0; i < 3; i++) {
      const a = q.a + i * 2.1,
        o: V3 = [Math.cos(a) * r * 0.95, 0, Math.sin(a) * r * 0.95];
      m.tube(o, [o[0] * 1.25, q.h * (0.26 + 0.1 * Math.sin(q.a + i * 3)), o[2] * 1.25], r * 0.36, 0.05, 5, i % 2 ? ICE : WHITE, { dark: 0.14, lit: 0.5 });
    }
  if (lost > 0) for (let i = 0; i < 4; i++) m.lines([[bend(0.1 + i * 0.12), [Math.cos(q.a + i * 2) * r * 0.8, q.h * (0.2 + i * 0.13), Math.sin(q.a + i * 2) * r * 0.8]]], HIT, 1.4, Math.min(1, lost + 0.2), 0.1);
  m.paint();
}
function aimed(q: CaveIce, r: number) {
  const b = q.bit;
  if (!b || b.gone) return;
  const c = cs(X(q.z) + q.x, Y(q.z) + middle(q), q.z);
  if (c[2] < 4) return void (b.sx = null);
  [b.sx, b.sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
  b.sr = Math.max(9, (r * F) / c[2]);
  b.cz = c[2];
}

/** one broken piece: a chunk of the spike, snapped off rough at both ends */
function chunk(m: Solid, p: V3, r: number, a: number, i: number) {
  const x: V3 = [Math.cos(a) * r, Math.sin(a) * r * 0.8, Math.sin(a * 0.7 + i) * r * 0.8],
    k = i % 3 ? 0.75 : 0.3;
  m.tube([p[0] - x[0], p[1] - x[1], p[2] - x[2]], [p[0] + x[0], p[1] + x[1], p[2] + x[2]], r * 0.8, r * k, 5, [ICE, WHITE, DEEP][i % 3], { dark: 0.14, lit: 0.48 });
}
/** gone to pieces: they tumble down, bounce once and lie there, in a puff of ice dust */
function pieces(q: CaveIce) {
  const m = new Solid((p) => [X(q.z) + p[0], Y(q.z) + p[1], q.z + p[2]]),
    t = q.crum!.t;
  for (let i = 0; i < CHUNKS; i++) {
    const { p, r, a } = chunkAt(q, i);
    chunk(m, p, r, a, i);
    /* (dust, thinning out as it settles) */
    const d = Math.max(0, 1 - t / 1.3);
    if (d && i % 3 === 0) m.glow([p[0], p[1] + t * 1.5, p[2]], r * (2.2 + t * 3), '#c9c6ff', 0.3 * d);
  }
  m.paint();
}
/** what's left on the roof where a stalactite broke off, and the crumbs that came down with it */
function stump(q: CaveIce) {
  const m = new Solid((p) => [X(q.z) + q.x + p[0], Y(q.z) + p[1], q.z + p[2]]),
    r = 2.7 * q.s,
    top = roofAt(q.x, q.z) + 2,
    low = top - q.h * 0.16;
  m.tube([0, top, 0], [0, low, 0], r, r * 0.82, 7, DEEP, { dark: 0.12, lit: 0.36 });
  for (let i = 0; i < 4; i++) {
    const a = q.a + i * 1.6;
    m.tube([Math.cos(a) * r * 0.5, low + 0.2, Math.sin(a) * r * 0.5], [Math.cos(a) * r * 0.55, low - 1 - (i % 2) * 0.9, Math.sin(a) * r * 0.55], r * 0.3, 0.05, 4, i % 2 ? WHITE : ICE, { dark: 0.14, lit: 0.5 });
  }
  const t = q.fall! + (q.crum?.t ?? 0);
  if (t < 2) for (let i = 0; i < 9; i++) {
    const u = Math.max(0, t - i * 0.05),
      a = q.a * 3 + i * 2.4,
      y = low - 14 * u * u,
      o = r * 0.8 + u * (1 + (i % 3));
    if (y > -4.6) chunk(m, [Math.cos(a) * o, y, Math.sin(a) * o], 0.35 + (i % 3) * 0.16, PS.calm ? i : i + u * 5, i);
  }
  m.paint();
}

export function caveScenery(): [number, () => void][] {
  const V = G.L.cav;
  if (!V || G.af) return [];
  const way = caveWay();
  return V.ice
    .filter((q) => (!q.bit?.gone || q.crum) && q.z > G.z - 14 && q.z < G.z + FAR && !(q.k === 'rock' && q.fall == null))
    .map((q) => [
      q.z - G.z,
      () => {
        const fine = q.z - G.z < 130;
        if (q.k === 'tite' && q.fall != null) stump(q);
        if (q.crum) return pieces(q);
        if (q.k === 'rock') {
          aimed(q, LUMP * q.s);
          const [x, y, z] = rootOf(q);
          lump([x, y, z], LUMP * q.s, q.a + (PS.calm || q.down ? 0 : (q.fall ?? 0) * 2.4), (q.bit?.hit ?? 0) > 0, false);
        } else {
          aimed(q, q.k === 'mite' ? FOOT * 1.1 : 3.4 * q.s);
          icicle(q, (q.k === 'mite' ? FOOT : 2.7) * q.s, q.k === 'mite' ? 1 : -1, fine);
        }
        if (q === way) arrow(q);
      },
    ]);
}
/** chevrons over what's in your way, pointing to the side with room */
function arrow(q: CaveIce) {
  const s = q.x > 0 ? -1 : 1,
    at: V3 = [X(q.z) + q.x, Y(q.z) + 2.4, q.z - 4],
    m = new Solid((p) => [at[0] + p[0], at[1] + p[1], at[2]]);
  m.lines([0, 1, 2].map((i): V3[] => {
    const x = s * (3.4 + i * 1.9);
    return [[x, 1.3, 0], [x + s * 1.3, 0, 0], [x, -1.3, 0]];
  }), '#ffd23d', 2.6, 1, 0.3);
  m.paint();
}
