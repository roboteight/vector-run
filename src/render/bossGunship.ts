/* The Maw: an armoured attack helicopter, jaws painted on its nose. One solid model, so near parts hide far ones. */
import { bWorld, look } from '../game/bossShape';
import { gunshipEl, GUNSHIP_POS, gunshipYaw, isChin, swivel, ROTOR } from '../game/gunshipShape';
import { S } from '../settings';
import type { Boss, V3 } from '../types';
import { dets, louvres, piping, seams, Solid, type Look } from './solid';

const GLASS = '#5fd8ff',
  STEEL = '#8aa58a',
  TOOTH = '#fff3d8';
/** the hull along its length: z, half width, bottom, top */
const HULL: [number, number, number, number][] = [
  [-36, 1.4, -4, 0],
  [-31, 3.4, -6, 1.8],
  [-23, 4.8, -7, 3.6],
  [-13, 5.8, -7.4, 5.4],
  [-3, 6.4, -7.4, 6.6],
  [10, 6.4, -7.2, 6.6],
  [20, 5, -5.6, 5.8],
  [30, 2.8, -1.8, 5],
  [46, 2, 0.4, 4.4],
  [63, 1.3, 1.2, 3.8],
];
const ring = ([z, w, y0, y1]: [number, number, number, number]): V3[] => {
  const m = y0 + (y1 - y0) * 0.36,
    n = y0 + (y1 - y0) * 0.72;
  return [
    [-w * 0.55, y0, z],
    [w * 0.55, y0, z],
    [w, m, z],
    [w * 0.92, n, z],
    [w * 0.45, y1, z],
    [-w * 0.45, y1, z],
    [-w * 0.92, n, z],
    [-w, m, z],
  ];
};
/** a body lofted through rings of points, closed at both ends */
export function skin(m: Solid, rs: V3[][], col: string, o: Look = {}, det?: (i: number, j: number) => Look['det']) {
  const mid = (r: V3[]): V3 => r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length, s[2] + p[2] / r.length] as V3, [0, 0, 0] as V3);
  for (let i = 0; i + 1 < rs.length; i++) {
    const a = mid(rs[i]),
      b = mid(rs[i + 1]),
      c: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      n = rs[i].length;
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      m.face([rs[i][j], rs[i + 1][j], rs[i + 1][k], rs[i][k]], c, col, { ...o, det: det?.(i, j) });
    }
  }
  const inn = rs.length > 1 ? mid(rs[1]) : mid(rs[0]);
  m.face(rs[0], inn, col, o);
  m.face(rs[rs.length - 1], mid(rs[rs.length - 2]), col, o);
}

