/* The War Machine: a four-legged siege beast of iron. Its tusks are railguns, its trunk a storm gun, there's a missile turret on the top joint
   of each back leg and a Gatling gun on the side of each knee, and it carries a gun tower on its back, which stays down behind its armour until the rest
   has gone. Its shape, and where everything is as it moves, is in game/warShape.ts. */
import { bWorld } from '../game/bossShape';
import { ACT, AERIALS, BAY, CALL, crown, DISH, earAt, earGone, flankAt, FURNACE, mortarAt, rearing, sitting, STRIKE, SUNK, SWAY, TOP, tower, trunkPath, TUSK, tuskAt, U, WALK, warAt, warDir, WAR_BASE, warHead, warLeg, warStage } from '../game/warShape';
import { S as PS } from '../settings';
import { G } from '../state';
import type { Boss, V3 } from '../types';
import { shadow } from './bossMil';
import { DARK, drone, drum, gat, HEAT, limb, loft, rack, rail, reactor, STEEL } from './forge';
import { curve } from './matriarch';
import { hoop, lathe, pipe, windows } from './mothership';
import { dets, louvres, seams, Solid } from './solid';
import { add, blade, eyes, lerp, on } from './xeno';

const A = '#7f86ff',
  B = '#c9ccff',
  HOT = '#ff6a2a',
  /** Nightfall's own colour */
  NIGHT = '#ff3358';
/** where something was shot off: torn metal, still hot */
function torn(m: Solid, p: V3, r: number, t: number) {
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.4;
    m.tube(p, add(p, [Math.cos(a) * r, Math.sin(a) * r * 0.8, ((i % 3) - 1) * r * 0.5]), r * 0.2, 0.03, 4, DARK, { lit: 0.4 });
  }
  m.glow(p, r * 1.8, HOT, 0.4 + 0.1 * Math.sin(t * 5 + p[0]));
}

