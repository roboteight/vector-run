/* The enemy's ground vehicles, built the way the civilians are (civ.ts): clean outlines, fittings in a second colour, lamps, seams and the trim that
   makes each one itself, with red glass and steel so you know whose they are. Each is built facing down the track (z forward), so you see its back
   as you chase it, with a turret that turns to face you. Where they go and what they fire is in game/ground.ts. */
import { XENO } from './xenoCraft';
import { ECOL } from '../config';
import { GROUND, pose, turretYaw } from '../game/groundShape';
import { S } from '../settings';
import type { Enemy, GroundType, V3 } from '../types';
import { cs } from './camera';
import { rec } from './record';
import { dets, louvres, piping, rotY, seams, Solid, type Look } from './solid';
import { spareTyre, tyre } from './tyre';

type P2 = [number, number];
type Sides = Parameters<Solid['block']>[6];
/* (the Guard's have cyan glass: see drawGround) */
let GLASS = '#ff4a5e';
const FIT = '#b4c6d8',
  LAMP = '#e6fbff',
  TAIL = '#ff2f4a',
  WARN = '#ffd23d',
  TAU = 6.2832;
/** a paler version of its colour, for the panels that aren't its main bodywork */
const pale = (c: string, k = 0.4) => {
  const n = parseInt(c.slice(1), 16);
  return '#' + [16, 8, 0].map((s) => Math.round(((n >> s) & 255) + (255 - ((n >> s) & 255)) * k).toString(16).padStart(2, '0')).join('');
};
/** the parts everything here is made of, for a model this wide and this long. What's on a side you can see is drawn over what's behind it */
function kit(m: Solid, w: number, front: number, back: number) {
  const see = { r: m.sees([w, 1, 0], [1, 0, 0]), l: m.sees([-w, 1, 0], [-1, 0, 0]), f: m.sees([0, 1, front], [0, 0, 1]), b: m.sees([0, 1, back], [0, 0, -1]) },
    over = (x: number, z: number) => (Math.abs(x) > w * 0.86 && (x > 0 ? see.r : see.l) ? 2.4 : z > front - 0.5 && see.f ? 2.6 : z < back + 0.5 && see.b ? 2.6 : 0),
    box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, c: string, o: Look = {}, d: Sides = {}) =>
      m.box([x - sx / 2, x + sx / 2, z - sz / 2, z + sz / 2], y - sy / 2, y + sy / 2, c, { dark: 0.1, lit: 0.32, lw: 0.8, bias: over(x, z), ...o }, d),
    rod = (a: V3, b: V3, r: number, c: string, o: Look = {}, n = 6) => m.tube(a, b, r, r, n, c, { lit: 0.42, lw: 0.7, bias: over((a[0] + b[0]) / 2, (a[2] + b[2]) / 2), ...o }),
    /** a lamp on the front (z > 0) or the back */
    lamp = (x: number, y: number, z: number, sx: number, sy: number, c: string) => {
      const s = z > 0 ? 1 : -1;
      m.face([[x - sx / 2, y - sy / 2, z], [x + sx / 2, y - sy / 2, z], [x + sx / 2, y + sy / 2, z], [x - sx / 2, y + sy / 2, z]], [x, y, z - s], c, { dark: 0.8, lit: 0.2, lw: 0.7, bias: 2.8 });
    },
    /** a solid from its side outline [along, up], which has to be convex, w to each side */
    slab = (p: P2[], hw: number, c: string, o: Look = {}, side?: (s: number) => V3[][]) => {
      const cen: V3 = [0, p.reduce((s, v) => s + v[1], 0) / p.length, p.reduce((s, v) => s + v[0], 0) / p.length];
      p.forEach(([z, y], i) => {
        const [z1, y1] = p[(i + 1) % p.length];
        m.face([[-hw, y, z], [hw, y, z], [hw, y1, z1], [-hw, y1, z1]], cen, c, o);
      });
      for (const s of [-1, 1]) m.face(p.map(([z, y]): V3 => [s * hw, y, z]), cen, c, { ...o, det: side && (() => side(s)) });
    },
    /** lines along both flanks, drawn on the ones you can see */
    flank = (f: (s: number) => V3[][], c: string, lw = 0.9, a = 0.8) => {
      for (const s of [-1, 1]) if (s > 0 ? see.r : see.l) m.lines(f(s), c, lw, a, 2.6);
    },
    /** a pane of red armoured glass on a flank, from its corners [along, up] */
    pane = (x: number, p: P2[]) => {
      for (const s of [-1, 1]) m.face(p.map(([z, y]): V3 => [s * x, y, z]), [0, p[0][1], p[0][0]], GLASS, { dark: 0.16, lit: 0.3, lw: 0.8, bias: 1.6 });
    },
    /** a jerrycan, with the cross pressed into its sides */
    can = (x: number, y: number, z: number, c = FIT) => {
      const x4 = louvres(0.15, 0.85, 0.15, 0.85, 1);
      box(x, y, z, 0.3, 0.72, 0.52, c, {}, { left: x4, right: x4, back: x4, front: x4 });
      box(x, y + 0.42, z, 0.12, 0.1, 0.3, c);
    },
    whip = (x: number, y: number, z: number, h: number, t: number) => m.lines([[[x, y, z], [x, y + h * 0.5, z - 0.12], [x + (S.calm ? 0 : Math.sin(t * 5) * 0.12), y + h, z - 0.55]]], FIT, 1, 0.8, 1);
  return { see, box, rod, lamp, slab, flank, pane, can, whip };
}
/** the arches over a wheel, on the flank at x */
const arch = (x: number, y: number, z: number, r: number): V3[][] => [1.12, 1.28].map((e) => Array.from({ length: 11 }, (_, i): V3 => [x, y + Math.sin((i / 10) * 3.1416) * r * e, z + Math.cos((i / 10) * 3.1416) * r * e]));
/** a round plate facing out from the hull at x: a road wheel, with its rim and hub */
function disc(m: Solid, x: number, y: number, z: number, r: number, spin: number, col: string, rim: string, n = 10, teeth = false) {
  const at = (q: number, a: number, e = 0): V3 => [x + Math.sign(x) * e, y + Math.cos(a) * q, z + Math.sin(a) * q],
    ring = (q: number, e = 0) => Array.from({ length: n }, (_, i) => at(q, spin + (i / n) * TAU, e)),
    c: V3 = [0, y, z];
  m.face(ring(r), c, col, { dark: 0.07, lit: 0.16, lw: 0.9, bias: 1.3, ...(teeth ? { det: () => ring(r, 0.01).map((p, i): V3[] => [p, at(r * 1.14, spin + ((i + 0.5) / n) * TAU, 0.01)]) } : {}) });
  m.face(ring(r * 0.6, 0.03), c, rim, { dark: 0.08, lit: 0.18, lw: 0.8, bias: 1.35, dw: 0.8, det: () => [0, 1, 2].map((k): V3[] => [at(r * 0.56, spin + k * 1.0472, 0.04), at(r * 0.56, spin + k * 1.0472 + 3.1416, 0.04)]) });
}
/** a track along one side, between x0 (inner) and x1 (outer): its whole loop with the links running round it, a toothed sprocket at the back, the idler
    in front, road wheels between, and armoured skirts over the top run */
