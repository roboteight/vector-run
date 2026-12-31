/* The Whiteout: the ice caves' yeti (from Chris's model), a mech built like one, in a coat of ice. Its hips are great drums the legs
   turn in, and each shoulder is a wheel with an arm at either end of it: a clawed cannon arm and a spinning gun. A wheel can turn half
   way to swap its arms over, or keep turning and make a windmill of them. Drawn in its own units, facing +z, standing on y 0. */
import { armAt, FORE, SH } from '../game/whiteoutShape';
import type { V3 } from '../types';
import { bone, spike } from './matriarch';
import { hoop, lathe, pipe } from './mothership';
import { dets, louvres, seams, type Solid } from './solid';
import { add, blade, claws, eyes, ICE as P, leg, lerp, muscle, on, organ, stride, TAU, type Pose } from './xeno';

/** how far round each shoulder has turned, and how much it's a windmill (0 to 1): it swaps its arms, holds, then lets them whirl */
function wheel(t: number, off: number): { a: number; w: number } {
  const T = 9,
    u = (((t + off) % T) + T) % T,
    ease = (x: number) => {
      const k = Math.max(0, Math.min(1, x));
      return k * k * (3 - 2 * k);
    };
  /* (half a turn, then two and a half: three whole ones, so it starts again where it began) */
  return { a: (ease((u - 1.6) / 0.9) * 0.5 + ease((u - 4.6) / 3) * 2.5) * TAU, w: ease((u - 4.5) / 0.6) * (1 - ease((u - 7) / 0.7)) };
}
/** a coat of ice: spikes lying over each other along d, longest in the middle */
function fur(m: Solid, c: V3, across: V3, d: V3, n: number, len: number, r: number, rows = 2) {
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? (i + (j % 2) * 0.5) / (n - 0.5) - 0.5 : 0,
        b = add(add(c, across, k), d, j * len * 0.3),
        L = len * (1 - Math.abs(k) * 0.7) * (0.8 + ((i * 7 + j * 3) % 5) * 0.1);
      spike(m, b, add(add(b, d, L), across, k * 0.18), r, (i * 2 + j) % 5 ? P.a : P.b, 4);
    }
}
/** plates bolted along something, each lapping the next: from a to b, w wide, standing h off it */
function plates(m: Solid, a: V3, b: V3, n: number, w: number, h: number, fine: number) {
  const s = on(m, a, add(b, a, -1)),
    len = Math.hypot(...add(b, a, -1));
  for (let i = 0; i < n; i++) {
    const [z0, z1] = [(i / n) * len, ((i + 1.15) / n) * len],
      q = w * (1 - i * 0.1);
    s.block([-q, q, z0, z1], h, [-q * 0.7, q * 0.7, z0 + 0.05, z1 - 0.12], h + 0.22, i % 2 ? P.b : P.a, { dark: 0.09, lit: 0.46 }, fine ? { top: i % 2 ? louvres(0.2, 0.8, 0.2, 0.8, 3) : seams(0.5) } : {});
  }
}

