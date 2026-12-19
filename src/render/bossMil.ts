/* The military bosses' bodies (sector 9 on), built from solid shaded plates with neon edges. Their armour
   (turrets, pods, gun sponsons) and core are drawn with everyone else's in boss.ts, as solid boxes; this draws
   the vehicle they are mounted on (milExtras, before them) and the detail on them (milOver, after them). You meet
   a ground boss almost at ground level, so it is designed to read face on, and it turns as it swerves to show
   you its flanks. */
import { bWorld, cylMesh, harGun, harPos, harTube, JUG_AXIS, JUG_TK, JUG_MUZZLE, JUG_RAIL_Y, jugLauncherAt, jugLauncherPt, jugLauncherTube, jugMortar, jugPos, jugTurn, jugYaw, look, nozTurn } from '../game/bossShape';
import { S, shade } from '../settings';
import type { Boss, V3 } from '../types';
import { bLines, diam, glowAt, plates, prism, prismZ } from './bossKit';
import { F, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import { cs } from './camera';
import { rec } from './record';
import { levBody, levOver } from './bossLev';
import { warBody, warOver } from './bossWar';

/** the 12 edges of a box, as polylines */
export function boxL(c: V3, h: V3): V3[][] {
  const p = (sx: number, sy: number, sz: number): V3 => [c[0] + sx * h[0], c[1] + sy * h[1], c[2] + sz * h[2]],
    ring = (sz: number): V3[] => [p(-1, -1, sz), p(1, -1, sz), p(1, 1, sz), p(-1, 1, sz), p(-1, -1, sz)];
  return [ring(-1), ring(1), ...[-1, 1].flatMap((sx) => [-1, 1].map((sy) => [p(sx, sy, -1), p(sx, sy, 1)]))];
}
/** a regular polygon's points, [a, b] round a centre (for profiles) */
export const ngon = (n: number, r: number, ca = 0, cb = 0, a0 = 0): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const a = a0 + (i / n) * 6.283;
    return [ca + Math.cos(a) * r, cb + Math.sin(a) * r];
  });
/** an upright cylinder (along y) as plates */
export function cylY(x: number, z: number, y0: number, y1: number, r: number, n = 8): V3[][] {
  const P = ngon(n, r, x, z),
    lo = P.map(([px, pz]): V3 => [px, y0, pz]),
    hi = P.map(([px, pz]): V3 => [px, y1, pz]),
    out: V3[][] = [lo, hi];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    out.push([lo[i], lo[j], hi[j], hi[i]]);
  }
  return out;
}
/** a ground boss's shadow: a dark pad on the ground under it, soft at the edges, painted over the ground's
    lines so it sits on the ground rather than over it. In VR a dark face on the ground */
export function shadow(x0: number, x1: number, z0: number, z1: number, y: number, fade: number) {
  const pad = (g: number): V3[] => {
    const P: V3[] = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 6.283,
        cx = (x0 + x1) / 2,
        cz = (z0 + z1) / 2,
        rx = (x1 - x0) / 2 + g,
        rz = (z1 - z0) / 2 + g;
      /* a rounded rectangle: a superellipse */
      const c = Math.cos(a),
        s = Math.sin(a);
      P.push([cx + Math.sign(c) * Math.abs(c) ** 0.4 * rx, y, cz + Math.sign(s) * Math.abs(s) ** 0.4 * rz]);
    }
    return P;
  };
  if (rec.on) {
    const v = pad(0).map((p) => cs(...bWorld(p[0], p[1], p[2], 0)));
    if (v.every((c) => c[2] > NEAR))
      rec.parts.push({ v, e: [], col: '#000000', lw: 0, solid: false, faces: [v.map((_, i) => i)], fill: '#050102' });
    return;
  }
  for (const [g, a] of [
    [5, 0.25],
    [2.5, 0.35],
    [0, 0.6],
  ]) {
    const Q = pad(g).map((p) => cs(...bWorld(p[0], p[1], p[2], 0)));
    if (Q.some((c) => c[2] < NEAR)) return;
    ctx.beginPath();
    Q.forEach((c, i) => {
      const x = W / 2 + (c[0] / c[2]) * F,
        yy = H / 2 - (c[1] / c[2]) * F;
      if (i) ctx.lineTo(x, yy);
      else ctx.moveTo(x, yy);
    });
    ctx.closePath();
    ctx.globalAlpha = a * fade;
    ctx.fillStyle = '#000000';
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
/** dust thrown up where a ground boss's tyres meet the ground, streaming back toward you as it drives */
function dust(xs: number[], z: number, y: number, t: number, fade: number) {
  for (const x of xs)
    for (let i = 0; i < 5; i++) {
      const ph = S.calm ? i / 5 : (t * 1.6 + i / 5 + x * 0.013) % 1;
      glowAt([x + Math.sign(x) * ph * 3, y + 0.6 + ph * 4, z - ph * 16], 2 + ph * 5, '#d9c2b0', (1 - ph) * 0.28 * fade);
    }
}
/** how far a point is from the camera, for drawing the farther things first */
export const depth = (p: V3) => cs(...bWorld(p[0], p[1], p[2], 0))[2];

/** a chunky off-road tyre on its side of the vehicle (s = -1 or 1): solid tread, a hub with bolts, turning
    spokes and a lug pattern on the tread */
function tyre(s: number, z: number, spin: number, fade: number) {
  const C1 = look.col,
    n = 14,
    r = 5.5,
    y = -14.5,
    xi = s * 28.5,
    xo = s * 34.5,
    pt = (x: number, a: number, rr = r): V3 => [x, y + Math.sin(a) * rr, z + Math.cos(a) * rr],
    P: V3[][] = [],
    fine: V3[][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283,
      a2 = ((i + 1) / n) * 6.283;
    P.push([pt(xi, a), pt(xi, a2), pt(xo, a2), pt(xo, a)]);
    /* a chevron lug across each tread plate, turning with the wheel */
    const m = a + (spin % (6.283 / n)),
      lx = (xi + xo) / 2;
    fine.push([pt(xi + s * 0.6, m, r + 0.25), pt(lx, m + 0.12, r + 0.35), pt(xo - s * 0.6, m, r + 0.25)]);
  }
  P.push(Array.from({ length: n }, (_, i) => pt(xo, (i / n) * 6.283)));
  plates(P, [s * 31.5, y, z], C1, fade, { dark: 0.07, lit: 0.22, lw: 1.1 });
  /* the hub: a ring, six bolts and four spokes, turning */
  const hub: V3[] = [];
  for (let i = 0; i <= 12; i++) hub.push(pt(xo + s * 0.3, (i / 12) * 6.283, r * 0.42));
  fine.push(hub);
  for (let k = 0; k < 4; k++) {
    const a = spin + (k * Math.PI) / 2;
    fine.push([pt(xo + s * 0.3, a, r * 0.42), pt(xo + s * 0.3, a, r * 0.82)]);
  }
  const bolts: V3[][] = [];
  for (let k = 0; k < 6; k++) {
    const c = pt(xo + s * 0.4, spin + (k * Math.PI) / 3, r * 0.28);
    bolts.push([
      [c[0], c[1] + 0.35, c[2]],
      [c[0], c[1] - 0.35, c[2]],
    ]);
  }
  bLines(fine, 0, C1, 1, 0.2, fade * 0.8);
  bLines(bolts, 0, look.core, 1.2, 0.6, fade * 0.8);
}

/* ---------- surface detail: louvres, vents, pipes and wires ---------- */
/** a flat face to put detail on: its middle o, u along it, v up it and n straight out of it (made unit length) */
export type Face = { o: V3; u: V3; v: V3; n: V3 };
const unit = (v: V3): V3 => {
  const m = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / m, v[1] / m, v[2] / m];
};
export const face = (o: V3, u: V3, v: V3, n: V3): Face => ({ o, u: unit(u), v: unit(v), n: unit(n) });
/** a point on a face: a along it, b up it, c out of it */
export const on = (f: Face, a: number, b: number, c = 0): V3 => [
  f.o[0] + f.u[0] * a + f.v[0] * b + f.n[0] * c,
  f.o[1] + f.u[1] * a + f.v[1] * b + f.n[1] * c,
  f.o[2] + f.u[2] * a + f.v[2] * b + f.n[2] * c,
];
/** a face moved by a turn (a function of points, such as a turret's), keeping its directions */
export const turned = (f: Face, T: (p: V3) => V3): Face => {
  const o = T(f.o),
    d = (w: V3): V3 => {
      const q = T([f.o[0] + w[0], f.o[1] + w[1], f.o[2] + w[2]]);
      return [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
    };
  return { o, u: d(f.u), v: d(f.v), n: d(f.n) };
};
/** is a face turned toward you? Detail on it is drawn only then, so it never shows through the hull (in VR it
    is all solid and the depth buffer sorts it out, so always) */
export function facing(f: Face) {
  if (rec.on) return true;
  const a = cs(...bWorld(f.o[0], f.o[1], f.o[2], 0)),
    c = cs(...bWorld(f.o[0] + f.n[0], f.o[1] + f.n[1], f.o[2] + f.n[2], 0));
  return (c[0] - a[0]) * a[0] + (c[1] - a[1]) * a[1] + (c[2] - a[2]) * a[2] < 0;
}
/** a louvred grille, w long and h high: a dark slot with k angled slats across it, catching the light */
export function louvre(f: Face, w: number, h: number, k: number, col: string, fade: number) {
  if (!facing(f)) return;
  const hw = w / 2,
    hh = h / 2,
    pitch = h / k,
    back = on(f, 0, 0, -3),
    slats: V3[][] = [];
  plates([[on(f, -hw, -hh, 0.06), on(f, hw, -hh, 0.06), on(f, hw, hh, 0.06), on(f, -hw, hh, 0.06)]], back, col, fade, {
    dark: 0.02,
    lit: 0.03,
    lw: 1.1,
  });
  for (let i = 0; i < k; i++) {
    const y = -hh + (i + 0.5) * pitch;
    slats.push([
      on(f, -hw + 0.3, y + pitch * 0.42, 0.1),
      on(f, hw - 0.3, y + pitch * 0.42, 0.1),
      on(f, hw - 0.3, y - pitch * 0.32, 0.6),
      on(f, -hw + 0.3, y - pitch * 0.32, 0.6),
    ]);
  }
  plates(slats, back, col, fade, { dark: 0.1, lit: 0.48, lw: 0.8 });
}
/** a round vent of radius r: a raised bezel, a dark mouth with bars across it, glowing inside if it runs hot */
export function vent(f: Face, r: number, col: string, fade: number, heat = 0) {
  if (!facing(f)) return;
  const ring = (rr: number, c: number) =>
      Array.from({ length: 12 }, (_, i) => on(f, Math.cos((i / 12) * 6.283) * rr, Math.sin((i / 12) * 6.283) * rr, c)),
    back = on(f, 0, 0, -3);
  plates([ring(r * 1.3, 0.06)], back, col, fade, { dark: 0.12, lit: 0.42, lw: 1 });
  plates([ring(r, 0.14)], back, col, fade, { dark: 0.02, lit: 0.02, lw: 0.9 });
  const bars: V3[][] = [];
  for (let k = -2; k <= 2; k++) {
    const y = (k / 2.6) * r,
      x = Math.sqrt(Math.max(0, r * r - y * y));
    bars.push([on(f, -x, y, 0.2), on(f, x, y, 0.2)]);
  }
  bLines(bars, 0, col, 0.9, 0.2, fade * 0.8);
  if (heat) glowAt(on(f, 0, 0, 0.4), r * 1.6, '#ff8a2e', heat * fade);
}
/** pipes along boss-local paths: a dark body with a lit line along it, w thick; straps at the points in clamps */
export function pipe(pls: V3[][], col: string, fade: number, w = 1) {
  bLines(pls, 0, shade(col, 0.4), 3 * w, 0, fade);
  bLines(pls, 0, col, 0.9 * w, 0.35, fade * 0.9);
}
/** bundles of n wires hanging between clips: each run from a to b sags by sag in the middle; the wires spread
    apart along off. A small clip block holds them at each end */
export function wires(runs: [V3, V3][], n: number, sag: number, off: V3, col: string, accent: string, fade: number) {
  const L: V3[][] = [],
    A: V3[][] = [],
    clips: V3[][] = [];
  for (const [a, b] of runs) {
    for (let k = 0; k < n; k++) {
      const d = k - (n - 1) / 2,
        pl: V3[] = [];
      for (let i = 0; i <= 10; i++) {
        const u = i / 10,
          dip = sag * (1 + 0.3 * k) * 4 * u * (1 - u);
        pl.push([a[0] + (b[0] - a[0]) * u + off[0] * d, a[1] + (b[1] - a[1]) * u + off[1] * d - dip, a[2] + (b[2] - a[2]) * u + off[2] * d]);
      }
      (k === 1 ? A : L).push(pl);
    }
    for (const c of [a, b]) clips.push(...boxL(c, [0.5, 0.5, 0.5]));
  }
  bLines(L, 0, shade(col, 0.75), 0.8, 0.1, fade * 0.85);
  bLines(A, 0, accent, 0.8, 0.3, fade * 0.7);
  bLines(clips, 0, col, 1, 0.3, fade * 0.8);
}
/** blocks of bolt-on armour on a face: cols x rows raised bricks, each w by h, standing d proud of it */
export function bricks(f: Face, cols: number, rows: number, w: number, h: number, d: number, col: string, fade: number) {
  if (!facing(f)) return;
  const P: V3[][] = [],
    gx = w + 0.35,
    gy = h + 0.35;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const a = (i - (cols - 1) / 2) * gx,
        c = (j - (rows - 1) / 2) * gy,
        lo = [on(f, a - w / 2, c - h / 2, 0), on(f, a + w / 2, c - h / 2, 0), on(f, a + w / 2, c + h / 2, 0), on(f, a - w / 2, c + h / 2, 0)],
        hi = [on(f, a - w / 2, c - h / 2, d), on(f, a + w / 2, c - h / 2, d), on(f, a + w / 2, c + h / 2, d), on(f, a - w / 2, c + h / 2, d)];
      P.push(hi);
      for (let k = 0; k < 4; k++) P.push([lo[k], lo[(k + 1) % 4], hi[(k + 1) % 4], hi[k]]);
    }
  plates(P, on(f, 0, 0, -3), col, fade, { dark: 0.12, lit: 0.46, lw: 0.9 });
}
/** straps over a pipe running along z at x, y: a bent bar over it at each z, held down on the surface at y0 */
export const straps = (x: number, y: number, y0: number, zs: number[], r = 1.2): V3[][] =>
  zs.map((z): V3[] => [
    [x - r * 1.4, y0, z],
    [x - r, y + r * 0.8, z],
    [x + r, y + r * 0.8, z],
    [x + r * 1.4, y0, z],
  ]);

