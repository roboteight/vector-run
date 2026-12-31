/* The Leviathan: a flying submarine carrier. A long armoured hull with a conning tower, four turbines holding it
   over the lagoon, a shrouded propeller and cross fins at the stern. Its armour (gun batteries, missile cells,
   torpedo tubes, hangars and the laser turret) is drawn as solids in boss.ts; this draws the boat they sit on
   (levBody, before them), the detail on them (levOver, after them), and the water it throws up going in and out of
   the lagoon. Everything is cut off at the water's surface while it dives (bossKit's water). */
import { F, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import { beamAt } from '../game/beam';
import { towerBetween } from '../game/towerSight';
import { bLocal, bWorld, FAN_CASE, FAN_D, FAN_R, LEV_FANS, LEV_MSL, levMslAt, levMslPt, levMslTube, treadDrop, TREAD_R, TREAD_UP, levCell, levLaserAt, levLaserTip, waterAt, levPos, levYaw, LEV_TK, LEV_BAYS, LEV_TORP_Z, look } from '../game/bossShape';
import { X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Boss, V3 } from '../types';
import { bLines, layers, paint, diam, glowAt, plates, prism, prismZ } from './bossKit';
import { cylY, face, facing, loft, louvre, ngon, on, pipe, slab, stadium, vent, wires, type Face } from './bossMil';
import { C, cs } from './camera';
import { glow } from './canvas';
import { rec } from './record';

/** a small repeatable random number in 0..1 */
const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
/** brass: the steam-age fittings (rims, valve wheels, gears, rivets) */
const BRASS = '#ffb44a';
/** a band round the hull at z (an ellipse hw by hh about height yc), standing a little proud, with rivets: only
    the side toward you, so it never shows through the hull */
function band(z: number, hw: number, hh: number, yc: number, fade: number) {
  const n = 28,
    pt = (i: number, d = 0.18): V3 => {
      const a = (i / n) * 6.283;
      return [Math.cos(a) * (hw + d), yc + Math.sin(a) * (hh + d), z];
    },
    nm = (i: number): V3 => {
      const a = (i / n) * 6.283;
      return [Math.cos(a) / hw, Math.sin(a) / hh, 0];
    },
    runs: V3[][] = [],
    rivets: V3[][] = [];
  let cur: V3[] | null = null;
  for (let i = 0; i <= n; i++) {
    const vis = facing(face(pt(i), [0, 0, 1], [0, 1, 0], nm(i)));
    if (vis) {
      if (!cur) runs.push((cur = []));
      cur.push(pt(i));
      if (i % 2 === 0) rivets.push(diam(pt(i, 0.3)[0], pt(i, 0.3)[1], z - 0.5, 0.22), diam(pt(i, 0.3)[0], pt(i, 0.3)[1], z + 0.5, 0.22));
    } else cur = null;
  }
  bLines(runs, 0, look.col, 2.2, 0.35, fade);
  bLines(rivets, 0, BRASS, 1, 0.5, fade * 0.8);
}
/** a porthole on a face: a brass rim, cross bars and a warm light inside */
function porthole(f: Face, r: number, fade: number) {
  if (!facing(f)) return;
  const ring = Array.from({ length: 11 }, (_, i) => on(f, Math.cos((i / 10) * 6.283) * r, Math.sin((i / 10) * 6.283) * r, 0.15));
  plates([ring.slice(0, 10)], on(f, 0, 0, -3), '#ffcf7a', fade, { dark: 0.35, lit: 0.25, edge: BRASS, lw: 1.3 });
  bLines([ring, [on(f, -r, 0, 0.2), on(f, r, 0, 0.2)], [on(f, 0, -r, 0.2), on(f, 0, r, 0.2)]], 0, BRASS, 1.1, 0.5, fade);
  glowAt(on(f, 0, 0, 0.6), r * 1.6, '#ffb44a', 0.35 * fade);
}
/** a brass valve wheel on a pipe at p, its face toward n (unit), spokes turning slowly */
function valve(p: V3, n: V3, r: number, t: number, fade: number) {
  const u: V3 = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
    v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]],
    f = face([p[0] + n[0] * 0.8, p[1] + n[1] * 0.8, p[2] + n[2] * 0.8], u, v, n),
    ring = Array.from({ length: 13 }, (_, i) => on(f, Math.cos((i / 12) * 6.283) * r, Math.sin((i / 12) * 6.283) * r)),
    sp: V3[][] = [[p, on(f, 0, 0)]];
  for (let k = 0; k < 4; k++) {
    const a = t + (k * Math.PI) / 2;
    sp.push([on(f, 0, 0), on(f, Math.cos(a) * r, Math.sin(a) * r)]);
  }
  bLines([ring, ...sp], 0, BRASS, 1.4, 0.5, fade);
}
/** a toothed gear (a flywheel) on a face, turning */
function gear(f: Face, r: number, teeth: number, t: number, fade: number) {
  if (!facing(f)) return;
  const P: V3[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const a = t + (i / (teeth * 2)) * 6.283,
      rr = i % 2 ? r : r * 0.82;
    P.push(on(f, Math.cos(a) * rr, Math.sin(a) * rr, 0.3), on(f, Math.cos(a + 3.1416 / teeth) * rr, Math.sin(a + 3.1416 / teeth) * rr, 0.3));
  }
  plates([P], on(f, 0, 0, -3), BRASS, fade, { dark: 0.15, lit: 0.45, edge: BRASS, lw: 1 });
  const hub: V3[][] = [];
  for (let k = 0; k < 5; k++) {
    const a = t + (k * 6.283) / 5;
    hub.push([on(f, 0, 0, 0.45), on(f, Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, 0.45)]);
  }
  hub.push(Array.from({ length: 9 }, (_, i) => on(f, Math.cos(i * 0.785) * r * 0.25, Math.sin(i * 0.785) * r * 0.25, 0.5)));
  bLines(hub, 0, '#fff0c8', 1.1, 0.5, fade);
}
/** a puff of steam: rising and swelling from p, drifting along dir, over its life ph (0 to 1) */
function steam(p: V3, dir: V3, ph: number, size: number, fade: number) {
  glowAt([p[0] + dir[0] * ph, p[1] + dir[1] * ph + ph * 3, p[2] + dir[2] * ph], size * (0.6 + ph * 1.6), '#e6f2f4', (1 - ph) * 0.4 * fade);
}
/** the lagoon's surface height at z, in the world */
const wy = (z: number) => waterAt(z);