function track(m: Solid, x0: number, x1: number, h: number, l: number, col: string, run: number, o: { wheels?: number; skirt?: number; fine?: boolean } = {}) {
  const loop: P2[] = [[-l + h * 0.62, 0], [l - h * 0.62, 0], [l - h * 0.1, h * 0.42], [l, h * 0.72], [l - h * 0.24, h], [-l + h * 0.24, h], [-l, h * 0.72], [-l + h * 0.1, h * 0.42]],
    cen: V3 = [(x0 + x1) / 2, h / 2, 0],
    s = Math.sign(x1),
    out = x1 + s * 0.02;
  loop.forEach(([z, y], i) => {
    const [z1, y1] = loop[(i + 1) % loop.length],
      n = Math.max(1, Math.round(Math.hypot(z1 - z, y1 - y) / 0.55)),
      r = ((run % 1) + 1) % 1;
    m.face([[x0, y, z], [x1, y, z], [x1, y1, z1], [x0, y1, z1]], cen, col, { dark: 0.06, lit: 0.18, lw: 0.9, dw: 0.7, det: o.fine === false ? undefined : (q) => Array.from({ length: n }, (_, k) => [q(0, (k + r) / n), q(1, (k + r) / n)]) });
  });
  for (const x of [x0, x1]) m.face(loop.map(([z, y]): V3 => [x, y, z]), cen, col, { dark: 0.04, lit: 0.1, lw: 1 });
  const n = o.wheels ?? 5,
    r = Math.min(h * 0.33, ((2 * l - h * 1.9) / n) * 0.47);
  disc(m, out, h * 0.62, -l + h * 0.42, h * 0.3, -run, col, FIT, 9, true);
  disc(m, out, h * 0.62, l - h * 0.42, h * 0.28, -run, col, FIT, 9);
  for (let i = 0; i < n; i++) disc(m, out, r + h * 0.06, -l + h * 0.95 + ((i + 0.5) * (2 * l - h * 1.9)) / n, r, -run * 1.3, col, FIT, 9);
  /* the skirts: hung plates, each bolted on */
  const k = o.skirt ?? 0;
  for (let i = 0; i < k; i++) {
    const w = (2 * l - h * 0.7) / k,
      z = -l + h * 0.35 + i * w,
      p: V3[] = [[out + s * 0.1, h * 0.58, z + 0.12], [out + s * 0.1, h * 0.58, z + w - 0.12], [out + s * 0.04, h * 1.02, z + w - 0.05], [out + s * 0.04, h * 1.02, z + 0.05]];
    m.face(p, cen, pale(col, 0.25), { dark: 0.12, lit: 0.26, lw: 0.9, bias: 1.9, det: dets(louvres(0.12, 0.88, 0.2, 0.8, 0), seams(0.5)) });
  }
}
/** smoke launchers: n tubes in a fan */
const smoke = (m: Solid, x: number, y: number, z: number, n = 3) => {
  for (let k = 0; k < n; k++) m.tube([x, y, z + k * 0.34], [x + Math.sign(x) * 0.42, y + 0.34, z + k * 0.34 - 0.1], 0.13, 0.15, 6, FIT, { lit: 0.44, lw: 0.7, bias: 1.6 });
};
/** a flash at a muzzle */
const flash = (m: Solid, p: V3, mf: number, r: number) => mf > 0 && m.glow(p, r, '#ffe14d', mf * 9, 1);