/* ---------- Ironclad: an armoured missile carrier on six wheels ---------- */
function ironclad(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    t = b.t,
    calm = S.calm;
  /* ---- on the ground: its shadow ---- */
  shadow(-37, 37, -32, 48, -19.9, fade);
  /* ---- behind and above: exhaust stacks, the radar, aerials and the big missile on its erector ---- */
  for (const s of [-1, 1]) {
    const st = cylY(s * 20, 40, -8, 7, 1.7);
    plates(st, [s * 20, 0, 40], C1, fade, { lw: 1 });
    bLines(
      [Array.from({ length: 9 }, (_, i): V3 => [s * 20 + Math.cos(i * 0.785) * 1.9, 7, 40 + Math.sin(i * 0.785) * 1.9])],
      0,
      C2,
      1.2,
      0.6,
      fade,
    );
    glowAt([s * 20, 8.5, 40], 3.5, C2, (0.35 + (calm ? 0 : Math.sin(t * 13 + s) * 0.15)) * fade);
  }
  const r = calm ? 0.6 : t * 1.4,
    dc: V3 = [-14, 17, 34],
    dish: V3[] = [];
  for (let k = 0; k <= 12; k++) {
    const th = (k / 12) * 6.283;
    dish.push([dc[0] + Math.cos(r) * Math.cos(th) * 6, dc[1] + Math.sin(th) * 3.4, dc[2] + Math.sin(r) * Math.cos(th) * 6]);
  }
  plates([dish.slice(0, 12)], [dc[0] - Math.sin(r) * 3, dc[1], dc[2] + Math.cos(r) * 3], C1, fade, { lw: 1.2 });
  const sway = calm ? 0 : Math.sin(t * 2.3) * 1.5;
  bLines(
    [
      [
        [-14, -8, 34],
        [-14, 15, 34],
      ],
      [
        [22, -8, 42],
        [22 + sway, 24, 44],
      ],
      [
        [26, -8, 42],
        [26 + sway * 1.2, 18, 44],
      ],
    ],
    0,
    C1,
    1.2,
    0.2,
    fade,
  );
  /* the missile: an eight-sided body with a pointed nose and four fins, slowly rising as if readying to launch */
  const e = 0.85 + (calm ? 0 : Math.sin(t * 0.4) * 0.12),
    up: V3 = [0, Math.sin(e), Math.cos(e)],
    nm: V3 = [0, Math.cos(e), -Math.sin(e)],
    at = (u: number, v: number, w: number): V3 => [v, -6 + up[1] * u + nm[1] * w, 18 + up[2] * u + nm[2] * w],
    ring = (u: number, rr: number) => ngon(8, rr).map(([v, w]) => at(u, v, w)),
    M: V3[][] = [],
    r0 = ring(0, 3),
    r1 = ring(24, 3),
    tip = at(32, 0, 0);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    M.push([r0[i], r0[j], r1[j], r1[i]], [r1[i], r1[j], tip]);
  }
  M.push(r0);
  for (const [v, w] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    M.push([at(0, v * 3, w * 3), at(7, v * 3, w * 3), at(0, v * 7, w * 7)]);
  plates(M, at(12, 0, 0), C1, fade, { dark: 0.12, lit: 0.35, lw: 1 });
  bLines([ring(8, 3.15), ring(16, 3.15)].map((q) => [...q, q[0]]), 0, C2, 1.2, 0.6, fade);
  /* its erector arms */
  bLines(
    [-1, 1].map((s): V3[] => [
      [s * 4, -8, 14],
      at(12, s * 3.4, -1),
    ]),
    0,
    C1,
    1.6,
    0.3,
    fade,
  );
  /* the launcher frames carrying the raised back pods */
  for (const s of [-1, 1]) {
    plates(prism([[-8, 4], [5, 9], [5, 15], [-8, 20]], s * 19, s * 23), [s * 21, -1, 12], C1, fade, { lw: 1 });
    /* the frame's outer face: a louvred grille over its hydraulics and a vent */
    const ff = face([s * 23.02, -3, 13.5], [0, 0, 1], [0, 1, 0], [s, 0, 0]);
    louvre(ff, 6.5, 4, 4, C1, fade);
    vent(face([s * 23.02, 2.6, 12], [0, 0, 1], [0, 1, 0], [s, 0, 0]), 1.1, C1, fade);
  }

  /* ---- the far side's wheels go behind the hull, the near side's in front ---- */
  const spin = calm ? 0 : -t * 5,
    far = depth([-31, -14, 10]) > depth([31, -14, 10]) ? -1 : 1;
  const side = (s: number) => {
    const zs = [-16, -5, 6, 17, 28, 39].sort((p, q) => depth([s * 31, -14, q]) - depth([s * 31, -14, p]));
    for (const z of zs) tyre(s, z, spin + z, fade);
    /* the skirt armour over the wheels, bolted on, with a mudguard sloping down at the front */
    const sk = prism(
      [
        [-14.2, -23],
        [-8, -26.5],
        [-8, 45],
        [-14.2, 45],
      ],
      s * 34.6,
      s * 35.6,
    );
    plates(sk, [s * 35.1, -10, 10], C1, fade, { dark: 0.12, lit: 0.3 });
    const bolts: V3[][] = [];
    for (let z = -20; z <= 42; z += 5.5)
      bolts.push(
        [
          [s * 35.7, -9.3, z],
          [s * 35.7, -9.3, z + 0.6],
        ],
        [
          [s * 35.7, -13, z],
          [s * 35.7, -13, z + 0.6],
        ],
      );
    /* Prime and Omega bolt spikes onto the skirts */
    if (b.loop)
      for (let z = -18; z <= 40; z += 8)
        bolts.push([
          [s * 35.6, -10.5, z],
          [s * (38 + b.loop * 1.5), -10.5, z + 3],
          [s * 35.6, -10.5, z + 6],
        ]);
    bLines(bolts, 0, C1, 1.1, 0.3, fade * 0.85);
    /* louvred cooling grilles along the skirt, between the bolt rows */
    for (const z of [2, 16, 30]) louvre(face([s * 35.62, -11.1, z], [0, 0, 1], [0, 1, 0], [s, 0, 0]), 8, 3, 4, C1, fade);
  };
  side(far);

  /* ---- underneath: the dark undercarriage between the wheels, down near the ground, and the suspension arms,
     so you never see the ground straight through under the hull ---- */
  const under = prism(
    [
      [-19.4, -22],
      [-17, -26],
      [-17, 44],
      [-19.4, 42],
    ],
    -28.5,
    28.5,
  );
  plates(under, [0, -18, 10], C1, fade, { dark: 0.03, lit: 0.06, lw: 0.8, a: 0.95 });
  const arms: V3[][] = [];
  for (const s of [-1, 1])
    for (const z of [-16, -5, 6, 17, 28, 39])
      arms.push([
        [s * 28.5, -14.5, z],
        [s * 24, -17.5, z + 3],
        [s * 24, -17.5, z - 3],
        [s * 28.5, -14.5, z],
      ]);
  bLines(arms, 0, C1, 1, 0.15, fade * 0.7);

  /* ---- the hull: a sloped glacis at the front and a stepped back, with plating ---- */
  const hull = prism(
    [
      [-18.5, -25],
      [-13, -30.5],
      [-8, -21],
      [-8, 40],
      [-11, 46],
      [-18.5, 46],
    ],
    -27.5,
    27.5,
  );
  plates(hull, [0, -12, 10], C1, fade, { dark: 0.09, lit: 0.3, lw: 1.6 });
  const fine: V3[][] = [];
  /* armour plates on the glacis, their seams and rivets */
  for (const x of [-18, -9, 0, 9, 18])
    fine.push([
      [x, -8.2, -21.2],
      [x, -12.2, -30.2],
    ]);
  for (let x = -25; x <= 25; x += 4.2)
    fine.push(
      [
        [x, -9, -23.3],
        [x + 0.5, -9, -23.3],
      ],
      [
        [x, -11.3, -28.5],
        [x + 0.5, -11.3, -28.5],
      ],
    );
  /* the lower front: a bumper with tow hooks */
  fine.push(
    [
      [-24, -13.5, -30.3],
      [24, -13.5, -30.3],
    ],
    [
      [-24, -15.5, -29.1],
      [24, -15.5, -29.1],
    ],
  );
  for (const s of [-1, 1])
    fine.push([
      [s * 8, -15, -29.5],
      [s * 8, -17, -31.5],
      [s * 10, -17, -31.5],
      [s * 10, -15, -29.5],
    ]);
  /* hazard chevrons along the bumper */
  const haz: V3[][] = [];
  for (let x = -22; x <= 20; x += 4)
    haz.push([
      [x, -15.3, -29.3],
      [x + 2, -13.7, -30.2],
    ]);

  /* ---- the reactor's armoured housing, eight-sided, with blast doors that slide apart when the core opens ---- */
  const hz = prismZ(
    [
      [-7, -8],
      [7, -8],
      [11, -4],
      [11, 6],
      [7, 10],
      [-7, 10],
      [-11, 6],
      [-11, -4],
    ],
    -9,
    10,
  );
  plates(hz, [0, 1, 1], C1, fade, { dark: 0.08, lit: 0.3, lw: 1.6 });
  /* on each side of the housing: a big louvred grille, coolant pipes running back along the deck to the exhaust
     stacks (strapped down), and cable bundles slung from the housing's top to the stack and the launcher */
  for (const s of [-1, 1]) {
    const hs = face([s * 11.02, 1, 0.5], [0, 0, 1], [0, 1, 0], [s, 0, 0]);
    if (!facing(hs)) continue;
    louvre(hs, 12, 7, 6, C1, fade);
    vent(face([s * 9.2, 8.2, -3], [0, 0, 1], [s * 4, -4, 0], [s * 4, 4, 0]), 1, C1, fade, 0.15);
    pipe(
      [
        [
          [s * 11.1, 3.5, 8],
          [s * 13.5, 3.5, 9.5],
          [s * 13.5, -6.8, 13],
          [s * 13.5, -6.8, 36],
          [s * 18.2, -6.8, 40],
          [s * 18.2, -3, 40],
        ],
        [
          [s * 11.1, -1.5, 8],
          [s * 15.6, -1.5, 9.5],
          [s * 15.6, -7.1, 12.5],
          [s * 15.6, -7.1, 34],
          [s * 18.6, -7.1, 38.4],
        ],
      ],
      C1,
      fade,
    );
    bLines(straps(s * 14.5, -6.9, -8, [18, 26, 33], 1.6), 0, C1, 1, 0.3, fade * 0.85);
    wires(
      [
        [
          [s * 6, 10.3, 9.6],
          [s * 18.6, 4, 40],
        ],
        [
          [s * 10.5, 6.5, 9.6],
          [s * 19.2, 4.8, 9.2],
        ],
      ],
      3,
      1.4,
      [s * 0.35, 0, 0],
      C1,
      C2,
      fade,
    );
  }
  /* the opening behind the doors glows with the core */
  glowAt([0, 1, -9], 9, C2, (0.1 + b.open * 0.35) * fade);
  const op = b.open * 10,
    doors: V3[][] = [],
    stripes: V3[][] = [];
  for (const s of [-1, 1]) {
    const x0 = s * op,
      x1 = s * (10 + op);
    doors.push([
      [x0, -7.5, -9.4],
      [x1, -7.5, -9.4],
      [x1, 9.5, -9.4],
      [x0, 9.5, -9.4],
    ]);
    for (let y = -6; y <= 8; y += 3.5)
      stripes.push([
        [x0 + s * 0.4, y, -9.6],
        [x0 + s * 2.4, y + 2, -9.6],
      ]);
    fine.push(
      [
        [x0 + s * 4, -6, -9.6],
        [x0 + s * 4, 8, -9.6],
      ],
      [
        [x0 + s * 7, -6, -9.6],
        [x0 + s * 7, 8, -9.6],
      ],
    );
  }
  plates(doors, [0, 1, 0], C1, fade, { dark: 0.16, lit: 0.3, lw: 1.4 });

  /* ---- the driver's cab low at the front, with a slanted windscreen ---- */
  const cab = prism(
    [
      [-8, -21],
      [-5, -21],
      [-1.5, -16],
      [-1.5, -10],
      [-8, -10],
    ],
    -10,
    10,
  );
  plates(cab, [0, -5, -15], C1, fade, { dark: 0.1, lit: 0.32, lw: 1.5 });
  const win: V3[][] = [];
  for (const [x0, x1] of [
    [-9, -3.4],
    [-2.8, 2.8],
    [3.4, 9],
  ])
    win.push([
      [x0, -4.8, -20.6],
      [x1, -4.8, -20.6],
      [x1, -2.1, -16.8],
      [x0, -2.1, -16.8],
    ]);
  plates(win, [0, -6, -14], '#bff6ff', fade, { dark: 0.35, lit: 0.25, edge: C1, lw: 1 });

  side(-far);
  /* dust kicked up by the front tyres */
  dust([-31.5, 31.5], -20, -19.5, t, fade);

  /* headlights in armoured housings on the glacis */
  for (const s of [-1, 1]) {
    plates(prismZ(ngon(6, 2.2, s * 20, -12.5), -29.5, -27.8), [s * 20, -12.5, -28.6], C1, fade, { lw: 1 });
    bLines([diam(s * 20, -12.5, -29.8, 1.4)], 0, C2, 1.4, 0.9, fade);
    glowAt([s * 20, -12.5, -30], 4, C2, 0.5 * fade);
  }
  bLines(fine, 0, C1, 1, 0.2, fade * 0.8);
  bLines(haz, 0, C2, 1.2, 0.5, fade * 0.85);
  bLines(stripes, 0, C2, 1.3, 0.6, fade);
  /* Prime and Omega carry a spiked dozer blade across the front */
  if (b.loop) {
    const bl = prism(
      [
        [-19, -31],
        [-11, -32.5],
        [-11, -31.5],
        [-19, -30],
      ],
      -30,
      30,
    );
    plates(bl, [0, -15, -31], C1, fade, { dark: 0.12, lit: 0.35 });
    const sp: V3[][] = [];
    for (let x = -26; x <= 26; x += 8.6)
      sp.push([
        [x - 2, -16, -32],
        [x, -15, -36 - b.loop * 2],
        [x + 2, -16, -32],
        [x, -13, -32.4],
      ]);
    plates(sp, [0, -15, -31], C1, fade, { dark: 0.2, lit: 0.4, lw: 1 });
  }
}

