/* The Devourer (game/worm.ts), on the rail and in its fight: its body along the line its head has taken, cut off where the sand covers it, the
   ridge it pushes up when it's under, and the sand it throws as it breaks out. And what stands about in the Dune sea: ribs and wrecks. */
import { F, FAR, H, W } from '../config';
import { look } from '../game/bossShape';
import { along, headUp, K, MID, mouth, newWorm, rear, RINGS, SEGS, shows, wide, type Worm } from '../game/wormShape';
import { dune, isDunes } from '../level/dunes';
import { groundAt, X, Y } from '../level/track';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Boss, Target, V3 } from '../types';
import { cs, toScr } from './camera';
import { louvres, seams, Solid } from './solid';
import { drawGiantWorm, XENO } from './xenoCraft';

const SAND = '#d98a3a',
  DUSTY = '#e6b878',
  TAU = 6.2832;

/** where a point on it is on the screen, for aiming at (nowhere, if it's behind you or under the sand) */
function spot(t: Target, p: V3, r: number, up: boolean) {
  t.sx = null;
  const c = cs(...p);
  if (!up || t.gone || c[2] < 14) return;
  [t.sx, t.sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
  t.sr = Math.max(12, (r * F) / c[2]);
  t.cz = c[2] - r;
}
/** its body; off: rings already broken; hot: the ones being hit */
function body(w: Worm, t: number, off: (i: number) => boolean, live: (i: number) => boolean, hot: (i: number) => boolean, fade = 1) {
  const o = w.sp[0],
    m = new Solid(
      (p) => {
        const x = o[0] + p[0] * K,
          z = o[2] + p[2] * K;
        /* (cut off level with the sand) */
        return [x, Math.max(w.g(x, z) - 0.4, o[1] + p[1] * K), z];
      },
      false,
      fade,
    ),
    near = Math.hypot(...cs(...o));
  m.size = K;
  const local = (k: number): V3 => {
    const p = along(w, k);
    return [(p[0] - o[0]) / K, (p[1] - o[1]) / K, (p[2] - o[2]) / K];
  };
  drawGiantWorm(m, local, PS.calm ? 0.6 : t, {
    open: w.jaw,
    fine: near < 230 ? 2 : 0,
    whole: true,
    bare: (i) => RINGS.includes(i) && off(RINGS.indexOf(i)),
    skip: (i) => !shows(w, i),
    head: w.sp[0][1] > w.g(o[0], o[2]) - 8,
  });
  /* the rings you can break, lit up all round */
  RINGS.forEach((s, i) => {
    if (off(i) || !live(i) || !shows(w, s, 0.2)) return;
    const a = along(w, (s + 0.5) / SEGS),
      b = along(w, (s + 0.9) / SEGS),
      d: V3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
      n = Math.hypot(...d) || 1,
      u: V3 = [d[0] / n, d[1] / n, d[2] / n],
      h = Math.hypot(u[0], u[2]) || 1,
      e: V3 = h > 0.05 ? [u[2] / h, 0, -u[0] / h] : [1, 0, 0],
      f: V3 = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]],
      r = wide(s) * 1.2,
      q = new Solid((p) => p, hot(i), fade),
      at = (g: number, k = 1): V3 => [0, 1, 2].map((j) => a[j] + (e[j] * Math.cos(g) + f[j] * Math.sin(g)) * r * k) as V3,
      pts = Array.from({ length: 21 }, (_, j) => at((j / 20) * TAU)).map((p): V3 => [p[0], Math.max(w.g(p[0], p[2]), p[1]), p[2]]);
    q.lines([pts], look.core, 3.4, 1, 6);
    for (let j = 0; j < 6; j++) q.glow(at((j / 6) * TAU), 6, look.core, 0.5 + 0.2 * Math.sin(t * 4 + j));
    q.paint();
  });
  m.paint();
}
/** the hump of sand it pushes along: only once the whole of it is under. (While any of its body still shows, a ridge running off on its own looks
    like a second worm.) It rises over half a second */