/** the hive's sand craft (xenoCraft.ts), whose fronts are at +z in metres to their own scale, set the right way round here */
const hive = (id: 'skiff' | 'trike' | 'barge' | 'frostfang' | 'icecrawler' | 'stalker' | 'crestguard' | 'spitter' | 'lamprey' | 'brood') => (m: Solid, _t: Solid, e: Enemy, _c: string, fine: boolean) => {
  const x = XENO[id];
  x.draw(m.sub((p) => [p[0] * x.k, p[1] * x.k, p[2] * x.k]), S.calm ? 0.6 : e.t, { fine: fine ? 2 : 0, ...(id === 'brood' ? { open: e.gv?.ramp ?? 0 } : id === 'spitter' ? { open: Math.min(1, Math.max(0, 1 - e.fire / 0.9)) } : id === 'stalker' || id === 'lamprey' ? { open: e.gv?.pn != null ? 1 : 0.2, ...(e.gv?.up ? { walk: 0 } : {}) } : {}) });
};
const DRAW: Record<GroundType, (m: Solid, t: Solid, e: Enemy, col: string, fine: boolean) => void> = {
  skiff: hive('skiff'),
  trike: hive('trike'),
  barge: hive('barge'),
  frostfang: hive('frostfang'),
  icecrawler: hive('icecrawler'),
  stalker: hive('stalker'),
  crestguard: hive('crestguard'),
  spitter: hive('spitter'),
  lamprey: hive('lamprey'),
  brood: hive('brood'),
  jeep(m, t, e, col, fine) {
    const run = S.calm ? 0 : e.t * 14,
      trim = pale(col),
      k = kit(m, 1.75, 4, -3.9),
      W: P2[] = [[-2.6, 0.95], [2.5, 0.95]];
    for (const s of [-1, 1]) for (const [z, r] of W) tyre(m, s * 1.8, s * 2.42, r, z, r, col, run, { rim: FIT });
    /* the tub, its arches and door cut-outs, and a bonnet with a vent */
    k.slab([[-3.8, 0.9], [3.7, 0.85], [4.05, 1.4], [3.8, 2.1], [-3.9, 2.1]], 1.75, col, {}, (s) => [
      ...W.flatMap(([z, r]) => arch(s * 1.75, r, z, r)),
      [[s * 1.75, 2.1, 0.9], [s * 1.75, 1.3, 0.7], [s * 1.75, 1.3, -0.6], [s * 1.75, 2.1, -0.8]],
    ]);
    m.block([-1.55, 1.55, 1.1, 3.8], 2.1, [-1.35, 1.35, 1.1, 3.45], 2.6, col, { bias: 0.5 }, { top: louvres(0.25, 0.75, 0.35, 0.8, 4), left: seams(0.5), right: seams(0.5) });
    /* a windscreen of red glass, folded back a little, and the roll cage behind it */
    m.face([[-1.45, 2.5, 1.05], [1.45, 2.5, 1.05], [1.3, 3.7, 0.55], [-1.3, 3.7, 0.55]], [0, 3, 0], GLASS, { dark: 0.14, lit: 0.3, two: true, bias: 0.8, det: seams(0.5) });
    for (const s of [-1, 1]) {
      k.rod([s * 1.5, 2.1, 1.05], [s * 1.35, 3.85, 0.4], 0.09, FIT, { bias: 1 });
      k.rod([s * 1.35, 3.85, 0.4], [s * 1.35, 3.85, -0.7], 0.09, FIT, { bias: 1 });
      k.rod([s * 1.35, 3.85, -0.7], [s * 1.6, 2.1, -1.1], 0.09, FIT, { bias: 1 });
    }
    k.rod([-1.35, 3.85, 0.4], [1.35, 3.85, 0.4], 0.09, FIT, { bias: 1.1 });
    k.rod([-1.35, 3.85, -0.7], [1.35, 3.85, -0.7], 0.09, FIT, { bias: 1.1 });
    /* the pedestal in the bed */
    m.tube([0, 2.1, -1.6], [0, 3.35, -1.6], 0.42, 0.26, 8, FIT, { bias: 0.8 });
    for (const s of [-1, 1]) {
      k.lamp(s * 1.35, 1.72, -3.95, 0.5, 0.26, TAIL);
      k.lamp(s * 1.18, 1.6, 4.1, 0.55, 0.42, LAMP);
    }
    if (fine) {
      /* seats, a grille with a bull bar and winch, and a light bar on the cage */
      for (const s of [-1, 1]) m.block([s * 0.72 - 0.42, s * 0.72 + 0.42, -0.6, 0.2], 2.1, [s * 0.72 - 0.38, s * 0.72 + 0.38, -0.7, -0.4], 3, trim, { dark: 0.08, bias: 0.4 });
      k.box(0, 1.6, 4.05, 1.5, 0.55, 0.08, FIT, {}, { front: seams(0.12, 0.27, 0.42, 0.58, 0.73, 0.88) });
      for (const y of [1.05, 1.95]) k.rod([-1.5, y, 4.45], [1.5, y, 4.45], 0.09, FIT);
      for (const s of [-1, 1]) k.rod([s * 0.95, 0.95, 4.45], [s * 0.95, 2.15, 4.45], 0.09, FIT);
      m.tube([-0.5, 1.1, 4.25], [0.5, 1.1, 4.25], 0.2, 0.2, 8, WARN, { bias: 1.8 });
      for (const x of [-0.95, -0.32, 0.32, 0.95]) k.box(x, 4.06, 0.42, 0.42, 0.26, 0.2, WARN, { dark: 0.5, bias: 1.6 });
      /* a spare and cans on the tailgate, steps, ammunition in the bed and an exhaust */
      spareTyre(m, 0, 1.75, -3.95, 0.78, 0.36, col, FIT, 2.6);
      for (const s of [-1, 1]) {
        k.can(s * 1.95, 2.35, -1.05);
        k.box(s * 1.95, 0.75, 0, 0.34, 0.1, 2.5, FIT);
        k.box(s * 1.05, 2.4, -3.1, 0.62, 0.56, 1, WARN, { bias: 0.6 }, { back: louvres(0.12, 0.88, 0.2, 0.8, 1), top: seams(0.5) });
        k.rod([s * 0.9, 0.75, -3.6], [s * 0.9, 0.75, -4.2], 0.12, FIT);
        k.box(s * 1.92, 2.62, 1.3, 0.3, 0.26, 0.12, FIT);
      }
      k.whip(1.6, 2.1, -3.6, 3.6, e.t);
      k.flank((s) => [[[s * 1.77, 1.85, 3], [s * 1.77, 1.85, 1.1]], [[s * 1.77, 1.7, 3], [s * 1.77, 1.7, 1.1]]], WARN);
    }
    /* the gun: twin barrels in vented sleeves behind a two-part shield, with a drum each side */
    t.box([-0.5, 0.5, -0.6, 1.1], 0.18, 0.86, FIT, { bias: 1.2, lit: 0.42 }, { left: louvres(0.15, 0.85, 0.25, 0.75, 3), right: louvres(0.15, 0.85, 0.25, 0.75, 3), front: seams(0.5) });
    for (const s of [-1, 1]) {
      t.face([[s * 0.16, -0.25, -0.95], [s * 1.25, -0.25, -0.6], [s * 1.1, 1.25, -0.5], [s * 0.16, 1.45, -0.85]], [0, 0.4, 1], col, { bias: 1.1, two: true, lit: 0.42, det: louvres(0.15, 0.85, 0.12, 0.88, 1) });
      t.tube([s * 0.35, 0.5, -0.5], [s * 0.35, 0.5, -2.2], 0.2, 0.18, 7, FIT, { lit: 0.46, bias: 1.5, det: seams(0.5) });
      t.tube([s * 0.35, 0.5, -2.2], [s * 0.35, 0.5, -3.2], 0.1, 0.1, 6, FIT, { lit: 0.5, bias: 1.6 });
      if (fine) {
        t.tube([s * 0.5, 0.35, 0.2], [s * 0.95, 0.35, 0.2], 0.42, 0.42, 9, WARN, { bias: 1.3 });
        t.lines([[[s * 0.3, 0.5, 1.1], [s * 0.36, 0.25, 1.55]]], FIT, 1.6);
      }
    }
    flash(t, [0, 0.5, -3.5], e.gv!.mf ?? 0, 1.8);
  },
  /* the Buzz Hound (once the War Machine's own shape, now the size of a small tank): an armoured hull slung on four legs whose knees bend back */
  hound(m, t, e, col, fine) {
    const g = e.gv!,
      trim = pale(col),
      air = !!g.up,
      down = g.pn != null && !air ? Math.min(1, g.pn / 0.6) : 0,
      still = g.pn != null && g.pn > 0.45,
      a0 = e.t * (S.calm ? 6 : 13),
      /* (its back rises and falls as it runs, and sinks as it crouches) */
      y = 4.1 + (still ? 0 : Math.sin(a0 * 2) * 0.06) - down * 1.2,
      k = kit(m, 1.45, 3.4, -3.4),
      B = (p: V3): V3 => [p[0], p[1] + y, p[2]];
    /* the hull: a deep chest, a narrower waist, and haunches */
    const slab = (z0: number, z1: number, w: number, lo: number, hi: number, c = col, o: Look = {}, d: Sides = {}) =>
      m.block([-w, w, z0, z1], y + lo, [-w * 0.72, w * 0.72, z0 + 0.25, z1 - 0.25], y + hi, c, o, d);
    const side = { left: louvres(0.2, 0.8, 0.2, 0.75, 3), right: louvres(0.2, 0.8, 0.2, 0.75, 3) };
    m.block([-0.8, 0.8, -2.9, 2.9], y - 1.15, [-1.4, 1.4, -3.2, 3.2], y - 0.35, col, { dark: 0.08 }, { back: seams(0.33, 0.66) });
    slab(0.5, 3.3, 1.5, -0.35, 0.95, col, {}, side);
    slab(-1, 0.6, 1.2, -0.35, 0.8, trim, { dark: 0.07 }, { left: seams(0.33, 0.66), right: seams(0.33, 0.66) });
    slab(-3.3, -0.9, 1.45, -0.35, 1, col, {}, { ...side, front: louvres(0.2, 0.8, 0.2, 0.8, 2) });
    /* overlapping plates down its spine */
    for (let i = 0; i < 4; i++) m.block([-0.7, 0.7, -2.9 + i * 1.55, -1.5 + i * 1.55], y + 0.86, [-0.42, 0.42, -2.8 + i * 1.55, -1.95 + i * 1.55], y + 1.3, trim, { bias: 0.7 });
    /* its head: a wedge on a short neck, a red visor, jaw plates and two ears */
    m.tube(B([0, 0.35, 3]), B([0, 0.75, 4]), 0.6, 0.48, 8, FIT, { bias: 0.4 });
    m.block([-0.75, 0.75, 3.8, 5.5], y + 0.35, [-0.55, 0.55, 3.9, 4.9], y + 1.5, col, { bias: 0.8 }, { left: seams(0.5), right: seams(0.5), top: seams(0.5) });
    m.block([-0.5, 0.5, 4.2, 5.35], y - 0.05, [-0.62, 0.62, 4, 5.45], y + 0.32, FIT, { bias: 0.8 });
    m.face([B([-0.66, 0.75, 5.36]), B([0.66, 0.75, 5.36]), B([0.6, 1.12, 5.14]), B([-0.6, 1.12, 5.14])], B([0, 0.9, 4]), GLASS, { dark: 0.7, lit: 0.3, bias: 2.2 });
    if (g.pn != null) m.glow(B([0, 0.95, 5.5]), 1.6, '#ff4a5e', 0.8, 3);
    for (const s of [-1, 1]) m.tube(B([s * 0.45, 1.4, 4.2]), B([s * 0.62, 2.25, 3.7]), 0.2, 0.03, 5, trim, { bias: 1 });
    /* the legs: thigh, shin and paw. It trots like a real four-legged robot (from Chris): opposite corners step together, each paw planted and pushed
       straight back, then picked up smartly and swung forward, while its back stays level; stretched out as it jumps */
    for (const z of [2.25, -2.3])
      for (const s of [-1, 1]) {
        const ph = (((a0 / TAU + (z * s > 0 ? 0 : 0.5)) % 1) + 1) % 1,
          sw = Math.max(0, (ph - 0.54) / 0.46),
          go = ph < 0.54 ? 1 - (ph / 0.54) * 2 : sw * sw * (3 - 2 * sw) * 2 - 1,
          h: V3 = [s * 1.6, y - 0.1, z],
          f: V3 = air ? [s * 1.7, y - 1.7, z + (z > 0 ? 2.6 : -2.6)] : still ? [s * (1.75 + down * 0.35), 0.28, z + (z > 0 ? 0.7 : -0.3)] : [s * 1.7, 0.28 + Math.sin(sw * Math.PI) * 1.05, z - 0.2 + go * 1.5],
          dy = f[1] - h[1],
          dz = f[2] - h[2],
          L = Math.min(4.25, Math.hypot(dy, dz)),
          up = Math.sqrt(Math.max(0, 2.2 * 2.2 - (L * L) / 4)),
          n = Math.hypot(dy, dz) || 1,
          /* (the knee, always on the side toward its tail) */
          q: V3 = [s * 1.85, h[1] + (dy / n) * (L / 2) + (dz / n) * up, h[2] + (dz / n) * (L / 2) - Math.abs(dy / n) * up],
          o: Look = { bias: 0.6 };
        m.tube([s * 1.15, h[1], z], [s * 2.05, h[1], z], 0.72, 0.72, 9, col, { ...o, det: seams(0.5) });
        m.tube(h, q, 0.55, 0.38, 6, trim, o);
        m.tube([s * 1.5, q[1], q[2]], [s * 2.2, q[1], q[2]], 0.42, 0.42, 8, FIT, { bias: 0.9 });
        m.tube(q, f, 0.34, 0.22, 6, col, o);
        m.block([f[0] - 0.42, f[0] + 0.42, f[2] - 0.4, f[2] + 0.75], f[1] - 0.28, [f[0] - 0.28, f[0] + 0.28, f[2] - 0.3, f[2] + 0.4], f[1] + 0.2, FIT, { bias: 0.7 }, { top: seams(0.33, 0.66) });
        if (fine) k.rod([s * 1.95, h[1] - 0.2, z + 0.45], [s * 1.95, (h[1] + q[1]) / 2, (z + q[2]) / 2 + 0.3], 0.08, WARN, { bias: 1 });
      }
    if (fine) {
      for (const s of [-1, 1]) {
        k.rod(B([s * 0.75, 0.9, -2.7]), B([s * 0.95, 1.7, -3.3]), 0.17, FIT, { bias: 0.8 }, 7);
        m.lines([[B([s * 1.42, 0.05, -3]), B([s * 1.18, 0.05, -0.8]), B([s * 1.18, 0.05, 0.6]), B([s * 1.46, 0.05, 3.1])]], WARN, 1, 0.8, 1.6);
      }
      k.whip(-0.5, y + 0.9, -3, 2.6, e.t);
    }
    for (const s of [-1, 1]) m.face([B([s * 0.9 - 0.3, 0.1, -3.34]), B([s * 0.9 + 0.3, 0.1, -3.34]), B([s * 0.85 + 0.3, 0.36, -3.3]), B([s * 0.85 - 0.3, 0.36, -3.3])], B([0, 0, 0]), TAIL, { dark: 0.8, lit: 0.2, bias: 2.4 });
    /* twin cannons on its back */
    const w = t.sub((p) => [p[0], p[1] + y - 4.1, p[2]]);
    w.tube([0, -0.35, 0], [0, 0.05, 0], 0.85, 0.75, 10, FIT, { bias: 1.2 });
    w.block([-0.85, 0.85, -0.95, 1], 0.05, [-0.6, 0.6, -0.6, 0.8], 0.95, col, { bias: 1.5 }, { left: louvres(0.2, 0.8, 0.25, 0.75, 2), right: louvres(0.2, 0.8, 0.25, 0.75, 2), top: seams(0.5) });
    for (const s of [-1, 1]) {
      w.tube([s * 0.45, 0.45, -0.8], [s * 0.45, 0.45, -2.2 + (g.rec ?? 0) * 0.3], 0.24, 0.2, 7, FIT, { bias: 1.7, det: seams(0.5) });
      w.tube([s * 0.45, 0.45, -2.2], [s * 0.45, 0.45, -3], 0.15, 0.17, 6, FIT, { bias: 1.8 });
    }
    flash(w, [0, 0.45, -3.3], g.mf ?? 0, 1.8);
  },
  apc(m, t, e, col, fine) {
    const run = S.calm ? 0 : e.t * 11,
      open = e.gv!.ramp ?? 0,
      trim = pale(col),
      k = kit(m, 2.75, 5.9, -5.6),
      Z = [-4, -1.4, 1.4, 4];
    for (const s of [-1, 1]) for (const z of Z) tyre(m, s * 2.25, s * 2.95, 1.05, z, 1.05, col, run, { n: fine ? 14 : 10 });
    /* a boat-shaped hull with sloping shoulders, arches over all eight wheels */
    k.slab([[-5.3, 0.95], [4.4, 0.8], [5.95, 1.9], [5.7, 2.65], [-5.6, 2.65]], 2.2, col, { dark: 0.07 });
    m.block([-2.75, 2.75, -5.6, 5.7], 2.1, [-2.8, 2.8, -5.6, 5.75], 2.7, col, { dark: 0.09, bias: 0.5 });
    m.block([-2.8, 2.8, -5.6, 5.75], 2.7, [-1.95, 1.95, -5.1, 3.2], 4.6, col, { lit: 0.38, bias: 0.5 }, { left: seams(0.3, 0.52, 0.74), right: seams(0.26, 0.48, 0.7), front: seams(0.5), top: seams(0.5) });
    k.flank((s) => Z.flatMap((z) => arch(s * 2.78, 1.05, z, 1.05).slice(0, 1)), col, 1, 0.9);
    /* the driver's slits, and firing ports down each side, all in red glass */
    for (const s of [-1, 1]) {
      m.face([[s * 0.35, 3.35, 4.86], [s * 1.5, 3.35, 4.86], [s * 1.4, 3.85, 4.2], [s * 0.35, 3.85, 4.2]], [0, 3, 0], GLASS, { dark: 0.2, lit: 0.34, bias: 1.4 });
      for (const z of [-3.6, -1.8, 0]) m.face([[s * 2.52, 3.42, z], [s * 2.52, 3.42, z + 0.9], [s * 2.36, 3.8, z + 0.9], [s * 2.36, 3.8, z]], [0, 3, z], GLASS, { dark: 0.2, lit: 0.34, lw: 0.8, bias: 1.5 });
      k.lamp(s * 2.35, 2.35, -5.68, 0.55, 0.34, TAIL);
      k.lamp(s * 2.1, 2.3, 5.95, 0.7, 0.34, LAMP);
    }
    /* the ramp at the back, lit inside as it drops */
    const a = open * 1.9,
      y1 = 0.95 + Math.cos(a) * 2.9,
      z1 = -5.55 - Math.sin(a) * 2.9;
    if (open > 0.05) {
      m.face([[-1.5, 0.95, -5.62], [1.5, 0.95, -5.62], [1.35, 3.85, -5.45], [-1.35, 3.85, -5.45]], [0, 2, 0], WARN, { dark: 0.25 + open * 0.3, lit: 0, bias: 1 });
      m.glow([0, 2.2, -5.8], 2.4, '#ffe14d', open * 0.5, 1);
    }
    m.face([[-1.5, 0.95, -5.68], [1.5, 0.95, -5.68], [1.35, y1, z1 - 0.12], [-1.35, y1, z1 - 0.12]], [0, 2, 0], trim, { bias: 1.8, two: true, det: dets(louvres(0.08, 0.92, 0.08, 0.92, 0), seams(0.5), louvres(0.16, 0.44, 0.6, 0.82, 0), louvres(0.56, 0.84, 0.6, 0.82, 0), piping(0.3, 0.12, 0.88)) });
    if (fine) {
      /* a cage of bars standing off its shoulders, to burst rockets early */
      for (const s of [-1, 1]) {
        const X = (y: number) => s * (3.3 - (y - 2.7) * 0.32),
          bar = (y: number): V3[] => [[X(y), y, -5.1], [X(y), y, 3.9]];
        m.lines([...[2.85, 3.2, 3.55, 3.9, 4.25].map(bar), ...[-5.1, -2.85, -0.6, 1.65, 3.9].map((z): V3[] => [[X(2.85), 2.85, z], [X(4.25), 4.25, z]])], FIT, 1.1, 0.85, 2.2);
        for (const z of [-4, 2.8]) k.rod([s * 2.5, 3.4, z], [X(3.4), 3.4, z], 0.06, FIT);
        /* exhausts, tow hooks, mirrors and stowage */
        k.rod([s * 2.3, 3.2, -3.9], [s * 2.42, 3.3, -6], 0.24, FIT, {}, 8);
        k.rod([s * 1.8, 1.25, -5.4], [s * 1.8, 1.25, -5.95], 0.14, WARN);
        k.rod([s * 1.7, 1.5, 5.4], [s * 1.7, 1.5, 6.1], 0.14, WARN);
        k.box(s * 2.55, 3.3, 4.2, 0.4, 0.34, 0.14, FIT);
        k.can(s * 1.72, 4.98, -4.4);
        smoke(m, s * 1.5, 4.5, 2.1);
        k.whip(s * 1.7, 4.6, -3.4, 3.2, e.t + s);
      }
      /* a wave plate folded on the nose, two roof hatches, a vent and a rolled sheet */
      m.face([[-1.9, 1.75, 6.05], [1.9, 1.75, 6.05], [1.7, 2.75, 5.95], [-1.7, 2.75, 5.95]], [0, 2, 0], trim, { bias: 2, det: dets(louvres(0.06, 0.94, 0.12, 0.88, 0), seams(0.33, 0.66)) });
      for (const s of [-1, 1]) m.block([s * 0.95 - 0.62, s * 0.95 + 0.62, -3.1, -1.7], 4.6, [s * 0.95 - 0.5, s * 0.95 + 0.5, -3, -1.8], 4.82, trim, { bias: 1.2 }, { top: dets(louvres(0.15, 0.85, 0.15, 0.85, 0), seams(0.5)) });
      m.tube([-1.3, 4.86, -4.75], [1.3, 4.86, -4.75], 0.26, 0.26, 8, FIT, { bias: 1.3, det: seams(0.25, 0.75) });
      k.flank((s) => [[[s * 2.8, 2.4, 5.2], [s * 2.8, 2.4, -5.3]]], WARN);
    }
    /* the turret: a ring, a wedge of armour, a sleeved autocannon, a missile box and a sight */
    t.tube([0, -0.02, 0], [0, 0.22, 0], 1.45, 1.35, 12, FIT, { bias: 1 });
    t.block([-1.25, 1.25, -1.3, 1.5], 0.2, [-0.75, 0.75, -0.75, 1.1], 1.25, col, { lit: 0.42, bias: 1.4 }, { left: seams(0.5), right: seams(0.5), front: louvres(0.2, 0.8, 0.25, 0.75, 2), top: louvres(0.25, 0.75, 0.4, 0.8, 0) });
    t.tube([0, 0.55, -0.9], [0, 0.55, -2.2], 0.25, 0.22, 8, FIT, { lit: 0.46, bias: 1.8, det: seams(0.5) });
    t.tube([0, 0.55, -2.2], [0, 0.55, -3.1], 0.14, 0.14, 7, FIT, { lit: 0.5, bias: 1.9 });
    t.tube([0, 0.55, -2.95], [0, 0.55, -3.3], 0.22, 0.22, 7, WARN, { lit: 0.5, bias: 2 });
    if (fine) {
      t.box([1.15, 1.85, -1, 0.9], 0.45, 1.25, trim, { bias: 1.7 }, { back: dets(seams(0.5), louvres(0.1, 0.9, 0.1, 0.9, 1)), right: louvres(0.1, 0.9, 0.2, 0.8, 1) });
      t.box([-0.55, -0.05, -0.55, 0.1], 1.25, 1.72, FIT, { bias: 1.8 });
      t.face([[-0.48, 1.34, -0.57], [-0.12, 1.34, -0.57], [-0.12, 1.64, -0.57], [-0.48, 1.64, -0.57]], [-0.3, 1.5, 0], GLASS, { dark: 0.8, lit: 0.2, bias: 2.2 });
    }
    flash(t, [0, 0.55, -3.6], e.gv!.mf ?? 0, 1.8);
  },
  tank(m, t, e, col, fine) {
    const run = S.calm ? 0 : e.t * 8,
      rc = S.calm ? 0 : (e.gv!.rec ?? 0) * 0.9,
      trim = pale(col),
      k = kit(m, 3, 5, -4.9);
    for (const s of [-1, 1]) track(m, s * 1.95, s * 3.15, 1.95, 4.95, col, run, { wheels: 5, skirt: 4, fine });
    /* a low hull: a sharp nose, an engine deck and mudguards over the tracks */
    k.slab([[-4.6, 0.65], [3.9, 0.65], [5.25, 1.7], [4.9, 2.1], [-4.9, 2.1]], 1.9, col, { dark: 0.07 });
    m.block([-3.1, 3.1, -4.95, 5], 2, [-3.1, 3.1, -4.95, 4.9], 2.16, col, { bias: 0.4 });
    m.block([-2.6, 2.6, -4.8, 4.6], 2.16, [-2, 2, -4.3, 2.4], 3.1, col, { lit: 0.36, bias: 0.6 }, {
      back: dets(louvres(0.08, 0.42, 0.18, 0.82, 4), louvres(0.58, 0.92, 0.18, 0.82, 4)),
      top: dets(louvres(0.08, 0.44, 0.04, 0.3, 5), louvres(0.56, 0.92, 0.04, 0.3, 5)),
      left: seams(0.35, 0.65),
      right: seams(0.35, 0.65),
      front: seams(0.33, 0.66),
    });
    for (const s of [-1, 1]) {
      k.lamp(s * 2.6, 2.42, -4.98, 0.6, 0.3, TAIL);
      k.lamp(s * 2.45, 2.42, 4.98, 0.55, 0.34, LAMP);
      k.rod([s * 1.7, 2.5, -4.4], [s * 1.7, 2.5, -5.5], 0.3, FIT, {}, 8);
      m.glow([s * 1.7, 2.5, -5.6], 0.8, '#ff8a2a', 0.5, 2);
    }
    if (fine) {
      /* armour bricks across the nose and along its sides, fuel drums on the back, tools and a tow cable */
      for (let i = -2; i <= 2; i++) m.block([i * 0.92 - 0.4, i * 0.92 + 0.4, 3.1, 4.3], 2.42 , [i * 0.92 - 0.36, i * 0.92 + 0.36, 2.95, 3.9], 2.86, trim, { bias: 1.4, lw: 0.8 }, { top: louvres(0.14, 0.86, 0.14, 0.86, 0) });
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) k.box(s * 2.72, 2.44, 2.3 - i * 1.12, 0.6, 0.5, 0.96, trim, { bias: 1.5 }, { left: louvres(0.12, 0.88, 0.15, 0.85, 0), right: louvres(0.12, 0.88, 0.15, 0.85, 0), top: seams(0.5) });
        k.box(s * 2.75, 2.44, -3.1, 0.6, 0.5, 1.9, FIT, { bias: 1.5 }, { left: seams(0.33, 0.66), right: seams(0.33, 0.66), top: louvres(0.12, 0.88, 0.1, 0.9, 2) });
        k.rod([s * 1.2, 1.1, -4.7], [s * 1.2, 1.1, -5.15], 0.15, WARN);
        k.rod([s * 1.2, 1.25, 4.6], [s * 1.2, 1.25, 5.2], 0.15, WARN);
        m.tube([s * 0.12, 1.75, -5.32], [s * 1.35, 1.75, -5.32], 0.46, 0.46, 10, FIT, { bias: 2.7, lw: 0.8, det: seams(0.3, 0.7) });
      }
      m.lines([[[-1.6, 3.12, 2.2], [-1.2, 3.14, 0.4], [-1.7, 3.14, -1.4]], [[1.6, 3.12, 2.2], [1.2, 3.14, 0.4], [1.7, 3.14, -1.4]]], FIT, 1.6, 0.8, 1);
    }
    /* the turret: an arrow of angled cheeks, a long gun in a banded sleeve, and a basket of stowage behind */
    t.tube([0, -0.04, 0.1], [0, 0.18, 0.1], 1.9, 1.85, 14, FIT, { bias: 1 });
    t.block([-2.1, 2.1, -1.7, 2.3], 0.15, [-1.35, 1.35, -1.1, 2], 1.6, col, { lit: 0.42, bias: 1.4 }, { left: seams(0.35, 0.7), right: seams(0.3, 0.65), top: dets(louvres(0.55, 0.9, 0.45, 0.8, 0), seams(0.5)) });
    for (const s of [-1, 1]) {
      t.face([[s * 0.42, 0.25, -2.9], [s * 2.15, 0.25, -1.5], [s * 1.45, 1.5, -1.1], [s * 0.42, 1.5, -2.1]], [0, 0.8, 1], col, { lit: 0.44, bias: 1.8, det: dets(louvres(0.1, 0.9, 0.12, 0.88, 0), seams(0.5)) });
      t.face([[s * 0.42, 1.5, -2.1], [s * 1.45, 1.5, -1.1], [s * 1.3, 1.6, -0.9], [s * 0.42, 1.6, -0.9]], [0, 0.4, 0], col, { lit: 0.4, bias: 1.7 });
    }
    t.box([-0.46, 0.46, -2.7, -1.4], 0.42, 1.36, FIT, { bias: 1.9 }, { left: seams(0.5), right: seams(0.5) });
    const gun = (z0: number, z1: number, r: number, c: string, b: number) => t.tube([0, 0.9, z0 + rc], [0, 0.9, z1 + rc], r, r, 9, c, { lit: 0.48, lw: 0.8, bias: b });
    gun(-2.6, -4.2, 0.36, col, 2.1);
    gun(-4.2, -5, 0.48, FIT, 2.2);
    gun(-5, -6.7, 0.3, col, 2.3);
    gun(-6.7, -7.4, 0.46, WARN, 2.4);
    if (fine) {
      t.lines([-3, -3.6, -5.5, -6.1].map((z) => Array.from({ length: 11 }, (_, i): V3 => [Math.cos((i / 10) * TAU) * 0.38, 0.9 + Math.sin((i / 10) * TAU) * 0.38, z + rc])), FIT, 0.9, 0.8, 2.5);
      /* the commander's cupola with its own gun, a sight, smoke launchers, and the basket */
      t.tube([0.68, 1.6, 0.5], [0.68, 1.95, 0.5], 0.56, 0.48, 10, FIT, { bias: 2 });
      t.tube([0.68, 2.2, 0.3], [0.68, 2.25, -1.5], 0.09, 0.08, 6, FIT, { bias: 2.3 });
      t.box([0.5, 0.86, -0.1, 0.75], 2, 2.36, col, { bias: 2.2 });
      t.box([-1, -0.35, -0.7, 0], 1.6, 2.12, FIT, { bias: 2 });
      t.face([[-0.93, 1.7, -0.72], [-0.42, 1.7, -0.72], [-0.42, 2.03, -0.72], [-0.93, 2.03, -0.72]], [-0.7, 1.8, 0], GLASS, { dark: 0.8, lit: 0.2, bias: 2.4 });
      for (const s of [-1, 1]) smoke(t, s * 1.75, 0.85, -0.4);
      const R = (y: number): V3[] => [[-1.7, y, 2.1], [-1.6, y, 3.3], [1.6, y, 3.3], [1.7, y, 2.1]];
      t.lines([R(0.35), R(0.85), R(1.3), ...[[-1.6, 3.3], [-0.55, 3.3], [0.55, 3.3], [1.6, 3.3]].map(([x, z]): V3[] => [[x, 0.35, z], [x, 1.3, z]])], FIT, 1.1, 0.9, 1.6);
      t.box([-1.4, -0.2, 2.4, 3.15], 0.35, 1.05, WARN, { bias: 1.2 }, { front: louvres(0.1, 0.9, 0.2, 0.8, 1) });
      t.tube([0.1, 0.65, 2.8], [1.4, 0.65, 2.8], 0.32, 0.32, 8, trim, { bias: 1.2 });
      for (const s of [-1, 1]) t.lines([[[s * 1.2, 1.6, 1.8], [s * 1.3, 3.4, 2], [s * 1.35, 4.8, 2.5]]], FIT, 1, 0.8, 1.5);
    }
    flash(t, [0, 0.9, -7.9], e.gv!.mf ?? 0, 3);
  },
  /* a supply truck: a bonneted cab, six wheels, and a canvas-topped bed stacked with lit crates you see from behind */
  truck(m, _t, e, col, fine) {
    const run = S.calm ? 0 : e.t * 12,
      trim = pale(col),
      k = kit(m, 2, 6.1, -5.1),
      W = [-3.7, -1.45, 4.4];
    for (const s of [-1, 1]) for (const z of W) tyre(m, s * 1.8, s * 2.45, 1, z, 1, col, run, { n: fine ? 14 : 10, rim: FIT });
    k.box(0, 1.35, 0.2, 2.6, 0.4, 10.6, FIT, { dark: 0.07, bias: 0 }, { left: seams(0.25, 0.5, 0.75), right: seams(0.25, 0.5, 0.75) });
    /* the bonnet, wings and cab, with red armoured glass */
    k.slab([[4.1, 1.55], [6, 1.5], [6.15, 2.3], [5.9, 2.85], [4.1, 3.05]], 1.45, col, { bias: 0.4 }, (s) => [[[s * 1.45, 2.6, 5.7], [s * 1.45, 2.6, 4.3]], [[s * 1.45, 2.2, 5.7], [s * 1.45, 2.2, 4.3]], [[s * 1.45, 2.4, 5.7], [s * 1.45, 2.4, 4.3]]]);
    for (const s of [-1, 1]) {
      const X = [s * 1.4, s * 2.35];
      m.face([[X[0], 1.75, 6], [X[1], 1.75, 6], [X[1], 2.25, 5.3], [X[0], 2.25, 5.3]], [s * 1.8, 0.9, 4.4], col, { two: true, bias: 1.2 });
      m.face([[X[0], 2.25, 5.3], [X[1], 2.25, 5.3], [X[1], 2.25, 3.6], [X[0], 2.25, 3.6]], [s * 1.8, 0.9, 4.4], col, { two: true, bias: 1.2 });
      k.lamp(s * 1.75, 2.02, 6.02, 0.5, 0.36, LAMP);
      k.lamp(s * 1.6, 1.62, -5.12, 0.6, 0.26, TAIL);
    }
    k.slab([[2.2, 1.55], [4.2, 1.55], [4.2, 3.05], [3.65, 4.55], [2.2, 4.65]], 1.95, col, { bias: 0.6 }, (s) => [[[s * 1.95, 1.6, 2.5], [s * 1.95, 3, 2.5]], [[s * 1.95, 1.6, 3.95], [s * 1.95, 3, 3.95]]]);
    k.pane(1.97, [[2.55, 3.1], [3.9, 3.1], [3.45, 4.3], [2.55, 4.35]]);
    m.face([[-1.7, 3.2, 4.18], [1.7, 3.2, 4.18], [1.7, 4.4, 3.74], [-1.7, 4.4, 3.74]], [0, 3, 2], GLASS, { dark: 0.16, lit: 0.3, bias: 1.4, det: seams(0.5) });
    /* the bed: slatted sides, the load, and the canvas over it on its hoops, open at the back */
    m.face([[-2, 1.75, -5], [2, 1.75, -5], [2, 1.75, 1.9], [-2, 1.75, 1.9]], [0, 0, -2], trim, { dark: 0.04, lit: 0.05, bias: 0.2, det: louvres(0.05, 0.95, 0.04, 0.96, 6) });
    for (const s of [-1, 1]) for (const y of [1.95, 2.4]) k.box(s * 2.05, y, -1.55, 0.1, 0.3, 6.9, col, { bias: 1.3 }, { left: seams(0.25, 0.5, 0.75), right: seams(0.25, 0.5, 0.75) });
    for (const [x, y] of [[-0.92, 1.78], [0.92, 1.78], [0, 3]] as P2[])
      m.box([x - 0.82, x + 0.82, -4.7, -1.2], y, y + 1.18, WARN, { dark: 0.18, lit: 0.42, bias: 0.6 }, { back: dets(louvres(0.08, 0.92, 0.1, 0.9, 0), seams(0.28, 0.72), louvres(0.38, 0.62, 0.38, 0.62, 0)), top: seams(0.28, 0.72) });
    const hoop = (z: number, d = 0): V3[] => [[-2.12, 2.55, z], [-2.12, 4.1 - d, z], [-1.3, 5.15 - d, z], [1.3, 5.15 - d, z], [2.12, 4.1 - d, z], [2.12, 2.55, z]],
      H = fine ? [-5, -4.12, -3.25, -2.38, -1.5, -0.6, 0.3, 1.1, 1.9] : [-5, 1.9];
    /* (it sags a little between hoops) */
    for (let q = 0; q + 1 < H.length; q++) {
      const a = hoop(H[q], q % 2 ? 0.14 : 0),
        b = hoop(H[q + 1], q % 2 || !fine ? 0 : 0.14);
      for (let i = 0; i < 5; i++) m.face([a[i], a[i + 1], b[i + 1], b[i]], [0, 3, (H[q] + H[q + 1]) / 2], trim, { dark: 0.1, lit: 0.24, lw: q % 2 ? 0.5 : 0.8, bias: 1 });
    }
    m.lines([-5, -3.25, -1.5, 0.3, 1.9].map((z) => hoop(z)), FIT, 1.3, 0.9, 1.6);
    if (fine) {
      /* a grille and bull bar, a snorkel, a light bar, mirrors and a horn */
      k.box(0, 2.05, 6.12, 1.9, 0.85, 0.1, FIT, {}, { front: seams(0.1, 0.23, 0.36, 0.5, 0.64, 0.77, 0.9) });
      k.box(0, 1.3, 6.35, 4.1, 0.36, 0.3, trim, {}, { front: seams(0.2, 0.8) });
      for (const s of [-1, 1]) {
        k.rod([s * 0.95, 1.4, 6.5], [s * 0.95, 2.75, 6.4], 0.08, FIT);
        k.rod([s * 1.95, 3.1, 4.25], [s * 2.45, 3.3, 4.35], 0.05, FIT);
        k.box(s * 2.5, 3.5, 4.35, 0.12, 0.7, 0.36, FIT);
        /* fuel tanks, a step under each door, cans, mudflaps and tail pipes */
        m.tube([s * 2.05, 1.25, -0.1], [s * 2.05, 1.25, 1.9], 0.5, 0.5, 9, FIT, { bias: 2, lw: 0.8, det: seams(0.2, 0.8) });
        k.box(s * 2.1, 0.95, 2.75, 0.4, 0.1, 1.2, FIT);
        k.can(s * 2.22, 2.2, 1.55, WARN);
        m.face([[s * 1.7, 0.35, -4.95], [s * 2.5, 0.35, -4.95], [s * 2.5, 1.45, -4.9], [s * 1.7, 1.45, -4.9]], [s * 2, 1, 0], trim, { two: true, bias: 1.5, det: louvres(0.15, 0.85, 0.15, 0.85, 0) });
        for (const y of [1.95, 2.4]) k.rod([s * 0.2, y, -5.08], [s * 1.95, y, -5.08], 0.06, FIT);
      }
      k.rod([-0.95, 2.75, 6.4], [0.95, 2.75, 6.4], 0.08, FIT);
      k.rod([1.6, 2.8, 4], [1.75, 5, 3.4], 0.13, FIT, { bias: 2.2 });
      k.box(1.75, 5.1, 3.5, 0.34, 0.3, 0.42, FIT, { bias: 2.2 });
      for (const x of [-1.2, -0.4, 0.4, 1.2]) k.box(x, 4.8, 3.3, 0.5, 0.26, 0.26, WARN, { dark: 0.5, bias: 2 });
      k.box(0, 1.35, -5.2, 0.7, 0.3, 0.06, trim, {}, { back: louvres(0.12, 0.88, 0.25, 0.75, 0) });
      k.rod([0, 1, -5], [0, 1, -5.5], 0.14, WARN);
      k.whip(-1.7, 4.65, 2.4, 2.8, e.t);
    }
  },
  heavy(m, t, e, col, fine) {
    const run = S.calm ? 0 : e.t * 6,
      rc = S.calm ? 0 : (e.gv!.rec ?? 0) * 1.4,
      gun = (e.gv!.n ?? 0) % 2,
      trim = pale(col),
      k = kit(m, 4.7, 8.5, -8.4);
    /* four track units at the corners, on arms, under a stepped hull */
    for (const s of [-1, 1])
      for (const z of [-4.7, 4.7]) {
        track(m.sub((p) => [p[0], p[1], p[2] + z]), s * 3.15, s * 5, 2.7, 4.1, col, run, { wheels: 3, skirt: 2, fine });
        k.rod([s * 2.6, 1.8, z], [s * 3.4, 1.8, z], 0.55, FIT, { bias: 0 }, 8);
      }
    k.slab([[-7.7, 1], [7.2, 1], [8.7, 2.2], [8.4, 2.9], [-8.2, 2.9]], 3.05, col, { dark: 0.07 });
    m.block([-4.7, 4.7, -8.4, 8.3], 2.85, [-4.7, 4.7, -8.4, 8.1], 3.2, col, { bias: 0.4 }, { left: seams(0.25, 0.5, 0.75), right: seams(0.25, 0.5, 0.75) });
    m.block([-4.5, 4.5, -8.2, 7.9], 3.2, [-3.6, 3.6, -7.2, 4.8], 5, col, { lit: 0.36, bias: 0.6 }, {
      back: dets(louvres(0.05, 0.3, 0.18, 0.82, 5), louvres(0.7, 0.95, 0.18, 0.82, 5), louvres(0.38, 0.62, 0.15, 0.85, 1)),
      left: seams(0.3, 0.55, 0.8),
      right: seams(0.2, 0.45, 0.7),
      top: dets(louvres(0.08, 0.42, 0.04, 0.26, 5), louvres(0.58, 0.92, 0.04, 0.26, 5)),
      front: seams(0.25, 0.5, 0.75),
    });
    for (const s of [-1, 1]) {
      k.lamp(s * 4.1, 3.55, -8.45, 0.8, 0.42, TAIL);
      k.lamp(s * 3.9, 3.02, 8.36, 0.9, 0.34, LAMP);
      /* twin stacks with a hot glow, and the reactor showing red through its vents */
      m.tube([s * 3, 4.6, -6.5], [s * 3.15, 6.9, -7.3], 0.5, 0.58, 9, FIT, { bias: 1.4, det: seams(0.5) });
      m.tube([s * 3.14, 6.7, -7.24], [s * 3.18, 7.2, -7.42], 0.7, 0.7, 9, WARN, { bias: 1.6 });
      m.glow([s * 3.2, 7.4, -7.5], 1.6, '#ff6a2a', 0.45 + (S.calm ? 0 : Math.sin(e.t * 9 + s) * 0.12), 2);
      m.face([[s * 4.22, 3.75, -5.6], [s * 4.22, 3.75, -3.4], [s * 3.95, 4.35, -3.4], [s * 3.95, 4.35, -5.6]], [0, 3.8, -4.5], GLASS, { dark: 0.34, lit: 0.3, bias: 1.6, det: louvres(0.05, 0.95, 0.1, 0.9, 4) });
    }
    if (fine) {
      /* a toothed ram on the nose, hazard stripes behind, rails and ladders, armour bricks, drums and tow hooks */
      m.face([[-4.4, 0.9, 9.3], [4.4, 0.9, 9.3], [4.4, 2.9, 8.9], [-4.4, 2.9, 8.9]], [0, 2, 0], trim, { bias: 2.6, two: true, det: seams(0.2, 0.4, 0.6, 0.8) });
      for (let i = 0; i < 7; i++) m.face([[-4.2 + i * 1.2, 0.95, 9.3], [-3.2 + i * 1.2, 0.95, 9.3], [-3.7 + i * 1.2, 0.55, 10]], [0, 1.5, 8], WARN, { bias: 2.8, two: true });
      if (k.see.b) m.lines(Array.from({ length: 11 }, (_, i): V3[] => [[-4.3 + i * 0.8, 2.92, -8.44], [-3.9 + i * 0.8, 3.18, -8.44]]), WARN, 1.8, 0.9, 2.8);
      for (const s of [-1, 1]) {
        m.lines([[[s * 4.6, 3.9, 6.2], [s * 4.6, 3.9, -2.4]], ...[6.2, 4, 1.8, -0.3, -2.4].map((z): V3[] => [[s * 4.6, 3.2, z], [s * 4.6, 3.9, z]])], FIT, 1.2, 0.85, 2.4);
        for (let i = 0; i < 4; i++) k.box(s * 4.05, 3.75, 5.2 - i * 1.9, 0.5, 0.7, 1.6, trim, { bias: 1.7 }, { left: louvres(0.1, 0.9, 0.15, 0.85, 0), right: louvres(0.1, 0.9, 0.15, 0.85, 0) });
        m.tube([s * 1.3, 1.9, -8.6], [s * 2.8, 1.9, -8.6], 0.62, 0.62, 10, FIT, { bias: 2.7, det: seams(0.3, 0.7) });
        k.rod([s * 0.7, 1.3, -7.8], [s * 0.7, 1.3, -8.8], 0.2, WARN);
        k.can(s * 2.1, 5.36, -4.3);
        k.can(s * 1.7, 5.36, -4.3, WARN);
      }
      m.lines([[-0.45, 0.45].map((x): V3 => [x, 3, -8.5]), ...[3.3, 3.75, 4.2, 4.65].map((y): V3[] => [[-0.45, y, -8.42 + (y - 3.2) * 0.55], [0.45, y, -8.42 + (y - 3.2) * 0.55]])], FIT, 1.3, 0.9, 2.8);
    }
    /* the turret: cheeks, twin guns in banded sleeves, and a rack of rockets on each shoulder */
    t.tube([0, -0.04, 0.4], [0, 0.26, 0.4], 3.2, 3.1, 16, FIT, { bias: 1 });
    t.block([-3.2, 3.2, -3, 4.3], 0.2, [-2.3, 2.3, -2.2, 3.5], 2.8, col, { lit: 0.42, bias: 1.8 }, { left: seams(0.3, 0.65), right: seams(0.35, 0.7), front: dets(louvres(0.1, 0.4, 0.2, 0.8, 4), louvres(0.6, 0.9, 0.2, 0.8, 4)), top: dets(louvres(0.55, 0.9, 0.5, 0.85, 0), seams(0.5)) });
    for (const [j, s] of [-1, 1].entries()) {
      const b = j === gun ? rc : 0,
        tube = (z0: number, z1: number, r: number, c: string, q: number) => t.tube([s * 1.3, 1.5, z0 + b], [s * 1.3, 1.5, z1 + b], r, r, 9, c, { lit: 0.48, lw: 0.8, bias: q });
      t.face([[s * 0.15, 0.3, -4.1], [s * 3.3, 0.3, -2.7], [s * 2.5, 2.6, -2], [s * 0.15, 2.6, -3]], [0, 1, 1], col, { lit: 0.44, bias: 2.2, det: dets(louvres(0.08, 0.92, 0.1, 0.9, 0), seams(0.55)) });
      t.box([s * 1.3 - 0.62, s * 1.3 + 0.62, -4.5, -2.8], 0.8, 2.2, FIT, { bias: 2.6 }, { left: seams(0.5), right: seams(0.5) });
      tube(-4.4, -6.6, 0.52, col, 2.8);
      tube(-6.6, -7.6, 0.68, FIT, 2.9);
      tube(-7.6, -10.4, 0.42, col, 3);
      tube(-10.4, -11.5, 0.66, WARN, 3.2);
      if (fine) t.lines([-5.1, -5.9, -8.4, -9.4].map((z) => Array.from({ length: 11 }, (_, i): V3 => [s * 1.3 + Math.cos((i / 10) * TAU) * 0.55, 1.5 + Math.sin((i / 10) * TAU) * 0.55, z + b])), FIT, 0.9, 0.8, 3.1);
      /* (four tubes, a red nose in each) */
      t.box([s * 3.9 - 1, s * 3.9 + 1, -1.4, 2], 1.2, 3.4, trim, { lit: 0.42, bias: 2.4 }, { back: dets(seams(0.5), louvres(0.06, 0.94, 0.06, 0.94, 1)), left: louvres(0.1, 0.9, 0.15, 0.85, 1), right: louvres(0.1, 0.9, 0.15, 0.85, 1), top: seams(0.33, 0.66) });
      t.box([s * 3 - 0.35, s * 3 + 0.35, -0.5, 1.1], 1.6, 2.5, FIT, { bias: 2 });
      for (const x of [-0.48, 0.48]) for (const y of [1.76, 2.84]) t.tube([s * 3.9 + x, y, -1.4], [s * 3.9 + x, y, -1.95], 0.36, 0.05, 7, GLASS, { dark: 0.3, lit: 0.44, bias: 2.8 });
      if (fine) {
        smoke(t, s * 2.75, 1.3, 2.4, 4);
        t.lines([[[s * 1.9, 2.8, 3.1], [s * 2, 5.2, 3.3], [s * 2.1, 7.2, 4]]], FIT, 1, 0.8, 1.8);
      }
    }
    if (fine) {
      /* the cupola and its Gatling gun, a searchlight, a sight, and a radar that turns */
      t.tube([0.95, 2.8, 1.2], [0.95, 3.35, 1.2], 0.9, 0.75, 12, FIT, { bias: 2.6 });
      t.box([0.65, 1.25, 0.2, 1.5], 3.4, 3.95, col, { bias: 2.9 });
      for (let i = 0; i < 4; i++) t.tube([0.95 + Math.cos(i * 1.571) * 0.15, 3.68 + Math.sin(i * 1.571) * 0.15, 0.2], [0.95 + Math.cos(i * 1.571) * 0.15, 3.68 + Math.sin(i * 1.571) * 0.15, -1.6], 0.07, 0.07, 5, FIT, { bias: 3 });
      t.box([-1.7, -0.7, -1.5, -0.5], 2.8, 3.55, FIT, { bias: 2.6 });
      t.face([[-1.6, 2.95, -1.52], [-0.8, 2.95, -1.52], [-0.8, 3.42, -1.52], [-1.6, 3.42, -1.52]], [-1.2, 3.2, 0], GLASS, { dark: 0.8, lit: 0.2, bias: 3 });
      const a = S.calm ? 0.6 : e.t * 1.4,
        q = (x: number, y: number): V3 => [-0.95 + Math.cos(a) * x, y, 2.3 + Math.sin(a) * x];
      t.tube([-0.95, 2.8, 2.3], [-0.95, 4.1, 2.3], 0.14, 0.12, 6, FIT, { bias: 2.4 });
      t.face([q(-1.3, 3.9), q(1.3, 3.9), q(1.05, 4.75), q(-1.05, 4.75)], [-0.95, 4.2, 2.3], trim, { two: true, bias: 2.6, det: dets(louvres(0.05, 0.95, 0.1, 0.9, 2), seams(0.25, 0.5, 0.75)) });
    }
    flash(t, e.gv!.turn! % 2 ? [gun ? 1.3 : -1.3, 1.5, -12] : [gun ? 3.9 : -3.9, 2.4, -2.4], e.gv!.mf ?? 0, 3.4);
  },
};

