/* The War Machine (sector 13): a long armoured hull carried on four dog-like legs, each knee bending back, trotting
   backwards so its head and guns stay on you. Built like the other military bosses from solid shaded plates with
   neon edges, with the same detail: louvres, vents, pipes, cables, rivets and bolt-on armour. Its armour pieces
   (the guns) are drawn as solid boxes in boss.ts; this draws the body and legs under them (warBody) and the guns'
   own detail over them (warOver). In a lagoon its legs stand in the water: everything is cut off at the surface
   (water.on, set in boss.ts), and each footfall splashes. */
import { WAR_AXIS, WAR_BASE, WAR_DROP, WAR_WADE, warEl, warHip, warKnee, warFoot, warMuzzle, warPos, warPt, warTurn, warYaw, look } from '../game/bossShape';
import { S } from '../settings';
import type { Boss, V3 } from '../types';
import { bLines, diam, glowAt, plates, prism } from './bossKit';
import { boxL, cylY, depth, face, facing, loft, louvre, pipe, pressed, shadow, vent, wires, type Face } from './bossMil';

const BRASS = '#ffc65a';
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (v: V3): V3 => {
  const m = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / m, v[1] / m, v[2] / m];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];

/** a tapered limb from a to b: n sides, radius r0 at a and r1 at b, flattened across (sq, 1 round), capped */
function limb(a: V3, b: V3, r0: number, r1: number, n = 6, sq = 1): V3[][] {
  const d = unit(sub(b, a)),
    up: V3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
    s = unit(cross(d, up)),
    t = cross(s, d),
    ring = (c: V3, r: number) =>
      Array.from({ length: n }, (_, i): V3 => {
        const q = (i / n) * 6.283 + Math.PI / n;
        return add(add(c, s, Math.cos(q) * r * sq), t, Math.sin(q) * r);
      }),
    A = ring(a, r0),
    B = ring(b, r1),
    out: V3[][] = [A, B];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    out.push([A[i], A[j], B[j], B[i]]);
  }
  return out;
}
/** a joint: a short drum across the leg (along x) at c */
function drum(c: V3, r: number, w: number, n = 8): V3[][] {
  const P = Array.from({ length: n }, (_, i): [number, number] => {
    const q = (i / n) * 6.283;
    return [c[1] + Math.sin(q) * r, c[2] + Math.cos(q) * r];
  });
  return prism(P, c[0] - w / 2, c[0] + w / 2);
}

/** the torso's cross sections along its length: [z, half width, half height, middle height] */
const TORSO: [number, number, number, number][] = [
  [-31, 7.5, 6.5, 0],
  [-27, 10.5, 8.6, 1],
  [-17, 12.6, 9.6, 2],
  [-4, 12.2, 9.2, 2.2],
  [10, 12.6, 9.6, 2.2],
  [23, 12, 9, 1.8],
  [31, 8.5, 6.6, 1],
  [34, 5, 4, 1],
];
/** its half width and the top of its back at z (for putting things on it) */
function torsoAt(z: number): [number, number, number] {
  for (let i = 0; i < TORSO.length - 1; i++) {
    const a = TORSO[i],
      c = TORSO[i + 1];
    if (z >= a[0] && z <= c[0]) {
      const u = (z - a[0]) / (c[0] - a[0]);
      return [a[1] + (c[1] - a[1]) * u, a[3] + a[2] + (c[3] + c[2] - a[3] - a[2]) * u, a[3] + (c[3] - a[3]) * u];
    }
  }
  return [6, 6, 1];
}

/** the tread on the back of a lower leg, from the knee to the ankle: folded away as it walks, under it when it kneels.
    Road wheels, a sprocket at each end, an armoured skirt, and links that run round it */
