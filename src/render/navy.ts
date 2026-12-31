/* The ocean's boats, sea fortresses and great bridge as they're drawn on the rail (game/navy.ts, level/ocean.ts); boats themselves are in boats.ts. */
import { ECOL, FAR, HIT } from '../config';
import { BOAT, FORT, fortAt, gunYaw } from '../game/navyShape';
import { SEA, seaAt } from '../game/sea';
import { SPAN_Y } from '../level/ocean';
import { dX, X, Y } from '../level/track';
import { S, shade } from '../settings';
import { G } from '../state';
import type { Enemy, Fort, SeaType, Ship, V3 } from '../types';
import { BOATS, boatAtSea, CIV_BOATS } from './boats';
import { C, cs } from './camera';
import { rec } from './record';
import { dets, louvres, rotY, seams, Solid, type Det, type Look } from './solid';

const now = () => (S.calm ? 0.7 : performance.now() / 1000),
  STEEL = '#b4c6d8',
  bone = () => S.pal === 'bone';
/** bolts round the rim of a plate */
const bolts: Det = (q) => [0.08, 0.36, 0.64, 0.92].flatMap((u) => [0.1, 0.9].map((v) => [q(u - 0.02, v), q(u + 0.02, v)]));

/** a boat on the water at (u, z) in track terms, heading h, base units over the surface, k times life size */
function afloat(kind: keyof typeof BOATS, col: string, side: 'civ' | 'foe', u: number, z: number, h: number, k: number, up: number, fine: 0 | 1 | 2, hot = false, ground: number | null = null) {
  const x0 = X(z) + u,
    y0 = Y(z) + (ground ?? SEA) + (kind === 'sub' ? 0 : up),
    /* (a point in the boat's own metres, out in the world) */
    at = (p: V3): V3 => {
      const q = rotY([p[0] * k, 0, p[2] * k], h);
      return [x0 + q[0], y0 + p[1] * k, z + q[2]];
    };
  boatAtSea(kind, col, fine, now(), side, at, (x, w) => {
    if (ground != null) return 0;
    const p = at([x, 0, w]);
    return (seaAt(p[0] - X(p[2]), p[2]) + Y(p[2]) - Y(z) - SEA) / k;
  }, k, hot, kind === 'sub' ? -up / k : 0);
}
export function drawSeaFoe(e: Enemy) {
  if (e.type === 'mount') return drawMount(e);
  const type = e.type as Exclude<SeaType, 'mount'>,
    b = BOAT[type],
    d = Math.hypot(...cs(X(e.z) + e.ox, Y(e.z) + e.oy, e.z)),
    fine = rec.full || d < 75 ? 2 : d < 150 ? 1 : 0,
    wet = G.L.sea ? e.z >= G.L.sea.z0 : false,
    g = e.gv!;
  /* (off the open sea a hovercraft lies level, on a lagoon or the ground) */
  afloat(type, e.hit > 0 ? HIT : ECOL[type], 'foe', e.ox, e.z, Math.atan(dX(e.z)) + g.yw, b.k, g.up ?? 0, fine, e.hit > 0, wet ? null : e.oy - b.h);
  if (g.mf) {
    const m = new Solid((p) => p),
      q = b.muz[(g.n ?? 0) % b.muz.length];
    m.glow([X(e.z) + e.ox + q[0], Y(e.z) + e.oy - b.h + q[1], e.z + q[2]], type === 'destroyer' ? 5 : 2.6, '#ffe14d', g.mf * 7, 3);
    m.paint();
  }
}
/** a fortress's gun: a squat armoured turret, twin barrels, always turned your way */
function drawMount(e: Enemy) {
  const w: V3 = [X(e.z) + e.ox, Y(e.z) + e.oy - 1.6, e.z],
    y = gunYaw(e, C.x, C.z),
    col = ECOL.mount,
    m = new Solid((p) => {
      const q = rotY(p, y);
      return [w[0] + q[0], w[1] + q[1], w[2] + q[2]];
    }, e.hit > 0);
  turret(m, col, !!e.gv!.side, e.gv!.mf ?? 0);
  m.paint();
}
function turret(m: Solid, col: string, light: boolean, mf: number) {
  m.tube([0, -0.2, 0], [0, 0.7, 0], 2.9, 2.7, 10, STEEL, { lit: 0.4, bias: 0.8 });
  m.block([-2.4, 2.4, -2.3, 2.8], 0.7, [-1.6, 1.6, -1.2, 2.2], 3.1, col, { lit: 0.44, bias: 1.4 }, { left: louvres(0.2, 0.8, 0.25, 0.7, 3), right: louvres(0.2, 0.8, 0.25, 0.7, 3), top: seams(0.5) });
  for (const s of [-1, 1]) {
    m.tube([s * 0.85, 1.9, -1.6], [s * 0.85, 2, light ? -4.6 : -6], light ? 0.26 : 0.42, light ? 0.22 : 0.34, 7, STEEL, { lit: 0.5, bias: 2 });
    m.tube([s * 0.85, 2, light ? -4.2 : -5.4], [s * 0.85, 2, light ? -4.7 : -6.2], light ? 0.36 : 0.56, light ? 0.36 : 0.56, 7, col, { lit: 0.5, bias: 2.4 });
    if (mf) m.glow([s * 0.85, 2, light ? -5 : -6.6], 3, '#ffe14d', mf * 7, 3);
  }
  m.block([-0.6, 0.6, -0.4, 0.8], 3.1, [-0.4, 0.4, -0.2, 0.6], 3.9, STEEL, { bias: 1.8 });
  m.glow([0, 3.5, -0.5], 1.1, '#ff4a5e', 0.8, 2.2);
}