/** the Ironclad's pods and guns, over their solid boxes: launch tubes with missile noses, armour ribs, and the
    guns' long barrels with muzzle brakes */
function ironcladOver(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    fine: V3[][] = [],
    noses: V3[][] = [];
  for (const g of b.segs) {
    if (g.gone) continue;
    const p = b.def.pos!(g.i, b),
      h = b.def.box!(g.i),
      fz = p[2] - h[2] - 0.15;
    if (g.i < 4) {
      /* a bevelled frame on the face, 2 rows of 3 launch tubes, each with a missile's nose in it */
      fine.push([
        [p[0] - h[0] + 0.8, p[1] - h[1] + 0.8, fz],
        [p[0] + h[0] - 0.8, p[1] - h[1] + 0.8, fz],
        [p[0] + h[0] - 0.8, p[1] + h[1] - 0.8, fz],
        [p[0] - h[0] + 0.8, p[1] + h[1] - 0.8, fz],
        [p[0] - h[0] + 0.8, p[1] - h[1] + 0.8, fz],
      ]);
      const tubes: V3[][] = [];
      for (let rr = 0; rr < 2; rr++)
        for (let c = 0; c < 3; c++) {
          const cx = p[0] + (c - 1) * 3.4,
            cy = p[1] + (rr - 0.5) * 4;
          tubes.push(ngon(8, 1.45, cx, cy, 0.39).map(([x, y]): V3 => [x, y, fz]));
          /* the tube a rocket just left blasts flame; an empty tube shows no nose until the pod reloads */
          const k = rr * 3 + c;
          if (g.mk === k && (g.mf ?? 0) > 0) {
            const f = (g.mf ?? 0) / 0.12;
            glowAt([cx, cy, fz - 1.5], 4.5, '#ff7a1a', f * fade);
            glowAt([cx, cy, fz - 1], 1.8, '#ffffff', f * fade);
          }
          if ((g.empty ?? 0) & (1 << k)) continue;
          noses.push(...[0, 2, 4, 6].map((k): V3[] => {
            const a = 0.39 + k * 0.785;
            return [
              [cx + Math.cos(a) * 0.9, cy + Math.sin(a) * 0.9, fz],
              [cx, cy, fz - 1.4],
            ];
          }));
        }
      plates(tubes, [p[0], p[1], p[2]], C1, fade, { dark: 0.03, lit: 0.05, lw: 1 });
      /* the pod's outer side: a louvred grille, and a vent on its top */
      const sd = Math.sign(p[0]);
      louvre(face([p[0] + sd * (h[0] + 0.02), p[1] - 0.5, p[2] + 1], [0, 0, 1], [0, 1, 0], [sd, 0, 0]), h[2] * 1.3, h[1] * 1.1, 4, C1, fade);
      vent(face([p[0] - sd * 2, p[1] + h[1] + 0.02, p[2] + 3.5], [1, 0, 0], [0, 0, 1], [0, 1, 0]), 1.2, C1, fade);
      /* armour ribs along the top and the sides */
      for (const k of [-0.5, 0, 0.5])
        fine.push([
          [p[0] + k * h[0] * 1.6, p[1] + h[1] + 0.15, fz + 1],
          [p[0] + k * h[0] * 1.6, p[1] + h[1] + 0.15, p[2] + h[2] - 1],
        ]);
    } else {
      /* a gun: a rounded mantlet, twin barrels with muzzle brakes; the barrel that just fired kicks back
         and flashes at its muzzle */
      const s = Math.sign(p[0]),
        f = (g.mf ?? 0) / 0.12;
      plates(prismZ(ngon(8, 2.6, p[0], p[1], 0.39), fz - 1.2, fz), [p[0], p[1], fz - 0.6], C1, fade, { lw: 1 });
      /* a cooling vent on the sponson's outer face, and the ammunition feed chute running back into the hull */
      vent(face([p[0] + s * (h[0] + 0.02), p[1] + 0.5, p[2] + 1.5], [0, 0, 1], [0, 1, 0], [s, 0, 0]), 1.4, C1, fade, 0.12);
      if (facing(face([p[0], p[1] + h[1], p[2]], [0, 0, 1], [1, 0, 0], [0, 1, 0])))
        pipe(
          [
            [
              [p[0] - s * 1.5, p[1] + h[1] + 0.4, p[2] + h[2] - 1],
              [p[0] - s * 2.5, p[1] + h[1] + 0.8, p[2] + h[2] + 2],
              [p[0] - s * 6, p[1] + h[1] + 1.3, p[2] + h[2] + 5],
            ],
          ],
          C1,
          fade,
          1.3,
        );
      [-1.2, 1.2].forEach((dy, k) => {
        const bx = p[0] - s * 0.6,
          by = p[1] + dy,
          kick = k === g.mk && !S.calm ? f * 1.4 : 0;
        plates(prismZ(ngon(6, 0.55, bx, by), fz - 13 + kick, fz - 1.2), [bx, by, fz - 7], C1, fade, { lw: 0.9, lit: 0.4 });
        plates(prismZ(ngon(6, 0.95, bx, by), fz - 14.5 + kick, fz - 12.5 + kick), [bx, by, fz - 13.5], C1, fade, {
          lw: 0.9,
          lit: 0.4,
        });
        if (k === g.mk && f > 0) {
          glowAt([bx, by, fz - 15.5], 3, '#ffe14d', f * fade);
          bLines([diam(bx, by, fz - 15.5, 1.6 * f + 0.6)], 0, '#fff6c2', 1.4, 0.9, f * fade);
        }
      });
    }
  }
  bLines(fine, 0, C1, 1, 0.25, fade * 0.85);
  bLines(noses, 0, C2, 1.2, 0.7, fade);
}