/* ---------- drawing in world space: spray, foam, the wake and the beam aren't part of the boat ---------- */
function wGlow(w: V3, r: number, col: string, a: number) {
  const c = cs(w[0], w[1], w[2]);
  if ((c[2] < NEAR && !rec.all) || a <= 0.01) return;
  if (rec.on) {
    rec.parts.push({ v: [], e: [], col, lw: 0, solid: false, core: { at: c, r: (r / 4) * Math.min(1, a * 1.5) } });
    return;
  }
  const x = W / 2 + (c[0] / c[2]) * F,
    y = H / 2 - (c[1] / c[2]) * F,
    rr = Math.min(90, (r * F) / c[2]);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(glow(col), x - rr, y - rr, rr * 2, rr * 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
function wLines(pls: V3[][], col: string, lw: number, bright: number, a: number) {
  const cv: V3[] = [],
    e: number[] = [];
  for (const pl of pls) {
    const c = pl.map((w) => cs(w[0], w[1], w[2]));
    if (!rec.all && c.some((q) => q[2] < NEAR)) continue;
    const at = cv.length;
    cv.push(...c);
    for (let i = 1; i < c.length; i++) e.push(at + i - 1, at + i);
  }
  if (!e.length) return;
  if (rec.on) {
    rec.parts.push({ v: cv, e, col, lw: lw / 2, solid: false, tube: 0.12 * lw });
    return;
  }
  ctx.beginPath();
  for (let i = 0; i < e.length; i += 2) {
    const p = cv[e[i]],
      q = cv[e[i + 1]];
    ctx.moveTo(W / 2 + (p[0] / p[2]) * F, H / 2 - (p[1] / p[2]) * F);
    ctx.lineTo(W / 2 + (q[0] / q[2]) * F, H / 2 - (q[1] / q[2]) * F);
  }
  ctx.strokeStyle = col;
  ctx.globalAlpha = 0.3 * a;
  ctx.lineWidth = lw * 3.5;
  ctx.stroke();
  ctx.globalAlpha = a;
  ctx.lineWidth = lw;
  ctx.stroke();
  if (bright) {
    ctx.globalAlpha = bright * a;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = lw * 0.45;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
/** a dark patch on the water (the boat's shadow below the surface), as a filled polygon of world points */
function wPatch(P: V3[], a: number) {
  const c = P.map((w) => cs(w[0], w[1], w[2]));
  if (!rec.all && c.some((q) => q[2] < NEAR)) return;
  if (rec.on) {
    rec.parts.push({ v: c, e: [], col: '#000000', lw: 0, solid: false, faces: [c.map((_, i) => i)], fill: '#020a0a' });
    return;
  }
  ctx.beginPath();
  c.forEach((q, i) => {
    const x = W / 2 + (q[0] / q[2]) * F,
      y = H / 2 - (q[1] / q[2]) * F;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
  ctx.closePath();
  ctx.globalAlpha = a;
  ctx.fillStyle = '#000000';
  ctx.fill();
  ctx.globalAlpha = 1;
}
/** a boss-local spot on the water's surface right below (or above) it */
function onWater(lx: number, lz: number): V3 {
  const w = bWorld(lx, 0, lz, 0);
  return [w[0], wy(w[2]) + 0.25, w[2]];
}

/* ---------- the boat ---------- */
/** its turbines, two forward and two aft, out on pylons */
const FANS: V3[] = LEV_FANS.map((i) => levPos(i));
export function levBody(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    t = b.t,
    calm = S.calm,
    o = { dark: 0.09, lit: 0.4 };
  /* out of sight under the lagoon: only its shadow and wake on the surface show where it is */
  if (b.dv === 'under') {
    levWake(b, fade, 1);
    return;
  }
  /* the missile turrets' sponsons, out from the hull's shoulders (the turrets sink into these as it dives) */
  for (const i of LEV_MSL) {
    const p = levPos(i),
      sx = Math.sign(p[0]);
    plates(
      prism([[5.2, -13], [7.4, -12], [7.4, -4], [5.2, -3]], Math.min(sx * 3.6, sx * 10.4), Math.max(sx * 3.6, sx * 10.4)),
      [sx * 7, 6.3, -8],
      C1,
      fade,
      { dark: 0.12, lit: 0.42, lw: 1 },
    );
  }
  /* ---- the stern, furthest from you: cross fins, the propeller turning in its shroud ---- */
  plates(slab([[0, 7, 40], [0, 15.5, 50], [0, 15.5, 55], [0, 5, 55]], [0.8, 0, 0]), [0.4, 10, 50], C1, fade, o);
  /* (the lower fin folds up into the stern as the treads come down, so it never digs into the ground) */
  const fin = -13.5 + 6.5 * Math.min(1, (b.trd ?? 0) * 1.5);
  plates(slab([[0, -6, 40], [0, fin, 50], [0, fin, 55], [0, -4, 55]], [0.8, 0, 0]), [0.4, (fin - 4) / 2, 50], C1, fade, o);
  for (const s of [-1, 1])
    plates(slab([[s * 7, 0.8, 40], [s * 15, 0.8, 50], [s * 15, 0.8, 55], [s * 5, 0.8, 55]], [0, 0.8, 0]), [s * 9, 0.4, 50], C1, fade, o);
  const shroud: V3[][] = [],
    sr = (a: number, z: number, r = 5.2): V3 => [Math.cos(a) * r, 1 + Math.sin(a) * r, z];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 6.283,
      a2 = ((i + 1) / 14) * 6.283;
    shroud.push([sr(a, 54), sr(a2, 54), sr(a2, 60), sr(a, 60)]);
  }
  plates(shroud, [0, 1, 57], C1, fade, { dark: 0.07, lit: 0.3, lw: 1.1 });
  bLines([54, 60].map((z) => Array.from({ length: 15 }, (_, i) => sr((i / 14) * 6.283, z, 5.4))), 0, BRASS, 1.4, 0.5, fade);
  const spin = calm ? 0.3 : t * 7,
    blades: V3[][] = [];
  for (let k = 0; k < 5; k++) {
    const a = spin + (k * 6.283) / 5;
    blades.push([
      [Math.cos(a) * 0.8, 1 + Math.sin(a) * 0.8, 56.5],
      [Math.cos(a + 0.25) * 4.6, 1 + Math.sin(a + 0.25) * 4.6, 56],
      [Math.cos(a - 0.15) * 4.6, 1 + Math.sin(a - 0.15) * 4.6, 57.5],
    ]);
  }
  plates(blades, [0, 1, 57], C1, fade, { dark: 0.15, lit: 0.45, lw: 0.9 });
  glowAt([0, 1, 58], 3.5, C2, (0.25 + (calm ? 0 : Math.sin(t * 9) * 0.08)) * fade);
  /* ---- the hull: a long rounded body, the bow blunt toward you ---- */
  const hull = loft(
    [
      [-61, 0.6, 0.6, 0],
      [-58.5, 4.4, 4.2, 0],
      [-55, 7.4, 7, 0],
      [-49, 9.3, 8.9, 0],
      [-40, 10, 9.6, 0],
      [22, 10, 9.6, 0],
      [33, 9.2, 8.8, 0.3],
      [43, 7.3, 7, 0.7],
      [51, 4.6, 4.4, 1],
      [56, 2.4, 2.4, 1],
    ],
    16,
  );
  layers.body = true;
  plates(hull, [0, 0, 0], C1, fade, { dark: 0.08, lit: 0.4, lw: 1.3 });
  layers.body = false;
  /* the casing along its back, the deck on top of it */
  plates(prismZ([[-4.6, 8.9], [4.6, 8.9], [4, 10.6], [-4, 10.6]], -46, 42), [0, 9.8, 0], C1, fade, o);
  /* ---- the steam age: riveted bands round the hull ---- */
  band(-49, 9.3, 8.9, 0, fade);
  for (const z of [-40, -30, -20, -10, 0, 10, 20]) band(z, 10, 9.6, 0, fade);
  band(33, 9.2, 8.8, 0.3, fade);
  band(43, 7.3, 7, 0.7, fade);
  /* a serrated saw along its back, ahead of the tower */
  const saw: V3[][] = [];
  for (let z = -46; z < -24; z += 2.75)
    saw.push([
      [-0.5, 10.6, z],
      [0.5, 10.6, z],
      [0.5, 10.6, z + 2.6],
      [0, 13.4, z],
    ]);
  plates(saw, [0, 10.6, -35], C1, fade, { dark: 0.14, lit: 0.5, lw: 0.9 });
  /* two tall funnels raked back on its shoulders, banded in brass, puffing steam */
  for (const s of [-1, 1]) {
    const at = (h: number): V3 => [s * 6, 4 + h, 38 + h * 0.35];
    const F: V3[][] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283,
        a2 = ((i + 1) / 10) * 6.283,
        q = (h: number, a: number, r: number): V3 => {
          const c = at(h);
          return [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r];
        };
      F.push([q(0, a, 2.2), q(0, a2, 2.2), q(13, a2, 2), q(13, a, 2)]);
    }
    plates(F, at(6.5), C1, fade, { dark: 0.09, lit: 0.42, lw: 1.1 });
    for (const h of [3, 8, 12.4])
      bLines([Array.from({ length: 11 }, (_, i): V3 => {
        const c = at(h),
          a = (i / 10) * 6.283;
        return [c[0] + Math.cos(a) * 2.25, c[1], c[2] + Math.sin(a) * 2.25];
      })], 0, BRASS, 1.3, 0.5, fade);
    const top = at(13);
    glowAt([top[0], top[1] + 0.2, top[2]], 1.8, '#ff9a4a', 0.3 * fade);
    for (let k = 0; k < 5; k++) {
      const ph = calm ? k / 5 : (t * 0.55 + k / 5 + (s > 0 ? 0.1 : 0)) % 1;
      steam(top, [s * 1.5, 7, 9], ph, 2.6, fade);
    }
  }
  /* the gun batteries' sponsons, out from the flanks */
  for (const i of [0, 1, 2, 3]) {
    const p = levPos(i),
      s = Math.sign(p[0]);
    plates(prism([[-0.4, p[2] - 3.6], [2.1, p[2] - 3.6], [2.1, p[2] + 3.6], [-0.4, p[2] + 3.6]], s * 8.6, s * 13.6), [s * 11, 1, p[2]], C1, fade, o);
  }
  /* ---- the hull's detail: seams round it, a row of flood holes along the casing, louvred grilles, vents and a
     pipe run along each flank, with cable bundles slung beside it ---- */
  const fine: V3[][] = [];
  for (const z of [-40, -20, 0, 20])
    fine.push(Array.from({ length: 13 }, (_, i): V3 => {
      const a = Math.PI * (1 + i / 12);
      return [Math.cos(a) * 10.05, -Math.sin(a) * 9.65, z];
    }));
  for (const s of [-1, 1])
    for (let z = -42; z <= 38; z += 4)
      fine.push([
        [s * 4.62, 9.3, z],
        [s * 4.62, 9.3, z + 2],
        [s * 4.62, 9.9, z + 2],
        [s * 4.62, 9.9, z],
        [s * 4.62, 9.3, z],
      ]);
  bLines(fine, 0, C1, 1, 0.2, fade * 0.75);
  for (const s of [-1, 1]) {
    const fl = face([s * 10.03, 0, -8], [0, 0, 1], [0, 1, 0], [s, 0, 0]);
    if (!facing(fl)) continue;
    for (const z of [-40, -8, 30]) louvre(face([s * 10.03, -1, z], [0, 0, 1], [0, 1, 0], [s, 0, 0]), 9, 3.4, 5, C1, fade);
    vent(face([s * 10.03, -4.6, -18], [0, 0, 1], [0, 1, 0], [s, 0, 0]), 1.3, C1, fade, 0.12);
    vent(face([s * 10.03, -4.6, 2], [0, 0, 1], [0, 1, 0], [s, 0, 0]), 1.3, C1, fade, 0.12);
    const px = s * 8.75,
      py = 5.3;
    pipe(
      [
        [
          [px, py, -44],
          [px, py, -30],
          [s * 9.2, py - 1, -28],
          [s * 9.2, py - 1, -24],
          [px, py, -22],
          [px, py, 6],
          [s * 9.2, py - 1, 8],
          [s * 9.2, py - 1, 12],
          [px, py, 14],
          [px, py, 30],
        ],
      ],
      C1,
      fade,
      1,
    );
    const runs: [V3, V3][] = [];
    for (let z = -44; z < 30; z += 12) runs.push([[s * 9.75, 2.4, z], [s * 9.75, 2.4, Math.min(30, z + 12)]]);
    wires(runs, 3, 0.4, [0, 0.35, 0], C1, C2, fade);
    /* the pipe's flanged joints, brass valve wheels, and steam hissing from a leaky joint */
    const fl2: V3[][] = [];
    for (const z of [-40, -34, -16, -2, 20, 26]) fl2.push(diam(px, py, z, 0.75));
    bLines(fl2, 0, BRASS, 1.3, 0.5, fade);
    valve([px, py, -38], [s, 0, 0], 1.3, calm ? 0 : t * 0.4, fade);
    valve([px, py, 22], [s, 0, 0], 1.3, calm ? 0 : -t * 0.3, fade);
    for (let k = 0; k < 3; k++) steam([px + s * 0.6, py, -2], [s * 4, 1, 0], calm ? k / 3 : (t * 1.3 + k / 3) % 1, 1.1, fade);
    /* a row of portholes along the lower flank, warm light behind them */
    for (let z = -46; z <= 14; z += 6) {
      if (Math.abs(z + 18) < 3 || Math.abs(z - 2) < 3 || LEV_BAYS.some((bz) => Math.abs(z - bz) < 4)) continue;
      porthole(face([s * 8.18, -5.6, z], [0, 0, 1], [s * 0.6, 0.8, 0], [s * 0.8, -0.6, 0]), 1.05, fade);
    }
    /* the drone bays: hatches in the lower flank, with hazard chevrons, that swing out and down to launch drones */
    for (const bz of LEV_BAYS) {
      const f = face([s * 8.18, -5.6, bz], [0, 0, 1], [s * 0.6, 0.8, 0], [s * 0.8, -0.6, 0]),
        op = b.bay ?? 0,
        hw = 3,
        hh = 2.1,
        fr = [on(f, -hw, -hh, 0.12), on(f, hw, -hh, 0.12), on(f, hw, hh, 0.12), on(f, -hw, hh, 0.12)];
      if (op > 0.02) {
        plates([fr], on(f, 0, 0, -3), '#2a0a06', fade, { dark: 0.9, lit: 0.05, edge: '#ff5a3d', lw: 1.3 });
        glowAt(on(f, 0, 0, 0.4), 3.2, '#ff5a3d', 0.55 * op * fade);
        /* a burst of light and exhaust out of the hatch as each drone shoots out of it */
        if (s === b.bayS)
          for (const ft of b.bayF ?? []) {
            const k = (b.t - ft) / 0.5;
            if (k < 0 || k > 1) continue;
            glowAt(on(f, 0, 0, 0.8 + k * 3), 4 + k * 5, '#ffd0a0', (1 - k) * 0.9 * fade);
            glowAt(on(f, 0, 0, 1.5 + k * 6), 3 + k * 7, '#d8d0c8', (1 - k) * 0.4 * fade);
          }
        const a = op * 1.9,
          top = (u: number) => on(f, u, -hh + Math.cos(a) * 2 * hh, 0.12 + Math.sin(a) * 2 * hh);
        plates([[on(f, -hw, -hh, 0.14), on(f, hw, -hh, 0.14), top(hw), top(-hw)]], on(f, 0, -hh - 1, -2), C1, fade, o);
      } else {
        const chev: V3[][] = [[...fr, fr[0]]];
        for (let u = -hw + 0.6; u < hw; u += 1.2) chev.push([on(f, u, -hh + 0.2, 0.14), on(f, u + 0.6, -hh + 0.9, 0.14), on(f, u + 1.2, -hh + 0.2, 0.14)]);
        bLines(chev, 0, '#ff5a3d', 1.1, 0.45, fade * 0.85);
      }
    }
    /* steam bursts from the flank vents every few seconds */
    for (const [z, off] of [
      [-18, 0],
      [2, 1.7],
    ]) {
      const cyc = calm ? 1 : (t + off) % 3.4;
      if (cyc < 1.1) for (let k = 0; k < 4; k++) steam([s * 10.4, -4.6, z], [s * 9, -1, 0], Math.min(1, cyc / 1.1 + k * 0.12), 1.6, fade);
    }
    /* an exposed flywheel turning near the stern */
    gear(face([s * 7.45, -0.5, 44], [0, 0, 1], [0, 1, 0], [s, 0, 0]), 3.2, 12, calm ? 0 : t * s * 0.9, fade);
  }
  /* ---- the deck: the laser turret's well, its hatch doors sliding apart as the turret comes up, and the mast it
     rises on ---- */
  const lE = b.lzE ?? 0,
    hop = Math.min(1, lE * 2.5) * 4.2;
  for (const s of [-1, 1])
    plates(
      [
        [
          [s * hop, 10.7, 10.5],
          [s * (hop + 4.1), 10.7, 10.5],
          [s * (hop + 4.1), 10.7, 21.5],
          [s * hop, 10.7, 21.5],
        ],
      ],
      [s * (hop + 2), 9, 16],
      C1,
      fade,
      { dark: 0.15, lit: 0.45, lw: 1.1 },
    );
  const head = levLaserAt(b);
  if (head[1] - 2.4 > 10.7) plates(cylY(0, 16, 10.7, head[1] - 2.4, 1.8, 8), [0, (head[1] + 8) / 2, 16], C1, fade, o);
  /* ---- the conning tower: tall and streamlined, dive planes on its sides, masts on top, a lit bridge, and the
     reactor's blast doors on its front ---- */
  plates(prism([[10.6, -22], [19, -22], [22, -19], [22, -3], [10.6, 0]], -3, 3), [0, 16, -11], C1, fade, { dark: 0.1, lit: 0.44, lw: 1.3 });
  /* the tower's riveted plates and its portholes, on the side toward you */
  for (const s of [-1, 1]) {
    const tf = face([s * 3.02, 15, -11], [0, 0, 1], [0, 1, 0], [s, 0, 0]);
    if (!facing(tf)) continue;
    const seams: V3[][] = [],
      rv: V3[][] = [];
    for (const y of [13.5, 16.5]) seams.push([[s * 3.05, y, -21.6], [s * 3.05, y, -1.6]]);
    for (const z of [-15, -8]) seams.push([[s * 3.05, 10.8, z], [s * 3.05, 21.7, z]]);
    for (let z = -21; z <= -2; z += 1.6) for (const y of [13.5, 16.5]) rv.push(diam(s * 3.1, y, z, 0.18));
    bLines(seams, 0, look.col, 1, 0.25, fade * 0.8);
    bLines(rv, 0, BRASS, 0.9, 0.5, fade * 0.8);
    for (const z of [-17, -12, -7]) porthole(face([s * 3.04, 12.2, z], [0, 0, 1], [0, 1, 0], [s, 0, 0]), 0.9, fade);
  }
  for (const s of [-1, 1])
    plates(slab([[s * 3, 18, -17], [s * 10, 18, -15.5], [s * 10, 18, -12], [s * 3, 18, -11]], [0, 0.6, 0]), [s * 6, 17.7, -14], C1, fade, o);
  plates(
    [-1, 1].map((s): V3[] => [
      [s * 3.05, 19.6, -18.5],
      [s * 3.05, 19.6, -12],
      [s * 3.05, 20.8, -12],
      [s * 3.05, 20.8, -18],
    ]),
    [0, 20, -15],
    '#bff6ff',
    fade,
    { dark: 0.35, lit: 0.2, edge: C1, lw: 0.9 },
  );
  const sway = calm ? 0 : Math.sin(t * 1.7) * 0.5;
  /* down to its last guns: the top of the tower stands open, and the reactor rides up out of it on a ram, held in four claws */
  const up = Math.min(1, b.open),
    cy = 16 + 12 * up;
  if (up > 0.1) {
    plates(cylY(0, -11, 19, Math.max(20, cy - 4.5), 1.7, 8), [0, 20, -11], C1, fade, { dark: 0.2, lit: 0.5, lw: 1.2 });
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
      bLines([[[x * 1.2, cy - 5, -11 + z * 1.2], [x * 4.6, cy - 3.2, -11 + z * 4.6], [x * 5, cy + 1.6, -11 + z * 5]]], 0, C1, 2.4, 0.6, fade);
    glowAt([0, 22, -11], 5, C2, 0.35 * up * fade);
  }
  if (up < 0.1) bLines(
    [
      [
        [0, 22, -15],
        [0, 27, -15],
      ],
      [
        [0, 22, -10],
        [sway, 29, -10.5],
      ],
      [
        [0, 22, -6],
        [0, 25, -6],
        [1.6, 25, -6],
      ],
    ],
    0,
    C1,
    1.4,
    0.3,
    fade,
  );
  if (up < 0.1) glowAt([sway, 29.2, -10.5], 1.2, '#ff3030', (calm ? 0.6 : 0.4 + Math.sin(t * 4) * 0.3) * fade);
  const op = 0;
  for (const s of [-1, 1])
    plates(
      [
        [
          [s * op, 12, -22.15],
          [s * (2.95 + op), 12, -22.15],
          [s * (2.95 + op), 20.6, -22.15],
          [s * op, 20.6, -22.15],
        ],
      ],
      [s * (1.5 + op), 16, -20],
      C1,
      fade,
      { dark: 0.16, lit: 0.42, lw: 1.2 },
    );
  glowAt([0, 16, -22.4], 4, C2, 0.08 * fade);
  bLines(
    [-1, 1].flatMap((s): V3[][] =>
      [13.5, 16, 18.5].map((y): V3[] => [
        [s * (op + 0.5), y, -22.3],
        [s * (op + 2.4), y + 1.2, -22.3],
      ]),
    ),
    0,
    '#ffd23f',
    1.1,
    0.4,
    fade * 0.8,
  );
  /* ---- the turbines out either side, drawing air in at the top and blowing it down onto the water ---- */
  FANS.forEach(([x, y, z], fi) => {
    const s = Math.sign(x),
      lost = b.segs[LEV_FANS[fi]]?.gone,
      root = s * 6.5,
      rim = x - s * (FAN_R - 0.6),
      mid = (root + rim) / 2;

    /* the mounting: a massive tapering arm, a gearbox on top of it, and a pair of hydraulic struts bracing it to the hull */
    plates(prism([[y - 3, z - 7.5], [y + 1.2, z - 8], [y + 3, z - 5], [y + 3, z + 5], [y + 1.2, z + 8], [y - 3, z + 7.5]], root, rim + s * 0.6), [mid, y, z], C1, fade, o);
    plates(prism([[y + 3, z - 3.4], [y + 5.4, z - 2.4], [y + 5.4, z + 2.4], [y + 3, z + 3.4]], s * 8.4, rim - s * 0.4), [mid, y + 4, z], C1, fade, { dark: 0.12, lit: 0.45, lw: 1 });
    bLines([-6, 6].map((d): V3[] => [[s * 8.8, 4.2, z + d], [rim, y + 2.6, z + d]]), 0, BRASS, 2.6, 0.4, fade);
    if (lost) {
      /* torn off: a ragged stub of the mounting, sparking and trailing smoke */
      const rag: V3[][] = [
        [[rim, y + 1.7, z - 4], [rim + s * 2, y + 0.6, z - 2.2], [rim + s * 0.8, y + 1.2, z], [rim + s * 2.6, y - 0.4, z + 2.4], [rim, y + 1.7, z + 4]],
      ];
      bLines(rag, 0, '#ff9a4a', 1.6, 0.6, fade);
      if (!calm || fi % 2) glowAt([rim + s, y, z], 1.8 + (calm ? 0 : Math.abs(Math.sin(t * 17 + fi)) * 1.8), '#ffb070', 0.6 * fade);
      for (let k = 0; k < 4; k++) steam([rim + s, y, z], [s * 2, 6, 10], calm ? k / 4 : (t * 0.7 + k / 4 + fi * 0.2) % 1, 2.8, fade * 0.7);
      return;
    }
    /* the downwash, glowing under it */
    const fl = calm ? 1 : 0.85 + Math.sin(t * 25 + x) * 0.15;
    for (let k = 0; k < 3; k++) glowAt([x, y - 9 - k * 3.4, z], 6.5 + k * 1.6, '#7fe8ff', 0.2 * (1 - k * 0.28) * fl * fade);
  });
  levTreads(b, fade);
  /* (the hull only shows its water line and wake once it's well down) */
  if ((b.sink ?? 0) > 12) levWake(b, fade, Math.min(1, ((b.sink ?? 0) - 12) / 20));
}

/** its tank treads, one under each side of the hull: big heavy track units, built to carry the whole ship. Hidden
    inside the hull while it flies. Once it can't fly and is over land, hatches in its belly swing open and the
    treads drop straight down on thick hydraulic struts, then slide out to each side on arms for a wide stance, and
    carry it, wheels turning and track running. On the water they fold back the same way */
function levTreads(b: Boss, fade: number) {
  const e = b.trd ?? 0;
  /* folded away inside the hull while it flies: nothing shows */
  if (e < 0.01) return;
  const C1 = look.col,
    STEEL = '#7fb8ac',
    /* (the first half lets them down, the second half swings them out) */
    dn = Math.min(1, e * 2),
    out = Math.max(0, e * 2 - 1),
    ox = 6 * (out * out * (3 - 2 * out)),
    r = TREAD_R,
    yc = TREAD_UP - treadDrop(e),
    z0 = -46,
    z1 = 42,
    drive = b.crip === 'down' && !b.wet,
    /* how far the track has run (for the shoes and the wheels' spokes) */
    run = drive && !S.calm ? b.t * 9 : 0,
    heavy = { dark: 0.24, lit: 0.46, lw: 1.2 },
    metal = { dark: 0.2, lit: 0.42, lw: 1 };
  /* the far tread first, so the near one draws over it */
  const sides = [-1, 1].sort((p, q) => cs(...bWorld(q * 12, yc, 0, 0))[2] - cs(...bWorld(p * 12, yc, 0, 0))[2]);
  for (const s of sides) {
    const xi = s * (5 + ox),
      xo = s * (10.4 + ox),
      xm = (xi + xo) / 2,
      /* a disc on the tread's outer face (y, z its middle, rad its radius), and n sides */
      disc = (y: number, z: number, rad: number, n: number, x = xo + s * 0.08): V3[] =>
        Array.from({ length: n }, (_, i): V3 => [x, y + Math.cos((i / n) * 6.283) * rad, z + Math.sin((i / n) * 6.283) * rad]);
    /* the belly hatches: two long doors over each tread bay, swinging down and out as the treads come out */
    const ha = Math.min(1, e * 6) * 1.5;
    for (const [hx, side] of [
      [s * 4.8, -1],
      [s * 9.6, 1],
    ] as const) {
      const w = 2.4,
        dx = -side * s * Math.cos(ha) * w,
        dy = -Math.sin(ha) * w;
      plates([[[hx, -7, z0 - 1], [hx, -7, z1 + 1], [hx + dx, -7 + dy, z1 + 1], [hx + dx, -7 + dy, z0 - 1]]], [s * 7.2, -3, (z0 + z1) / 2], C1, fade, metal);
    }
    /* the struts: thick hydraulic legs straight down from the hull, and (as the treads swing out) heavy arms across */
    if (dn > 0.05)
      for (const z of [-32, -8, 16, 34]) {
        const top = yc + r + 0.6,
          leg = (x0: number, x1: number, y0: number, y1: number, w: number): V3[][] => [
            [[x0, y0, z - w], [x1, y0, z - w], [x1, y1, z - w], [x0, y1, z - w]],
            [[x0, y0, z + w], [x1, y0, z + w], [x1, y1, z + w], [x0, y1, z + w]],
            [[x0, y0, z - w], [x0, y0, z + w], [x0, y1, z + w], [x0, y1, z - w]],
            [[x1, y0, z - w], [x1, y0, z + w], [x1, y1, z + w], [x1, y1, z - w]],
          ];
        if (top < -7) plates(leg(s * 6.4, s * 8, -6.4, top, 1.1), [s * 7.2, (top - 6.4) / 2, z], C1, fade, heavy);
        if (ox > 0.2) {
          plates(leg(s * 6.4, xm + s * 1, top + 1.4, top, 1), [(s * 6.4 + xm) / 2, top + 0.7, z], C1, fade, heavy);
          /* a brass hydraulic ram bracing each arm */
          bLines([[[s * 8, -7, z + 1.3], [xm, top + 0.2, z + 1.3]]], 0, '#ffb44a', 1.6, 0.5, fade * 0.9);
        }
        if (top < -7) bLines([[[s * 7.2, -6.4, z - 1.3], [s * 7.2, top, z - 1.3]]], 0, '#ffb44a', 1.4, 0.45, fade * 0.8);
      }
    /* the track itself: a long heavy loop */
    plates(prism(stadium(yc, r, z0, z1, 8), xi, xo), [xm, yc, (z0 + z1) / 2], STEEL, fade, heavy);
    /* track shoes: bars across the top and bottom runs, running backward underneath as it drives */
    const shoes: V3[][] = [],
      ph = run % 3.2;
    for (let z = z0 + r + ph; z < z1 - r; z += 3.2) {
      shoes.push([[xi, yc - r - 0.05, z], [xo, yc - r - 0.05, z]]);
      shoes.push([[xi, yc + r + 0.05, z1 + z0 - z], [xo, yc + r + 0.05, z1 + z0 - z]]);
      shoes.push([[xo + s * 0.06, yc - r, z], [xo + s * 0.06, yc - r + 0.9, z]]);
    }
    bLines(shoes, 0, C1, 1, 0.35, fade * 0.85);
    /* on the outer face: six big road wheels, the toothed drive sprocket at the back, the idler at the front, and
       return rollers along the top, all solid, with brass hubs and spokes that turn */
    const wheels: [number, number, number, number][] = [];
    for (let i = 0; i < 6; i++) wheels.push([z0 + 9 + i * ((z1 - z0 - 18) / 5), yc - 0.6, 2.3, 12]);
    wheels.push([z0 + r, yc, r - 0.4, 12], [z1 - r, yc + 0.2, r - 0.2, 16]);
    for (const [z, y, rad, n] of wheels) {
      plates([disc(y, z, rad, n)], [xm, y, z], STEEL, fade, { dark: 0.3, lit: 0.5, lw: 1.2 });
      const hub = disc(y, z, rad * 0.32, 8, xo + s * 0.16),
        spokes: V3[][] = [[...hub, hub[0]]];
      for (let k = 0; k < 5; k++) {
        const a = run / rad + (k * 6.283) / 5;
        spokes.push([[xo + s * 0.16, y + Math.cos(a) * rad * 0.32, z + Math.sin(a) * rad * 0.32], [xo + s * 0.16, y + Math.cos(a) * rad * 0.85, z + Math.sin(a) * rad * 0.85]]);
      }
      bLines(spokes, 0, '#ffb44a', 1.1, 0.5, fade * 0.9);
    }
    /* the sprocket's teeth */
    const sp: V3[][] = [],
      sz = z1 - r,
      sy = yc + 0.2;
    for (let k = 0; k < 12; k++) {
      const a = run / r + (k * 6.283) / 12;
      sp.push([[xo + s * 0.12, sy + Math.cos(a) * (r - 0.2), sz + Math.sin(a) * (r - 0.2)], [xo + s * 0.12, sy + Math.cos(a) * (r + 0.3), sz + Math.sin(a) * (r + 0.3)]]);
    }
    bLines(sp, 0, C1, 1.2, 0.45, fade);
    for (const z of [-22, -2, 18]) plates([disc(yc + r - 0.7, z, 0.6, 8)], [xm, yc + r - 0.7, z], STEEL, fade, metal);
    /* an armoured skirt over the top run, bolted on */
    const sk0 = yc + r + 0.9,
      sk1 = yc + r - 1.4,
      skx = xo + s * 0.35;
    plates(
      [[[skx, sk0, z0 + 3], [skx, sk0, z1 - 3], [skx, sk1, z1 - 4], [skx, sk1, z0 + 4]]],
      [xm, sk0 - 1, 0],
      C1,
      fade,
      heavy,
    );
    const bolts: V3[][] = [];
    for (let z = z0 + 6; z < z1 - 4; z += 4) bolts.push(diam(skx + s * 0.05, sk0 - 0.6, z, 0.22));
    bLines(bolts, 0, '#ffb44a', 1, 0.5, fade * 0.85);
    /* dust thrown up behind the treads as it drives */
    if (drive && e > 0.8)
      for (let k = 0; k < 4; k++) {
        const q = S.calm ? k / 4 : (b.t * 1.4 + k / 4 + (s > 0 ? 0.5 : 0)) % 1;
        glowAt([xm + s * q * 4, yc - r + q * 4, z1 + q * 10], 2.5 + q * 5, '#c8b89a', (1 - q) * 0.35 * fade);
      }
  }
}

/** the detail on the Leviathan's armour, then the water it throws up and the laser's beam */
export function levOver(b: Boss, fade: number) {
  const C1 = look.col,
    C2 = look.core,
    fine: V3[][] = [],
    hot: V3[][] = [];
  if (b.dv === 'under') return;
  for (const g of b.segs) {
    if (g.gone || g.hide) continue;
    const p = levPos(g.i),
      f = (g.mf ?? 0) / 0.12;
    if (g.i < 4) {
      /* a battery: a mantlet over three barrels, turning on its own; the barrel that fired kicks back */
      const a = levYaw(b, g.i),
        ca = Math.cos(a),
        sa = Math.sin(a),
        K = LEV_TK,
        L = (x: number, y: number, z: number): V3 => [p[0] + (ca * x + sa * z) * K, p[1] + y * K, p[2] + (sa * x - ca * z) * K];
      plates(
        prism([[0.2, 2], [2.5, 2], [2.5, 3.9], [0.2, 3.9]], -2.3, 2.3).map((q) => q.map((v) => L(v[0], v[1], v[2]))),
        L(0, 1.3, 2.9),
        C1,
        fade,
        { dark: 0.12, lit: 0.45, lw: 1 },
      );
      const bars: V3[][] = [];
      for (let k = 0; k < 3; k++) {
        const kick = S.calm || g.mk !== k ? 0 : f * 1.3;
        bars.push([L(k - 1, 1, 3.9 - kick), L(k - 1, 1, 9.5 - kick)]);
        if (f > 0 && g.mk === k) glowAt(L(k - 1, 1, 10.2), 2, '#ffe14d', f * fade);
      }
      bLines(bars, 0, C1, 2.8, 0.5, fade);
      hot.push([L(-1.6, 2.2, 3.95), L(1.6, 2.2, 3.95)]);
    } else if (g.i < 6) {
      /* a missile-cell block: six hatches; a fired cell's lid stands open until it reloads */
      for (let k = 0; k < 6; k++) {
        const c = levCell(g.i, k),
          open = ((g.empty ?? 0) >> k) & 1,
          h = 1.4;
        if (open) {
          plates([[[c[0] - h, c[1] + 0.05, c[2] - h], [c[0] + h, c[1] + 0.05, c[2] - h], [c[0] + h, c[1] + 0.05, c[2] + h], [c[0] - h, c[1] + 0.05, c[2] + h]]], [c[0], c[1] - 2, c[2]], C1, fade, { dark: 0.02, lit: 0.02, lw: 0.9 });
          plates([[[c[0] - h, c[1], c[2] + h], [c[0] + h, c[1], c[2] + h], [c[0] + h, c[1] + 2.6, c[2] + h + 0.4], [c[0] - h, c[1] + 2.6, c[2] + h + 0.4]]], [c[0], c[1] + 1, c[2] + h + 2], C1, fade, { dark: 0.12, lit: 0.45, lw: 0.9 });
        } else
          fine.push([
            [c[0] - h, c[1] + 0.05, c[2] - h],
            [c[0] + h, c[1] + 0.05, c[2] - h],
            [c[0] + h, c[1] + 0.05, c[2] + h],
            [c[0] - h, c[1] + 0.05, c[2] + h],
            [c[0] - h, c[1] + 0.05, c[2] - h],
          ]);
        if (g.mk === k && f > 0) glowAt([c[0], c[1] + 1.5, c[2]], 4, '#ff7a1a', f * fade);
      }
    } else if (g.i < 8) {
      /* a torpedo tube: a dark bore with a ring of bolts, flashing as it fires */
      const ring = ngon(10, 1.7, p[0], p[1]).map(([x, y]): V3 => [x, y, p[2] - 3.05]);
      plates([ngon(10, 1.2, p[0], p[1]).map(([x, y]): V3 => [x, y, p[2] - 3.1])], [p[0], p[1], p[2] + 3], '#000000', fade, {
        dark: 1,
        lit: 0,
        edge: C1,
        lw: 1,
      });
      fine.push([...ring, ring[0]]);
      if (!((g.empty ?? 0) & 1)) hot.push(diam(p[0], p[1], p[2] - 3.2, 0.5));
      if (f > 0) glowAt([p[0], p[1], p[2] - 4.5], 5, '#ff9a2e', f * fade);
    } else if (g.i < 10) {
      /* a hangar: two doors that slide apart (up and down) as a flight launches, lit inside, runway lights */
      const s = Math.sign(p[0]),
        x = p[0] + s * 1.25,
        d = (g.door ?? 0) * 3.6,
        fc = face([x, p[1], p[2]], [0, 0, 1], [0, 1, 0], [s, 0, 0]);
      if (!facing(fc)) continue;
      if (d > 0.1) {
        plates([[[x, p[1] - 3.8, p[2] - 6.6], [x, p[1] - 3.8, p[2] + 6.6], [x, p[1] + 3.8, p[2] + 6.6], [x, p[1] + 3.8, p[2] - 6.6]]], [p[0], p[1], p[2]], '#000000', fade, { dark: 1, lit: 0, edge: C1, lw: 1 });
        glowAt([x - s * 1, p[1], p[2]], 5, C2, (g.door ?? 0) * 0.45 * fade);
        const lights: V3[][] = [];
        for (let z = -5; z <= 5; z += 2.5) lights.push(diam(x + s * 0.05, p[1] - 3.2, p[2] + z, 0.3));
        bLines(lights, 0, '#ffd23f', 1.2, 0.7, fade * (g.door ?? 0));
      }
      for (const k of [-1, 1])
        plates(
          [
            [
              [x + s * 0.1, p[1] + k * (0.05 + d), p[2] - 6.8],
              [x + s * 0.1, p[1] + k * (0.05 + d), p[2] + 6.8],
              [x + s * 0.1, p[1] + k * (3.95 + d), p[2] + 6.8],
              [x + s * 0.1, p[1] + k * (3.95 + d), p[2] - 6.8],
            ],
          ],
          [p[0], p[1] + k * (2 + d), p[2]],
          C1,
          fade,
          { dark: 0.14, lit: 0.42, lw: 1 },
        );
      for (let z = -5; z <= 5; z += 2.5)
        fine.push([
          [x + s * 0.2, p[1] + 0.6 + d, p[2] + z],
          [x + s * 0.2, p[1] + 3.4 + d, p[2] + z],
        ]);
    } else if (LEV_MSL.includes(g.i)) {
      /* a missile turret: a sponson out from the hull's shoulder, a pedestal, a yoke holding the box, six tubes
         on its face with missiles in them (empty until it reloads), hazard stripes, a louvred back and a brass
         feed pipe from the hull */
      const s = Math.sign(p[0]),
        q = levMslAt(b, g.i),
        M = (x: number, y: number, z: number) => levMslPt(b, g.i, [x, y, z]);
      if (q[1] - 2.1 > 7.6) plates(cylY(q[0], q[2], 7.4, q[1] - 2.1, 1.7, 8), [q[0], 8.3, q[2]], C1, fade, { dark: 0.1, lit: 0.4, lw: 1 });
      bLines(
        [-1, 1].map((sd): V3[] => [[q[0], q[1] - 2.1, q[2]], M(sd * 3.4, -0.6, 0.6), M(sd * 3.4, 0.2, 0.6)]),
        0,
        C1,
        2,
        0.3,
        fade,
      );
      const warheads: V3[][] = [];
      for (let k = 0; k < 6; k++) {
        const x = ((k % 3) - 1) * 1.9,
          y = (Math.floor(k / 3) - 0.5) * 1.9;
        fine.push(Array.from({ length: 9 }, (_, q) => M(x + Math.cos(q * 0.785) * 0.75, y + Math.sin(q * 0.785) * 0.75, -4.02)));
        if (!((g.empty ?? 0) & (1 << k))) warheads.push([M(x - 0.45, y, -4.02), M(x, y, -4.9), M(x + 0.45, y, -4.02)]);
        if (g.mk === k && f > 0) glowAt(levMslTube(b, g.i, k), 2.8, '#ff7a1a', f * fade);
      }
      bLines(warheads, 0, '#ff5a3d', 1.4, 0.6, fade);
      const haz: V3[][] = [];
      for (const sd of [-1, 1])
        for (let z = -3.2; z <= 2.8; z += 1.3) haz.push([M(sd * 3.02, -1.6, z), M(sd * 3.02, 1.6, z + 1)]);
      bLines(haz, 0, '#ffd23f', 1.1, 0.4, fade * 0.8);
      const o = M(0, 0, 4.02),
        d = (q: V3): V3 => [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
      louvre(face(o, d(M(-1, 0, 4.02)), d(M(0, 1, 4.02)), d(M(0, 0, 5.02))), 4.4, 3, 4, C1, fade);
      bLines([[[s * 4.4, 7.3, -3.4], [s * 5.6, 7.9, -1], M(0, -1.8, 3.6)]], 0, BRASS, 1.6, 0.45, fade);
    } else if (g.i === 10) {
      /* the laser: a long barrel out of the turret's face, wound with coils that light up from the back to the
         lens as it charges */
      const h = levLaserAt(b),
        a = b.lzY ?? 0,
        ca = Math.cos(a),
        sa = Math.sin(a),
        L = (x: number, y: number, z: number): V3 => [h[0] + ca * x + sa * z, h[1] + y, h[2] + sa * x - ca * z];
      plates(
        prismZ(ngon(8, 1.3, 0, 0.4, 0.39), -12, -4.4).map((q) => q.map((v) => L(v[0], v[1], -v[2]))),
        L(0, 0.4, 8),
        C1,
        fade,
        { dark: 0.12, lit: 0.45, lw: 1 },
      );
      const chg = b.lz === 'aim' ? Math.min(1, (b.lzT ?? 0) / 1.6) : b.lz === 'fire' ? 1 : 0,
        coils: V3[][] = [],
        lit: V3[][] = [];
      for (let k = 0; k < 5; k++) {
        const z = 5.5 + k * 1.4,
          r = ngon(8, 1.75, 0, 0.4, 0.39).map(([x, y]) => L(x, y, z));
        (chg > (k + 1) / 6 ? lit : coils).push([...r, r[0]]);
      }
      bLines(coils, 0, C1, 1.2, 0.3, fade);
      bLines(lit, 0, C2, 1.8, 0.9, fade);
      const tip = L(0, 0.4, 12.2);
      plates([ngon(8, 1.5, 0, 0.4, 0.39).map(([x, y]) => L(x, y, 12.1))], L(0, 0.4, 10), '#ffffff', fade, { dark: 0.6, lit: 0.3, edge: C2, lw: 1.2 });
      if (chg > 0) glowAt(tip, 2 + chg * 6, C2, (0.3 + chg * 0.6) * fade);
      /* louvres on the turret's sides */
      for (const s of [-1, 1]) {
        const fc = face(L(s * 3.42, 0, 0), [sa, 0, -ca], [0, 1, 0], [s * ca, 0, s * sa]);
        louvre(fc, 5, 2.4, 3, C1, fade);
      }
    }
  }
  /* the missile turrets' wells: armoured doors that slide shut over a turret once it has sunk in (and stay shut
     once it's been shot off) */
  for (const i of LEV_MSL) {
    const p = levPos(i),
      gone = b.segs[i]?.gone,
      e = gone ? 0 : (b.msE ?? 1),
      shut = Math.max(0, Math.min(1, 1 - e / 0.45)),
      y = 7.45,
      hw = 2.6,
      x0 = p[0] - 2.4,
      x1 = p[0] + 2.4;
    if (shut < 1 && !gone) plates([[[x0, y, p[2] - hw], [x1, y, p[2] - hw], [x1, y, p[2] + hw], [x0, y, p[2] + hw]]], [p[0], y - 3, p[2]], '#000000', fade, { dark: 1, lit: 0, edge: C1, lw: 0.9 });
    for (const sd of [-1, 1]) {
      /* each door slides out along the sponson from over the middle to past the well's end */
      const inner = p[2] + sd * hw * (1 - shut) * 1.9,
        outer = inner + sd * hw;
      plates(
        [[[x0, y + 0.04, Math.min(inner, outer)], [x1, y + 0.04, Math.min(inner, outer)], [x1, y + 0.04, Math.max(inner, outer)], [x0, y + 0.04, Math.max(inner, outer)]]],
        [p[0], y - 3, p[2]],
        C1,
        fade,
        { dark: 0.14, lit: 0.42, lw: 1 },
      );
      if (shut > 0.95) hot.push([[x0 + 0.3, y + 0.08, p[2] + sd * 0.06], [x1 - 0.3, y + 0.08, p[2] + sd * 0.06]]);
    }
  }
  /* the torpedo compartment on its back, behind the tower: two hatches that swing up as torpedoes leave */
  {
    const op = Math.min(1, (b.tpo ?? 0) / 0.3) * 1.2,
      z0 = LEV_TORP_Z - 3,
      z1 = LEV_TORP_Z + 3,
      y = 8.72;
    for (const s of [-1, 1]) {
      const xi = s * 0.3,
        xo = s * 2.9,
        lx = xo + (xi - xo) * Math.cos(op),
        ly = y + Math.abs(xi - xo) * Math.sin(op);
      if (op > 0.05) plates([[[xi, y, z0], [xo, y, z0], [xo, y, z1], [xi, y, z1]]], [s * 1.6, y - 2, LEV_TORP_Z], '#000000', fade, { dark: 1, lit: 0, edge: C1, lw: 0.9 });
      plates([[[xo, y + 0.02, z0], [lx, ly, z0], [lx, ly, z1], [xo, y + 0.02, z1]]], [s * 1.6, y - 2, LEV_TORP_Z], C1, fade, { dark: 0.14, lit: 0.42, lw: 1 });
      hot.push([[xo, y + 0.05, z0 + 0.5], [xo, y + 0.05, z1 - 0.5]]);
    }
  }
  bLines(fine, 0, C1, 1, 0.3, fade * 0.85);
  bLines(hot, 0, C2, 1.2, 0.6, fade);
  levBlades(b, fade);
  paint(null, () => {
    levBeam(b, fade);
    levWater(b, fade);
  });
  levSpray(b, fade);
}

/** inside each turbine, over its solid casing: a dark duct at the top (and the bottom, seen from below), its blades
    turning in it, and the hub */
function levBlades(b: Boss, fade: number) {
  const n = 9,
    rH = FAN_R * 0.24;
  FANS.forEach(([x, y, z], fi) => {
    const g = b.segs[LEV_FANS[fi]];
    if (!g || g.gone) return;
    const spin = (S.calm ? 0.2 : b.t * 9) * Math.sign(x),
      at = (a: number, r: number, yy: number): V3 => [x + Math.cos(a) * r, yy, z + Math.sin(a) * r];
    /* armour bands bolted round the casing, brass at the lip and the nozzle, and heavy clamps down its sides */
    const round = (r: number, yy: number): V3[] => Array.from({ length: 17 }, (_, i) => at((i / 16) * 6.2832, r, y + yy)),
      near = (p: V3) => facing(face(p, [1, 0, 0], [0, 1, 0], [p[0] - x, 0, p[2] - z])),
      seen = (L: V3[]) => L.slice(1).flatMap((p, i): V3[][] => (near(p) && near(L[i]) ? [[L[i], p]] : []));
    bLines([...seen(round(FAN_CASE[0][0], FAN_D)), ...seen(round(FAN_CASE[3][0] + 0.1, FAN_CASE[3][1])), ...seen(round(FAN_CASE[4][0] + 0.1, FAN_CASE[4][1]))], 0, BRASS, 1.6, 0.5, fade);
    for (let k = 0; k < 8; k++) {
      const a = (k + 0.5) * 0.7854,
        w = 0.13,
        q = (d: number, r: number, yy: number) => at(a + d, r, y + yy),
        R1 = FAN_R + 0.9;
      if (!near(q(0, R1, 0))) continue;
      plates(
        [
          [q(-w, R1, 2.4), q(w, R1, 2.4), q(w, R1, -1.4), q(-w, R1, -1.4)],
          [q(-w, FAN_R, 3), q(w, FAN_R, 3), q(w, R1, 2.4), q(-w, R1, 2.4)],
          [q(-w, FAN_R, 3), q(-w, R1, 2.4), q(-w, R1, -1.4), q(-w, FAN_R, -1.8)],
          [q(w, FAN_R, 3), q(w, R1, 2.4), q(w, R1, -1.4), q(w, FAN_R, -1.8)],
        ],
        q(0, FAN_R - 1, 0.5),
        look.col,
        fade,
        { dark: 0.16, lit: 0.5, lw: 0.9 },
      );
    }
    for (const up of [1, -1]) {
      const yy = up > 0 ? y + FAN_D + 0.06 : y + FAN_CASE[4][1] - 0.06,
        rI = up > 0 ? FAN_R * 0.82 : FAN_R * 0.58;
      if (!facing(face([x, yy, z], [1, 0, 0], [0, 0, 1], [0, up, 0]))) continue;
      const ring = (r: number, k: number): V3[] => Array.from({ length: k }, (_, i) => at((i / k) * 6.283, r, yy)),
        closed = (p: V3[]) => [...p, p[0]];
      plates([ring(rI, 18)], [x, y, z], '#04161a', fade, { dark: 1, lit: 0, edge: look.col, lw: 1.1 });
      const blades: V3[][] = [];
      for (let k = 0; k < n; k++) {
        const a = spin + (k * 6.283) / n;
        blades.push([at(a, rH, yy), at(a - 0.1, rI * 0.96, yy), at(a + 0.24, rI * 0.96, yy), at(a + 0.42, rH, yy)]);
      }
      plates(blades, [x, y, z], look.col, fade, { dark: 0.2, lit: 0.3, lw: 0.8 });
      plates([ring(rH, 10)], [x, y, z], look.core, fade, { dark: 0.25, lit: 0.4, edge: BRASS, lw: 1.2 });
      bLines([closed(ring(rI, 18))], 0, look.core, 1, 0.4, fade * 0.7);
    }
  });
}
/** a solid bar of light from p to q, r thick, cut off where it passes the camera (in the headset it carries on past you) */
function bar(p: V3, q: V3, r: number, col: string, a: number) {
  let A = cs(...p),
    B = cs(...q);
  const cut = (u: V3, v: V3): V3 => {
    const k = (NEAR - u[2]) / (v[2] - u[2]);
    return [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k, NEAR];
  };
  if (!rec.all) {
    if (A[2] < NEAR && B[2] < NEAR) return;
    if (A[2] < NEAR) A = cut(A, B);
    if (B[2] < NEAR) B = cut(B, A);
  }
  if (rec.on) {
    /* (six-sided, white hot, with glowing edges in its colour) */
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]],
      l = Math.hypot(...d) || 1,
      n = d.map((v) => v / l),
      h = Math.hypot(n[0], n[2]) || 1,
      u = [n[2] / h, 0, -n[0] / h],
      w = [n[1] * u[2], n[2] * u[0] - n[0] * u[2], -n[1] * u[0]],
      v: V3[] = [],
      e: number[] = [],
      faces: number[][] = [];
    for (let i = 0; i < 6; i++) {
      const c = Math.cos(i * 1.0472) * r,
        s = Math.sin(i * 1.0472) * r,
        o = [0, 1, 2].map((j) => u[j] * c + w[j] * s);
      v.push([A[0] + o[0], A[1] + o[1], A[2] + o[2]], [B[0] + o[0], B[1] + o[1], B[2] + o[2]]);
      e.push(i * 2, i * 2 + 1);
      const j = (i + 1) % 6;
      faces.push([i * 2, i * 2 + 1, j * 2 + 1, j * 2]);
    }
    rec.parts.push({ v, e, col, lw: 2, k: 1.4 * a, solid: false, tube: r, beam: 1, faces, fill: '#fff4ec' });
    return;
  }
  const at = (c: V3): [number, number, number] => [W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F, Math.min(46, Math.max(1.6, (r * F) / c[2]))],
    [x0, y0, r0] = at(A),
    [x1, y1, r1] = at(B),
    len = Math.hypot(x1 - x0, y1 - y0) || 1,
    nx = -(y1 - y0) / len,
    ny = (x1 - x0) / len;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [k, c, al] of [[2.6, col, 0.22], [1.5, col, 0.5], [0.7, '#ffffff', 0.95]] as [number, string, number][]) {
    ctx.globalAlpha = al * a;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x0 + nx * r0 * k, y0 + ny * r0 * k);
    ctx.lineTo(x1 + nx * r1 * k, y1 + ny * r1 * k);
    ctx.lineTo(x1 - nx * r1 * k, y1 - ny * r1 * k);
    ctx.lineTo(x0 - nx * r0 * k, y0 - ny * r0 * k);
    ctx.fill();
  }
  ctx.restore();
}
/** the laser's beam, while it fires: from the lens across the track, sweeping, white hot in the middle */
export function levBeam(b: Boss, fade: number, tip: V3 = levLaserTip(b), gun = 10, thick = 1.1) {
  if (b.lz !== 'fire' || b.segs[gun]?.gone) return;
  const land = (z: number) => (b.def.sea ? wy(z) : (G.af?.ground ?? 0)),
    from = bWorld(tip[0], tip[1], tip[2], 0),
    zt = G.z + G.v * 0.3,
    far = G.af?.bs ? beamAt(b, from) : null,
    /* (in the open it carries on past you to the water, or out of sight) */
    k1 = far ? Math.min(4, far[1] < from[1] - 1 ? (from[1] - land(0)) / (from[1] - far[1]) : 4) : 1,
    /* (a tower in the way stops it) */
    wall = far ? towerBetween(from, [from[0] + (far[0] - from[0]) * k1, from[1] + (far[1] - from[1]) * k1, from[2] + (far[2] - from[2]) * k1]) : null,
    k0 = wall ? k1 * wall[1] : k1,
    to: V3 = far ? [from[0] + (far[0] - from[0]) * k0, from[1] + (far[1] - from[1]) * k0, from[2] + (far[2] - from[2]) * k0] : [X(zt) + (b.lzB ?? 0) + (b.lzD ?? 1) * (b.lzS ?? 0), Y(zt) + (G.lift || 0) - 1.5, zt],
    k = Math.min(1, (b.lzT ?? 0) / 0.15) * Math.min(1, (1.8 - (b.lzT ?? 0)) / 0.25),
    fl = S.calm ? 1 : 0.85 + Math.random() * 0.15;
  bar(from, to, thick * k * fl, look.core, k * fade);
  wGlow(from, 8 + thick, '#ffffff', k * fade);
  wGlow(from, 12 + thick * 4, look.core, 0.6 * k * fade);
  /* where it strikes the water: a burst of steam */
  if (far && (wall || k0 >= 4)) return;
  const hit: V3 = [to[0], land(to[2]) + 0.5, to[2]];
  wGlow(hit, 6, '#ffffff', 0.6 * k * fade);
  for (let i = 0; i < 4; i++) {
    const ph = S.calm ? i / 4 : ((b.lzT ?? 0) * 3 + i / 4) % 1;
    wGlow([hit[0] + (rnd(i, 1) - 0.5) * 6, hit[1] + ph * 8, hit[2] + (rnd(i, 2) - 0.5) * 4], 3 + ph * 4, '#d8f4ff', (1 - ph) * 0.5 * k * fade);
  }
}

/** splashes where a boss goes into the water or comes out of it */
export function splashes(b: Boss, fade: number) {
  const S0 = b.S || 1;
  /* splashes: a burst of spray up and out, falling back, and a ring of foam spreading on the surface */
  for (const sp of b.spl ?? []) {
    const z = b.z + sp.p[2],
      c: V3 = sp.w ?? [X(b.z) + sp.p[0], wy(z), z],
      k = sp.t / 3,
      big = sp.big * S0;
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4 + sp.p[2],
        out = (0.4 + rnd(i, sp.p[2]) * 0.8) * big * 9,
        up = (0.8 + rnd(i, 7) * 0.9) * big * 16,
        tt = sp.t * (0.8 + rnd(i, 3) * 0.4),
        y = up * tt - 11 * tt * tt;
      if (y < 0) continue;
      wGlow([c[0] + Math.cos(a) * out * tt, c[1] + y, c[2] + Math.sin(a) * out * tt], 2 + big * 2.2, '#e8fbff', 0.55 * (1 - k) * fade);
    }
    for (let i = 0; i < 4; i++) {
      const h = Math.max(0, big * 22 * Math.sin(Math.min(1, sp.t / 1.4) * Math.PI) * (0.4 + i * 0.2));
      if (h > 0.5) wGlow([c[0], c[1] + h, c[2]], 4 + big * 3, '#cfefff', 0.35 * (1 - k) * fade);
    }
    const r = 4 + sp.t * 10 * big,
      ring: V3[] = Array.from({ length: 17 }, (_, i) => {
        const a = (i / 16) * 6.283;
        return [c[0] + Math.cos(a) * r, c[1] + 0.3, c[2] + Math.sin(a) * r * 0.8];
      });
    wLines([ring], '#cfffff', 1.4, 0.5, (1 - k) * 0.8 * fade);
  }
}
/** the water round the Leviathan: splashes where it goes in and comes out, water streaming off it as it climbs
    out, and the spray its lift fans blow up off the lagoon */