/** a sea fortress: a drum of armour plate on a ring of floats, a gun deck with a blast wall round it, and a control tower with a gun on top */
export function fortress(m: Solid, col: string, fine: boolean, burnt: boolean, t: number, wet: (x: number, z: number) => number = () => 0) {
  const o: Look = burnt ? { dark: 0.05, lit: 0.12 } : { dark: 0.1, lit: 0.34 },
    s: Look = burnt ? { dark: 0.05, lit: 0.1 } : { dark: 0.12, lit: 0.36 },
    ring = (r: number, y: number, n = 8): V3[] => Array.from({ length: n }, (_, i) => [Math.cos(((i + 0.5) / n) * 6.2832) * r, y, Math.sin(((i + 0.5) / n) * 6.2832) * r]),
    band = (r0: number, y0: number, r1: number, y1: number, c: string, l: Look, det?: (i: number) => Look['det']) => {
      const a = ring(r0, y0),
        b = ring(r1, y1);
      for (let i = 0; i < 8; i++) m.face([a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i]], [0, (y0 + y1) / 2, 0], c, { ...l, det: fine ? det?.(i) : undefined });
    },
    { r: R, deck: D, top: U } = FORT;
  /* the floats, and foam where the sea meets them */
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.2832,
      [x, z] = [Math.cos(a) * (R - 0.5), Math.sin(a) * (R - 0.5)];
    m.tube([x, -4, z], [x, 2.4, z], 3.4, 3, 8, STEEL, { ...s, bias: -0.4 });
  }
  if (!burnt) m.lines([Array.from({ length: 25 }, (_, i): V3 => { const a = (i / 24) * 6.2832, q = R + 4.2 + Math.sin(i * 2.6 + t * 1.4) * 0.7; return [Math.cos(a) * q, wet(Math.cos(a) * q, Math.sin(a) * q) + 0.15, Math.sin(a) * q]; })], '#dff6ff', 1.2, 0.6, 0.2);
  /* the drum, plated and louvred, stepping in to the gun deck */
  band(R - 0.5, -3, R + 0.4, 3.4, col, o, (i) => dets(seams(0.33, 0.66), i % 2 ? louvres(0.38, 0.62, 0.55, 0.85, 2) : bolts));
  band(R + 0.4, 3.4, R - 2.4, D - 0.4, col, o, (i) => (i % 2 ? dets(seams(0.5), bolts) : louvres(0.2, 0.8, 0.25, 0.75, 4)));
  m.face(ring(R - 2.4, D - 0.4), [0, 0, 0], col, { ...o, dark: 0.06, bias: 0.3 });
  /* the blast wall, in slabs with gaps between */
  for (let i = 0; i < 8; i++) {
    const p = ring(R - 2.2, D - 0.6)[i],
      q = ring(R - 2.2, D - 0.6)[(i + 1) % 8],
      l = (u: number, y: number, k = 1): V3 => [(p[0] + (q[0] - p[0]) * u) * k, y, (p[2] + (q[2] - p[2]) * u) * k];
    m.face([l(0.08, D - 0.6), l(0.92, D - 0.6), l(0.88, D + 1.5, 0.98), l(0.12, D + 1.5, 0.98)], [0, D, 0], STEEL, { ...s, two: true, bias: 0.6, det: fine ? bolts : undefined });
  }
  /* the tower: two storeys, a band of red windows, the top gun's platform */
  m.block([-7, 7, -7, 7], D - 0.4, [-5.4, 5.4, -5.4, 5.4], D + 5, col, { ...o, bias: 0.8 }, fine ? { left: dets(louvres(0.1, 0.4, 0.2, 0.7, 4), seams(0.5)), right: dets(louvres(0.6, 0.9, 0.2, 0.7, 4), seams(0.5)), back: dets(seams(0.3, 0.7), louvres(0.36, 0.64, 0.1, 0.6, 3)), top: seams(0.5) } : {});
  m.block([-4.4, 4.4, -4.4, 4.4], D + 5, [-5, 5, -5, 5], D + 7.4, burnt ? col : '#ff4a5e', { dark: burnt ? 0.05 : 0.22, lit: 0.3, bias: 1 }, { back: seams(0.2, 0.4, 0.6, 0.8), left: seams(0.25, 0.5, 0.75), right: seams(0.25, 0.5, 0.75) });
  m.block([-5.6, 5.6, -5.6, 5.6], D + 7.4, [-4.6, 4.6, -4.6, 4.6], U - 0.2, STEEL, { ...s, bias: 1.2 }, { back: bolts, left: bolts, right: bolts });
  if (!burnt) {
    /* a radar turning on the back of the tower, a mast with a lamp, and pipes down its sides */
    const a = S.calm ? 0.6 : t * 1.1,
      dish = m.sub((p) => { const q = rotY(p, a); return [q[0], q[1] + U + 4.6, q[2] + 8.6]; });
    m.tube([0, D, 8.6], [0, U + 4.4, 8.6], 0.55, 0.4, 7, STEEL, { bias: 0.6 });
    dish.block([-4, 4, -0.3, 0.3], -0.6, [-3.4, 3.4, -0.2, 0.2], 1.1, STEEL, { lit: 0.42, bias: 0.9 }, { back: louvres(0.05, 0.95, 0.1, 0.9, 3) });
    m.tube([-6.4, D, 6.8], [-6.4, U + 7, 6.8], 0.22, 0.14, 6, STEEL, { bias: 0.4 });
    m.glow([-6.4, U + 7.3, 6.8], 1.3, '#ff4a5e', S.calm ? 0.7 : 0.5 + 0.4 * Math.sin(t * 2.2), 1);
    if (fine) for (const x of [-1, 1]) m.tube([x * 7.6, D - 0.4, -3], [x * 5.8, D + 7.2, -3], 0.34, 0.34, 6, STEEL, { bias: 1.1 });
  } else
    for (let i = 0; i < 7; i++) {
      const k = S.calm ? 0.4 : (t * 0.7 + i / 7) % 1;
      m.glow([Math.sin(i * 2.3) * 9, D + k * 12, Math.cos(i * 1.7) * 9], 5 + k * 5, k < 0.45 ? '#ff8a2a' : '#7a6a60', 0.7 * (1 - k), 1);
    }
}
export function drawFort(f: Fort) {
  const c = cs(X(f.z) + f.x, Y(f.z), f.z);
  if (c[2] < -20 || c[2] > FAR * 1.6) return;
  const sea = seaAt(f.x, f.z),
    m = new Solid(fortAt(f, sea));
  fortress(m, f.dead != null ? '#8d6a58' : FORT_COL, rec.full || c[2] < 150, f.dead != null, f.dead ?? now(), (x, z) => seaAt(f.x + x, f.z + z) - sea);
  m.paint();
}
export const FORT_COL = '#ff7a5c';
export const drawTurret = turret;