function tread(b: Boss, kn: V3, an: V3, fade: number) {
  const C1 = look.col,
    L = Math.hypot(an[1] - kn[1], an[2] - kn[2]) || 1,
    d = [(an[1] - kn[1]) / L, (an[2] - kn[2]) / L],
    n = [d[1], -d[0]],
    /* (u along the leg from the knee, v away from it) */
    at = (u: number, v: number): [number, number] => [kn[1] + d[0] * u + n[0] * v, kn[2] + d[1] * u + n[1] * v],
    r = 2.35,
    a0 = 0.6,
    a1 = L + 1.2,
    mid = (a0 + a1) / 2,
    x0 = an[0] - 3,
    x1 = an[0] + 3,
    end = (c: number, from: number): [number, number][] => Array.from({ length: 6 }, (_, i) => at(c + Math.cos(from + (i / 5) * Math.PI) * r, r + Math.sin(from + (i / 5) * Math.PI) * r)),
    prof = [...end(a1 - r, -Math.PI / 2), ...end(a0 + r, Math.PI / 2)],
    cen: V3 = [an[0], ...at(mid, r)];
  plates(prism(prof, x0, x1), cen, C1, fade, { dark: 0.07, lit: 0.28, lw: 1.1 });
  plates(prism([at(a0 + 1, -0.3), at(a1 - 1, -0.3), at(a1 - 2, 1.5), at(a0 + 2, 1.5)], x0 - 0.5, x1 + 0.5), [an[0], ...at(mid, 0.6)], C1, fade, { dark: 0.12, lit: 0.42, lw: 1 });
  const disc = (x: number, u: number, v: number, q: number, k = 9): V3[] => Array.from({ length: k }, (_, i): V3 => [x, ...at(u + Math.cos((i / k) * 6.283) * q, v + Math.sin((i / k) * 6.283) * q)]),
    wheels: V3[][] = [],
    fine: V3[][] = [],
    spin = S.calm ? 0 : -(b.run ?? 0) / r;
  for (const x of [x0 - 0.15, x1 + 0.15]) {
    for (let k = 0; k < 4; k++) {
      const u = a0 + r + (k * (a1 - a0 - 2 * r)) / 3,
        a = spin + k;
      wheels.push(disc(x, u, r + 0.5, k % 3 ? 1.45 : 1.8));
      fine.push([[x, ...at(u - Math.cos(a) * 1.3, r + 0.5 - Math.sin(a) * 1.3)], [x, ...at(u + Math.cos(a) * 1.3, r + 0.5 + Math.sin(a) * 1.3)]]);
    }
  }
  plates(wheels, cen, C1, fade, { dark: 0.16, lit: 0.42, lw: 0.9 });
  bLines(fine, 0, look.core, 1, 0.4, fade * 0.8);
  /* the links across the outside of the track */
  const seg = prof.map((p, i) => Math.hypot(p[0] - prof[(i + 1) % prof.length][0], p[1] - prof[(i + 1) % prof.length][1])),
    tot = seg.reduce((a, c) => a + c, 0),
    gap = tot / Math.round(tot / 1.9),
    links: V3[][] = [];
  for (let s = S.calm ? 0 : (b.run ?? 0) % gap; s < tot; s += gap) {
    let i = 0,
      q = s;
    while (q > seg[i] && i < seg.length - 1) q -= seg[i++];
    const p = prof[i],
      c = prof[(i + 1) % prof.length],
      u = q / (seg[i] || 1),
      y = p[0] + (c[0] - p[0]) * u,
      z = p[1] + (c[1] - p[1]) * u;
    links.push([[x0, y, z], [x1, y, z]]);
  }
  bLines(links, 0, C1, 1, 0.2, fade * 0.6);
}