export function drawWar(b: Boss, fade: number) {
  const m = new Solid((p) => bWorld(...warAt(...p), 0), false, fade),
    has = (i: number) => !!b.segs[i] && !b.segs[i].gone,
    part = (n: Solid, i: number) => (((i < 14 ? b.segs[i] : b.segs.find((g) => g.i === i))?.hit ?? 0) > 0 ? n.sub((p) => p, true) : n),
    fine = b.d < 330,
    t = PS.calm ? 0.6 : b.t,
    /* (its barrels only turn while they're firing) */
    spin = (i: number) => (b.segs[i]?.spn ?? 0) / 5;
  /* (its shadow stays flat on the ground, and draws in under it, as it sits up) */
  {
    const tip = b.pitch,
      up = sitting(b);
    b.pitch = 0;
    shadow(-20, 20, -34 + 14 * up, 34 - 8 * up, -(b.hgt ?? WAR_BASE) + 0.4, fade);
    b.pitch = tip;
  }
  m.size = U;
  /* its legs */
  for (const s of [-1, 1])
    for (const i of [0, 1]) {
      const { hip, knee, foot, up } = warLeg(b, s, i),
        an = add(foot, up, 0.9),
        bend: V3 = [0, 0, i ? -1 : 1],
        r = 1.02;
      drum(m, hip, [1, 0, 0], r * 1.25, r * 0.9, B, HOT);
      limb(m, hip, knee, r * 1.12, r * 0.9, A);
      limb(m, knee, an, r, r * 0.82, A);
      drum(m, knee, [1, 0, 0], r * 0.82, r * 0.95, STEEL, HOT);
      if (fine) pipe(m, [add(lerp(hip, knee, 0.3), bend, -r * 1.1), add(knee, bend, -r * 1.1), add(lerp(knee, an, 0.6), bend, -r)], r * 0.16, STEEL);
      m.tube(an, add(foot, up, 0.35), r * 1.05, r * 1.35, 12, B, { lit: 0.44 });
      m.tube(add(foot, up, 0.38), foot, r * 1.45, r * 1.5, 12, STEEL, { lit: 0.46 });
      /* the Gatling gun on the side of its knee, with its drum of rounds */
      const g = 5 + i * 2 + (s > 0 ? 0 : 1),
        c = add(knee, [s * 1.65, 0, 0.2]);
      m.tube(add(knee, [s * 0.8, 0, 0]), c, 0.4, 0.34, 8, DARK, { lit: 0.46 });
      if (!has(g)) {
        torn(m, c, 0.6, t);
        continue;
      }
      const n = part(m, g),
        q = on(n, c, warDir(b, g));
      loft(q, [[-1.1, 0.42, -0.4, 0.45], [-0.2, 0.6, -0.5, 0.55], [0.7, 0.5, -0.42, 0.46]], B);
      q.tube([-0.2, 0.75, -0.5], [0.2, 0.75, -0.5], 0.46, 0.46, 10, STEEL, { lit: 0.46 });
      gat(q, [0, 0, 0.7], [0, 0, 1], 5, 1.7, 0.34, spin(g), A);
    }
  /* its body, and skirts of armour down its sides */
  loft(m, [[-6.2, 1.9, 5.4, 8], [-4.6, 2.9, 4.7, 9.2], [0, 3.2, 4.4, 9.7], [3.8, 2.8, 4.9, 9.4], [5.4, 1.9, 5.8, 8.8]], A, { side: dets(louvres(0.15, 0.5, 0.2, 0.8, 5), seams(0.66)) });
  for (const s of [-1, 1]) {
    /* (none by the shoulders: the dish and the aerials turn there) */
    for (let i = 0; i < 4; i++) {
      const z = -4.6 + i * 1.95;
      m.block([s * 3.15 - 0.16, s * 3.15 + 0.16, z, z + 1.75], 4.5 - (i % 2) * 0.35, [s * 3.3 - 0.14, s * 3.3 + 0.14, z, z + 1.75], 7.6, i % 2 ? B : A, { lit: 0.42 }, { left: louvres(0.2, 0.8, 0.15, 0.5, 3), right: louvres(0.2, 0.8, 0.15, 0.5, 3) });
    }
  }
  /* a missile turret on the top joint of each back leg, on a bracket that comes up from it */
  for (const i of [3, 4]) {
    const c = flankAt(i),
      s = Math.sign(c[0]);
    limb(m, [s * 3.3, 6.2, c[2]], [s * 4.5, 6.1, c[2]], 0.75, 0.6, STEEL);
    m.tube(add(c, [0, -1.35, 0]), add(c, [0, -0.72, 0]), 0.85, 0.8, 10, DARK, { lit: 0.46 });
    if (!has(i)) {
      torn(m, add(c, [0, -0.5, 0]), 0.9, t);
      continue;
    }
    const q = on(part(m, i), c, warDir(b, i));
    rack(q, [0, 0, 0], 0.98, 0.72, 1.25, 3, 2, B);
    for (const x of [-1, 1]) q.block([x * 1.05 - 0.1, x * 1.05 + 0.1, -0.7, 0.7], -0.9, [x * 1.05 - 0.1, x * 1.05 + 0.1, -0.4, 0.4], 0.5, A, { lit: 0.42 });
    if (fine) q.tube([0, 0.72, -0.6], [0, 1.15, -0.6], 0.16, 0.1, 6, STEEL, { lit: 0.5 });
  }
  tail(m, t, sitting(b));
  for (let k = 0; k < 4; k++) {
    const p = mortarAt(k);
    m.tube(add(p, [0, -1.1, -0.1]), add(p, [0, 0.35, 0.25]), 0.3, 0.27, 8, STEEL, { lit: 0.46 });
    m.glow(add(p, [0, 0.35, 0.25]), 0.45, HEAT, 0.3);
  }
  /* the furnace in its chest */
  reactor(m, FURNACE, [0, -0.35, 1], 1, t);
  back(b, m, t, has, part);
  head(b, m, t, has, part, fine, spin(0));
  m.heart();
  m.paint();
  if (b.nf && !G.cut) nightBeam(b, fade);
}
/** a chain of a tail, ending in a blade */
function tail(m: Solid, t: number, sat: number) {
  /* (sitting up, it lies along the ground behind) */
  const T: V3[] = [[0, 7.6, -6], lerp([0, 6.6, -7.8], [0, 8.4, -7.7], sat), lerp([Math.sin(t) * 0.8, 5, -8.8], [Math.sin(t) * 0.8, 9.6, -9.1], sat)];
  for (let j = 0; j < 6; j++) m.tube(curve(T, j / 6), curve(T, (j + 0.8) / 6), 0.36, 0.3, 7, STEEL, { lit: 0.5 });
  blade(on(m, T[2], [Math.sin(t) * 0.3, -0.7 + 1.4 * sat, -0.7]), 2.6, 0.5, HOT);
}
/** what it carries on its back: the tower, down behind its plates or risen, or the crater where that was with its core in it */
function back(b: Boss, m: Solid, t: number, has: (i: number) => boolean, part: (n: Solid, i: number) => Solid) {
  const k = tower(b),
    y = -SUNK * (1 - k);
  if (warStage(b) === 2) {
    /* blown right off: a ring of torn plates round the reactor it was sitting on */
    m.tube([0, 9.2, -0.5], [0, 9.9, -0.5], 2.1, 1.8, 12, DARK, { lit: 0.44 });
    hoop(m, [0, 9.95, -0.5], 1, 0.12, 0.2, 12, 0, STEEL, { lit: 0.5 }, 1.8, 1.8);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283,
        p = (r: number, h: number, d = 0): V3 => [Math.cos(a + d) * r, 9.5 + h, -0.5 + Math.sin(a + d) * r];
      m.face([p(1.9, 0, -0.26), p(1.9, 0, 0.26), p(2.7, 0.35 + (i % 3) * 0.22, 0.1), p(2.5, 0.25, -0.2)], [0, 12, -0.5], i % 2 ? A : B, { two: true, lit: 0.42 });
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.785;
      pipe(m, [[Math.cos(a) * 1.7, 9.6, -0.5 + Math.sin(a) * 1.7], [Math.cos(a) * 1.5, 10.4, -0.5 + Math.sin(a) * 1.5], [Math.cos(a) * 0.9, 10.7, -0.5 + Math.sin(a) * 0.9]], 0.13, STEEL);
    }
    return;
  }
  loft(m, [[-3, 2, 9.4, 10.2], [2, 2, 9.5, 10.2]], STEEL);
  m.block([-1.6, 1.6, -2.6, 1.5], 10.2 + y * 0.6, [-1.2, 1.2, -2.1, 0.9], 12.6 + y, A, { lit: 0.42 }, { left: louvres(0.15, 0.85, 0.2, 0.7, 4), right: louvres(0.15, 0.85, 0.2, 0.7, 4), front: seams(0.33, 0.66), back: seams(0.5) });
  windows(m, [-1.2, 12.1 + y, 1.05], [1.2, 12.1 + y, 1.05], 5);
  for (const s of [-1, 1]) {
    const g = s > 0 ? 9 : 10,
      c: V3 = [s * 2.5, 11.4 + y, -0.4];
    if (!has(g)) torn(m, [s * 1.7, c[1], c[2]], 0.8, t);
    else {
      const n = part(m, g);
      m.tube([s * 1.3, c[1], c[2]], c, 0.4, 0.4, 8, DARK, { lit: 0.46 });
      const q = on(n, c, [0, 0.3 * k, 1]);
      rack(q, [0, 0, 0], 0.75, 0.85, 1.5, 3, 3, B);
      /* (a shutter over its tubes until it wakes) */
      if (k < 0.9) q.box([-0.8, 0.8, 1.6, 1.9], -0.9 + k * 1.7, 0.9, A, { lit: 0.44 }, { front: louvres(0.2, 0.8, 0.15, 0.85, 4) });
    }
    /* a fighter bay on each haunch: its doors swing out, with a Vortex lit up inside */
    const j = s > 0 ? BAY : BAY + 1,
      o: V3 = [s * 1.75, 9.9 + y * 0.4, -4.3];
    if (!has(j)) {
      torn(m, o, 1, t);
      continue;
    }
    const n = part(m, j),
      open = k * (0.35 + 0.65 * (b.segs[j].door ?? 0));
    n.box([o[0] - 1.1, o[0] + 1.1, o[2] - 1.3, o[2] + 1.3], o[1] - 0.9, o[1] + 0.35, B, { lit: 0.4 }, { left: louvres(0.15, 0.85, 0.2, 0.8, 4), right: louvres(0.15, 0.85, 0.2, 0.8, 4) });
    if (k > 0.1) {
      drone(n, [o[0], o[1] + 0.45, o[2]], 0.95, '#ff9de0', '#ff4fc3');
      n.glow([o[0], o[1] + 0.4, o[2]], 1.3, '#ff4fc3', 0.35 * k);
    }
    for (const x of [-1, 1]) {
      const a = open * 2,
        h: V3 = [o[0] + x * 1.1, o[1] + 0.38, o[2]],
        e: V3 = [h[0] - x * Math.cos(a) * 1.1, h[1] + Math.sin(a) * 1.1, 0];
      n.face([[h[0], h[1], o[2] - 1.3], [h[0], h[1], o[2] + 1.3], [e[0], e[1], o[2] + 1.3], [e[0], e[1], o[2] - 1.3]], [o[0], o[1] - 2, o[2]], A, { two: true, lit: 0.44, det: louvres(0.2, 0.8, 0.2, 0.8, 3) });
    }
  }
  /* the gun on top: it turns right round */
  const c: V3 = [0, 12.6 + y, -0.4];
  m.tube(c, add(c, [0, 0.4, 0]), 1.2, 1.05, 12, DARK, { lit: 0.46 });
  if (!has(TOP)) return torn(m, add(c, [0, 0.5, 0]), 1, t);
  const q = on(part(m, TOP), add(c, [0, 0.75, 0]), warDir(b, TOP));
  loft(q, [[-1.2, 0.8, -0.35, 0.5], [0, 1.05, -0.4, 0.75], [1.1, 0.6, -0.3, 0.4]], B);
  for (const x of [-0.3, 0.3]) {
    q.tube([x, 0.1, 0.9], [x, 0.1, 2.9], 0.17, 0.14, 8, STEEL, { lit: 0.52 });
    q.tube([x, 0.1, 2.6], [x, 0.1, 3], 0.22, 0.22, 8, DARK, { lit: 0.5 });
  }
}
/** its head: a ram plate, a radar dish on one side and aerials on the other, its tusks and its trunk */
function head(b: Boss, m: Solid, t: number, has: (i: number) => boolean, part: (n: Solid, i: number) => Solid, fine: boolean, spin: number) {
  const h = m.sub((p) => warHead(b, ...p));
  /* (its neck: rings of armour, so its head can turn) */
  const root: V3 = [0, 7.3, 4.6],
    to = warHead(b, 0, 0, 0);
  for (let i = 0; i < 3; i++) m.tube(lerp(root, to, i / 3), lerp(root, to, (i + 0.8) / 3), 1.75 - i * 0.08, 1.65 - i * 0.08, 10, i % 2 ? STEEL : DARK, { lit: 0.42 });
  loft(h, [[-0.6, 1.5, -1.4, 1.5], [0.9, 2, -1.6, 2], [2.4, 1.6, -1.3, 1.6], [3.1, 1, -0.8, 0.9]], B);
  h.block([-0.9, 0.9, 2.3, 3.2], -0.9, [-0.7, 0.7, 1.7, 2.5], 1.8, A, { lit: 0.46 }, { front: louvres(0.2, 0.8, 0.15, 0.85, 5) });
  /* the lens its beam comes from: it burns once its tower's gone */
  const burn = warStage(b) === 2 ? 1 : 0.3;
  lathe(h, [0, 1.1, 2.9], [[-0.2, 0.42, 0.42], [0.1, 0.36, 0.36], [0.2, 0.1, 0.1]], 8, HOT, () => ({ dark: 0.4, lit: 0.45 }));
  h.glow([0, 1.1, 3.1], 1, HOT, 0.3 + 0.4 * burn);
  for (const s of [-1, 1]) {
    const back = Math.max(b.nod ?? 0, rearing(b), sitting(b)),
      up = b.nf ? 1 : 0;
    if (earGone(b, s < 0 ? AERIALS : DISH)) torn(h, [s * 2, 0.4, -0.3], 1.1, t);
    else if (s < 0) aerials(part(h, AERIALS), t, earAt(b, -1, back), fine, up);
    else radar(part(h, DISH), t, earAt(b, 1, back, PS.calm ? 0 : Math.sin(t * 0.8) * SWAY), fine, up);
    eyes(h, [[s * 1.25, 0.6, 2.65]], 0.24, t);
    /* a tusk: a railgun */
    const g = s > 0 ? 1 : 2,
      [p, d] = tuskAt(s);
    if (!has(g)) {
      torn(h, add(p, d, 0.5), 0.7, t);
      continue;
    }
    const n = part(h, g),
      /* (charging, the light builds along its coils from the breech to the muzzle, and arcs between the rails) */
      k = b.wa?.k === 'lance' ? Math.max(0, Math.min(1, b.wa.t / ACT.lance.hit)) * Math.max(0, Math.min(1, (ACT.lance.T - b.wa.t) / 0.4)) : 0;
    rail(n, p, d, TUSK, 0.5, t + s, A);
    /* power cells along its breech */
    for (let i = 0; i < 3; i++) n.tube(add(add(p, d, 0.1 + i * 0.55), [s * 0.62, 0.3, 0]), add(add(p, d, 0.5 + i * 0.55), [s * 0.62, 0.3, 0]), 0.24, 0.24, 7, HOT, { dark: 0.2 + k * 0.3, lit: 0.45 });
    if (k > 0.02) {
      for (let i = 0; i < 6; i++) if (k * 6 > i) n.glow(add(p, d, 1.7 + i * 0.9), 1.5, HOT, 0.75 * Math.min(1, k * 6 - i));
      n.glow(add(p, d, TUSK), 3 * k, '#ffd9b0', 0.8 * k);
      if (!PS.calm && k > 0.4) n.lines([Array.from({ length: 7 }, (_, i): V3 => add(add(p, d, 1.6 + i * 0.85), [Math.sin(t * 31 + i * 2.1) * 0.3, Math.cos(t * 27 + i * 1.7) * 0.3, 0]))], '#ffd9b0', 1.6, 0.9, 0.2);
    }
  }
  /* its trunk: armoured rings, with six barrels at the end */
  const q = trunkPath(b),
    n = part(h, 0),
    rings = has(0) ? 9 : 3;
  for (let j = 0; j < rings; j++) n.tube(curve(q, j / 9), curve(q, (j + 0.86) / 9), 0.78 - j * 0.045, 0.7 - j * 0.045, fine ? 9 : 7, j % 2 ? B : A, { lit: 0.44 });
  if (!has(0)) return torn(h, curve(q, 0.36), 0.8, t);
  const g = part(m, 0);
  gat(g, warHead(b, ...q[3]), warDir(b, 0), 6, 1.9, 0.44, spin, B);
}
/** on its left, its radar: a dish of wire mesh in a steel frame, sweeping slowly, with its feed out in front */
function radar(m: Solid, t: number, E: ReturnType<typeof earAt>, fine: boolean, up = 0) {
  const along = (P: [number, number][], u: number) => {
      let i = 1;
      while (i < P.length - 1 && u > P[i][0]) i++;
      const [a, c] = [P[i - 1], P[i]];
      return a[1] + ((c[1] - a[1]) * (u - a[0])) / (c[0] - a[0]);
    },
    top = (u: number) => along([[0, 1.7], [0.4, 2.4], [0.75, 2.6], [1.05, 1.3]], u),
    foot = (u: number) => along([[0, -1.1], [0.35, -1.5], [0.85, -1.5], [1.05, -0.2]], u),
    /* (a shallow bowl, its rim forward) */
    D = (u: number, w: number, z = 0): V3 => E(u, foot(u) + (top(u) - foot(u)) * w, z - 0.75 + 0.5 * (((u - 0.52) / 0.52) ** 2 + (w * 2 - 1) ** 2)),
    n = fine ? 11 : 6,
    U1 = 1.05,
    line = (f: (q: number) => V3) => Array.from({ length: 9 }, (_, i) => f(i / 8)),
    mesh = [...Array.from({ length: n - 1 }, (_, i) => line((q) => D(((i + 1) / n) * U1, q))), ...Array.from({ length: n - 1 }, (_, i) => line((q) => D(q * U1, (i + 1) / n)))],
    rim = [...line((q) => D(q * U1, 1)), ...line((q) => D(U1, 1 - q)).slice(1), ...line((q) => D(U1 * (1 - q), 0)).slice(1), ...line((q) => D(0, q)).slice(1)];
  m.lines(mesh, B, 1, 0.8, 0.08);
  for (let i = 1; i < rim.length; i++) m.tube(rim[i - 1], rim[i], 0.11, 0.11, 5, A, { lit: 0.5 });
  /* the ribs that hold it, and the arm it turns on */
  for (const w of [0.2, 0.5, 0.8]) for (let i = 0; i < 4; i++) m.tube(D((i / 4) * U1, w, -0.14), D(((i + 1) / 4) * U1, w, -0.14), 0.1, 0.08, 5, STEEL, { lit: 0.5 });
  drum(m, [1.75, 0.35, 1.1], [0, 1, 0], 0.36, 0.9, DARK, HOT);
  /* its feed, on three legs in front of the middle */
  const f = D(0.52, 0.5, 1.5);
  for (const [u, w] of [[0.2, 0.25], [0.2, 0.75], [0.95, 0.5]]) m.tube(D(u, w), f, 0.06, 0.05, 4, STEEL, { lit: 0.52 });
  m.tube(f, D(0.52, 0.5, 1.05), 0.2, 0.32, 8, HOT, { dark: 0.3, lit: 0.45 });
  /* (it burns while it's calling: that's the thing to shoot) */
  m.glow(f, 0.8 + up * 2.2, up ? NIGHT : HOT, 0.4 + up * 0.35 + 0.2 * Math.sin(t * 2.2));
}
/** on its right, its aerials: four of them, fanned out to fill the same outline */
function aerials(m: Solid, t: number, E: ReturnType<typeof earAt>, fine: boolean, up = 0) {
  /* the mount they stand on */
  drum(m, [-1.75, 0.35, 1.1], [0, 1, 0], 0.36, 0.9, DARK, HOT);
  for (const v of [1, -0.3]) m.tube(E(0, v), E(0.24, v), 0.26, 0.2, 7, STEEL, { lit: 0.48 });
  m.tube(E(0.24, -0.9), E(0.24, 1.6), 0.2, 0.16, 7, A, { lit: 0.46 });
  const mast = (a: V3, c: V3, r: number) => {
    m.tube(a, lerp(a, c, 0.45), r * 1.7, r * 1.4, 7, B, { lit: 0.46 });
    m.tube(lerp(a, c, 0.45), c, r, r * 0.45, 6, STEEL, { lit: 0.54 });
  };
  /* two whips, the taller at the top */
  const w1: V3 = E(0.72, 2.75),
    w2: V3 = E(1.08, 1.75);
  mast(E(0.24, 1.5), w1, 0.11);
  mast(E(0.24, 0.9), w2, 0.11);
  /* a comb of cross bars, straight out: the longest at its root */
  mast(E(0.24, 0.1), E(1.14, 0.35), 0.12);
  for (let i = 0; i < (fine ? 6 : 4); i++) {
    const u = 0.4 + i * (fine ? 0.13 : 0.2),
      v = 0.1 + (u - 0.24) * 0.28,
      l = 0.62 - (u - 0.4) * 0.42;
    m.tube(E(u, v - l), E(u, v + l), 0.055, 0.055, 4, i % 2 ? B : STEEL, { lit: 0.54 });
  }
  /* a blade, down and out, with a ring at the end of it */
  const e: V3 = E(0.9, -1.35);
  mast(E(0.24, -0.6), e, 0.12);
  hoop(on(m, e, add(e, E(0.24, -0.6), -1)), [0, 0, 0], 0.32, 0.07, 0.1, 10, 0, STEEL, { lit: 0.52 });
  /* (a lamp on each, blinking slowly one after another) */
  for (const [i, p] of [w1, w2, E(1.14, 0.35), e].entries()) m.glow(p, 0.55 + up * 0.5, up ? NIGHT : HOT, 0.25 + 0.45 * Math.max(0, Math.sin(t * 2 - i * 1.2)));
}
/** Nightfall: its signal going up from the crown of its head, a shaft of light like the one that finds the Kraken, widening and brightening as time
    runs out, with a ring closing in on where it stands; then the strike coming down */