/** launch smoke: grey puffs swelling and fading where rockets left their tubes, drifting up */
function launchSmoke(b: Boss, fade: number) {
  if (rec.on) return;
  /* real smoke: grey, laid over the scene rather than added as light, so it veils the pod instead of
     whiting it out */
  for (const s of b.smk ?? []) {
    const k = s.t / 1.6,
      c = cs(...bWorld(s.p[0] + Math.sin(s.t * 3 + s.p[0]) * k, s.p[1] + k * 5, s.p[2] - k * 3, 0));
    if (c[2] < NEAR) continue;
    const r = Math.min(60, ((1.5 + k * 5) * F) / c[2]),
      x = W / 2 + (c[0] / c[2]) * F,
      y = H / 2 - (c[1] / c[2]) * F,
      g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(150,140,132,0.55)');
    g.addColorStop(1, 'rgba(150,140,132,0)');
    ctx.globalAlpha = (1 - k) * 0.7 * fade;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 6.283);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ---------- Storm Crow: a jump jet hovering on its four nozzles ---------- */
/** a lofted body: rings of [z, half width, half height, centre height], n points round each, as plates, with a
    pointed or flat end (a single-point first or last ring is a tip) */
export function loft(R: [number, number, number, number][], n = 10, x0 = 0): V3[][] {
  const ring = ([z, hw, hh, yc]: [number, number, number, number]): V3[] =>
      Array.from({ length: n }, (_, i) => {
        const a = (i / n) * 6.283 + Math.PI / n;
        return [x0 + Math.cos(a) * hw, yc + Math.sin(a) * hh, z];
      }),
    rs = R.map(ring),
    out: V3[][] = [];
  for (let k = 0; k < rs.length - 1; k++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      out.push([rs[k][i], rs[k][j], rs[k + 1][j], rs[k + 1][i]]);
    }
  out.push(rs[rs.length - 1]);
  return out;
}
/** a thin flat panel (a wing, a fin): an outline on top, and the same 0.6 below (or across, for a fin) */
export function slab(top: V3[], t: V3): V3[][] {
  const bot = top.map((p): V3 => [p[0] - t[0], p[1] - t[1], p[2] - t[2]]),
    out: V3[][] = [top, bot];
  for (let i = 0; i < top.length; i++) {
    const j = (i + 1) % top.length;
    out.push([top[i], top[j], bot[j], bot[i]]);
  }
  return out;
}
function stormcrow(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    t = b.t,
    calm = S.calm,
    o = { dark: 0.1, lit: 0.42 };
  /* ---- the tall swept fin and the tailplanes, drooping sharply ---- */
  const fin = slab(
    [
      [0, 3.5, 21],
      [0, 15, 30],
      [0, 15.5, 34],
      [0, 3, 35],
    ],
    [0.7, 0, 0],
  );
  plates(fin, [0.35, 8, 30], C1, fade, o);
  for (const s of [-1, 1])
    plates(
      slab(
        [
          [s * 1.5, 2.2, 25],
          [s * 13, -2.6, 31],
          [s * 13, -2.6, 34],
          [s * 1.5, 2.2, 33],
        ],
        [0, 0.5, 0],
      ),
      [s * 6, 0, 30],
      C1,
      fade,
      o,
    );
  /* ---- the bubble canopy, behind the fuselage from below ---- */
  const can = loft(
    [
      [-28, 0.4, 0.4, 3.6],
      [-25, 2.4, 2.6, 4.3],
      [-20, 2.9, 3.1, 4.8],
      [-15, 2.6, 2.7, 4.6],
      [-11, 1.2, 1.4, 4.2],
    ],
    10,
  );
  plates(can, [0, 4.3, -19], '#5fd8ff', fade, { dark: 0.2, lit: 0.3, edge: C1, lw: 1 });
  /* ---- the wings: on the shoulders, swept back and drooping toward the tips, with a root extension ---- */
  for (const s of [-1, 1]) {
    const W2: V3[] = [
      [s * 4.5, 4.2, -10],
      [s * 28, -1, 9],
      [s * 28, -1, 15],
      [s * 4.5, 4.2, 16],
    ];
    plates(slab(W2, [0, 0.7, 0]), [s * 15, 1.5, 6], C1, fade, o);
    /* the root extension, the flap line and the wingtip puffer jet */
    bLines(
      [
        [
          [s * 4.5, 4.25, -14],
          [s * 8, 3.6, -6],
        ],
        [
          [s * 9, 3.3, 15.6],
          [s * 24, 0, 14.4],
        ],
        [
          [s * 5, 4.3, 10],
          [s * 26, -0.6, 12.5],
        ],
      ],
      0,
      C1,
      1,
      0.2,
      fade * 0.8,
    );
    glowAt([s * 28, -1.4, 12], 1.6, C2, (0.4 + (calm ? 0 : Math.sin(t * 9 + s) * 0.2)) * fade);
  }
  /* ---- the fuselage: a long pointed nose, swelling round the intakes and the engine, tapering to the tail ---- */
  const fus = loft(
    [
      [-42, 0.25, 0.25, 0.2],
      [-36, 1.9, 1.7, 0.3],
      [-29, 3.2, 3, 0.6],
      [-21, 4, 3.9, 0.8],
      [-12, 4.6, 4.4, 0.6],
      [-3, 5.3, 4.8, 0.4],
      [7, 5.2, 4.6, 0.6],
      [17, 4, 3.6, 1.1],
      [27, 2.6, 2.5, 1.8],
      [36, 1.4, 1.4, 2.2],
    ],
    12,
  );
  plates(fus, [0, 0.6, 0], C1, fade, { dark: 0.1, lit: 0.45, lw: 1.3 });
  /* ---- the fuselage's detail: louvres on the spine behind the canopy, twin pipes down the spine to the fin,
     louvred gills and a hot vent on each flank behind the wing, and a strapped pipe run along each flank ---- */
  louvre(face([0, 5.28, -6.5], [1, 0, 0], [0, 0, -1], [0, 1, 0]), 3.4, 5, 5, C1, fade);
  if (facing(face([0, 5.2, 8], [0, 0, 1], [1, 0, 0], [0, 1, 0])))
    pipe(
      [-1, 1].map((k): V3[] => [
        [k * 1, 5.45, -2.5],
        [k * 1, 5.55, 7],
        [k * 0.9, 5.0, 17],
        [k * 0.7, 4.3, 24],
      ]),
      C1,
      fade,
      0.7,
    );
  for (const s of [-1, 1]) {
    const fl = face([s * 3.62, 0.4, 21], [0, 0, 1], [0, 1, 0], [s, 0, 0]);
    louvre(fl, 5, 2.4, 4, C1, fade);
    vent(face([s * 2.15, 1.9, 29.5], [0, 0, 1], [0, 1, 0], [s, 0, 0]), 0.6, C1, fade, calm ? 0.2 : 0.2 + Math.sin(t * 7 + s) * 0.08);
    if (!facing(fl)) continue;
    const run: V3[] = [
      [s * 5.3, -1.2, 5],
      [s * 4.75, -1.2, 12],
      [s * 4.15, -1.15, 17],
      [s * 3.4, -1, 22],
      [s * 2.4, -0.6, 28],
    ];
    pipe([run, run.map((q): V3 => [q[0] - s * 0.15, q[1] - 0.9, q[2]])], C1, fade, 0.6);
    bLines(
      [8, 15, 21].map((z): V3[] => {
        const x = s * (z < 10 ? 5.2 : z < 18 ? 4.5 : 3.6);
        return [
          [x - s * 0.5, -0.1, z],
          [x + s * 0.25, -0.6, z],
          [x + s * 0.25, -2.6, z],
          [x - s * 0.5, -3, z],
        ];
      }),
      0,
      C1,
      1,
      0.3,
      fade * 0.85,
    );
  }
  const fine: V3[][] = [];
  /* panel lines, the radome's seam and the refuelling probe along the nose */
  for (const z of [-30, -8, 14])
    fine.push(Array.from({ length: 13 }, (_, i): V3 => {
      const a = Math.PI * (1 + i / 12);
      return [Math.cos(a) * (z < -20 ? 3.25 : z < 0 ? 4.9 : 4.6), 0.6 + Math.sin(a) * (z < -20 ? 3.05 : 4.5), z];
    }));
  fine.push([
    [-3.2, 2.6, -28],
    [-3.6, 3, -40],
  ]);
  /* ---- the intakes: big half-round mouths either side of the canopy, the engine's fan turning inside ---- */
  for (const s of [-1, 1]) {
    const lip = (z: number, rx: number, ry: number): V3[] =>
      Array.from({ length: 9 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 8) * Math.PI;
        return [s * (4.2 + Math.cos(a) * rx), 0.9 + Math.sin(a) * ry, z];
      });
    const L0 = lip(-16, 3.4, 4.4),
      L1 = lip(-6, 3.5, 4.3),
      L2 = lip(4, 1.4, 3.4),
      walls: V3[][] = [];
    for (let i = 0; i < 8; i++) walls.push([L0[i], L0[i + 1], L1[i + 1], L1[i]], [L1[i], L1[i + 1], L2[i + 1], L2[i]]);
    plates(walls, [s * 4, 0.9, -5], C1, fade, o);
    /* the mouth: dark, with the fan's blades turning in it */
    plates([L0], [s * 4.2, 0.9, -12], C1, fade, { dark: 0.02, lit: 0.02, lw: 1.6 });
    const fan: V3[][] = [],
      sp = calm ? 0 : t * 9;
    for (let k = 0; k < 6; k++) {
      const a = sp + (k * Math.PI) / 3;
      fan.push([
        [s * 4.8, 0.9, -15.6],
        [s * (4.8 + Math.cos(a) * 2.2), 0.9 + Math.sin(a) * 3, -15.6],
      ]);
    }
    bLines(fan, 0, C2, 1, 0.3, fade * 0.55);
    bLines([L0], 0, C1, 2, 0.5, fade);
  }
  /* ---- the front (cold) nozzles, turned down to hover, blowing pale air; the hot pair are armour (boss.ts) ---- */
  const n = b.noz ?? 0;
  for (const s of [-1, 1]) {
    const m = cylMesh('y', 2, -5.2, -1.8, 10),
      pv: V3 = [s * 6.9, -2, -3];
    plates(
      m.f.map((f) => f.map((j): V3 => nozTurn([m.v[j][0] + s * 6.9, m.v[j][1], m.v[j][2] - 3], pv, n))),
      nozTurn([s * 6.9, -3.5, -3], pv, n),
      C1,
      fade,
      o,
    );
  }
  /* exhaust plumes under all four nozzles: pale from the front pair, hot orange from the back (gone with a
     destroyed nozzle) */
 for (const [x, z, hot, i] of [
    [-6.9, -3, false, -1],
    [6.9, -3, false, -1],
    [-6.9, 8, true, 6],
    [6.9, 8, true, 7],
  ] as [number, number, boolean, number][]) {
    /* (the plume streams out the way the nozzle points) */
    const pv: V3 = [x, hot ? -2.3 : -2, z],
      at = (d: number) => nozTurn([x, pv[1] - d, z], pv, n);
    if (i >= 0 && b.segs[i].gone) {
      glowAt(at(5), 3, '#8d8478', 0.3 * fade);
      continue;
    }
    const fl = calm ? 1 : 0.85 + Math.sin(t * 30 + x) * 0.15;
    for (let k = 0; k < 4; k++)
      glowAt(at(5 + k * 2.2), (hot ? 2 : 1.6) + k * 0.6, hot ? '#ff8a2e' : '#6fb6e8', (hot ? 0.34 : 0.2) * (1 - k * 0.22) * fl * fade);
  }
  /* ---- the belly doors over the engine, swinging open to bare it ---- */
  const op = b.open * 1.25;
  for (const s of [-1, 1]) {
    const hx = s * 2.2,
      hy = -4.6,
      ex = hx - s * Math.cos(op) * 2.2,
      ey = hy - Math.sin(op) * 2.2;
    plates(
      [
        [
          [hx, hy, -3],
          [ex, ey, -3],
          [ex, ey, 6],
          [hx, hy, 6],
        ],
      ],
      [0, 0, 1.5],
      C1,
      fade,
      { dark: 0.16, lit: 0.4, lw: 1.2 },
    );
  }
  glowAt([0, -4.6, 1.5], 4, C2, (0.1 + b.open * 0.45) * fade);
  /* Prime and Omega carry wingtip missiles */
  if (b.loop)
    for (const s of [-1, 1])
      fine.push(
        [
          [s * 28.5, -1.5, 4],
          [s * 28.5, -1.5, 15],
        ],
        [
          [s * 28.5, -1.5, 4],
          [s * 28.5, -1.5, 1.5],
        ],
      );
  bLines(fine, 0, C1, 1, 0.2, fade * 0.8);
  /* the pylons holding the pods and missiles under the wings */
  const py: V3[][] = [];
  for (const i of [0, 1, 2, 3, 10, 11]) {
    if (b.segs[i].gone) continue;
    const p = harPos(i),
      rise = i < 2 || i > 9 ? 1.9 : 1;
    py.push([
      [p[0], p[1] + rise, p[2] - 3],
      [p[0], 2.6 - (Math.abs(p[0]) - 5) * 0.2, p[2] - 4],
      [p[0], 2.6 - (Math.abs(p[0]) - 5) * 0.2, p[2] + 4],
      [p[0], p[1] + rise, p[2] + 3],
    ]);
  }
  bLines(py, 0, C1, 1.4, 0.25, fade);
}