/** one leg: hip drum, armoured thigh, knee, shin, ankle and a splayed foot, with hydraulic rams and cables */
/** the waterline on it while it wades (boss frame) */
const waterLine = (b: Boss) => -WAR_BASE + 0.3 + (b.knl ?? 0) * WAR_DROP + (b.wade ?? 0) * WAR_WADE - (b.bob ?? 0) - 0.6 / (b.S || 1);
function leg(b: Boss, k: number, fade: number) {
  const C1 = look.col,
    h = warHip(k),
    kn = warKnee(b, k),
    f = warFoot(b, k),
    sx = Math.sign(h[0]),
    /* (wading, whatever's under the water isn't drawn: the shin stops at the surface) */
    wl = waterLine(b),
    wet = (b.wade ?? 0) > 0.3 && f[1] < wl && kn[1] > wl + 1,
    an = mix(kn, f, wet ? Math.min(0.86, (kn[1] - wl) / (kn[1] - f[1])) : 0.86),
    o = { dark: 0.08, lit: 0.34, lw: 0.9 };
  /* the hip: a big drum on the hull's flank, brass-rimmed */
  plates(drum([h[0] + sx * 1.5, h[1], h[2]], 5, 4.5), [h[0] + sx * 1.5, h[1], h[2]], C1, fade, o);
  /* the thigh: thick at the hip, tapering to the knee, with an armour plate on its outer face */
  plates(limb(h, kn, 4.4, 3, 6, 1.15), mix(h, kn, 0.5), C1, fade, o);
  tread(b, kn, an, fade);
  /* the shin: slimmer, down to the ankle; a short ankle and the foot */
  plates(limb(kn, an, 2.8, 2, 6), mix(kn, an, 0.5), C1, fade, { dark: 0.09, lit: 0.36, lw: 1 });
  if (!wet) plates(limb(an, f, 1.9, 1.5, 6), mix(an, f, 0.5), C1, fade, { dark: 0.1, lit: 0.36, lw: 1 });
  /* the knee: a drum, and an armoured cap on its back point */
  plates(drum(kn, 3.4, 4.8), kn, C1, fade, { dark: 0.12, lit: 0.44, lw: 1 });
  const back = unit(add(sub(kn, h), sub(kn, an))),
    cap = add(kn, back, 3);
  plates(limb(kn, cap, 2.6, 0.4, 5), mix(kn, cap, 0.4), C1, fade, { dark: 0.12, lit: 0.46, lw: 0.9 });
  /* the foot: a rounded pad with three toes splayed forward and one back */
  const pad: V3[][] = [];
  for (const [dx, dz] of [
    [-1.4, -3.4],
    [0, -3.8],
    [1.4, -3.4],
    [0, 3],
  ])
    pad.push(...limb([f[0], f[1] + 0.9, f[2]], [f[0] + dx * 1.6, f[1] + 0.2, f[2] + dz], 1.1, 0.5, 5));
  if (!wet) plates(pad, [f[0], f[1] + 0.8, f[2]], C1, fade, { dark: 0.12, lit: 0.42, lw: 0.9 });
  /* hydraulic rams: one from the hull to the thigh, one from the thigh to the shin; brass rods sliding out of
     dark cylinders */
  const rams: [V3, V3][] = [
      [
        [h[0] + sx * 1, h[1] + 6, h[2] + (k < 2 ? 7 : -7)],
        mix(h, kn, 0.55),
      ],
      [mix(h, kn, 0.3), mix(kn, an, 0.4)],
    ],
    body: V3[][] = [],
    rod: V3[][] = [];
  for (const [a, c] of rams) {
    const m = mix(a, c, 0.55);
    body.push([a, m]);
    rod.push([m, c]);
  }
  bLines(body, 0, look.col, 3.2, 0.15, fade);
  bLines(rod, 0, BRASS, 1.4, 0.5, fade * 0.9);
  /* cables from the hip down the back of the thigh to the knee, and brass rims on the drums */
  wires([[[h[0] + sx * 3.5, h[1] - 3, h[2]], mix(kn, h, 0.1)]], 3, 1.1, [0, 0, 0.35], C1, BRASS, fade);
  const rim = (c: V3, r: number, x: number): V3[] =>
    Array.from({ length: 13 }, (_, i): V3 => [x, c[1] + Math.sin((i / 12) * 6.283) * r, c[2] + Math.cos((i / 12) * 6.283) * r]);
  bLines([rim(h, 5, h[0] + sx * 3.8), rim(h, 2.2, h[0] + sx * 3.85), rim(kn, 3.4, kn[0] + sx * 2.45)], 0, BRASS, 1.1, 0.45, fade * 0.9);
}

/** dust (on land) or a splash and spreading rings on the water (wading) where each foot came down */
function footfalls(b: Boss, fade: number) {
  const wl = waterLine(b);
  for (const q of b.steps ?? []) {
    const u = q.t / 1.4;
    if (q.wet) {
      /* rings spreading on the surface, and spray thrown up and falling back */
      const rings: V3[][] = [];
      for (const [r0, a] of [
        [3, 1],
        [1.5, 0.7],
      ]) {
        const r = r0 + u * 11 * a;
        rings.push(Array.from({ length: 17 }, (_, i): V3 => [q.p[0] + Math.cos((i / 16) * 6.283) * r, wl + 0.15, q.p[2] + Math.sin((i / 16) * 6.283) * r * 0.9]));
      }
      bLines(rings, 0, '#c9fbff', 1.2, 0.45, fade * (1 - u) * 0.9);
      if (u < 0.6)
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * 6.283 + q.p[2],
            v = u / 0.6,
            p: V3 = [q.p[0] + Math.cos(a) * (1.5 + v * 5), wl + Math.sin(v * Math.PI) * (5 + (i % 3) * 2), q.p[2] + Math.sin(a) * (1.5 + v * 4)];
          glowAt(p, 2.2 + v * 2, '#dff8ff', (1 - v) * 0.5 * fade);
        }
    } else if (u < 0.9)
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * 6.283 + q.p[0],
          v = u / 0.9;
        glowAt([q.p[0] + Math.cos(a) * (2 + v * 6), q.p[1] + 1 + v * 3, q.p[2] + Math.sin(a) * (2 + v * 5)], 2.5 + v * 4, '#d9c2b0', (1 - v) * 0.3 * fade);
      }
  }
  /* wading: a ring of foam round each leg where it stands in the water */
  if ((b.wade ?? 0) > 0.4) {
    const foam: V3[][] = [];
    for (let k = 0; k < 4; k++) {
      const kn = warKnee(b, k),
        f = warFoot(b, k),
        u = Math.max(0, Math.min(1, (wl - kn[1]) / ((f[1] - kn[1]) || -1))),
        c = mix(kn, f, u);
      if (c[1] > wl + 0.5) continue;
      const r = 2.8 + (S.calm ? 0 : Math.sin(b.t * 5 + k) * 0.4);
      foam.push(Array.from({ length: 13 }, (_, i): V3 => [c[0] + Math.cos((i / 12) * 6.283) * r, wl + 0.12, c[2] + Math.sin((i / 12) * 6.283) * r]));
    }
    bLines(foam, 0, '#e8fdff', 1.6, 0.6, fade * Math.min(1, ((b.wade ?? 0) - 0.4) * 3));
  }
}

