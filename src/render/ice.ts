/* The Frozen moon: the Icebreaker, the arches and spires of ice, the boulders and shards thrown at you, and the
   planet the moon goes round. */
import { F, FAR, H, HIT, NEAR, W } from '../config';
import { ctx } from '../dom';
import { bWorld } from '../game/bossShape';
import { archAt, cracked, downBy, holds, iceDrop, iceFoot, PARTS } from '../game/iceArchShape';
import { iceTorn, U, UP } from '../game/iceShape';
import { isMoon } from '../level/moon';
import { groundAt, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Boss, Bullet, IceBit, IceForm, V3 } from '../types';
import { C, cs, toScr } from './camera';
import { shadow } from './bossMil';
import { seams, Solid } from './solid';
import { XENO } from './xenoCraft';

let ICE = '#a9a4ff',
  WHITE = '#e2dfff',
  DEEP = '#8d92ff',
  CRACK = '#ff62c8';
/** the Hive city's bridges are bone (until told otherwise) */
export function tint(bone: boolean) {
  [ICE, WHITE, DEEP, CRACK] = bone ? ['#d9cfae', '#efe6c8', '#a58fc4', '#ffb13d'] : ['#a9a4ff', '#e2dfff', '#8d92ff', '#ff62c8'];
}

/** in its fight, on its way in, and on its card */
export function drawIce(b: Boss, fade: number) {
  const m = new Solid((p) => bWorld(-p[0] * U, p[1] * U - UP, -p[2] * U, 0), b.core.hit > 0 && iceTorn(b) > 0.5, fade),
    chg = b.chg ?? 0,
    far = b.d > 330;
  shadow(-27, 27, -52, 36, -UP + 0.1, fade);
  XENO.icebreaker.draw(m, PS.calm ? 0.6 : b.t, {
    fine: far ? 0 : 2,
    open: chg ? 1 - Math.min(1, chg / 1.2) : iceTorn(b) ? 1 : 0.2,
    gone: (i) => !!b.segs[i]?.gone,
    hit: (i) => (b.segs[i]?.hit ?? 0) > 0,
    yaw: -(b.segs[4]?.yw ?? 0),
    roll: (b.mv?.[1] ?? 0) * 0.12,
    torn: iceTorn(b),
  });
  m.heart();
  m.paint();
}

/** a rough lump of ice, turning over */
export function lump(at: V3, r: number, t: number, hit = false, lure = true) {
  const c = Math.cos(t * 2.1),
    s = Math.sin(t * 2.1),
    m = new Solid((p) => [at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] + p[2] * c - p[0] * s], hit),
    ring = (y: number, w: number, o: number) => Array.from({ length: 7 }, (_, i): V3 => {
      const a = (i / 7) * 6.283 + o,
        q = r * w * (0.86 + 0.2 * Math.sin(i * 2.7 + o * 5));
      return [Math.cos(a) * q, y * r, Math.sin(a) * q];
    }),
    R = [ring(-0.85, 0.45, 0), ring(-0.2, 1, 0.4), ring(0.45, 0.86, 0.8), ring(0.95, 0.3, 1.2)];
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 7; i++) {
      const n = (i + 1) % 7;
      m.face([R[j][i], R[j][n], R[j + 1][n], R[j + 1][i]], [0, 0, 0], (i + j) % 3 ? ICE : WHITE, { dark: 0.16, lit: 0.5 });
    }
  m.face(R[3], [0, 0, 0], WHITE, { lit: 0.5 });
  m.face(R[0], [0, 0, 0], ICE, { lit: 0.3 });
  if (lure) m.glow([0, 0, 0], r * 1.7, '#ff62c8', 0.3);
  m.paint();
}
/** a boulder or a shard on its way to you */
export function drawIceShot(o: Bullet) {
  if (o.ice === 1) return lump([o.x, o.y, o.z], 3.6, PS.calm ? 0.5 : o.t, o.hit > 0);
  const n = Math.hypot(o.vx, o.vy, o.vz) || 1,
    f: V3 = [o.vx / n, o.vy / n, o.vz / n],
    r: V3 = [-f[2], 0, f[0]],
    m = new Solid((p) => [o.x + r[0] * p[0] + f[0] * p[2], o.y + p[1] + f[1] * p[2], o.z + r[2] * p[0] + f[2] * p[2]], o.hit > 0);
  m.tube([0, 0, -2.6], [0, 0, 0.6], 0.25, 0.8, 5, ICE, { dark: 0.2, lit: 0.5 });
  m.tube([0, 0, 0.6], [0, 0, 3], 0.8, 0.05, 5, WHITE, { dark: 0.24, lit: 0.55 });
  m.glow([0, 0, 1], 2.2, '#ff62c8', 0.5);
  m.paint();
}