/** an arm on a shoulder wheel. a: which way it's turned; w: 0 aims its forearm ahead, 1 flings it straight out */
function arm(m: Solid, s: number, a: number, w: number, gun: boolean, t: number, op: number, fine: number, off = false) {
  const { c, d, e, dir } = armAt(s, a, w),
    q = on(m, e, dir),
  /* (which way is up in the forearm's own space doesn't matter: its armour goes all round) */
    root = add(c, d, 0.7);
  if (off) {
    /* (shot off: a torn stump, still sparking) */
    const u = lerp(root, e, 0.45);
    muscle(m, root, u, 0.62, 0.4, P.a, {});
    for (let i = 0; i < 4; i++) spike(m, u, add(u, [s * (0.2 + 0.3 * Math.sin(i * 2)), d[1] * 0.9 + 0.3 * Math.cos(i * 2.6), d[2] * 0.9 + 0.3 * Math.sin(i * 1.7)]), 0.13, i % 2 ? P.s : P.b, 4);
    m.glow(u, 0.8, '#ff9a4a', 0.5 + 0.3 * Math.sin(t * 19 + s));
    return;
  }
  muscle(m, root, e, 0.62, 0.42, P.a, { det: fine ? seams(0.5) : undefined });
  pipe(m, [add(root, [s * 0.55, 0, 0]), add(lerp(root, e, 0.5), [s * 0.75, 0, 0]), add(e, [s * 0.35, 0, 0])], 0.1, P.s);
  bone(m, [add(root, [-s * 0.42, 0, 0]), add(lerp(root, e, 0.55), [-s * 0.55, 0, 0]), add(e, [-s * 0.3, 0, 0])], 0.12, 0.09, 4, P.b, [0.5], 5);
  /* the elbow: a drum across the arm, with a spur */
  m.tube(add(e, [-0.62, 0, 0]), add(e, [0.62, 0, 0]), 0.52, 0.52, 9, P.s, { lit: 0.52 });
  for (const x of [-1, 1]) m.tube(add(e, [x * 0.6, 0, 0]), add(e, [x * 0.74, 0, 0]), 0.3, 0.22, 7, P.l, { dark: 0.3, lit: 0.42 });
  spike(q, [0, 0, -0.3], [0, 0, -1.35], 0.26, P.b);
  if (gun) {
    lathe(q, [0, 0, 0], [[0.1, 0.4, 0.4], [0.6, 0.72, 0.72], [1.5, 0.66, 0.66], [1.8, 0.48, 0.48]], 9, P.a, (i, j) => ({ dark: 0.08, lit: 0.4, det: fine && i === 1 ? (j % 2 ? louvres(0.1, 0.9, 0.2, 0.8, 4) : seams(0.5)) : undefined }));
    for (const z of [0.6, 1.05, 1.5]) hoop(q, [0, 0, z], 0.72, 0.08, 0.07, 10, 0, P.b, { lit: 0.5 });
    /* six barrels, going round */
    const r = t * (5 + op * 9);
    for (let i = 0; i < 6; i++) {
      const g = (i / 6) * TAU + r,
        p: V3 = [Math.cos(g) * 0.3, Math.sin(g) * 0.3, 1.7];
      q.tube(p, [p[0], p[1], 3.9], 0.11, 0.1, 6, P.b, { lit: 0.5 });
      q.tube([p[0], p[1], 3.85], [p[0], p[1], 4], 0.13, 0.12, 6, P.l, { dark: 0.3, lit: 0.4 });
    }
    for (const z of [2.3, 3.4]) hoop(q, [0, 0, z], 0.46, 0.08, 0.08, 10, 0, P.s, { lit: 0.52 });
    q.glow([0, 0, 4], 0.7 + op * 0.4, P.l, 0.3 + op * 0.4);
    /* the belt that feeds it, and bones caging the drum */
    for (let i = 0; i < 3; i++) {
      const g = (i / 3) * TAU + 0.5;
      bone(q, [[Math.cos(g) * 0.6, Math.sin(g) * 0.6, 0.2], [Math.cos(g) * 1.02, Math.sin(g) * 1.02, 1], [Math.cos(g) * 0.55, Math.sin(g) * 0.55, 2.1]], 0.12, 0.07, 5, P.a, [0.5], 6);
      fur(q, [Math.cos(g + 1) * 0.66, Math.sin(g + 1) * 0.66, 0.9], [-Math.sin(g + 1) * 0.8, Math.cos(g + 1) * 0.8, 0], [Math.cos(g + 1) * 0.5, Math.sin(g + 1) * 0.5, -0.85], 3, 0.9, 0.13, 1);
    }
  } else {
    /* a great forearm, thick at the wrist, with a cannon through the middle of its fist */
    lathe(q, [0, 0, 0], [[0.1, 0.42, 0.42], [0.8, 0.72, 0.72], [1.7, 0.92, 0.92], [FORE, 0.7, 0.7]], 10, P.a, (_, j) => ({ dark: 0.08, lit: 0.4, det: fine ? (j % 2 ? louvres(0.12, 0.88, 0.2, 0.8, 4) : seams(0.5)) : undefined }));
    for (const [z, r] of [[0.8, 0.74], [1.35, 0.86], [1.9, 0.94]]) hoop(q, [0, 0, z], r, 0.1, 0.09, 12, 0, P.b, { lit: 0.5 });
    for (let i = 0; i < 5; i++) {
      const g = (i / 5) * TAU + 0.3,
        [x, y] = [Math.cos(g), Math.sin(g)];
      fur(q, [x * 0.8, y * 0.8, 1.5], [-y * 0.9, x * 0.9, 0], [x * 0.45, y * 0.45, -0.9], 3, 1.1, 0.16, 1);
    }
    q.tube([0, 0, FORE - 0.1], [0, 0, FORE + 0.75], 0.42, 0.36, 9, P.s, { lit: 0.52 });
    q.tube([0, 0, FORE + 0.7], [0, 0, FORE + 0.85], 0.44, 0.4, 9, P.l, { dark: 0.34, lit: 0.42 });
    q.glow([0, 0, FORE + 0.9], 0.8 + op * 0.7, P.l, 0.35 + op * 0.45);
    /* four long talons round it, closing when it lets fly */
    for (let i = 0; i < 4; i++) {
      const g = Math.PI / 4 + (i / 4) * TAU,
        [x, y] = [Math.cos(g), Math.sin(g)],
        o = 0.95 + (0.25 + 0.2 * Math.sin(t * 1.7 + i)) * (1 - w);
      const p: V3[] = [[x * 0.62, y * 0.62, FORE - 0.15], [x * (o + 0.15), y * (o + 0.15), FORE + 0.65], [x * o * 0.85, y * o * 0.85, FORE + 1.35]];
      bone(q, p, 0.24, 0.15, 5, P.b, [0.5], 6);
      blade(on(q, p[2], [-x * 0.28, -y * 0.28, 1]), 1, 0.24, P.l);
    }
  }
}