/** the body: legs (far ones first), the long torso with its armour, head, turret and siege cannons */
export function warBody(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    t = b.t,
    calm = S.calm;
  if ((b.wade ?? 0) < 0.3) shadow(-26, 26, -42, 40, -WAR_BASE + 0.3 - (b.bob ?? 0) + (b.knl ?? 0) * WAR_DROP, fade * (1 - (b.wade ?? 0) * 3));
  /* (each foot that's down) */
  if ((b.wade ?? 0) < 0.3 && !b.knl)
    pressed([0, 1, 2, 3].map((k) => warFoot(b, k)).filter((f) => f[1] < -WAR_BASE + 2.4 - (b.bob ?? 0)).map((f) => [f[0], f[2] - 1.5, 4, 5.5]), -WAR_BASE + 0.35 - (b.bob ?? 0), fade * (1 - (b.wade ?? 0) * 3));
  const legs = [0, 1, 2, 3].sort((u, v) => depth(warKnee(b, v)) - depth(warKnee(b, u)));
  /* (the two legs on the far side, then the body over them, then the near two) */
  const far = legs.filter((k) => depth(warHip(k)) > depth([0, -6, warHip(k)[2]]));
  for (const k of far) leg(b, k, fade);
  /* ---- the torso: long and rounded, like a hound's chest and back, armoured over ---- */
  const T = loft(TORSO, 12);
  T.push([...TORSO.slice(0, 1).flatMap(([z, hw, hh, yc]) => Array.from({ length: 12 }, (_, i): V3 => {
    const a = (i / 12) * 6.283 + Math.PI / 12;
    return [Math.cos(a) * hw, yc + Math.sin(a) * hh, z];
  }))]);
  plates(T, [0, 1.5, 0], C1, fade, { dark: 0.1, lit: 0.4, lw: 1.3 });
  /* armoured plates down its back, overlapping like a tank's, each with a row of rivets */
  const rivets: V3[][] = [],
    fine: V3[][] = [];
  for (let z = -24; z <= 24; z += 8) {
    const [hw, top] = torsoAt(z + 3.5),
      w = hw * 0.62;
    plates(
      prism(
        [
          [top - 0.3, z],
          [top + 1.3, z + 0.8],
          [top + 1.1, z + 7.6],
          [top - 0.3, z + 7.2],
        ],
        -w,
        w,
      ),
      [0, top - 2, z + 4],
      C1,
      fade,
      { dark: 0.11, lit: 0.44, lw: 1 },
    );
    for (let x = -w + 1; x <= w - 1; x += 2.2) rivets.push(diam(x, top + 1.45, z + 1.4, 0.22));
  }
  /* its flanks: a long armoured skirt on each side, with louvres, a pipe run, cables and rivets */
  for (const sx of [-1, 1]) {
    const sk = (z: number, y: number): V3 => {
      const [hw, , yc] = torsoAt(z);
      return [sx * (hw + 0.6), yc + y, z];
    };
    plates(
      [
        [sk(-22, 5), sk(20, 5), sk(20, -5.5), sk(-22, -5.5)].map((p) => [p[0] + sx * 0.4, p[1], p[2]] as V3),
      ],
      [0, 2, 0],
      C1,
      fade,
      { dark: 0.09, lit: 0.38, lw: 1.1 },
    );
    const fc = (z: number, y: number): Face => face(sk(z, y).map((v, i) => (i === 0 ? v + sx * 0.5 : v)) as V3, [0, 0, -sx], [0, 1, 0], [sx, 0, 0]);
    if (facing(fc(0, 0))) {
      for (const z of [-12, -2, 8]) louvre(fc(z, 0.6), 6.5, 3.6, 4, C1, fade);
      vent(fc(16, 0.5), 1.6, C1, fade, calm ? 0.3 : 0.3 + 0.2 * Math.sin(t * 3 + sx));
      vent(fc(-18, 0.5), 1.3, C1, fade);
      pipe(
        [
          [sk(-24, 3.8), sk(20, 3.8), sk(26, 5.5)].map((p) => [p[0] + sx * 0.9, p[1], p[2]] as V3),
          [sk(-20, -4), sk(-8, -4), sk(-6, -2.6), sk(10, -2.6), sk(12, -4), sk(18, -4)].map((p) => [p[0] + sx * 0.9, p[1], p[2]] as V3),
        ],
        C1,
        fade,
        0.9,
      );
      /* (brass flanges on the upper pipe) */
      for (const z of [-16, -4, 8]) {
        const c = sk(z, 3.8);
        fine.push(Array.from({ length: 9 }, (_, i): V3 => [c[0] + sx * 0.95, c[1] + Math.sin((i / 8) * 6.283) * 0.8, c[2] + Math.cos((i / 8) * 6.283) * 0.8]));
      }
      const zs = [-20, -10, 0, 10, 19],
        runs: [V3, V3][] = [];
      for (let q = 0; q < zs.length - 1; q++) {
        const a = sk(zs[q], -5.6),
          c = sk(zs[q + 1], -5.6);
        runs.push([
          [a[0] + sx * 0.8, a[1], a[2]],
          [c[0] + sx * 0.8, c[1], c[2]],
        ]);
      }
      wires(runs, 3, 0.9, [0, -0.35, 0], C1, BRASS, fade);
      for (let z = -21; z <= 19; z += 2.6) {
        const p = sk(z, 4.6);
        rivets.push(diam(p[0] + sx * 0.45, p[1], p[2], 0.2));
        const q = sk(z, -5);
        rivets.push(diam(q[0] + sx * 0.45, q[1], q[2], 0.2));
      }
    }
  }
  /* ---- the head: a wedge of armour on a short neck, a red visor slit, four sensor eyes, and blast doors over
     its reactor that slide apart when it opens ---- */
  plates(loft([
    [-30, 6, 5, -0.5],
    [-34, 6.6, 5.4, -0.8],
    [-38, 5.4, 4.4, -1],
    [-40, 3.8, 3.2, -1.2],
  ], 10), [0, -0.8, -35], C1, fade, { dark: 0.12, lit: 0.46, lw: 1.2 });
  const visor: V3[][] = [
    [
      [-4.6, 2.4, -37.4],
      [4.6, 2.4, -37.4],
    ],
  ];
  bLines(visor, 0, C2, 2.2, 0.8, fade);
  for (const [x, y] of [
    [-3.2, 3.7],
    [3.2, 3.7],
    [-4.6, -3.4],
    [4.6, -3.4],
  ])
    glowAt([x, y, -38], 1.6, C2, (0.55 + (calm ? 0 : 0.25 * Math.sin(t * 4 + x))) * fade);
  const open = b.open ?? 0;
  for (const sx of [-1, 1]) {
    const x0 = sx * (0.1 + open * 3.4),
      x1 = sx * (3.3 + open * 3.4);
    plates(
      [
        [
          [x0, 1.4, -40.3],
          [x1, 1.4, -39.6],
          [x1, -3.6, -39.6],
          [x0, -3.6, -40.3],
        ],
      ],
      [x0 * 0.5, -1, -36],
      C1,
      fade,
      { dark: 0.14, lit: 0.5, lw: 1 },
    );
  }
  /* jaw armour under the head, and a sensor mast on its back */
  plates(prism([
    [-5, -31],
    [-6.6, -36],
    [-4.6, -39.5],
    [-3.6, -36],
  ], -4.4, 4.4), [0, -4.6, -35], C1, fade, { dark: 0.1, lit: 0.4, lw: 1 });
  const sw = calm ? 0 : Math.sin(t * 1.8) * 0.6;
  fine.push([
    [0, torsoAt(30)[1], 30],
    [sw, torsoAt(30)[1] + 10, 31.5],
  ]);
  glowAt([sw, torsoAt(30)[1] + 10, 31.5], 1.4, '#ff2e4d', (calm ? 0.6 : 0.4 + 0.4 * (Math.sin(t * 6) > 0 ? 1 : 0)) * fade);
  /* ---- exhaust stacks over its hindquarters, glowing and puffing smoke ---- */
  for (const sx of [-1, 1]) {
    const x = sx * 9,
      z = 19,
      y0 = torsoAt(z)[1] - 1.5;
    plates(cylY(x, z, y0, y0 + 8, 1.5, 8), [x, y0 + 4, z], C1, fade, { dark: 0.1, lit: 0.42, lw: 1 });
    bLines([Array.from({ length: 9 }, (_, i): V3 => [x + Math.cos((i / 8) * 6.283) * 1.7, y0 + 6.5, z + Math.sin((i / 8) * 6.283) * 1.7])], 0, BRASS, 1, 0.45, fade);
    glowAt([x, y0 + 8.3, z], 2.2, '#ff7a2e', 0.5 * fade);
    for (let i = 0; i < 4; i++) {
      const ph = calm ? i / 4 : (t * 0.8 + i / 4 + sx * 0.3) % 1;
      glowAt([x + ph * 2, y0 + 9 + ph * 9, z + ph * 7], 2 + ph * 5, '#6b5a66', (1 - ph) * 0.35 * fade);
    }
  }
  /* vents on its back, either side of the turret */
  for (const sx of [-1, 1]) {
    const [hw, top] = torsoAt(-14);
    void hw;
    vent(face([sx * 6.5, top + 1.4, -16], [1, 0, 0], [0, 0, -1], [0, 1, 0]), 1.4, C1, fade, calm ? 0.3 : 0.25 + 0.2 * Math.sin(t * 2.5 + sx));
  }
  /* ---- the turret on its back: a low ring and a wedge body that turn, carrying the siege cannons' barrels ---- */
  const ty = b.ty ?? 0,
    top0 = torsoAt(WAR_AXIS)[1],
    Tn = (p: V3) => warTurn(p, ty),
    /* (a point on a siege cannon, turned with the turret: the barrels stay level with it) */
    Bn = (p: V3) => warTurn(p, ty);
  plates(cylY(0, WAR_AXIS, top0 - 0.5, top0 + 2.2, 7.5, 12), [0, top0 + 1, WAR_AXIS], C1, fade, { dark: 0.1, lit: 0.4, lw: 1.1 });
  plates(
    prism(
      [
        [top0 + 2, -9],
        [top0 + 5.6, -6.5],
        [top0 + 6, 5],
        [top0 + 2, 6.5],
      ],
      -7.4,
      7.4,
    ).map((pl) => pl.map((p) => Tn([p[0], p[1], p[2] + WAR_AXIS]))),
    Tn([0, top0 + 3.5, WAR_AXIS]),
    C1,
    fade,
    { dark: 0.11, lit: 0.44, lw: 1.2 },
  );
  louvre(face(Tn([0, top0 + 4.5, WAR_AXIS + 6.6]), Tn([1, 0, 0]).map((v, i) => v - Tn([0, 0, 0])[i]) as V3, [0, 1, 0], sub(Tn([0, 0, 1]), Tn([0, 0, 0]))), 8, 2.2, 3, C1, fade);
  /* the twin siege cannons' barrels, from their housings out past its head; coils along them light up from the
     breech to the muzzle as they charge, and the barrels kick back when they fire */
  const chg = b.chg ? 1 - b.chg / 1 : 0,
    kick = calm ? 0 : (b.rec ?? 0) * 6,
    bars: V3[][] = [],
    coils: V3[][] = [],
    hot: V3[][] = [];
  for (const sx of [-1, 1]) {
    const x = sx * 5,
      y = 15.5,
      z0 = -13 + kick,
      z1 = -42 + kick;
    plates(
      prism(
        [
          [y - 1.1, z0],
          [y + 1.1, z0],
          [y + 1.1, z1],
          [y - 1.1, z1],
        ],
        x - 1.1,
        x + 1.1,
      ).map((pl) => pl.map((p) => Bn(p))),
      Bn([x, y, (z0 + z1) / 2]),
      C1,
      fade,
      { dark: 0.1, lit: 0.42, lw: 1 },
    );
    /* a muzzle brake */
    plates(
      prism(
        [
          [y - 1.7, z1 - 0.2],
          [y + 1.7, z1 - 0.2],
          [y + 1.7, z1 + 2.6],
          [y - 1.7, z1 + 2.6],
        ],
        x - 1.7,
        x + 1.7,
      ).map((pl) => pl.map((p) => Bn(p))),
      Bn([x, y, z1 + 1.2]),
      C1,
      fade,
      { dark: 0.12, lit: 0.46, lw: 1 },
    );
    for (let q = 0; q < 8; q++) {
      const z = z0 - 4 - q * 3.6,
        ring = Array.from({ length: 9 }, (_, i): V3 => Bn([x + Math.cos((i / 8) * 6.283) * 1.6, y + Math.sin((i / 8) * 6.283) * 1.6, z]));
      (chg > q / 8 ? hot : coils).push(ring);
    }
    bars.push([Bn([x, y + 1.2, z0]), Bn([x, y + 1.2, z1])]);
  }
  bLines(coils, 0, BRASS, 1, 0.35, fade * 0.85);
  if (hot.length) bLines(hot, 0, '#ff5a3d', 2, 0.9, fade);
  bLines(bars, 0, C1, 0.8, 0.3, fade * 0.6);
  bLines(rivets, 0, BRASS, 0.9, 0.4, fade * 0.8);
  bLines(fine, 0, BRASS, 1, 0.45, fade * 0.85);
  /* the near legs over the body, and the footfalls */
  for (const k of legs) if (!far.includes(k)) leg(b, k, fade);
  footfalls(b, fade);
}