/** arches over the way, spires out in the snow, and the ridges the Icebreaker goes through */
export function iceScenery(): [number, () => void][] {
  if (!isMoon(G.sector) || !G.L.moon || G.af) return [];
  const out: [number, () => void][] = G.L.moon.ice
    .filter((q) => q.z > G.z - 24 && q.z < G.z + FAR)
    .map((q) => [
      q.z - G.z,
      () => {
        if (q.k === 'arch') arch(q, q.z - G.z < 170);
        else cluster(q);
      },
    ]);
  for (const q of G.wid?.ridge ?? [])
    if ((q.t ?? 0) < 1.4) out.push([q.z - G.z, () => {
      const y = q.y ?? Y(q.z) + groundAt(q.z);
      if (q.t == null) return spires([q.x, y - 2, q.z], q.s * 1.5, q.a, false);
      /* (breaking up: lumps of it thrown out and falling) */
      for (let i = 0; i < 5; i++) {
        const a = q.a + i * 1.256,
          u = q.t * 34;
        lump([q.x + Math.cos(a) * u, y + 14 + i * 4 + q.t * 34 - q.t * q.t * 44, q.z + Math.sin(a) * u * 0.6], (5 + (i % 3) * 2) * (1 - q.t / 1.6), q.t * 3 + i);
      }
    }]);
  return out;
}
/** one crystal: six sided, leaning, with a cut tip */
export function crystal(m: Solid, b: V3, top: V3, r: number, fine: boolean, i: number, hot = false) {
  const mid: V3 = [b[0] + (top[0] - b[0]) * 0.72, b[1] + (top[1] - b[1]) * 0.72, b[2] + (top[2] - b[2]) * 0.72];
  m.tube(b, mid, r, r * 0.78, 6, hot ? HIT : i % 2 ? ICE : '#6f78ff', { dark: 0.1, lit: 0.44, det: fine ? seams(0.4) : undefined });
  m.tube(mid, top, r * 0.78, 0.05, 6, hot ? HIT : WHITE, { dark: 0.14, lit: 0.56 });
}
/** one that can be shot: it glows gold inside if there's something in it, cracks as it's hit, then shatters down to its stumps */
function cluster(q: IceForm) {
  const at = iceFoot(q),
    b = q.bits?.[0],
    s = q.s;
  if (q.fall != null) {
    const m = new Solid((p) => [at[0] + p[0], at[1] + p[1], at[2] + p[2]]);
    for (let i = 0; i < 6; i++) {
      const g = q.a + i * 1.05,
        d = i ? 6.5 * s : 0;
      m.tube([Math.cos(g) * d, -3, Math.sin(g) * d], [Math.cos(g) * d * 1.1, (i ? 2 : 4.5) * s, Math.sin(g) * d * 1.1], (i ? 2.6 : 4.6) * s, (i ? 1.4 : 2) * s, 6, i % 2 ? ICE : DEEP, { dark: 0.1, lit: 0.42 });
    }
    shards(m, [[0, 24 * s, 0], [0, 12 * s, 0], [5 * s, 9 * s, 0], [-5 * s, 9 * s, 0], [0, 7 * s, 5 * s]], 4 * s, q.fall, q.a, [0, 10 * s, 0]);
    return m.paint();
  }
  spires(at, s, q.a, q.z - G.z < 170, !!b && b.hit > 0);
  if (holds(q)) {
    const m = new Solid((p) => p);
    m.glow([at[0], at[1] + 13 * s, at[2]], 9 * s, '#ffc24a', 0.5 + (PS.calm ? 0 : 0.14 * Math.sin(performance.now() / 420)), 12);
    m.paint();
  }
  if (b) spot(b, [at[0], at[1] + 13 * s, at[2]], s * 1.7);
}
function spires(at: V3, s: number, a: number, fine: boolean, hot = false) {
  const m = new Solid((p) => [at[0] + p[0] * s, at[1] + p[1] * s, at[2] + p[2] * s]);
  for (let i = 0; i < 6; i++) {
    const q = a + i * 1.05,
      h = i ? 13 + 9 * Math.abs(Math.sin(a * 3 + i * 2.2)) : 34,
      d = i ? 6.5 : 0;
    crystal(m, [Math.cos(q) * d, -3, Math.sin(q) * d], [Math.cos(q) * (d + h * 0.3), h, Math.sin(q) * (d + h * 0.25)], i ? 2.6 : 4.6, fine, i, hot);
  }
  m.paint();
}
/** where a piece can be aimed at */
export function spot(b: IceBit, at: V3, s: number) {
  if (b.gone) return;
  const v = cs(...at);
  if (v[2] < NEAR * 2) return;
  [b.sx, b.sy] = toScr(W / 2 + (v[0] / v[2]) * F, H / 2 - (v[1] / v[2]) * F);
  b.sr = Math.max(8, (5.6 * s * F) / v[2]);
  b.cz = v[2];
}
/** ice (or bone) blown apart t seconds ago: sharp pieces thrown outward, never up, that rain down and dwindle. from: where each group of them starts;
    foot: how high the ground is there; mid: what they're thrown away from */