/** the Storm Crow's armour, over its solids: launch tubes on the rocket pods' faces, the missiles' fins, the
    cannon's barrel, the hot nozzles' vanes */
function stormcrowOver(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    fine: V3[][] = [],
    noses: V3[][] = [];
  for (const g of b.segs) {
    if (g.gone) continue;
    const p = harPos(g.i);
    if (g.i === 8 || g.i === 9) {
      /* an artillery turret: twin raised barrels with muzzle brakes, kicking back as they fire */
      for (const k of [0, 1]) {
        const m = harGun(g.i, k),
          f = g.mk === k ? (g.mf ?? 0) / 0.12 : 0,
          r = S.calm ? 0 : f * 0.25,
          root: V3 = [m[0], p[1] + 1, p[2] - 1.5],
          at = (q: number, dx = 0, dy = 0): V3 => [root[0] + dx, root[1] + (m[1] - root[1]) * (q - r) + dy, root[2] + (m[2] - root[2]) * (q - r)];
        for (const [dx, dy] of [[-0.45, 0], [0.45, 0], [0, 0.45], [0, -0.45]]) fine.push([at(0.1, dx, dy), at(1, dx, dy)]);
        for (const [q, w] of [[0.5, 0.55], [0.86, 0.8], [1, 0.8]])
          fine.push([at(q, -w), at(q, 0, w), at(q, w), at(q, 0, -w), at(q, -w)]);
        noses.push(diam(...at(1), 0.35));
        if (f > 0) glowAt(m, 3.4, '#ff7a1a', f * fade);
      }
    } else if (g.i < 2 || g.i >= 10) {
      for (let k = 0; k < 7; k++) {
        const c = harTube(g.i, k),
          ring = ngon(6, 0.45, c[0], c[1]).map(([x, y]): V3 => [x, y, c[2]]);
        fine.push([...ring, ring[0]]);
        if (g.mk === k && (g.mf ?? 0) > 0) glowAt(c, 2.4, '#ff7a1a', ((g.mf ?? 0) / 0.12) * fade);
        if (!((g.empty ?? 0) & (1 << k))) noses.push(diam(c[0], c[1], c[2] - 0.1, 0.3));
      }
    } else if (g.i < 4) {
      /* the missile's cross fins near its tail and canards near the nose */
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as [number, number][])
        for (const z of [6, -4])
          fine.push([
            [p[0] + dx, p[1] + dy, p[2] + z],
            [p[0] + dx * 2.4, p[1] + dy * 2.4, p[2] + z + 1.5],
            [p[0] + dx, p[1] + dy, p[2] + z + 2.5],
          ]);
      noses.push(diam(p[0], p[1], p[2] - 11.2, 0.4));
    } else if (g.i < 6) {
      const f = (g.mf ?? 0) / 0.12;
      fine.push([
        [p[0], p[1] - 0.4, p[2] - 10.6],
        [p[0], p[1] - 0.4, p[2] - 14 + (S.calm ? 0 : f * 0.8)],
      ]);
      if (f > 0) glowAt([p[0], p[1] - 0.4, p[2] - 14.5], 2.4, '#ffe14d', f * fade);
    } else
      for (let k = -1; k <= 1; k++) {
        const pv: V3 = [p[0], p[1] + 2, p[2]],
          n = b.noz ?? 0;
        fine.push([
          nozTurn([p[0] - 1.8, p[1] - 2.2, p[2] + k * 0.9], pv, n),
          nozTurn([p[0] + 1.8, p[1] - 2.2, p[2] + k * 0.9], pv, n),
        ]);
      }
  }
  bLines(fine, 0, C1, 1, 0.3, fade * 0.9);
  bLines(noses, 0, C2, 1.3, 0.8, fade);
}

/* ---------- Juggernaut: a super-heavy tank on four splayed tracks ---------- */
/** a stadium outline (a track unit's side profile): round ends of radius r, centre height yc, from z0 to z1, as
    [y, z] points going round */
export function stadium(yc: number, r: number, z0: number, z1: number, n = 6): [number, number][] {
  const P: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI / 2 + (i / n) * Math.PI;
    P.push([yc + Math.sin(a) * r, z0 + r + Math.cos(a) * r]);
  }
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI;
    P.push([yc + Math.sin(a) * r, z1 - r + Math.cos(a) * r]);
  }
  return P;
}
/** a track unit at x (its outer side toward s), centred at cz: a solid track, road wheels and return rollers on
    its outer face, track links running round it (still with Reduce motion), and the strut to the hull */