function nightBeam(b: Boss, fade: number) {
  const n = b.nf!,
    k = n.ph === 'call' ? Math.min(1, n.t / CALL) : 1,
    hit = n.ph === 'fall' ? Math.min(1, n.t / STRIKE) : 0,
    c = bWorld(0, 0, 0, 0),
    d = bWorld(...crown(b), 0),
    y0 = c[1] - (b.hgt ?? WAR_BASE) * (b.S || 1) + 0.6,
    m = new Solid((p) => p, false, fade),
    t = PS.calm ? 0.3 : b.t,
    up = sitting(b),
    r = (2.5 + k * 6) * up * (1 + hit * hit * 5),
    at = (a: number, h: number, q: number): V3 => [d[0] + Math.cos(a) * q, d[1] + h, d[2] + Math.sin(a) * q],
    /* (as it strikes, the light reaches right down to the ground) */
    low = hit ? y0 - d[1] : 0;
  for (let i = 0; i < 8; i++) {
    const a = i * 0.7854;
    m.lines([[at(a, low, hit ? r : 0), at(a, 14, r), at(a, 60, r), at(a, 200, r), at(a, 520, r)]], NIGHT, 1.2 + k * 1.3 + hit * 2, (0.35 + k * 0.45) * up);
  }
  for (const [w, a] of [[18, 0.12], [8, 0.24]]) m.lines([[at(0, low, 0), at(0, 120, 0), at(0, 520, 0)]], NIGHT, w * (0.7 + k * 0.9 + hit * 3), (a + k * 0.14) * up);
  /* pulses running up it, and back down as the answer comes */
  for (let i = 0; i < 6; i++) {
    const u = PS.calm ? i / 6 : (t * (0.35 + k * 0.5) + i / 6) % 1,
      h = 14 + (hit ? 1 - u : u) * 220;
    m.lines([Array.from({ length: 13 }, (_, j) => at(j * 0.5236, h, r * 1.15))], '#ffb3c0', 1.5, (0.4 + k * 0.4) * up);
  }
  /* the beam sweeping over the ground at you */
  if (n.bm) {
    const [x, z] = n.bm.at,
      e = Math.min(1, n.bm.t / 0.3) * Math.max(0, Math.min(1, (WALK + 0.8 - n.bm.t) / 0.4)),
      s = (a: number, y: number, q: number): V3 => [x + Math.cos(a) * q, y0 + y, z + Math.sin(a) * q],
      round = (q: number, y: number) => Array.from({ length: 25 }, (_, i) => s(i * 0.2618, y, q));
    for (let i = 0; i < 8; i++) {
      const a = i * 0.7854 + t * 0.6;
      m.lines([[s(a, 0, 10), s(a, 60, 10), s(a, 200, 10), s(a, 520, 10)]], NIGHT, 2.2, 0.8 * e);
    }
    for (const [w, q] of [[26, 0.16], [11, 0.32]]) m.lines([[s(0, 0, 0), s(0, 60, 0), s(0, 200, 0), s(0, 520, 0)]], NIGHT, w, q * e);
    for (let i = 0; i < 6; i++) m.lines([round(11.5, (1 - ((t * 0.9 + i / 6) % 1)) * 230)], '#ffd23d', 1.5, 0.7 * e);
    m.glow(s(0, 3, 0), 26, NIGHT, 0.55 * e);
    m.lines([round(17, 0.4), round(24, 0.4)], NIGHT, 2, 0.7 * e);
  }
  m.glow(at(0, 2, 0), (9 + k * 12 + hit * 50) * up, NIGHT, 0.4 + k * 0.25);
  const q = 22 + (1 - k) * 70,
    g = (a: number, e: number): V3 => [c[0] + Math.cos(a) * e, y0, c[2] + Math.sin(a) * e];
  m.lines([Array.from({ length: 33 }, (_, j) => g(j * 0.19635, q))], NIGHT, 2.2, 0.85);
  for (let i = 0; i < 4; i++) m.lines([[g(i * 1.5708, q - 7), g(i * 1.5708, q + 7)]], NIGHT, 2.4, 0.9);
  m.paint();
}