export function shards(m: Solid, from: V3[], size: number, t: number, seed: number, mid: V3, foot = 0, cols: string[] = [WHITE, ICE, DEEP]) {
  const LAST = 1.7;
  if (t > LAST) return;
  const N = (a: number, b: number) => { const w = Math.sin(a * 91.7 + b * 37.3 + seed * 11) * 9341.7; return w - Math.floor(w); };
  from.forEach((c, i) => {
    for (let j = 0; j < 5; j++) {
      const k = i * 5 + j,
        dx = c[0] - mid[0] + (N(k, 1) - 0.5) * 12,
        dz = c[2] - mid[2] + (N(k, 2) - 0.5) * 14,
        d = Math.hypot(dx, dz) || 1,
        go = (9 + 20 * N(k, 3)) * (1 - Math.exp(-t * 1.7)) / 1.7,
        r = size * (0.35 + 0.65 * N(k, 4)) * Math.min(1, (LAST - t) / 0.8),
        y = c[1] + (N(k, 5) - 0.5) * size * 2 - downBy(t) * (0.55 + 0.45 * N(k, 6));
      if (y < foot || r < 0.08) continue;
      const p: V3 = [c[0] + (dx / d) * go, y, c[2] + (dz / d) * go],
        g = N(k, 7) * 6.3 + (PS.calm ? 0 : t * (3 + 4 * N(k, 8)) * (j % 2 ? 1 : -1)),
        e = g * 0.7 + k,
        l = r * 1.7,
        q: V3 = [Math.cos(g) * Math.cos(e) * l, Math.sin(g) * l, Math.sin(e) * Math.cos(g) * l],
        col = cols[k % cols.length];
      /* (a splinter: thick in the middle, sharp at both ends) */
      m.tube([p[0] - q[0], p[1] - q[1], p[2] - q[2]], p, 0.05, r * 0.62, 4, col, { dark: 0.16, lit: 0.55 });
      m.tube(p, [p[0] + q[0], p[1] + q[1], p[2] + q[2]], r * 0.62, 0.05, 4, col, { dark: 0.12, lit: 0.48 });
    }
    /* the burst itself: a pale cloud, gone in a moment */
    if (t < 0.6) m.glow(c, size * (1.6 + t * 9), '#cfcdff', 0.4 * (1 - t / 0.6));
  });
}
/** a rough, sharp-edged rock (of ice, or of whatever colour) */
export function boulder(m: Solid, at: V3, r: number, turn: number, i: number, hit: boolean, own?: string) {
  const [c, s, g, h] = [Math.cos(turn), Math.sin(turn), Math.cos(turn * 0.7 + i), Math.sin(turn * 0.7 + i)],
    P = (x: number, y: number, z: number): V3 => {
      const [X1, Y1] = [x * c - y * s, x * s + y * c];
      return [at[0] + (X1 * g + z * h) * r, at[1] + Y1 * r * 0.8, at[2] + (z * g - X1 * h) * r];
    },
    ring = (y: number, w: number, o: number) => Array.from({ length: 5 }, (_, n): V3 => {
      const a = (n / 5) * 6.283 + o,
        k = w * (0.8 + 0.3 * Math.sin(n * 2.7 + i * 1.9 + o));
      return P(Math.cos(a) * k, y, Math.sin(a) * k);
    }),
    lo = ring(-0.6, 0.72, 0),
    mid = ring(0.05, 1, 0.5),
    hi = ring(0.7, 0.6, 1.1),
    col = hit ? HIT : own ? own : i % 3 === 0 ? WHITE : i % 3 === 1 ? ICE : DEEP;
  for (const [u, v] of [[lo, mid], [mid, hi]])
    for (let n = 0; n < 5; n++) m.face([u[n], u[(n + 1) % 5], v[(n + 1) % 5], v[n]], at, col, { dark: 0.14, lit: 0.5 });
  m.face(hi, at, col, { dark: 0.2, lit: 0.55 });
  m.face(lo, at, col, { dark: 0.1, lit: 0.3 });
}