/** the Guard's colours for the vehicles they drive */
export const GUARD: Record<GroundType, string> = { jeep: '#7fe3f7', apc: '#5fc9f2', tank: '#63d8e6', heavy: '#5fd9f2', truck: '#8fd4ff', hound: '#5fc9f2', skiff: '#5fc9f2', trike: '#5fc9f2', frostfang: '#5fc9f2', icecrawler: '#5fc9f2', stalker: '#5fc9f2', crestguard: '#5fc9f2', spitter: '#5fc9f2', lamprey: '#5fc9f2', brood: '#5fc9f2', barge: '#5fc9f2' };
/** what makes one the Guard's: white bars across it, a pennant on a tall mast, and a blue lamp */
function colours(m: Solid, type: GroundType, t: number) {
  const [w, y, z] = ({ jeep: [1.2, 2.72, 2.4], apc: [1.5, 4.75, -1.6], tank: [1.5, 3.4, -2.2], heavy: [2, 5.2, -3], truck: [1.7, 5.6, -2], hound: [0.9, 5.4, 1.6], skiff: [1, 4, 0], trike: [1, 5, 0], frostfang: [1, 3, 0], icecrawler: [1, 5, 0], stalker: [1, 5, 0], crestguard: [1, 6, 0], spitter: [1, 5, 0], lamprey: [1, 3, 0], brood: [1, 5, 0], barge: [2, 8, 0] } as const)[type],
    f = S.calm ? 0 : Math.sin(t * 9) * 0.25;
  m.lines([0, 0.55].map((d): V3[] => [[-w, y, z - d], [0, y, z + 0.8 - d], [w, y, z - d]]), '#ffffff', 2.2, 1, 3);
  m.lines([[[-w, y - 0.6, z - 1], [-w, y + 3.6, z - 1.2]]], FIT, 1.2, 0.9, 2);
  m.face([[-w, y + 3.6, z - 1.2], [-w, y + 2.5, z - 1.2], [-w + f, y + 2.9, z - 3.4], [-w + f, y + 3.3, z - 3.4]], [5, y, z], '#2ee8ff', { two: true, dark: 0.3, lit: 0.4, bias: 2 });
  m.glow([w, y + 0.5, z - 1.2], 0.8, '#5fb4ff', S.calm ? 0.7 : 0.45 + 0.35 * Math.sin(t * 6), 2);
}
/** guard: one of ours, its gun pointing the way it's going */
export function drawGround(e: Enemy, col = ECOL[e.type], guard = false) {
  const type = e.type as GroundType,
    p = pose(e),
    m = new Solid(p.at, e.hit > 0),
    piv = GROUND[type].piv,
    a = guard ? Math.PI + (S.calm ? 0 : Math.sin(e.t * 0.5) * 0.25) : turretYaw(e),
    t = m.sub((q) => {
      const r = rotY(q, a);
      return [piv[0] + r[0], piv[1] + r[1], piv[2] + r[2]];
    }),
    /* (the small fittings only near enough to see them) */
    fine = rec.full || Math.hypot(...cs(...p.at([0, 2, 0]))) < 95;
  GLASS = guard ? '#ffd98a' : '#ff4a5e';
  DRAW[type](m, t, e, guard ? GUARD[type] : col, fine);
  if (guard) colours(m, type, e.t);
  /* dust thrown up behind */
  if (!S.calm && !e.gv?.up)
    for (let i = 0; i < 4; i++) {
      const k = (e.t * 1.6 + i / 4) % 1,
        s = i % 2 ? 1 : -1,
        sp = GROUND[type];
      m.glow([s * sp.w * 0.8, 0.5 + k * 1.2, -sp.w * 1.6 - k * 5], 1 + k * 2.2, '#b59a7a', 0.16 * (1 - k), -2);
    }
  m.paint();
}