const COLS: Partial<Record<Ship['k'], string>> = {};
function drawShip(q: Ship) {
  const dz = q.z - C.z,
    reach = q.far ? 620 : FAR;
  if (q.off || dz > reach || dz < -60) return;
  const civ = CIV_BOATS.includes(q.k),
    col = (COLS[q.k] ??= BOATS[q.k].col),
    /* (it comes up out of the haze, and the far ones stay dim) */
    on = Math.min(1, (reach - dz) / (reach * 0.25)) * (q.far ? 0.7 : 0.95),
    sea = !!G.L.sea && q.z >= G.L.sea.z0;
  afloat(q.k, shade(bone() ? '#efe7da' : col, on), civ ? 'civ' : 'foe', q.x, q.z, q.dir > 0 ? 0 : Math.PI, q.far ? 1 : 1.4, 0, q.far ? 0 : dz < 90 ? 2 : 1, false, sea && !q.far ? null : SEA);
}
/** the ships far off (for the headset, which has real depth) */
export function drawFarShips() {
  for (const q of G.L.sea?.ships ?? []) if (q.far) drawShip(q);
}
/** the small craft nearer by, and the great bridge: each at its own depth, so the scenery sorts itself out */
export function seaScenery(): [number, () => void][] {
  const out: [number, () => void][] = [];
  for (const q of [...(G.L.sea?.ships ?? []), ...(G.L.boats ?? [])]) if (!q.far && !q.off && q.z > C.z - 40 && q.z < C.z + FAR) out.push([q.z - C.z, () => drawShip(q)]);
  /* (the great ones far off too, each at its nearest end, so the waves beyond it stay behind its hull) */
  if (!rec.on) for (const q of G.L.sea?.ships ?? []) if (q.far && !q.off) out.push([q.z - C.z - BOATS[q.k].len / 2, () => drawShip(q)]);
  const z = G.L.sea?.br;
  if (z && z > C.z - 24 && z < C.z + 720) out.push([z - C.z, () => drawSpan(z)]);
  return out;
}