/** an arch: whole, then cracked and shedding its icicles, then blown apart */
export function arch(q: IceForm, fine: boolean) {
  const at = iceFoot(q),
    s = q.s,
    c = cracked(q),
    W3 = (p: V3): V3 => [at[0] + p[0], at[1] + p[1], at[2] + p[2]],
    m = new Solid(W3),
    P = (k: number) => archAt(q, k),
    r = (k: number) => (6.4 - 3 * Math.sin(Math.PI * k)) * s;
  for (let i = 0; i < PARTS; i++) {
    const b = q.bits?.[i],
      foot = i === 0 || i === PARTS - 1,
      mid = P((i + 0.5) / PARTS);
    if (b) b.sx = null;
    if (q.fall != null && !foot) {
      const t = iceDrop(q, i).t;
      if (t > 0) {
        shards(m, [P((i + 0.25) / PARTS), P((i + 0.75) / PARTS)], 3.4 * s, t, q.a + i, P(((q.from ?? 4) + 0.5) / PARTS));
        continue;
      }
    }
    if (q.fall != null && !foot) {
      m.tube(P(i / PARTS), P((i + 1) / PARTS), r(i / PARTS), r((i + 1) / PARTS), 7, i % 2 ? ICE : DEEP, { dark: 0.1, lit: 0.44, det: fine ? seams(0.35, 0.7) : undefined });
    } else {
      const lost = b ? 1 - Math.max(0, b.hp) / b.max : 0,
        k = q.fall != null ? 1 : 1 - lost * 0.3;
      m.tube(P(i / PARTS), P((i + (q.fall != null ? 0.75 : 1)) / PARTS), r(i / PARTS) * k, r((i + 1) / PARTS) * k * (q.fall != null ? 0.55 : 1), 7, b && b.hit > 0 ? HIT : i % 2 ? ICE : DEEP, { dark: 0.09, lit: 0.42, det: fine && i % 2 ? seams(0.35, 0.7) : undefined });
      /* cracks, spreading as it takes more */
      if (c > 0 && q.fall == null)
        for (let j = 0; j < Math.ceil(c * 3); j++) {
          const w = r(i / PARTS) * 1.02,
            a = q.a + i * 2.3 + j * 2.1,
            e = P(i / PARTS),
            f = P((i + 1) / PARTS);
          m.lines([[0, 0.3, 0.55, 1].map((u, n): V3 => {
            const g = a + (n % 2 ? 0.35 : -0.25);
            return [e[0] + (f[0] - e[0]) * u + Math.cos(g) * w * 0.7, e[1] + (f[1] - e[1]) * u + Math.sin(g) * w * 0.7, e[2] + (f[2] - e[2]) * u - Math.abs(Math.sin(g * 1.7)) * w];
          })], CRACK, 1.6, 0.35 + 0.6 * c, 3);
        }
    }
    if (b) spot(b, W3(mid), s);
  }
  /* icicles along the underside, well above your head: the first hit shakes them loose */
  if (q.fall == null)
    for (let i = 2; i < 8; i++) {
      const p = P((i + 0.5) / 10),
        t = Math.max(0, (q.shed ?? 0) - i * 0.07),
        y = p[1] - 12 * t * t,
        l = (5 + 4 * Math.abs(Math.sin(q.a + i * 1.9))) * s;
      if (y - l < 0) continue;
      m.tube([p[0], y - 2 * s, p[2]], [p[0], y - 3 * s - l, p[2]], 1.1 * s, 0.05, 5, WHITE, { dark: 0.16, lit: 0.55 });
    }
  m.paint();
}