function ridge(w: Worm, t: number, fade = 1) {
  const now = performance.now() / 1000,
    dt = Math.min(0.1, now - (w.upT ?? now));
  w.upT = now;
  w.up = buried(w) ? Math.min(1, (w.up ?? 0) + dt * 2) : 0;
  const rise = w.up;
  if (rise <= 0) return;
  const m = new Solid((p) => p, false, fade),
    N = 9,
    cut = (i: number): V3[] => {
      const p = along(w, (i * 2.1) / SEGS),
        q = along(w, (i * 2.1 + 1) / SEGS),
        dx = p[0] - q[0],
        dz = p[2] - q[2],
        n = Math.hypot(dx, dz) || 1,
        k = Math.sin(((i + 0.6) / (N + 0.6)) * Math.PI) ** 0.7,
        r = 17 * k * (0.5 + 0.5 * rise),
        h = 9 * k * rise * (1 + (PS.calm ? 0 : 0.12 * Math.sin(t * 7 + i * 1.7)));
      return [-1, -0.45, 0.1, 0.55, 1].map((u, j): V3 => {
        const x = p[0] + (dz / n) * u * r,
          z = p[2] - (dx / n) * u * r;
        return [x, w.g(x, z) + [0, 0.75, 1, 0.6, 0][j] * h, z];
      });
    };
  if (!along(w, 0.02).every(Number.isFinite)) return;
  let a = cut(0);
  for (let i = 1; i <= N; i++) {
    const b = cut(i),
      mid = a[2];
    for (let j = 0; j < 4; j++) m.face([a[j], a[j + 1], b[j + 1], b[j]], [mid[0], mid[1] - 12, mid[2]], SAND, { dark: 0.08, lit: 0.3, two: true, det: (q) => [[q(0, 0.5), q(1, 0.4)]] });
    if (!PS.calm && i < 6) m.glow([b[2][0], b[2][1] + 3 + ((t * 9 + i * 3) % 7), b[2][2]], 9, DUSTY, 0.28 * rise);
    a = b;
  }
  m.paint();
}
/** sand thrown up where it breaks out or goes down */
function spray(l: { p: V3; t: number }[]) {
  if (!l.length) return;
  const m = new Solid((p) => p);
  for (const { p, t } of l) {
    const k = t / 1.8;
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4,
        r = 14 + (10 + (i % 5) * 7) * Math.sqrt(k),
        h = Math.sin(Math.min(1, k * 1.15) * Math.PI) * (16 + (i % 4) * 11);
      m.glow([p[0] + Math.cos(a) * r, p[1] + h, p[2] + Math.sin(a) * r], 11 + k * 12, DUSTY, 0.4 * (1 - k));
      if (i % 2) m.lines([[[p[0] + Math.cos(a) * r, p[1] + h, p[2] + Math.sin(a) * r], [p[0] + Math.cos(a) * r * 0.9, p[1] + h * 0.7, p[2] + Math.sin(a) * r * 0.9]]], SAND, 2, 1 - k, 2);
    }
  }
  m.paint();
}
const buried = (w: Worm) => !Array.from({ length: 24 }, (_, i) => i * 2).some((i) => shows(w, i));

/** on the rail */
export function drawWorm() {
  const o = G.wrm;
  if (!o || G.boss) return;
  /* (deep under the great dune while you're in its tunnel) */
  const c = G.L.bore;
  if (o.kind === 'ridge' && c && G.z > c[0] - 230 && G.z < c[1] - 40) return;
  const was = [look.col, look.core] as const,
    w = o.w,
    off = G.wormOff ?? [],
    find = (i: number) => o.tg.find((g) => (g as Target & { i: number }).i === i),
    t = performance.now() / 1000;
  look.col = SAND;
  look.core = '#ff5a2e';
  for (const g of o.tg as (Target & { i: number })[]) g.i < 0 ? spot(g, mouth(w), 15, w.jaw > 0.5 && o.go === 1) : spot(g, along(w, (RINGS[g.i] + 0.5) / SEGS), wide(RINGS[g.i]) * 1.1, shows(w, RINGS[g.i], 0.2));
  ridge(w, t);
  if (!buried(w)) body(w, t, (i) => off.includes(i), (i) => !!find(i) && !find(i)!.gone, (i) => (find(i)?.hit ?? 0) > 0);
  if (o.barge) {
    const b = o.barge,
      y = w.g(b.x, b.z),
      m = new Solid((p) => [b.x + p[2] * 2, y + p[1] * 2, b.z - p[0] * 2]);
    XENO.barge.draw(m, PS.calm ? 0.6 : t, { fine: 0 });
    m.paint();
  }
  spray(o.puffs);
  [look.col, look.core] = was;
}
/** how far off the nearest of it is, for painting it in among the scenery */
export const wormDepth = () => {
  const w = G.wrm!.w;
  let d = 1e9;
  for (let i = 0; i <= SEGS; i += 3) if (w.sp[i][1] > w.g(w.sp[i][0], w.sp[i][2]) - 20) d = Math.min(d, Math.max(8, cs(...w.sp[i])[2]));
  return d > 1e8 ? cs(...w.sp[0])[2] : d;
};
/** in its fight */
export function drawWormBoss(b: Boss, fade: number) {
  if (!b.wm) {
    /* (on its card in the viewer: reared up, facing you) */
    const y = Y(b.z) + b.oy - MID * b.S;
    b.wm = newWorm([X(b.z) + b.ox, y - 24, b.z + 30], () => y);
    b.card = 1;
  }
  const w = b.wm;
  if (b.card) {
    const y = w.g(0, 0);
    rear(w, [X(b.z) + b.ox, y, b.z + 30], Math.PI + 0.95, 1, 104, 74, PS.calm ? 0 : Math.sin(b.t * 0.9) * 8);
    w.jaw = b.open ? 1 : 0.15;
  }
  ridge(w, b.t, fade);
  if (!buried(w)) body(w, b.t, (i) => !!b.segs[i]?.gone, () => true, (i) => (b.segs[i]?.hit ?? 0) > 0, fade);
  spray(b.puffs ?? []);
}
export const wormSeat = (b: Boss) => {
  const w = b.wm!;
  b.segs.forEach((g) => spot(g, along(w, (RINGS[g.i] + 0.5) / SEGS), wide(RINGS[g.i]) * 1.1, shows(w, RINGS[g.i], 0.2)));
};
export const throatShut = (b: Boss) => !headUp(b);