function levWater(b: Boss, fade: number) {
  splashes(b, fade);
  /* water streaming off its hull as it climbs out, for a while after */
  const dvT = b.dvT ?? 0;
  if ((b.dv === 'rise' && dvT > 0.8) || (b.dv === 'up' && dvT < 2.2)) {
    const run = b.dv === 'up' ? 1 - dvT / 2.2 : 1;
    for (let i = 0; i < 18; i++) {
      const lx = (rnd(i, 4) - 0.5) * 16,
        lz = -50 + rnd(i, 5) * 100,
        top = bWorld(lx, -8 + rnd(i, 6) * 6, lz, 0),
        f = ((S.calm ? 0.5 : b.t * 1.2) + rnd(i, 8)) % 1,
        w: V3 = [top[0], top[1] - f * 14, top[2]];
      if (w[1] > wy(w[2])) wGlow(w, 1.2, '#dff6ff', 0.5 * (1 - f) * run * fade);
    }
  }
}
/** (each fan's spray is painted on its own side of the hull, so the far ones' doesn't show through it) */
function levSpray(b: Boss, fade: number) {
  /* the turbines' downwash: spray whipped up off the water under each fan while it hovers low enough */
  if (b.dv !== 'down') {
    for (const [fi, [x, y, z]] of FANS.entries()) {
      if (b.segs[LEV_FANS[fi]]?.gone) continue;
      const fw = bWorld(x, y - 2, z, 0),
        h = fw[1] - wy(fw[2]);
      if (h < 0 || h > 40) continue;
      const k = 1 - h / 40;
      paint([x, y, z], () => {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * 6.283 + (S.calm ? 0 : b.t * 2),
            r = 6 + ((S.calm ? 0.5 : b.t * 1.5 + i * 0.37) % 1) * 9;
          wGlow([fw[0] + Math.cos(a) * r, wy(fw[2]) + 0.8, fw[2] + Math.sin(a) * r], 2.5, '#d8f4ff', 0.3 * k * fade);
        }
      });
    }
  }
}