/** the guns' detail over their armour boxes: rotary barrels that spin as they fire, ammunition belts, rack tubes
    with missiles in them, mortar tubes, the chin and knee guns' barrels, flashes */
export function warOver(b: Boss, fade: number) {
  const C1 = look.col,
    fine: V3[][] = [],
    tubes: V3[][] = [],
    barrels: V3[][] = [],
    haz: V3[][] = [];
  for (const g of b.segs) {
    if (g.gone) continue;
    const i = g.i,
      L = (p: V3) => warPt(b, i, p),
      f = (g.mf ?? 0) / 0.12;
    if (i > 12) {
      /* a Gatling gun over its tail: six barrels in a ring on a post */
      const p = warPos(i, b),
        spin = S.calm ? 0 : b.t * ((g.lock ?? 0) > b.t ? 14 : 1);
      plates(cylY(p[0], p[2], p[1] - 5, p[1] - 2.4, 1.6, 8), [p[0], p[1] - 3.6, p[2]], C1, fade, { dark: 0.1, lit: 0.4, lw: 1 });
      for (let k = 0; k < 6; k++) {
        const t = (k / 6) * 6.283 + spin;
        barrels.push([L([Math.cos(t), Math.sin(t), -4]), L([Math.cos(t), Math.sin(t), -11])]);
      }
      for (const z of [-5, -10.6]) fine.push(Array.from({ length: 9 }, (_, q) => L([Math.cos(q * 0.785) * 1.5, Math.sin(q * 0.785) * 1.5, z])));
      if (f > 0) glowAt(warMuzzle(b, i, 0), 2.6, '#ffe14d', f * fade);
    } else if (i > 10) {
      /* a panel in its flank: two doors that part, the light of the bay behind them, hazard stripes along the sill */
      const sd = i === 11 ? -1 : 1,
        x = sd * 1.56,
        o = (g.door ?? 0) * 4.6;
      for (const k of [-1, 1]) {
        const z0 = k * (0.3 + o),
          z1 = k * 5.4;
        if (Math.abs(z0) < 5.2) fine.push([L([x, -3.2, z0]), L([x, 3.2, z0]), L([x, 3.2, z1]), L([x, -3.2, z1]), L([x, -3.2, z0])]);
      }
      if (g.door) for (const z of [-3, 0, 3]) glowAt(L([x, 0, z]), 3, '#c58bff', g.door * 0.6 * fade);
      for (let z = -5; z < 5; z += 1.6) haz.push([L([x, -3.9, z]), L([x, -3.4, z + 0.8])]);
    } else if (i < 2) {
      /* a rotary cannon: six barrels in a ring, spinning while it fires, a muzzle ring, an ammunition belt
         looping back into the hull and a louvre on the housing's side */
      const spin = S.calm ? 0 : b.t * (f > 0 || (g.lock ?? 0) > b.t ? 14 : 1.5);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * 6.283 + spin;
        barrels.push([L([Math.cos(a) * 1.3, Math.sin(a) * 1.3, -5.8]), L([Math.cos(a) * 1.3, Math.sin(a) * 1.3, -14])]);
      }
      for (const z of [-6.5, -11, -14])
        fine.push(Array.from({ length: 9 }, (_, q) => L([Math.cos((q / 8) * 6.283) * 1.9, Math.sin((q / 8) * 6.283) * 1.9, z])));
      const p = warPos(i, b),
        sx = Math.sign(p[0]);
      wires([[L([sx * 3.4, -1.5, 2]), [sx * 12.6, -4, -10]]], 3, 1.2, [0, 0, 0.4], C1, '#ffc65a', fade);
      const yw = warYaw(b, i),
        side: V3 = [Math.cos(yw) * sx, 0, Math.sin(yw) * sx];
      louvre(face(L([sx * 3.45, 0, 1]), [Math.sin(yw), 0, -Math.cos(yw)], [0, 1, 0], side), 6, 2.6, 3, C1, fade);
      if (f > 0) glowAt(warMuzzle(b, i, g.mk ?? 0), 3, '#ffe14d', f * fade);
    } else if (i < 4) {
      /* a missile rack: six tubes on its face with missiles in them (empty until it reloads), hazard stripes, and
         its pedestal on the back */
      const o = warPos(i, b);
      plates(cylY(o[0], o[2], o[1] - 3.6, o[1] - 1.6, 1.8, 8), [o[0], o[1] - 2.6, o[2]], C1, fade, { dark: 0.1, lit: 0.4, lw: 1 });
      for (let k = 0; k < 6; k++) {
        const x = ((k % 3) - 1) * 1.9,
          y = (Math.floor(k / 3) - 0.5) * 1.6;
        fine.push(Array.from({ length: 9 }, (_, q) => L([x + Math.cos(q * 0.785) * 0.7, y + Math.sin(q * 0.785) * 0.7, -4.22])));
        if (!((g.empty ?? 0) & (1 << k))) tubes.push([L([x - 0.4, y, -4.22]), L([x, y, -4.9]), L([x + 0.4, y, -4.22])]);
        if (g.mk === k && f > 0) glowAt(warMuzzle(b, i, k), 2.6, '#ff7a1a', f * fade);
      }
      for (const sd of [-1, 1]) for (let z = -3.4; z <= 3; z += 1.3) haz.push([L([sd * 3.22, -2, z]), L([sd * 3.22, 2, z + 1])]);
      void warEl;
    } else if (i < 6) {
      for (let k = 0; k < 4; k++) {
        const c = warMuzzle(b, i, k);
        tubes.push(Array.from({ length: 9 }, (_, q): V3 => [c[0] + Math.cos(q * 0.785) * 1, c[1] - 1.2, c[2] + Math.sin(q * 0.785) * 1]));
        if (!((g.empty ?? 0) & (1 << k))) tubes.push(diam(c[0], c[1] - 1, c[2], 0.4));
        if (g.mk === k && f > 0) glowAt(c, 2.4, '#ff7a1a', f * fade);
      }
      const p = warPos(i, b);
      fine.push(...boxL([p[0], p[1] - 1.2, p[2] + 3.9], [2.6, 1.4, 0.15]));
    } else if (i === 6) {
      for (const sx of [-0.9, 0.9]) barrels.push([L([sx, 0, -3.6]), L([sx, 0, -9])]);
      if (f > 0) glowAt(warMuzzle(b, i, g.mk ?? 0), 2.4, '#ffe14d', f * fade);
    } else if (i < 9) {
      barrels.push([L([0, 0, -3.2]), L([0, 0, -6.5])]);
      if (f > 0) glowAt(warMuzzle(b, i, 0), 2.2, '#ffe14d', f * fade);
    } else {
      /* a siege cannon's housing: brass bands and a glow at its breech while it charges */
      for (const z of [-4, 0, 4]) fine.push(Array.from({ length: 5 }, (_, q) => L([q % 4 < 2 ? -2.85 : 2.85, q === 1 || q === 2 ? 3.05 : -3.05, z])));
      if (b.chg) glowAt(L([0, 0, -7.2]), 3, '#ff5a3d', 0.6 * fade);
      if (f > 0) glowAt(warMuzzle(b, i, 0), 4, '#ffffff', f * fade);
    }
  }
  bLines(barrels, 0, C1, 2.2, 0.45, fade);
  bLines(fine, 0, '#ffc65a', 1, 0.4, fade * 0.85);
  bLines(tubes, 0, C1, 1.2, 0.4, fade);
  bLines(haz, 0, '#ffd23f', 1.1, 0.4, fade * 0.8);
  void WAR_AXIS;
}