function trackUnit(s: number, cz: number, t: number, fade: number) {
  const C1 = look.col,
    xi = s * 26,
    xo = s * 34,
    yc = -11,
    r = 4.8,
    z0 = cz - 11.5,
    z1 = cz + 11.5;
  /* the strut, angled down from the hull to the unit's inner face */
  plates(prism([[-10, cz - 5], [-6, cz - 3.5], [-6, cz + 3.5], [-10, cz + 5]], s * 22, s * 26.5).map((f) => f), [s * 24, -8, cz], C1, fade, {
    dark: 0.08,
    lit: 0.3,
  });
  const prof = stadium(yc, r, z0, z1);
  plates(prism(prof, xi, xo), [s * 30, yc, cz], C1, fade, { dark: 0.06, lit: 0.26, lw: 1.2 });
  /* an armoured skirt over the top run, with bolts */
  plates(prism([[-6.2, z0 + 2], [-4.6, z0 + 3.5], [-4.6, z1 - 3], [-6.2, z1 - 1.5]], xi - s * 0.4, xo + s * 0.6), [s * 30, -5.4, cz], C1, fade, {
    dark: 0.1,
    lit: 0.36,
    lw: 1,
  });
  /* the skirt's lower edge is jagged: a row of armoured teeth hanging over the wheels on its outer face */
  const teeth: V3[][] = [],
    tx = xo + s * 0.62;
  for (let z = z0 + 2.6; z < z1 - 2; z += 2.2)
    teeth.push([
      [tx, -6.15, z],
      [tx, -6.15, z + 2.2],
      [tx + s * 0.25, -8.1, z + 1.1],
    ]);
  plates(teeth, [s * 30, -6, cz], C1, fade, { dark: 0.12, lit: 0.42, lw: 0.8 });
  const fine: V3[][] = [];
  /* on both faces (the inner one faces you too as it comes at you): five solid road wheels with hubs and
     spokes, a toothed drive sprocket at each end and a return roller up top, all turning */
  const spin = S.calm ? 0 : t * 2.2,
    disc = (x: number, y: number, z: number, r: number, n = 10): V3[] =>
      Array.from({ length: n }, (_, i): V3 => [x, y + Math.sin((i / n) * 6.283) * r, z + Math.cos((i / n) * 6.283) * r]);
  for (const out of [xo + s * 0.2, xi - s * 0.2]) {
    const wheels: V3[][] = [],
      hubs: V3[][] = [];
    for (let k = 0; k < 5; k++) {
      const wz = z0 + 5.5 + k * ((z1 - z0 - 11) / 4),
        wy = yc - 1.6;
      wheels.push(disc(out, wy, wz, 2.7));
      hubs.push([...disc(out + s * 0.1 * Math.sign(out), wy, wz, 1), disc(out, wy, wz, 1)[0]]);
      for (let q = 0; q < 3; q++) {
        const a = spin + k + (q * 2 * Math.PI) / 3;
        fine.push([
          [out, wy + Math.sin(a) * 1, wz + Math.cos(a) * 1],
          [out, wy + Math.sin(a) * 2.3, wz + Math.cos(a) * 2.3],
        ]);
      }
    }
    /* drive sprockets at the ends: a toothed ring */
    for (const ez of [z0 + r, z1 - r]) {
      const teeth: V3[] = [];
      for (let i = 0; i <= 16; i++) {
        const a = spin * 1.2 + (i / 16) * 6.283,
          rr = i % 2 ? 3.9 : 3.3;
        teeth.push([out, yc + Math.sin(a) * rr, ez + Math.cos(a) * rr]);
      }
      fine.push(teeth);
      wheels.push(disc(out, yc, ez, 3.2, 8));
    }
    wheels.push(disc(out, yc + 3, cz, 1.3, 8));
    plates(wheels, [s * 30, yc, cz], C1, fade, { dark: 0.16, lit: 0.4, lw: 1 });
    bLines(hubs, 0, look.core, 1, 0.5, fade * 0.8);
  }
  /* the track links: short bars round the outline, moving round (the run on the ground goes back toward you) */
  const L: [number, number][] = [];
  let tot = 0;
  for (let i = 0; i < prof.length; i++) {
    const a = prof[i],
      c = prof[(i + 1) % prof.length];
    tot += Math.hypot(a[0] - c[0], a[1] - c[1]);
  }
  const step = 2.2,
    off = S.calm ? 0 : (t * 9) % step;
  for (let d = off; d < tot; d += step) {
    let acc = 0;
    for (let i = 0; i < prof.length; i++) {
      const a = prof[i],
        c = prof[(i + 1) % prof.length],
        l = Math.hypot(a[0] - c[0], a[1] - c[1]);
      if (acc + l >= d) {
        const u = (d - acc) / l;
        L.push([a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u]);
        break;
      }
      acc += l;
    }
  }
  const links: V3[][] = L.map(([y, z]) => [
    [xi + s * 0.3, y, z],
    [xo - s * 0.3, y, z],
  ]);
  bLines(fine, 0, C1, 1, 0.25, fade * 0.85);
  bLines(links, 0, C1, 1, 0.2, fade * 0.55);
}
function juggernaut(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    t = b.t,
    calm = S.calm,
    o = { dark: 0.09, lit: 0.36 };
  shadow(-37, 37, -36, 38, -15.9, fade);
  /* the far track units first: drawn back to front, then the hull over them, then the near ones */
  const units: [number, number][] = [
    [-1, -22],
    [1, -22],
    [-1, 24],
    [1, 24],
  ];
  units.sort((u, v) => depth([v[0] * 30, -11, v[1]]) - depth([u[0] * 30, -11, u[1]]));
  for (const [s, cz] of units.slice(0, 2)) trackUnit(s, cz, t, fade);
  /* ---- the hull: low and wide, a steep sloped glacis in front, a sloped engine deck behind ---- */
  plates(
    prism(
      [
        [-11, -27],
        [-6.5, -37],
        [-3, -31],
        [-3, 31],
        [-6, 38],
        [-11, 36],
      ],
      -24,
      24,
    ),
    [0, -7, 2],
    C1,
    fade,
    { dark: 0.1, lit: 0.42, lw: 1.3 },
  );
  /* sloped side armour, angled out from the deck down over the struts */
  for (const s of [-1, 1])
    plates(
      [
        [
          [s * 24, -3, -30],
          [s * 24, -3, 31],
          [s * 26.5, -7.5, 30],
          [s * 26.5, -7.5, -29],
        ],
      ],
      [s * 22, -6, 0],
      C1,
      fade,
      o,
    );
  /* the side armour's detail: louvred grilles between the track units, a pipe run along its top edge turning
     in over the engine deck, and cable bundles slung along it from clip to clip */
  for (const s of [-1, 1]) {
    const at = (z: number, t: number): Face =>
        face([s * (24 + 2.5 * t), -3 - 4.5 * t, z], [0, 0, 1], [-s * 2.5, 4.5, 0], [s * 4.5, 2.5, 0]),
      sf = at(0, 0.45);
    if (!facing(sf)) continue;
    for (const z of [-4.5, 6.5]) louvre(at(z, 0.45), 8, 3, 4, C1, fade);
    const pt = (z: number, t: number, c: number) => on(at(z, t), 0, 0, c);
    pipe(
      [
        [pt(-29, 0.1, 0.5), pt(29, 0.1, 0.5), [s * 21, -2.45, 31.5], [s * 11, -2.45, 31.5]],
        [pt(-28, 0.24, 0.4), pt(-12, 0.24, 0.4), pt(-10, 0.1, 0.9), pt(12, 0.1, 0.9), pt(14, 0.24, 0.4), pt(28, 0.24, 0.4)],
      ],
      C1,
      fade,
      0.9,
    );
    const zs = [-29, -19, -9, 1, 11, 21, 29],
      runs: [V3, V3][] = [];
    for (let k = 0; k < zs.length - 1; k++) runs.push([pt(zs[k], 0.76, 0.35), pt(zs[k + 1], 0.76, 0.35)]);
    wires(runs, 3, 0.35, [-s * 0.17, 0.31, 0], C1, C2, fade);
  }
  /* louvred intakes on the upper glacis, either side of the headlights' middle */
  for (const x of [-15, 15]) louvre(face([x, -4.75, -34], [1, 0, 0], [0, 3.5, 6], [0, 6, -3.5]), 6, 4, 4, C1, fade);
  /* bricks of bolt-on armour across the upper glacis, between the intakes */
  bricks(face([0, -4.75, -34], [1, 0, 0], [0, 3.5, 6], [0, 6, -3.5]), 5, 2, 3.4, 2.6, 0.7, C1, fade);
  /* ---- a toothed ram blade slung low across its nose on two arms ---- */
  plates(
    prism(
      [
        [-13, -37.5],
        [-8.5, -40],
        [-8, -39.2],
        [-12, -36],
      ],
      -26,
      26,
    ),
    [0, -10.5, -37.8],
    C1,
    fade,
    { dark: 0.12, lit: 0.46, lw: 1.3 },
  );
  const fangs: V3[][] = [];
  for (let x = -22; x <= 22.1; x += 5.5)
    fangs.push(
      [
        [x - 2.1, -12.4, -38],
        [x + 2.1, -12.4, -38],
        [x, -11.2, -44.5],
      ],
      [
        [x - 2.1, -12.4, -38],
        [x, -10.2, -38.8],
        [x, -11.2, -44.5],
      ],
      [
        [x + 2.1, -12.4, -38],
        [x, -11.2, -44.5],
        [x, -10.2, -38.8],
      ],
    );
  plates(fangs, [0, -11.5, -39], C1, fade, { dark: 0.14, lit: 0.5, lw: 0.9 });
  bLines(
    [-1, 1].flatMap((s): V3[][] => [
      [
        [s * 14, -10.5, -38.5],
        [s * 14, -9.5, -30],
      ],
      [
        [s * 20, -10.5, -38.5],
        [s * 20, -9.5, -30],
      ],
    ]),
    0,
    C1,
    2.4,
    0.3,
    fade,
  );
  /* ---- two exhaust stacks at the back corners of the deck, belching dark smoke ---- */
  for (const s of [-1, 1]) {
    plates(cylY(s * 16, 31.5, -3, 5, 1.5, 8), [s * 16, 1, 31.5], C1, fade, { dark: 0.08, lit: 0.36, lw: 1 });
    glowAt([s * 16, 5.4, 31.5], 2.2, '#ff7a1a', (calm ? 0.35 : 0.3 + Math.sin(t * 11 + s) * 0.12) * fade);
    for (let k = 0; k < 4; k++) {
      const ph = calm ? k / 4 : (t * 0.7 + k / 4 + s * 0.13) % 1;
      glowAt([s * (16 + ph * 3), 6 + ph * 12, 31.5 + ph * 8], 2.4 + ph * 5, '#5a524a', (1 - ph) * 0.3 * fade);
    }
  }
  /* ---- the deck's detail: glacis plates and rivets, a row of headlights, hazard chevrons, engine grilles,
     a tow bar and two spare track sections ---- */
  const fine: V3[][] = [];
  for (const x of [-16, -8, 0, 8, 16])
    fine.push([
      [x, -10.6, -27.4],
      [x, -6.7, -36.4],
    ]);
  fine.push(
    [
      [-24, -5, -34],
      [24, -5, -34],
    ],
    [
      [-24, -3, -20],
      [24, -3, -20],
    ],
  );
  for (let x = -14; x <= 14; x += 4)
    fine.push([
      [x, -2.95, 26],
      [x, -2.95, 31],
    ]);
  for (const x of [-20, 20]) fine.push(...boxL([x, -2.2, 5], [2.2, 0.8, 7]));
  bLines(fine, 0, C1, 1, 0.22, fade * 0.8);
  const chev: V3[][] = [];
  for (let k = -3; k <= 3; k++)
    chev.push([
      [k * 3 - 1.2, -9.9, -29.6],
      [k * 3, -8.6, -32.2],
      [k * 3 + 1.2, -9.9, -29.6],
    ]);
  bLines(chev, 0, '#ffd23f', 1.4, 0.4, fade * 0.8);
  for (const x of [-18, -12, 12, 18]) glowAt([x, -6.2, -37.4], 2.2, '#fff4d6', (calm ? 0.6 : 0.5 + Math.sin(t * 3 + x) * 0.1) * fade);
  /* the engine deck's hot vents and the louvred grille between them */
  for (const x of [-9, 9]) vent(face([x, -4.4, 34.3], [1, 0, 0], [0, 3, -7], [0, 7, 3]), 2, C1, fade, 0.25);
  louvre(face([0, -4.4, 34.3], [1, 0, 0], [0, 3, -7], [0, 7, 3]), 9, 4, 5, C1, fade);
  /* exhaust over the engine deck */
  for (const x of [-9, 9])
    for (let k = 0; k < 3; k++) {
      const ph = calm ? k / 3 : (t * 0.9 + k / 3 + x * 0.01) % 1;
      glowAt([x, -1 + ph * 9, 33 + ph * 6], 2 + ph * 4, '#8d8478', (1 - ph) * 0.22 * fade);
    }
  /* ---- the main turret: a broad faceted dome, the rail cannon in a mantlet, a cupola and a sensor eye; all of
     it turns on the turret ring (jugTurn), and the ring itself stays put ---- */
  const ty = b.ty ?? 0,
    T = (p: V3) => jugTurn(p, ty),
    TF = (P: V3[][]) => P.map((f) => f.map(T)),
    ring = (y: number, rx: number, rz: number, cz: number): V3[] =>
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * 6.283 + Math.PI / 8;
        return [Math.cos(a) * rx, y, cz + Math.sin(a) * rz];
      }),
    R0 = ring(-3, 15, 15, 5),
    R1 = ring(3.5, 13.5, 13.5, 5),
    R2 = ring(8, 9, 9, 6.5),
    tur: V3[][] = [R2];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    tur.push([R0[i], R0[j], R1[j], R1[i]], [R1[i], R1[j], R2[j], R2[i]]);
  }
  /* the turret ring on the deck: a band of bolts it turns on */
  bLines(
    [Array.from({ length: 25 }, (_, i): V3 => [Math.cos((i / 24) * 6.283) * 15.6, -2.9, JUG_AXIS + Math.sin((i / 24) * 6.283) * 15.6])],
    0,
    C1,
    1.2,
    0.4,
    fade,
  );
  plates(TF(tur), T([0, 2.5, 5.5]), C1, fade, { dark: 0.12, lit: 0.46, lw: 1.4 });
  /* the turret's facets: louvres on the front cheeks; on each side a vent, a louvre and a pair of pipes running
     round under the turret's top edge back into the mortar pod */
  const facet = (i: number, along = 0): Face => {
    const c = ((i + 1) * Math.PI) / 4,
      d: V3 = [Math.cos(c), 0, Math.sin(c)],
      r = 14.25 * Math.cos(Math.PI / 8),
      u: V3 = [-Math.sin(c), 0, Math.cos(c)];
    return turned(
      face([d[0] * r + u[0] * along, 0.25, 5 + d[2] * r + u[2] * along], u, [-1.5 * d[0], 6.5, -1.5 * d[2]], [6.5 * d[0], 1.5, 6.5 * d[2]]),
      T,
    );
  };
  for (const i of [4, 6]) {
    louvre(facet(i), 6, 3.6, 4, C1, fade);
    /* a cluster of smoke-grenade launchers on the cheek, angled up and out */
    const f = facet(i, i === 4 ? -3.8 : 3.8);
    if (!facing(f)) continue;
    const tubes: V3[][] = [];
    for (let k = 0; k < 4; k++) {
      const a = (k - 1.5) * 1.1,
        base = on(f, a, 2.4, 0.2),
        tip = on(f, a, 3.6, 1.6);
      tubes.push([base, tip]);
    }
    bLines(tubes, 0, C1, 2.6, 0.35, fade);
  }
  for (const [i, s] of [
    [3, -1],
    [7, 1],
  ]) {
    if (!facing(facet(i))) continue;
    vent(facet(i, -2.8), 1.5, C1, fade, 0.1);
    louvre(facet(i, 2.8), 3.6, 3, 3, C1, fade);
    const run = (y: number, r: number): V3[] =>
      [s < 0 ? 1.25 : 1.75, s < 0 ? 1.125 : 1.875, s < 0 ? 0.875 : 2.125, s < 0 ? 0.75 : 2.25].map((k, j) => {
        const a = k * Math.PI,
          rr = j === 0 || j === 3 ? r * Math.cos(Math.PI / 8) : r;
        return T([Math.cos(a) * rr, y, 5 + Math.sin(a) * rr]);
      });
    pipe([run(2.5, 14.1), run(1.5, 14.4)], C1, fade, 0.8);
  }
  /* the shutters over the reactor on the turret's face: two plates that slide apart as the core opens */
  const op = b.open * 3.4;
  for (const s of [-1, 1])
    plates(
      TF([
        [
          [s * (0.2 + op), -1.6, -9.3],
          [s * (3.6 + op), -1.6, -8.8],
          [s * (3.6 + op), 1.2, -8.2],
          [s * (0.2 + op), 1.2, -8.6],
        ],
      ]),
      T([s * (2 + op), 0, -6]),
      C1,
      fade,
      { dark: 0.18, lit: 0.45, lw: 1.1 },
    );
  glowAt(T([0, -0.2, -8.8]), 3.5, C2, (0.08 + b.open * 0.4) * fade);
  /* the cupola, its periscope and an aerial; the sensor eye scanning */
  plates(TF(cylY(-5, 12, 8, 10.4, 2.6, 8)), T([-5, 9, 12]), C1, fade, o);
  const eye = calm ? 0 : Math.sin(t * 1.3) * 2.2;
  glowAt(T([eye, 6.6, -2.4]), 1.4, '#ff3030', 0.8 * fade);
  /* a visor across the turret's brow, a row of red sensor eyes sweeping along it */
  plates(
    TF([
      [
        [-6.5, 5.3, -5.85],
        [6.5, 5.3, -5.85],
        [6.5, 6.7, -4.6],
        [-6.5, 6.7, -4.6],
      ],
    ]),
    T([0, 4, -2]),
    '#000000',
    fade,
    { dark: 1, lit: 0, edge: C1, lw: 1.1 },
  );
  for (let k = 0; k < 7; k++) {
    const x = -5.4 + k * 1.8,
      sweep = calm ? 0.6 : Math.max(0, 1 - Math.abs(((t * 0.9) % 2) * 3.6 - 3.6 - (x + 5.4) / 3) * 0.9);
    glowAt(T([x, 6, -5.4]), 0.9 + sweep * 0.9, '#ff2a2a', (0.35 + sweep * 0.65) * fade);
  }
  bLines(
    TF([
      [
        [-5, 10.4, 12],
        [-5, 11.6, 10.6],
      ],
      [
        [6, 8, 13],
        [6 + (calm ? 0 : Math.sin(t * 2) * 0.8), 22, 15],
      ],
      [
        [-13, 5, 5],
        [13, 5, 5],
      ],
    ]),
    0,
    C1,
    1.1,
    0.3,
    fade * 0.8,
  );
  /* ---- the twin rail cannon: two long rails in a mantlet, coils along them, kicking back hard when it fires;
     as it charges, the coils light up one after another from the breech to the muzzle and sparks jump between
     the rails. Each rail is hollow: a dark bore down its middle ---- */
  const rc = calm ? 0 : Math.min(1, (b.rec ?? 0) / 0.35) * 5,
    ch = b.chg ? 1 - b.chg / 1.1 : 0,
    mz = JUG_MUZZLE + rc;
  plates(TF(prismZ([[-5.2, 0.2], [5.2, 0.2], [4.4, 5], [-4.4, 5]], -12, -5)), T([0, 2.6, -8.5]), C1, fade, o);
  for (const x of [-2.4, 2.4])
    plates(
      TF(
        prismZ(
          [
            [x - 1, JUG_RAIL_Y - 1],
            [x + 1, JUG_RAIL_Y - 1],
            [x + 1, JUG_RAIL_Y + 1],
            [x - 1, JUG_RAIL_Y + 1],
          ],
          mz,
          -12 + rc,
        ),
      ),
      T([x, JUG_RAIL_Y, -30]),
      C1,
      fade,
      { dark: 0.08, lit: 0.4, lw: 1.1 },
    );
  const coils: V3[][] = [],
    lit: V3[][] = [];
  for (let k = 0; k < 7; k++) {
    const z = -15 - k * 4.6 + rc,
      sq: V3[] = [
        [-3.8, JUG_RAIL_Y - 1.6, z],
        [3.8, JUG_RAIL_Y - 1.6, z],
        [3.8, JUG_RAIL_Y + 1.6, z],
        [-3.8, JUG_RAIL_Y + 1.6, z],
        [-3.8, JUG_RAIL_Y - 1.6, z],
      ];
    (ch > k / 7 ? lit : coils).push(sq);
  }
  bLines(TF(coils), 0, C1, 1.2, 0.3, fade);
  bLines(TF(lit), 0, C2, 1.8, 0.9, fade);
  if (ch > 0) {
    glowAt(T([0, JUG_RAIL_Y, -15 - ch * 30 + rc]), 3 + ch * 3, C2, (0.3 + ch * 0.5) * fade);
    if (!calm) {
      const arc: V3[] = [];
      for (let k = 0; k <= 6; k++) arc.push([-2.4 + k * 0.8, JUG_RAIL_Y + (Math.random() - 0.5) * 1.4, -16 - Math.random() * ch * 28]);
      bLines(TF([arc]), 0, '#ffffff', 1.2, 0.8, fade);
    }
  }
  /* the muzzle block, with the two bores dark in its face (glowing inside as it charges) */
  const mb: [number, number][] = [
    [-3.6, JUG_RAIL_Y - 1.5],
    [3.6, JUG_RAIL_Y - 1.5],
    [3.6, JUG_RAIL_Y + 1.5],
    [-3.6, JUG_RAIL_Y + 1.5],
  ];
  plates(TF(prismZ(mb, mz - 1.6, mz + 1)), T([0, JUG_RAIL_Y, mz]), C1, fade, o);
  const bores: V3[][] = [-2.4, 2.4].map((x) =>
    Array.from({ length: 8 }, (_, i): V3 => [x + Math.cos((i / 8) * 6.283) * 0.75, JUG_RAIL_Y + Math.sin((i / 8) * 6.283) * 0.75, mz - 1.65]),
  );
  plates(TF(bores), T([0, JUG_RAIL_Y, mz + 2]), '#000000', fade, { dark: 1, lit: 0, edge: C1, lw: 1 });
  if (ch > 0) for (const x of [-2.4, 2.4]) glowAt(T([x, JUG_RAIL_Y, mz - 1.4]), 0.9 + ch, C2, ch * 0.8 * fade);
  /* firing: a blinding flash at the muzzle, a ring of smoke blown out from it, and the slug's beam left
     hanging in the air for a moment, straight out from each rail */
  if (b.rec) {
    const f = b.rec / 0.35,
      tip = T([0, JUG_RAIL_Y, JUG_MUZZLE - 3]);
    glowAt(tip, 9 * f + 3, '#ffffff', f * fade);
    glowAt(tip, 14 * f + 4, C2, 0.6 * f * fade);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.283,
        r = 3 + (1 - f) * 9;
      glowAt(T([Math.cos(a) * r, JUG_RAIL_Y + Math.sin(a) * r, JUG_MUZZLE - 4 - (1 - f) * 6]), 2.5 + (1 - f) * 3, '#8d8478', 0.35 * f * fade);
    }
    bLines(
      TF([-2.4, 2.4].map((x) => [
        [x, JUG_RAIL_Y, JUG_MUZZLE - 2],
        [x, JUG_RAIL_Y, JUG_MUZZLE - 2 - 70 * Math.min(1, (1 - f) * 3 + 0.3)],
      ])),
      0,
      '#ffffff',
      3 * f + 1,
      f,
      fade,
    );
  }
  /* ---- the near track units over the hull, and dust from all four ---- */
  for (const [s, cz] of units.slice(2)) trackUnit(s, cz, t, fade);
  dust([-30, 30], -24, -16, t, fade);
}