/** its shadow under the surface and the wake it pushes up, while it's down there (k: how strongly) */
function levWake(b: Boss, fade: number, k: number) {
  const S0 = b.S || 1,
    P: V3[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 6.283;
    P.push(onWater(Math.sin(a) * 10, Math.cos(a) * 56));
  }
  wPatch(P, 0.45 * k * fade);
  /* a V of foam trailing back from the bow, either side of it, and bubbles boiling up along its back */
  const bow = onWater(0, -58),
    V: V3[][] = [-1, 1].map((s): V3[] => [bow, onWater(s * 13, -34), onWater(s * 24, 4), onWater(s * 36, 48), onWater(s * 47, 92)]);
  wLines(V, '#cfffff', 1.3, 0.4, 0.6 * k * fade);
  for (let i = 0; i < 10; i++) {
    const ph = S.calm ? i / 10 : (b.t * 0.8 + rnd(i, 9)) % 1,
      w = onWater((rnd(i, 10) - 0.5) * 12, -50 + rnd(i, 11) * 100);
    wGlow([w[0], w[1] + ph * 1.5, w[2]], 1 + ph * 2.5 * S0, '#bff6ff', (1 - ph) * 0.45 * k * fade);
  }
}

/** the Leviathan's body as something you can't see through: the hull (an ellipse in cross-section, tapering to
    the bow and stern, a little inside its real skin so nothing on the surface hides itself) and the conning tower.
    Returns a test: is a boss-local point hidden from the camera by it? */