/** giant ribs over the way, and wrecks half under the sand */
export function duneScenery(): [number, () => void][] {
  if (!isDunes(G.sector) || !G.L.sand || G.af) return [];
  return G.L.sand
    .filter((q) => q.z > G.z - 30 && q.z < G.z + FAR && (q.t ?? 0) < 1.7)
    .map((q) => [
      q.z - G.z,
      () => {
        const x = X(q.z) + q.x,
          bt = q.t ?? 0,
          /* (the worm's been through it: knocked over, going down into the sand) */
          y = Y(q.z) + groundAt(q.z) + dune(q.x, q.z) - bt * bt * 22,
          tip = Math.min(1.2, bt * 1.1) * (q.go ?? 0),
          tc = Math.cos(tip),
          ts = Math.sin(tip),
          ca = Math.cos(q.a),
          sa = Math.sin(q.a),
          turn = q.k === 'wreck',
          m = new Solid((p) => {
            const u = (turn ? p[0] * ca + p[2] * sa : p[0]) * q.s,
              w = (turn ? p[2] * ca - p[0] * sa : p[2]) * q.s,
              v = p[1] * q.s;
            /* (and the ribs snap apart, each side falling its own way) */
            const k = q.t != null && !turn ? Math.sign(p[0]) * bt * 26 : 0;
            return [x + u * tc + v * ts + k, y + v * tc - u * ts, q.z + w];
          }),
          fine = q.z - G.z < 170;
        if (turn) wreck(m, fine);
        else ribs(m, fine);
        m.paint();
      },
    ]);
}
const BONE = '#e8c9a0';
function ribs(m: Solid, fine: boolean) {
  /* five pairs, curving up out of the sand and nearly meeting high overhead, the tallest in the middle */
  for (let i = 0; i < 5; i++) {
    const z = (i - 2) * 15,
      h = 44 - Math.abs(i - 2) * 6;
    for (const s of [-1, 1]) {
      const at = (k: number): V3 => [s * (30 - 25 * k * k + 9 * Math.sin(k * 3.1)), -3 + h * Math.sin(k * 1.5), z + k * 7],
        N = 6;
      for (let j = 0; j < N - (i === 3 && s > 0 ? 3 : 0); j++) m.tube(at(j / N), at((j + 1) / N), 2.3 - j * 0.3, 2 - j * 0.3, 6, BONE, { dark: 0.1, lit: 0.42, det: fine && j % 2 === 0 ? seams(0.5) : undefined });
    }
  }
}
function wreck(m: Solid, fine: boolean) {
  /* the back half of a great ship, nose down: its hull ribs showing where the plates have gone */
  const cut = (k: number): V3[] => {
    const z = -26 + k * 52,
      y = -9 + k * 22,
      w = 8 + 7 * Math.sin(0.5 + k * 2);
    return [[-w, y - 5, z], [-w * 0.6, y + 7, z], [w * 0.6, y + 7, z], [w, y - 5, z]];
  };
  for (let i = 0; i < 5; i++) {
    const a = cut(i / 5),
      b = cut((i + 1) / 5);
    for (let j = 0; j < 3; j++) {
      if ((i * 3 + j) % 7 === 3) {
        m.lines([[a[j], b[j + 1]], [a[j + 1], b[j]]], '#a8683a', 1.4, 0.8, 1);
        continue;
      }
      m.face([a[j], a[j + 1], b[j + 1], b[j]], [0, (a[1][1] + a[0][1]) / 2 - 3, a[0][2]], '#b9774a', { two: true, dark: 0.08, lit: 0.34, det: fine ? ((i + j) % 2 ? louvres(0.2, 0.8, 0.2, 0.8, 4) : seams(0.33, 0.66)) : undefined });
    }
  }
  for (const s of [-1, 1]) {
    const c = cut(1);
    m.tube([s * 7, c[0][1] + 5, 22], [s * 8, c[0][1] + 7, 34], 3.4, 4.2, 9, '#8d6a55', { dark: 0.14, lit: 0.36 });
    m.face([[s * 10, 4, 6], [s * 27, 9, 14], [s * 25, 9, 22], [s * 10, 6, 20]], [0, 0, 12], '#b9774a', { two: true, dark: 0.1, lit: 0.34, det: fine ? louvres(0.1, 0.9, 0.2, 0.8, 5) : undefined });
  }
}
/** the moon over it: bearing, height, size, and how full */
export const MOONS: [number, number, number, number][] = [[-0.5, 0.42, 0.1, 0.35]];