/** the Juggernaut's armour, over its solids: the corner turrets' twin guns, aimed at you (recoiling as they
    fire), and the mortar pods' tubes (empty until they reload) */
function juggernautOver(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    fine: V3[][] = [],
    slits: V3[][] = [],
    tubes: V3[][] = [];
  for (const g of b.segs) {
    if (g.gone) continue;
    const p = jugPos(g.i);
    if (g.i < 4) {
      /* the turret's housing turns with it: a mantlet over the guns, a bustle behind with a louvre on its back
         and vents on its sides, a hatch and an aerial */
      const a = jugYaw(b, g.i),
        ca = Math.cos(a),
        sa = Math.sin(a),
        K = JUG_TK,
        L = (x: number, y: number, z: number): V3 => [p[0] + (ca * x + sa * z) * K, p[1] + y * K, p[2] + (sa * x - ca * z) * K],
        box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
          prism(
            [
              [y0, z0],
              [y1, z0],
              [y1, z1],
              [y0, z1],
            ],
            x0,
            x1,
          ).map((q) => q.map((v) => L(v[0], v[1], v[2]))),
        right: V3 = [ca, 0, sa],
        fwd: V3 = [sa, 0, -ca];
      plates(box(-2.8, 2.8, -1.1, 1.3, -6.6, -3.4), L(0, 0.1, -5), C1, fade, { dark: 0.1, lit: 0.4, lw: 1.1 });
      louvre(face(L(0, 0.1, -6.62), right, [0, 1, 0], [-fwd[0], 0, -fwd[2]]), 4.4, 1.9, 3, C1, fade);
      for (const sd of [-1, 1]) vent(face(L(sd * 2.82, 0.1, -5), fwd, [0, 1, 0], [right[0] * sd, 0, right[2] * sd]), 0.7, C1, fade);
      plates(box(-2.5, 2.5, -1.2, 1.5, 3.6, 5.6), L(0, 0.2, 4.6), C1, fade, { dark: 0.12, lit: 0.45, lw: 1.1 });
      const hc = L(-1.6, 0, -1);
      plates(cylY(hc[0], hc[2], p[1] + 1.6 * K, p[1] + 2.3 * K, 1.2 * K, 8), [hc[0], p[1] + 1.9 * K, hc[2]], C1, fade, { lw: 0.9 });
      const sw = S.calm ? 0 : Math.sin(b.t * 2.4 + g.i) * 0.5;
      fine.push([L(1.9, 1.3, -5.6), L(1.9 + sw, 6.5, -6.3)]);
      const f = (g.mf ?? 0) / 0.12,
        bars: V3[][] = [];
      for (const k of [0, 1]) {
        const side = (k ? 1 : -1) * K,
          kick = S.calm || g.mk !== k ? 0 : f * 1.2,
          at = (l: number): V3 => [
            p[0] + Math.sin(a) * l * K + Math.cos(a) * side * 1.1,
            p[1] + 0.4 * K,
            p[2] - Math.cos(a) * l * K + Math.sin(a) * side * 1.1,
          ];
        bars.push([at(5.4 - kick), at(11 - kick)]);
        if (f > 0 && g.mk === k) glowAt(at(11.6), 2, '#ffe14d', f * fade);
      }
      bLines(bars, 0, C1, 3.2, 0.5, fade);
      /* a vision slit on the mantlet's face */
      slits.push([L(-1.4, 1.05, 5.62), L(1.4, 1.05, 5.62)]);
    } else if (g.i >= 6) {
      /* a missile launcher: its pedestal on the turret roof, the yoke holding the box, four tubes on its face
         with missiles in them (empty until it reloads), and hazard stripes down its sides */
      const o = jugLauncherAt(b, g.i),
        L = (x: number, y: number, z: number) => jugLauncherPt(b, g.i, [x, y, z]);
      plates(cylY(o[0], o[2], 8, o[1] - 1.2, 1.7, 8), [o[0], 9, o[2]], C1, fade, { dark: 0.1, lit: 0.4, lw: 1 });
      bLines(
        [-1, 1].map((sd): V3[] => [
          [o[0], o[1] - 1.2, o[2]],
          L(sd * 2.6, -0.4, 0.6),
          L(sd * 2.6, 0, 0.6),
        ]),
        0,
        C1,
        2,
        0.3,
        fade,
      );
      const f = (g.mf ?? 0) / 0.12;
      for (let k = 0; k < 4; k++) {
        const c = jugLauncherTube(b, g.i, k),
          x = ((k % 2) - 0.5) * 2.4,
          y = (Math.floor(k / 2) - 0.5) * 1.6;
        fine.push(Array.from({ length: 9 }, (_, q) => L(x + Math.cos(q * 0.785) * 0.6, y + Math.sin(q * 0.785) * 0.6, -3.42)));
        if (!((g.empty ?? 0) & (1 << k))) tubes.push([L(x - 0.4, y, -3.42), L(x, y, -4.1), L(x + 0.4, y, -3.42)]);
        if (g.mk === k && f > 0) glowAt(c, 2.6, '#ff7a1a', f * fade);
      }
      const haz: V3[][] = [];
      for (const sd of [-1, 1])
        for (let z = -2.6; z <= 2.2; z += 1.2) haz.push([L(sd * 2.42, -1.2, z), L(sd * 2.42, 1.2, z + 0.9)]);
      bLines(haz, 0, '#ffd23f', 1.1, 0.4, fade * 0.8);
    } else
      for (let k = 0; k < 4; k++) {
        const c = jugMortar(b, g.i, k),
          ring = Array.from({ length: 9 }, (_, i): V3 => [c[0] + Math.cos(i * 0.785) * 0.9, c[1] - 1.1, c[2] + Math.sin(i * 0.785) * 0.9]);
        tubes.push(ring);
        if (!((g.empty ?? 0) & (1 << k))) tubes.push(diam(c[0], c[1] - 0.9, c[2], 0.35));
        if (g.mk === k && (g.mf ?? 0) > 0) glowAt(c, 2.2, '#ff7a1a', ((g.mf ?? 0) / 0.12) * fade);
      }
  }
  bLines(fine, 0, C1, 1.1, 0.3, fade * 0.85);
  bLines(slits, 0, C2, 1.2, 0.6, fade);
  bLines(tubes, 0, C1, 1.2, 0.4, fade);
}

/** draw a military boss's body; false if this isn't one */
export function milExtras(b: Boss, fade: number): boolean {
  if (b.kind === 'ironclad') ironclad(b, fade);
  else if (b.kind === 'stormcrow') stormcrow(b, fade);
  else if (b.kind === 'juggernaut') juggernaut(b, fade);
  else if (b.kind === 'leviathan') levBody(b, fade);
  else if (b.kind === 'warmachine') warBody(b, fade);
  else return false;
  return true;
}
/** detail drawn over a military boss's armour boxes */
export function milOver(b: Boss, fade: number) {
  if (b.kind === 'ironclad') ironcladOver(b, fade);
  else if (b.kind === 'stormcrow') stormcrowOver(b, fade);
  else if (b.kind === 'juggernaut') juggernautOver(b, fade);
  else if (b.kind === 'leviathan') levOver(b, fade);
  else if (b.kind === 'warmachine') warOver(b, fade);
  launchSmoke(b, fade);
}