/** the planet: bearing, height, size, and the ring's tilt */
export const PLANET = { b: 0.42, up: 0.36, r: 0.3, tilt: -0.32 } as const;
/** its bands: how far up or down it, and how bright */
export const BANDS: [number, string][] = [[-0.72, '#2a2a78'], [-0.42, '#4b4bc0'], [-0.18, '#2f2f8c'], [0.1, '#6a5ed6'], [0.34, '#3a3aa6'], [0.62, '#27276e']];
export function planet(hy: number) {
  const rel = Math.atan2(Math.sin(PLANET.b - C.yaw), Math.cos(PLANET.b - C.yaw));
  if (Math.abs(rel) > 1.25) return;
  const x = W / 2 + Math.tan(rel) * F,
    y = hy - Math.tan(PLANET.up) * F,
    R = PLANET.r * F,
    c = Math.cos(PLANET.tilt),
    s = Math.sin(PLANET.tilt);
  /* (nothing of it below the horizon) */
  ctx.save();
  ctx.beginPath();
  ctx.rect(-W, -H * 3, W * 3, hy + H * 3);
  ctx.clip();
  const ring = (near: boolean) => {
    for (const [k, col, lw] of [[1.5, '#8d86e8', 5], [1.72, '#5e58b8', 9], [1.98, '#a49cf5', 2]] as const) {
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(x, y, R * k, R * k * 0.2, PLANET.tilt, near ? 0 : Math.PI, near ? Math.PI : Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  ring(false);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, R, 0, 6.2832);
  ctx.clip();
  ctx.fillStyle = '#15153f';
  ctx.fillRect(x - R, y - R, R * 2, R * 2);
  ctx.translate(x, y);
  ctx.transform(c, s, -s, c, 0, 0);
  for (const [v, col] of BANDS) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(0, v * R, R * 1.05, R * 0.11, 0, 0, 6.2832);
    ctx.fill();
  }
  /* (its night side) */
  const g = ctx.createLinearGradient(-R, -R * 0.4, R, R * 0.5);
  g.addColorStop(0, '#00000000');
  g.addColorStop(0.45, '#04041a55');
  g.addColorStop(1, '#02020cf2');
  ctx.fillStyle = g;
  ctx.fillRect(-R * 1.1, -R * 1.1, R * 2.2, R * 2.2);
  ctx.restore();
  ctx.strokeStyle = '#a8a2ff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x, y, R, 0, 6.2832);
  ctx.stroke();
  ring(true);
  ctx.restore();
}