/** which side of the hull a boss-local point is on: is it round the far side of it from the camera? (The way out from the
    hull at that point leads away from you) */
export function levFar(): (p: V3) => boolean {
  const c = bLocal([C.x, C.y, C.z]);
  return (p: V3) => {
    const z = Math.max(-46, Math.min(36, p[2])),
      n: V3 = [p[0], p[1], p[2] - z];
    return n[0] * (c[0] - p[0]) + n[1] * (c[1] - p[1]) + n[2] * (c[2] - p[2]) < 0;
  };
}
/** the things standing up from its deck and shoulders, so the nearer is painted over the further: how far off the one a
    point belongs to is (Infinity for anything on the hull itself) */
export function levStands(): (p: V3) => number {
  const c = bLocal([C.x, C.y, C.z]),
    off = (x: number, y: number, z: number) => Math.hypot(c[0] - x, c[1] - y, c[2] - z);
  return ([x, y, z]: V3) => {
    const s = Math.sign(x),
      ax = Math.abs(x);
    /* its funnels, the fin at its stern, the missile turrets, the two blocks of missile cells, and the tower */
    if (y > 6.2 && ax > 3.2 && ax < 9 && z > 34 && z < 47) return off(s * 6, 10, 40);
    if (y > 7 && ax < 2 && z > 42) return off(0, 10, 51);
    if (y > 7.4 && y < 13.5 && ax > 4.7 && Math.abs(z + 8) < 7) return off(s * 8.4, 10, -8);
    if (y > 10.65 && Math.abs(z + 34) < 7 && ax < 6) return off(0, 11.7, -34);
    if (y > 10.65 && Math.abs(z - 31) < 7 && ax < 6) return off(0, 11.7, 31);
    if (y > 10.65 && Math.abs(z + 11) < 15) return off(0, 16, -11);
    return Infinity;
  };
}
export function levHides(tower = false): (p: V3) => boolean {
  const cam = bLocal([C.x, C.y, C.z]),
    inside = (x: number, y: number, z: number) => {
      if (z < -60 || z > 55) return false;
      if (tower) return Math.abs(x) < 2.7 && y > 10 && y < 21.4 && z > -21.4 && z < -0.6;
      const k = z < -44 ? 0.3 + 0.7 * ((z + 60) / 16) : z > 30 ? 1 - 0.65 * ((z - 30) / 25) : 1;
      if ((x * x) / (9.1 * k) ** 2 + (y * y) / (8.7 * k) ** 2 < 1) return true;
      return Math.abs(x) < 2.7 && y > 10 && y < 21.4 && z > -21.4 && z < -0.6;
    };
  return (p: V3) => {
    const dx = cam[0] - p[0],
      dy = cam[1] - p[1],
      dz = cam[2] - p[2],
      d = Math.hypot(dx, dy, dz) || 1;
    for (let s = 1.2; s < Math.min(d, 70); s += 1.4) if (inside(p[0] + (dx / d) * s, p[1] + (dy / d) * s, p[2] + (dz / d) * s)) return true;
    return false;
  };
}