/** the great bridge: a double-decked suspension bridge square across your way, span after span, its ends lost in the haze on both sides.
    You go under the middle one */
function drawSpan(z: number) {
  const dz = z - C.z,
    on = Math.min(1, (720 - dz) / 260),
    m = new Solid((p) => [X(z) + p[0], Y(z) + p[1], z + p[2]]),
    D = SPAN_Y,
    TW = 96,
    HI = D + 62,
    /* towers either side of the middle, then one every span's length; it's there as far as you can see, going dim from GONE - 900 out */
    GONE = 1536,
    mid = X(z) - C.x,
    haze = (x: number) => on * Math.max(0, Math.min(1, (GONE - Math.abs(x)) / 900)),
    tint = (c: string, k: number) => shade(c, Math.round(k * 12) / 12),
    RED = bone() ? '#e8dccb' : '#ff6a3a',
    PALE = bone() ? '#ffffff' : '#ffb28f',
    GREY = '#8fa6bd',
    /* how much detail, by how far this part of it is from you */
    near = (x: number) => rec.full || Math.hypot(mid + x, dz) < 260,
    /* the cables hang between each pair of towers, down to just over the road */
    cable = (x: number) => D + 6 + (HI - D - 6) * (((((x + TW) % (2 * TW)) + 2 * TW) % (2 * TW)) / TW - 1) ** 2;
  /* two decks with a truss between them, in lengths (longer ones far out) */
  for (let x = -GONE; x < GONE; ) {
    const fine = near(x + 12),
      L = Math.abs(x + 1) > 384 && Math.abs(x + 48) > 384 ? 48 : 24,
      k = haze(x + L / 2),
      grey = tint(GREY, k),
      red = tint(RED, k);
    if (k > 0.04) {
      m.box([x, x + L, -8, 8], D + 1.2, D + 2.4, grey, { dark: 0.08, lit: 0.26 }, fine ? { back: seams(0.5) } : {});
      m.box([x, x + L, -8, 8], D - 5.4, D - 4.4, grey, { dark: 0.08, lit: 0.22 });
      for (const s of fine ? [-8, 8] : [-8]) m.lines([[[x, D - 4.4, s], [x + L / 2, D + 1.2, s], [x + L, D - 4.4, s]], [[x, D - 4.4, s], [x, D + 1.2, s]]], red, 1.4, 0.9 * k, 0.6);
      if (fine) m.lines([[[x, D - 5.4, -8], [x + L, D - 5.4, 8]], [[x, D - 5.4, 8], [x + L, D - 5.4, -8]]], grey, 0.9, 0.5, 0.6);
      /* a lamp to each length */
      m.glow([x, D + 5, -8], 2.2, '#ffe2a0', 0.7 * k, 1);
      /* the cables over it, and the hangers down to the road */
      for (const e of fine ? [-9.5, 9.5] : [-9.5]) {
        const p: V3[] = Array.from({ length: L / 12 + 1 }, (_, i): V3 => [x + i * 12, cable(x + i * 12), e]);
        m.lines(fine ? [p, p.map(([a, b, c]): V3 => [a, b - 0.9, c])] : [p], red, 1.8, k, 0.8);
        for (const [a, b] of p.slice(0, -1)) m.lines([[[a, b, e], [a, D + 2.4, e]]], tint(PALE, k), 0.8, 0.55 * k, 0.5);
      }
    }
    x += L;
  }
  /* the towers, stepping in as they climb, with portals over the road */
  for (let x = TW - 2 * TW * 8; x < GONE; x += 2 * TW) {
    const k = haze(x),
      fine = near(x),
      red = tint(RED, k),
      pale = tint(PALE, k);
    if (k < 0.05) continue;
    for (const e of fine ? [-9.5, 9.5] : [-9.5])
      for (const [y0, y1, w0, w1] of [[-14, D - 6, 6.5, 5.2], [D - 6, D + 26, 4.6, 4], [D + 26, HI, 3.8, 3]] as const)
        m.block([x - w0, x + w0, e - 3, e + 3], y0, [x - w1, x + w1, e - 2.6, e + 2.6], y1, red, { dark: 0.1 * k, lit: 0.34 * k, bias: 0.4 }, fine ? { back: seams(0.33, 0.66), left: seams(0.5), right: seams(0.5) } : {});
    for (const y of [D + 14, D + 34, HI - 4]) m.box([x - 3, x + 3, -8, 8], y, y + 3.6, pale, { dark: 0.1 * k, lit: 0.34 * k, bias: 0.3 });
    m.box([x - 12, x + 12, -16, 16], -14, -3, tint(GREY, k), { dark: 0.08, lit: 0.26 * k });
    m.glow([x, HI + 1.5, 0], 3.4, '#ff4a5e', (S.calm ? 0.7 : 0.5 + 0.35 * Math.sin(now() * 2 + x)) * k, 1);
  }
  m.paint();
}
/** round a dogfight out on the ocean: small craft on the water under you, and great ships just past the edge of the combat area */
const ROUND: [keyof typeof BOATS, number, number][] = [
  ['coastguard', 0.4, 0.22],
  ['racer', 1.7, 0.4],
  ['speedboat', 2.9, 0.3],
  ['tug', 4.1, 0.5],
  ['gunboat', 5.3, 0.36],
  ['cargo', 0.9, 0],
  ['cruise', 2.2, 0],
  ['tanker', 3.4, 0],
  ['flattop', 4.7, 0],
  ['cargo', 5.8, 0],
];
export function drawArenaShips(swell: (x: number, z: number) => number) {
  const f = G.af;
  if (!f?.open || f.bs) return;
  for (const [k, a0, r] of ROUND) {
    const R = r ? r * f.R : f.R + 190,
      /* (each goes slowly round, bow first) */
      a = a0 + (f.t * (r ? 9 : 3)) / R,
      x = f.c[0] + Math.sin(a) * R,
      z = f.c[2] + Math.cos(a) * R,
      d = Math.hypot(x - C.x, z - C.z),
      reach = r ? 420 : 1100;
    if (d > reach || (!rec.on && cs(x, f.ground, z)[2] < -60)) continue;
    const big = r ? 1.4 : 1,
      h = a + Math.PI / 2,
      at = (p: V3): V3 => {
        const q = rotY([p[0] * big, 0, p[2] * big], h);
        return [x + q[0], f.ground + p[1] * big, z + q[2]];
      };
    boatAtSea(k, shade(bone() ? '#efe7da' : BOATS[k].col, Math.min(1, (reach - d) / (reach * 0.3)) * (r ? 0.95 : 0.75)), d < 120 ? 1 : 0, now(), CIV_BOATS.includes(k) ? 'civ' : 'foe', at, (u, w) => {
      const p = at([u, 0, w]);
      return swell(p[0], p[2]) / big;
    }, big);
  }
}
/** the headset: all of it at once, since it has real depth */
export function drawSeaVR() {
  drawFarShips();
  for (const [, f] of seaScenery()) f();
}