export function drawGunship(b: Boss, fade: number) {
  const C = look.col,
    R = look.core,
    m = new Solid((p) => bWorld(p[0], p[1], p[2], 0), false, fade),
    lit = (i: number) => b.segs[i].hit > 0,
    has = (i: number) => !!b.segs[i] && !b.segs[i].gone;
  skin(m, HULL.map(ring), C, { dark: 0.1, lit: 0.3 }, (i, j) =>
    i === 4 && (j === 2 || j === 6) ? louvres(0.2, 0.8, 0.2, 0.8, 4) : i >= 2 && i < 6 && (j === 1 || j === 7) ? dets(seams(0.5), piping(0.4)) : i > 6 ? seams(0.5) : undefined,
  );
  /* the jaws and eyes painted on its nose */
  for (const s of [-1, 1]) {
    const at = (u: number, y: number): V3 => {
        const z = -35.5 + u * 15,
          i = HULL.findIndex((h, n) => n + 1 < HULL.length && z >= h[0] && z <= HULL[n + 1][0]),
          k = (z - HULL[i][0]) / (HULL[i + 1][0] - HULL[i][0]);
        return [s * (HULL[i][1] + (HULL[i + 1][1] - HULL[i][1]) * k + 0.25), y, z];
      },
      up: V3[] = [],
      low: V3[] = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      up.push(at(u, -1.8 - u * 0.6 + (i % 2 ? -1.5 : 0)));
      low.push(at(u, -4.3 - u * 0.4 + (i % 2 ? 1.2 : 0)));
    }
    m.lines([up, low], TOOTH, 1.5, 0.95, 1.5);
    m.lines([[at(0.35, 0.2), at(0.55, 1.5), at(0.75, 0.5), at(0.55, -0.2), at(0.35, 0.2)]], R, 2, 1, 1.5);
  }
  /* the two cockpits, one above and behind the other */
  for (const [z0, z1, y0, y1, w] of [
    [-27, -16, 2.6, 6.6, 3],
    [-16.5, -5, 5, 10.2, 3.3],
  ])
    m.block([-w, w, z0, z1], y0, [-w * 0.62, w * 0.62, z0 + 4.4, z1 - 1.6], y1, GLASS, { dark: 0.14, lit: 0.4, bias: 0.8 }, { left: seams(0.45), right: seams(0.45), back: seams(0.5) });
  /* engines either side, their exhausts glowing, and the cowls that slide off the reactor between them */
  for (const s of [-1, 1]) {
    m.tube([s * 6, 8.6, -7], [s * 6, 8.6, 15], 2.9, 3.1, 8, C, { lit: 0.34, bias: 0.4 });
    m.tube([s * 6, 8.6, -8.6], [s * 6, 8.6, -7], 2, 2.9, 8, STEEL, { bias: 0.4 });
    m.tube([s * 6, 8.6, 15], [s * 7.6, 9.8, 20], 2.4, 2, 8, STEEL, { bias: 0.4 });
    m.glow([s * 7.8, 10, 20.6], 4, '#ff9a4a', 0.5, 1);
    const o = b.open * 5.4;
    m.block([Math.min(0, s * 4) + s * o, Math.max(0, s * 4) + s * o, 2.5, 16], 6.4 + b.open * 0.6, [Math.min(0, s * 2.6) + s * o, Math.max(0, s * 2.6) + s * o, 4, 14.5], 13.4 - b.open * 2, C, { dark: 0.14, lit: 0.36, bias: 0.7 }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4) });
  }
  /* the short wings */
  for (const s of [-1, 1]) {
    m.face([[s * 5.6, 0.8, -4.6], [s * 5.6, 0.8, 5.4], [s * 20.6, 0, 3.4], [s * 20.6, 0, -3]], [s * 12, -0.5, 0], C, { lit: 0.36, det: seams(0.3, 0.7) });
    m.face([[s * 5.6, -1.2, -4.6], [s * 5.6, -1.2, 5.4], [s * 20.6, -1, 3.4], [s * 20.6, -1, -3]], [s * 12, -0.5, 0], C, {});
    m.face([[s * 5.6, 0.8, -4.6], [s * 5.6, -1.2, -4.6], [s * 20.6, -1, -3], [s * 20.6, 0, -3]], [s * 12, -0.5, 0], C, {});
    m.face([[s * 5.6, 0.8, 5.4], [s * 5.6, -1.2, 5.4], [s * 20.6, -1, 3.4], [s * 20.6, 0, 3.4]], [s * 12, -0.5, 0], C, {});
    for (const x of [11.5, 17]) m.block([s * x - 0.5, s * x + 0.5, -3, 3], -3, [s * x - 0.5, s * x + 0.5, -3, 3], -0.8, STEEL);
  }
  /* Prime and Omega: a second pair of wings behind the engines, guns standing on top of them */
  if (b.loop)
    for (const s of [-1, 1]) {
      const mid: V3 = [s * 10, 3.1, 23];
      m.face([[s * 4, 4, 18], [s * 4, 4, 28], [s * 16.4, 3.8, 26], [s * 16.4, 3.8, 20]], mid, C, { lit: 0.36, det: seams(0.3, 0.7) });
      m.face([[s * 4, 2.2, 18], [s * 4, 2.2, 28], [s * 16.4, 2.8, 26], [s * 16.4, 2.8, 20]], mid, C, {});
      m.face([[s * 4, 4, 18], [s * 4, 2.2, 18], [s * 16.4, 2.8, 20], [s * 16.4, 3.8, 20]], mid, C, {});
      m.face([[s * 4, 4, 28], [s * 4, 2.2, 28], [s * 16.4, 2.8, 26], [s * 16.4, 3.8, 26]], mid, C, {});
      m.block([s * 11.5 - 0.5, s * 11.5 + 0.5, 20.5, 24.5], 3.8, [s * 11.5 - 0.5, s * 11.5 + 0.5, 20.5, 24.5], 5, STEEL);
    }
  /* missile boxes on the tips: four tubes each */
  for (const i of [0, 1, 10, 11]) {
    if (!has(i)) continue;
    const [x, y, z] = GUNSHIP_POS[i],
      w = m.sub((p) => [x + p[0], y + p[1], z + p[2]], lit(i));
    w.box([-2.5, 2.5, -5, 5], -2.3, 2.3, C, { dark: 0.14, lit: 0.42, bias: 0.5 }, { left: seams(0.3, 0.7), right: seams(0.3, 0.7), top: seams(0.5), back: (q) => [[q(0.5, 0), q(0.5, 1)], [q(0, 0.5), q(1, 0.5)]] });
    for (let k = 0; k < 4; k++) if (!((b.segs[i].empty ?? 0) & (1 << k))) w.tube([((k % 2) - 0.5) * 2.4, k >> 1 ? -1.1 : 1.1, -6.4], [((k % 2) - 0.5) * 2.4, k >> 1 ? -1.1 : 1.1, -5], 0.15, 0.75, 6, R, { lit: 0.5, bias: 0.8 });
  }
  /* rocket pods: seven tubes each */
  for (const i of [2, 3]) {
    if (!has(i)) continue;
    const [x, y, z] = GUNSHIP_POS[i],
      w = m.sub((p) => [x + p[0], y + p[1], z + p[2]], lit(i)),
      dot = (cx: number, cy: number): V3[] => Array.from({ length: 7 }, (_, k) => [cx + Math.cos(k * 1.047) * 0.55, cy + Math.sin(k * 1.047) * 0.55, -6.65]);
    w.tube([0, 0, -6.5], [0, 0, 6], 2.3, 2.3, 10, C, { dark: 0.14, lit: 0.42 });
    w.tube([0, 0, 6], [0, 0, 8.4], 2.3, 0.8, 10, C);
    w.lines([dot(0, 0), ...Array.from({ length: 6 }, (_, k) => dot(Math.cos(k * 1.047) * 1.3, Math.sin(k * 1.047) * 1.3))], R, 1.1, 0.9, 1);
  }
  /* gun pods: twin barrels */
  for (const i of [4, 5, 12, 13]) {
    if (!has(i)) continue;
    const [x, y, z] = GUNSHIP_POS[i],
      w = m.sub((p) => [x + p[0], y + p[1], z + p[2]], lit(i));
    w.tube([0, 0, -4], [0, 0, 5], 1.7, 1.3, 8, C, { dark: 0.14, lit: 0.42 });
    for (const s of [-0.6, 0.6]) w.tube([s, 0, -9], [s, 0, -4], 0.35, 0.4, 5, STEEL, { lit: 0.5 });
  }
  /* the turning guns: under the chin, in each side door, under the tail */
  for (const i of [6, 7, 8, 9, 14]) {
    if (!has(i)) continue;
    const o = GUNSHIP_POS[i],
      ya = gunshipYaw(b, i),
      el = gunshipEl(b, i),
      w = m.sub((p) => swivel(o, ya, el, p), lit(i)),
      k = isChin(i) ? 1.25 : 0.95,
      far = isChin(i) ? -10 : -7.5;
    w.block([-2.2 * k, 2.2 * k, -2.6 * k, 2.8 * k], -2 * k, [-1.5 * k, 1.5 * k, -1.8 * k, 2.2 * k], 1.8 * k, C, { dark: 0.16, lit: 0.45, bias: 1 }, { left: seams(0.5), right: seams(0.5) });
    for (const s of [-0.7, 0.7]) {
      w.tube([s, -0.4, far], [s, -0.4, -2.4 * k], 0.4, 0.55, 6, STEEL, { lit: 0.5, bias: 1 });
      if ((b.segs[i].mf ?? 0) > 0) w.glow([s, -0.4, far - 0.6], 2.6, '#ffc46a', 0.7, 2);
    }
  }
  for (const i of [4, 5, 12, 13]) if (has(i) && (b.segs[i].mf ?? 0) > 0) m.glow([GUNSHIP_POS[i][0], GUNSHIP_POS[i][1], GUNSHIP_POS[i][2] - 9.5], 3, '#ffc46a', 0.7, 2);
  /* tail: the fin, the tailplane and the tail rotor */
  const flat = (pts: V3[], x: number, col = C) => {
    for (const s of [-1, 1]) m.face(pts.map((p) => [p[0] + s * x, p[1], p[2]] as V3), pts[0].map((_, i) => pts.reduce((a, p) => a + p[i] / pts.length, 0)) as V3, col, { det: s > 0 ? seams(0.5) : undefined });
  };
  flat([[0, 3, 54], [0, 3, 64], [0, 17, 71], [0, 17, 65]], 0.7);
  for (const s of [-1, 1]) m.face([[s, 3, 52], [s, 3, 59], [s * 12, 3.4, 60], [s * 12, 3.4, 55.5]], [0, 3, 56], C, { two: true });
  const calm = S.calm,
    ta = calm ? 0.4 : b.t * 4,
    tr = (r: number, a: number): V3 => [2, 14 + Math.sin(a) * r, 67.5 + Math.cos(a) * r];
  for (let k = 0; k < 4; k++) {
    const a = ta + k * 1.571;
    m.face([tr(0.8, a - 0.5), tr(8.4, a - 0.07), tr(8.4, a + 0.07), tr(0.8, a + 0.5)], [0, 14, 67.5], STEEL, { two: true, lit: 0.45 });
  }
  m.lines([Array.from({ length: 21 }, (_, i) => tr(8.6, i * 0.31416))], C, 1, 0.4);
  /* landing gear */
  for (const [x, z] of [[-4.6, -12], [4.6, -12], [0, 40]]) {
    const y = z > 0 ? 0 : -7;
    m.tube([x, y, z], [x * 1.25, y - 4, z], 0.6, 0.5, 5, STEEL);
    m.tube([x * 1.25 - 0.8, y - 4.6, z], [x * 1.25 + 0.8, y - 4.6, z], 1.7, 1.7, 8, STEEL);
  }
  /* the mast and the main rotor: five blades, slow enough to follow, inside a faint ring */
  /* (a tall mast, braced to the hull, with a swashplate and its control rods) */
  m.block([-2.8, 2.8, -8, 0], 7, [-1.7, 1.7, -6.2, -1.8], 13.5, C, { dark: 0.13, lit: 0.38 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 3), right: louvres(0.2, 0.8, 0.2, 0.8, 3) });
  m.tube([0, 13, -4], [0, ROTOR - 1.4, -4], 1.5, 1.1, 8, STEEL);
  m.tube([0, ROTOR - 5.6, -4], [0, ROTOR - 4.6, -4], 2.9, 2.9, 10, STEEL, { lit: 0.42 });
  for (let k = 0; k < 4; k++) m.lines([[[Math.cos(k * 1.571 + 0.4) * 2.6, ROTOR - 4.6, -4 + Math.sin(k * 1.571 + 0.4) * 2.6], [Math.cos(k * 1.571 + 0.4) * 2.2, ROTOR - 1, -4 + Math.sin(k * 1.571 + 0.4) * 2.2]]], STEEL, 1.4, 0.8, 0.4);
  m.tube([0, ROTOR - 1.8, -4], [0, ROTOR + 0.6, -4], 2.8, 2, 8, C, { lit: 0.42 });
  const ra = calm ? 0.3 : b.t * 3.2,
    bl = (r: number, a: number, y: number): V3 => [Math.cos(a) * r, y, -4 + Math.sin(a) * r];
  for (let k = 0; k < 5; k++) {
    const a = ra + k * 1.2566;
    m.face([bl(3, a - 0.24, ROTOR - 0.6), bl(42, a - 0.03, ROTOR + 0.4), bl(42, a + 0.036, ROTOR + 0.4), bl(3, a + 0.24, ROTOR - 0.6)], [0, ROTOR - 6, -4], C, { two: true, lit: 0.36, a: 0.9 });
  }
  m.lines([Array.from({ length: 41 }, (_, i) => bl(43, i * 0.15708, ROTOR + 0.4))], C, 1.1, 0.35);
  m.heart();
  m.paint();
}