export function drawYeti(m: Solid, t: number, o: Pose = {}) {
  const fine = o.fine ?? 2,
    w = o.step ?? t * 0.42 * (o.walk ?? 1),
    op = o.open ?? Math.max(0, Math.sin(t * 0.7)) ** 2,
    y = Math.sin(w * TAU * 2) * 0.1,
    hipY = 4.5 + y;
  /* ---- legs, hung from drums that go right through the pelvis ---- */
  /* (in a fight they go the way it's walking, while its body turns to you) */
  const whole = m,
    [ch, sh] = [Math.cos(o.hips ?? 0), Math.sin(o.hips ?? 0)];
  if (o.hips) m = whole.sub((p) => [p[0] * ch + p[2] * sh, p[1], p[2] * ch - p[0] * sh]);
  const down = (p: V3): V3 => {
      if (!o.flat) return p;
      const q = o.flat([p[0] * ch + p[2] * sh, p[1], p[2] * ch - p[0] * sh]);
      return [q[0] * ch - q[2] * sh, q[1], q[2] * ch + q[0] * sh];
    },
    sole = o.flat ? m.sub(down) : m;
  const pel = m.sub((p) => [p[0], p[1] + hipY, p[2]]);
  pel.tube([-1.75, 0, 0], [1.75, 0, 0], 0.62, 0.62, 10, P.s, { lit: 0.5 });
  lathe(pel, [0, 0.05, 0], [[-1.15, 0.5, 0.45], [-0.6, 1.15, 0.8], [0.5, 1.2, 0.82], [1.1, 0.6, 0.5]], 10, P.a, (_, j) => ({ dark: 0.08, lit: 0.38, det: fine ? (j % 2 ? louvres(0.12, 0.88, 0.2, 0.8, 3) : seams(0.5)) : undefined }));
  pel.block([-0.42, 0.42, 0.7, 1.05], -1.35, [-0.72, 0.72, 0.55, 1.2], 0.35, P.b, { lit: 0.46 }, { front: seams(0.33, 0.66) });
  fur(pel, [0, -0.5, 1.12], [1.1, 0, 0], [0, -1, 0.12], 5, 1.1, 0.13, 2);
  for (const s of [-1, 1]) {
    const hip: V3 = [s * 1.75, hipY, 0],
      f = add([s * 1.95, 0.32, 0.55], stride(w, s > 0 ? 0 : 0.5, 1.1, 0.95));
    m.tube(add(hip, [-s * 0.35, 0, 0]), add(hip, [s * 0.5, 0, 0]), 0.98, 0.98, 12, P.a, { lit: 0.42, det: fine ? seams(0.5) : undefined });
    hoop(on(m, add(hip, [s * 0.5, 0, 0]), [1, 0, 0]), [0, 0, 0], 0.82, 0.13, 0.1, 12, 0, P.b, { lit: 0.52 });
    m.tube(add(hip, [s * 0.48, 0, 0]), add(hip, [s * 0.66, 0, 0]), 0.42, 0.32, 8, P.l, { dark: 0.28, lit: 0.42 });
    leg(m, hip, down(f), [2.35, 2.2], 0.66, [s * 0.12, 0.1, 1], P, { hock: 1.5, back: 1.15, toes: 0, claw: 0, fine });
    /* the foot: a pad with three great talons, and a spur behind */
    lathe(sole, add(f, [0, -0.02, 0.1]), [[-0.8, 0.34, 0.18], [-0.2, 0.68, 0.3], [0.6, 0.78, 0.26], [1, 0.5, 0.16]], 9, P.a, (_, j) => ({ dark: 0.09, lit: 0.42, det: fine && j % 2 ? seams(0.5) : undefined }));
    claws(sole, add(f, [0, -0.02, 0.8]), 3, 1.35, 1.25, P, [0, -0.1, 1]);
    spike(sole, add(f, [0, 0, -0.6]), add(f, [0, -0.18, -1.7]), 0.2, P.l);
    /* a coat over each hip and shin, and the pack on the hip */
    fur(m, add(hip, [s * 0.35, 0.25, 0.75]), [0.9, 0, -0.5 * s], [s * 0.12, -1, 0.35], 4, 1.25, 0.15, 2);
    fur(m, add(hip, [s * 0.3, 0.2, -0.75]), [0.9, 0, 0.4 * s], [s * 0.1, -1, -0.4], 4, 1.25, 0.15, 2);
    fur(m, add(down(f), [0, 1.35, -0.75]), [0.8, 0, 0], [0, -0.8, -0.55], 3, 0.9, 0.13, 2);
    const k = add(hip, [s * 0.62, 0.95, 0.35]);
    m.tube(add(hip, [s * 0.4, 0.5, 0.1]), k, 0.2, 0.18, 6, P.s, { lit: 0.5 });
    m.block([k[0] - 0.42, k[0] + 0.42, k[2] - 0.6, k[2] + 0.62], k[1] - 0.3, [k[0] - 0.36, k[0] + 0.36, k[2] - 0.5, k[2] + 0.62], k[1] + 0.42, P.a, { lit: 0.44 }, fine ? { left: louvres(0.15, 0.85, 0.2, 0.8, 3), right: louvres(0.15, 0.85, 0.2, 0.8, 3) } : {});
    for (const x of [-0.18, 0.18]) for (const v of [-0.1, 0.22]) spike(m, [k[0] + x, k[1] + v, k[2] + 0.6], [k[0] + x, k[1] + v, k[2] + 0.98], 0.13, P.l, 6);
  }
  m = whole;
  /* ---- the body: a waist of vertebrae, then a barrel of a chest leaning over it ---- */
  const lean = 0.2 + op * 0.06,
    b = on(m, [0, hipY + 0.7, -0.15], [Math.sin(w * TAU) * 0.03, 1, lean]);
  /* (in b: +z is up its back, +x to its left, -y ahead) */
  for (let i = 0; i < 4; i++) {
    lathe(b, [0, 0, i * 0.3 - 0.35], [[0, 0.72 + i * 0.05, 0.62], [0.24, 0.8 + i * 0.07, 0.7]], 9, i % 2 ? P.b : P.a, () => ({ lit: 0.44 }));
    for (const x of [-1, 1]) if (!i) pipe(b, [[x * 0.62, -0.5, -0.4], [x * 1.05, -0.6, 0.25], [x * 1.2, -0.5, 1.1]], 0.14, P.s);
  }
  lathe(b, [0, 0, 0], [[0.65, 1.05, 0.85], [1.35, 1.75, 1.2], [2.35, 2.15, 1.42], [3.2, 1.75, 1.25], [3.75, 0.95, 0.8]], 14, P.a, (_, j) => ({ dark: 0.06, lit: 0.32, det: fine ? (j % 2 ? louvres(0.12, 0.88, 0.2, 0.8, 4) : dets(seams(0.5), louvres(0.3, 0.7, 0.35, 0.65, 2))) : undefined }));
  /* its heart, in front, behind a cage of ribs that opens a little when it roars */
  organ(b, [0, -1.12, 1.85], [0.8, 0.62, 0.95], 0, P, t, 2 + op * 5);
  b.glow([0, -1.5, 1.85], 1.7 + op * 0.8, P.l, 0.3 + op * 0.3);
  for (const x of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const z = 0.95 + i * 0.44,
        R = 1.5 + Math.sin(0.5 + i * 0.55) * 0.75;
      bone(b, [[x * 0.25, 1.35, z + 0.35], [x * R * 1.06, 0.35, z + 0.2], [x * R * 0.92, -1.05, z], [x * (0.24 + op * 0.34), -1.98 - op * 0.12, z - 0.16]], 0.19, 0.11, 9, i % 2 ? P.a : P.b, [0.34, 0.68], 6);
      spike(b, [x * (0.24 + op * 0.34), -1.98 - op * 0.12, z - 0.16], [x * (0.02 + op * 0.3), -2.2, z - 0.3], 0.1, P.l, 5);
    }
  /* the hump: plates and a mane of ice, with a missile rack sunk in it */
  plates(b, [0, 0.55, 3.35], [0, 1.05, 0.9], 5, 1.15, 0.55, fine);
  for (let i = 0; i < 5; i++) fur(b, [0, 1.35 - Math.abs(i - 2) * 0.05, 3.3 - i * 0.6], [3.4 - i * 0.3, 0, 0], [0, 0.75, -0.55], 7, 1.5 - i * 0.12, 0.19, 2);
  for (const x of [-1, 1]) {
    fur(b, [x * 1.55, 0.5, 3.1], [1.1, 0.7 * x, 0], [x * 0.7, 0.35, 0.15], 5, 1.5, 0.19, 3);
    const r0 = on(m, add([0, hipY + 0.7, -0.15], [x * 1.05, 4.05, 0]), [x * 0.06, 0.32, 1]);
    const n = x > 0 ? 4 : 5,
      r = o.hit?.(n) ? r0.sub((p) => p, true) : r0;
    if (o.gone?.(n)) {
      r.block([-0.5, 0.5, -0.6, 0.5], -0.1, [-0.36, 0.3, -0.5, 0.3], 0.25, P.s, { lit: 0.3 }, {});
      r.glow([0, 0.3, 0], 0.8, '#ff9a4a', 0.5 + 0.3 * Math.sin(t * 17 + x));
    } else {
    r.block([-0.62, 0.62, -0.75, 0.7], -0.1, [-0.56, 0.56, -0.65, 0.7], 0.95, P.a, { lit: 0.44 }, fine ? { left: louvres(0.12, 0.88, 0.15, 0.85, 4), right: louvres(0.12, 0.88, 0.15, 0.85, 4), top: seams(0.33, 0.66) } : {});
    hoop(r, [0, 0.42, 0.7], 0.72, 0.06, 0.05, 4, Math.PI / 4, P.b, { lit: 0.5 });
    for (const u of [-0.32, 0, 0.32])
      for (const v of [0.2, 0.62]) {
        r.tube([u, v, 0.6], [u, v, 0.78], 0.15, 0.15, 6, P.s, { lit: 0.5 });
        spike(r, [u, v, 0.74], [u, v, 1.12], 0.11, P.l, 6);
      }
    }
    /* exhausts */
    for (let i = 0; i < 2; i++) {
      const e: V3 = [x * (1.35 + i * 0.5), 2.1 + i * 0.3, 3.9 - i * 0.9];
      bone(b, [[x * (0.85 + i * 0.45), 1, 2.7 - i * 0.7], [x * (1.1 + i * 0.5), 1.8, 3 - i * 0.75], e], 0.24, 0.16, 6, P.a, [0.35, 0.7], 7);
      b.glow(e, 0.7, P.l, 0.35 + 0.2 * Math.sin(t * 3 + i * 2 + x));
    }
    pipe(b, [[x * 1.5, -0.9, 0.95], [x * 2.05, -0.2, 1.7], [x * 1.95, 0.5, 2.7]], 0.13, P.s);
  }
  /* ---- shoulders: an axle out of the chest, armour over it, and the wheel ---- */
  for (const s of [-1, 1]) {
    const { a, w: wh } = o.wheel?.(s) ?? wheel(t, s > 0 ? 0 : 4.5),
      A = (x: number): V3 => [s * x, SH[1] + y, SH[2]];
    const up = m.sub((p) => [p[0], p[1] + y, p[2]]);
    m.tube(A(1.2), A(2.7), 0.8, 0.72, 10, P.s, { lit: 0.5 });
    lathe(on(m, A(1.55), [s, 0, 0]), [0, 0, 0], [[-0.3, 1.35, 1.35], [0.35, 1.3, 1.3], [0.85, 0.95, 0.95]], 12, P.a, (_, j) => ({ dark: 0.09, lit: 0.42, det: fine ? (j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : seams(0.5)) : undefined }));
    fur(m, add(A(1.75), [0, 1.2, -0.1]), [0, 0, 2.1], [s * 0.55, 0.7, -0.15], 6, 1.15, 0.17, 2);
    /* the wheel itself: rim, spokes and a lit hub, turning with the arms */
    const h = on(m, A(SH[0]), [s, 0, 0]);
    h.tube([0, 0, -0.32], [0, 0, 0.6], 1.08, 1.08, 14, P.a, { lit: 0.4, det: fine ? seams(0.5) : undefined });
    for (const z of [-0.3, 0.58]) hoop(h, [0, 0, z], 1.12, 0.14, 0.1, 14, 0, P.b, { lit: 0.52 });
    h.tube([0, 0, 0.6], [0, 0, 0.82], 0.5, 0.36, 9, P.l, { dark: 0.32, lit: 0.42 });
    h.glow([0, 0, 0.85], 0.9 + wh * 0.6, P.l, 0.35 + wh * 0.3);
    for (let i = 0; i < 6; i++) {
      const g = a + (i / 6) * TAU,
        d: V3 = [0, -Math.cos(g), -Math.sin(g)];
      m.tube(add(A(SH[0] + 0.62), d, 0.5), add(A(SH[0] + 0.62), d, 1), 0.13, 0.17, 6, P.b, { lit: 0.52 });
      spike(m, add(A(SH[0] + 0.1), d, 1.1), add(A(SH[0] + 0.1), d, 1.6), 0.17, P.b, 5);
    }
    for (const g of [0, 1]) {
      const i = g * 2 + (s > 0 ? 0 : 1);
      arm(o.hit?.(i) ? up.sub((p) => p, true) : up, s, a + g * Math.PI, wh, !!g, t, op, fine, o.gone?.(i));
    }
    if (wh > 0.02) {
      /* the windmill's sweep */
      const c = A(SH[0] + 0.8),
        arc = (g0: number, R: number): V3[] => Array.from({ length: 10 }, (_, i) => {
          const g = g0 - (i / 9) * 0.95;
          return add(c, [0, -Math.cos(g) * R, -Math.sin(g) * R]);
        });
      m.lines([arc(a, 6.5), arc(a, 5.6), arc(a + Math.PI, 6.2), arc(a + Math.PI, 5.3)], P.l, 1.4, 0.7 * wh, 0.1);
    }
  }
  /* ---- the head, slung low and forward: a skull with a heavy brow, horns of ice, tusks, and a jaw that drops ---- */
  const nod = o.nod ?? 0,
    n0: V3 = [0, hipY + 3.45, 0.95],
    /* (with each step its head drops and its chin dips) */
    hd: V3 = [Math.sin(t * 0.6) * 0.2, 0.02 + op * 0.12 - nod * 0.46, 1],
    n1 = add(n0, [0, 0.55 - nod * 0.75, 1.25 + nod * 0.12]),
    /* (a big head: its face has to read from a long way off) */
    HS = 1.42;
  bone(m, [add(n0, [0, -0.2, -0.6]), add(n0, [0, 0.15, 0.2]), n1], 0.85, 0.66, 5, P.a, [0.3, 0.6, 0.9], 9);
  const h = on(m, n1, hd).sub((p) => [p[0] * HS, p[1] * HS, p[2] * HS]);
  lathe(h, [0, 0.15, 0], [[-0.6, 0.6, 0.6], [0.1, 0.98, 0.9], [0.8, 0.86, 0.72], [1.35, 0.58, 0.46], [1.75, 0.36, 0.28]], 12, P.a, (_, j) => ({ dark: 0.09, lit: 0.42, det: fine ? (j % 2 ? louvres(0.15, 0.85, 0.2, 0.8, 3) : seams(0.5)) : undefined }));
  /* brow, cheeks and snout */
  for (const x of [-1, 1]) {
    bone(h, [[x * 0.05, 0.72, 1.12], [x * 0.5, 0.82, 1.02], [x * 0.98, 0.52, 0.45]], 0.2, 0.15, 6, P.b, [0.5], 6);
    bone(h, [[x * 0.92, 0.35, 0.3], [x * 0.92, -0.12, 0.85], [x * 0.5, -0.12, 1.55]], 0.16, 0.12, 6, P.b, [0.5], 6);
    /* horns: out, back and round to the front */
    const H = [[x * 0.75, 0.85, 0.1], [x * 1.55, 1.5, -0.35], [x * 2, 1.75, 0.5], [x * 1.75, 1.45, 1.45]] as V3[];
    bone(h, H, 0.32, 0.12, 10, P.b, [0.25, 0.5, 0.75], 7);
    spike(h, H[3], add(H[3], [-x * 0.3, -0.25, 0.75]), 0.13, P.l);
    /* the ruff round its face */
    fur(h, [x * 0.8, 0.1, -0.1], [0.2 * x, 1.7, 0], [x * 0.7, -0.15, -0.8], 5, 1.05, 0.17, 1);
    fur(h, [x * 0.45, 0.95, 0.15], [0.8, 0, 0], [x * 0.2, 0.55, -0.85], 4, 1, 0.15, 1);
  }
  eyes(h, [-1, 1].flatMap((x) => [0, 1].map((i): V3 => [x * (0.3 + i * 0.3), 0.5 + i * 0.02, 1.36 - i * 0.24])), 0.16, t);
  for (const x of [-0.14, 0.14]) h.tube([x, 0.2, 1.7], [x, 0.18, 1.8], 0.07, 0.05, 5, P.k, { dark: 0.3 });
  const drop = 0.18 + op * 0.55,
    J = on(h, [0, -0.35, 0.35], [0, -drop, 1]);
  lathe(J, [0, -0.1, 0], [[-0.2, 0.62, 0.22], [0.6, 0.68, 0.26], [1.2, 0.46, 0.2], [1.45, 0.24, 0.13]], 9, P.a, (_, j) => ({ dark: 0.09, lit: 0.42, det: fine && j % 2 ? seams(0.5) : undefined }));
  for (const x of [-1, 1]) {
    bone(J, [[x * 0.5, 0.05, 1], [x * 0.78, 0.35, 1.45], [x * 0.68, 0.95, 1.6]], 0.17, 0.1, 5, P.b, [0.4], 6);
    spike(J, [x * 0.68, 0.95, 1.6], [x * 0.5, 1.5, 1.45], 0.1, P.l);
    for (let i = 0; i < 4; i++) {
      spike(J, [x * (0.52 - i * 0.1), 0.08, 0.55 + i * 0.24], [x * (0.5 - i * 0.1), 0.38, 0.6 + i * 0.24], 0.07, P.b, 4);
      spike(h, [x * (0.66 - i * 0.12), -0.12, 0.8 + i * 0.26], [x * (0.62 - i * 0.12), -0.5, 0.84 + i * 0.26], 0.08, P.b, 4);
    }
    pipe(h, [[x * 0.75, -0.1, 0.1], [x * 0.88, -0.45, 0.45], [x * 0.55, -0.6 - op * 0.15, 0.85]], 0.07, P.s);
  }
  fur(J, [0, -0.3, 1.1], [0.8, 0, 0], [0, -0.9, -0.2], 5, 0.95, 0.13, 2);
  /* its breath, and the beam gathering in its throat */
  h.glow([0, -0.35, 1], 0.6 + op * 0.9, P.l, 0.25 + op * 0.6);
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.6 + i / 4) % 1;
    h.glow([Math.sin(i * 2.6) * 0.3 * k, -0.4 - k * 0.3, 1.9 + k * 1.7], 0.5 + k * 0.9, P.b, 0.16 * (1 - k));
  }
}
