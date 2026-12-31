/* The Hive Queen: a vast lit egg sac under a shell of plates, carried on six armoured legs with high knees, a crowned head held low in front
   of it, two heavy pincers, and guns grown all over her. Drawn facing +z, standing on y 0 (game/hiveQueenShape.ts has where it all is). */
import { BUD, FACE, hand, legAt, nest, queenArc, shoulder, small, STING, TUBES } from '../game/hiveQueenShape';
import type { V3 } from '../types';
import { drum, knee, limb, loft } from './forge';
import { bone, spike } from './matriarch';
import { hoop, lathe, pipe } from './mothership';
import { louvres, seams, type Solid } from './solid';
import { add, eyes, HIVE as P, lerp, on, organ, skin, tail, TAU, trunk, type Pose } from './xeno';

/** what's left of something shot off: a torn end, still glowing */
function stump(m: Solid, a: V3, b: V3, r: number) {
  m.tube(a, b, r, r * 0.65, 7, P.b, { dark: 0.08, lit: 0.34 });
  m.glow(b, r * 2, P.l, 0.45);
}
/** a gun of hers in a frame of its own, facing +z */
function boneGun(m: Solid, t: number) {
  lathe(m, [0, 0, 0], [[-1, 0.34, 0.3], [-0.4, 0.66, 0.56], [0.5, 0.58, 0.5], [1, 0.34, 0.3]], 9, P.a, (_, j) => ({ dark: 0.1, lit: 0.42, det: j % 2 ? seams(0.5) : undefined }));
  for (const x of [-0.24, 0.24]) {
    m.tube([x, 0, 0.8], [x, 0, 2.6], 0.2, 0.15, 7, P.s, { lit: 0.5 });
    for (const z of [1.3, 1.9]) hoop(m, [x, 0, z], 0.2, 0.06, 0.07, 7, 0, P.b, { lit: 0.5 });
    m.glow([x, 0, 2.7], 0.55, P.l, 0.35 + 0.1 * Math.sin(t * 3 + x));
  }
  for (const s of [-1, 1]) bone(m, [[s * 0.5, 0.2, -0.4], [s * 0.85, 0.5, 0.5], [s * 0.5, 0.35, 1.5]], 0.13, 0.07, 5, P.b, [0.5], 5);
}

export function queen(m: Solid, t: number, o: Pose) {
  const fine = o.fine ?? 2,
    w = o.step ?? t * 0.28 * (o.walk ?? 1),
    dir = o.dir ?? 0,
    low = o.low ?? 0,
    op = o.open ?? 0.5 + 0.5 * Math.sin(t * 0.8),
    fl = o.flare ?? 1,
    off = (i: number) => !!o.gone?.(i),
    y = Math.sin(w * TAU * 2) * 0.12 - low * 2.7,
    /* (she leans to each side as she steps: all that weight) */
    a = Math.sin(w * TAU) * 0.025,
    b = m.sub((p) => [p[0] * Math.cos(a) - (p[1] - 4) * Math.sin(a), (p[1] - 4) * Math.cos(a) + p[0] * Math.sin(a) + 4 + y, p[2]]),
    part = (n: Solid, i: number) => (o.hit?.(i) ? n.sub((p) => p, true) : n),
    aim = (i: number): V3 => {
      const r = queenArc(i)![0];
      return o.aim?.(i) ?? [-Math.sin(r), 0, Math.cos(r)];
    };
  /* her legs */
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const l = legAt(w, dir, s, i, y),
        r = 0.72;
      limb(m, l.hip, l.knee, r, r * 0.8, P.a);
      limb(m, l.knee, l.foot, r * 0.82, r * 0.4, P.b);
      drum(m, l.knee, [0, 0, 1], r * 0.86, r * 0.6, P.a, P.l);
      m.tube(l.foot, [l.foot[0], 0, l.foot[2]], r * 0.62, r * 0.76, 9, P.s, { lit: 0.5 });
      if (fine) pipe(m, [add(l.hip, [0, r * 1.1, 0]), add(lerp(l.hip, l.knee, 0.6), [0, r * 1.25, 0]), add(l.knee, [0, r * 0.9, 0])], r * 0.13, P.s);
      /* a bone plate over each shin */
      if (fine) for (const k of [0.25, 0.45, 0.65]) spike(m, add(lerp(l.knee, l.foot, k), [s * r * (0.9 - k * 0.5), 0, 0]), add(lerp(l.knee, l.foot, k - 0.1), [s * r * (1.8 - k * 0.6), 0, 0]), 0.16, P.a);
      if (i) continue;
      /* a spine gun on each front knee */
      const g = s > 0 ? 10 : 11,
        at = add(l.knee, [0, 0.95, 0.2]);
      m.tube(add(l.knee, [0, 0.5, 0.1]), at, 0.42, 0.34, 8, P.s, { lit: 0.46 });
      if (off(g)) m.glow(at, 0.9, P.l, 0.5);
      else {
        const q = on(part(m, g), at, aim(g));
        lathe(q, [0, 0, 0], [[-0.8, 0.26, 0.26], [-0.2, 0.58, 0.52], [0.5, 0.42, 0.4]], 8, P.a, () => ({ dark: 0.1, lit: 0.42 }));
        for (let k = 0; k < 5; k++) spike(q, [Math.cos((k / 5) * TAU) * 0.26, Math.sin((k / 5) * TAU) * 0.26, 0.4], [Math.cos((k / 5) * TAU) * 0.14, Math.sin((k / 5) * TAU) * 0.14, 1.9], 0.13, k % 2 ? P.l : P.b);
        q.glow([0, 0, 1.2], 0.9, P.l, 0.35);
      }
    }
  /* the sac: eggs lit inside it, caged in bone */
  organ(b, [0, 5.7, -5], [3.5, 3.1, 4.6], 6, P, t, 2 + op * 2);
  for (let i = 0; i < 14; i++) {
    const c = i * 2.4,
      z = -8.2 + (i / 13) * 6.4,
      q = Math.sqrt(Math.max(0.1, 1 - ((z + 5) / 4.8) ** 2));
    b.glow([Math.cos(c) * 2.6 * q, 5.5 + Math.sin(c) * 2.2 * q, z], 1, i % 3 ? P.l : P.a, 0.5 + 0.2 * Math.sin(t * 2 + i));
  }
  /* what hangs under it */
  if (fine)
    for (let i = 0; i < 9; i++) {
      const x = ((i % 3) - 1) * 1.1,
        z = -3 - Math.floor(i / 3) * 1.9,
        f = (k: number): V3 => [x + Math.sin(t * 1.2 + i + k * 2) * 0.3 * k, 2.9 - k * (1 + (i % 4) * 0.28), z + Math.cos(t + i * 1.7) * 0.22 * k];
      for (let j = 0; j < 3; j++) b.tube(f(j / 3), f((j + 1) / 3), 0.13 - j * 0.02, 0.11 - j * 0.02, 5, i % 2 ? P.b : P.a, { lit: 0.44 });
      b.glow(f(1), 0.45, P.l, 0.4);
    }
  /* the shell over its top: five rings of plates. The first three part down the middle as she opens, and the bud swells up between them */
  for (let i = 0; i < 5; i++) {
    const z = -1.2 - i * 1.7,
      R = 3.7 * Math.sqrt(Math.max(0.2, 1 - ((z + 4.6) / 5.4) ** 2)),
      part2 = i < 3 && o.boss ? op * (i === 1 ? 0.62 : 0.5) : 0;
    for (let j = 0; j < 6; j++) {
      if (i && (j === 1 || j === 4)) continue;
      const A = (k: number, zz: number, f: number): V3 => {
        const c = 0.32 + (k / 6) * 2.5 + (j < 3 ? -part2 : part2);
        return [Math.cos(c) * R * (f + part2 * 0.12), 5.7 + Math.sin(c) * R * 0.96 * (f + part2 * 0.12), zz];
      };
      b.face([A(j, z + 0.7, 1.06), A(j + 1, z + 0.7, 1.06), A(j + 1, z - 1.3, 1.2), A(j, z - 1.3, 1.2)], [0, 5.7, z], i % 2 ? P.b : P.a, { dark: 0.08, lit: 0.4, two: part2 > 0.05, det: j % 2 ? seams(0.5) : louvres(0.2, 0.8, 0.2, 0.8, 3) });
    }
    /* a flap low on each side of a ring, hinged along its upper edge: it swings up, and what's under it fires (hiveQueenShape.ts: FLAPS) */
    if (i)
      for (const s of [-1, 1]) {
        const at = (c: number, f: number, zz: number): V3 => [s * Math.cos(c) * R * f, 5.7 + Math.sin(c) * R * 0.96 * f, zz],
          top = 1.153 + part2,
          base = 0.737 + part2,
          k = o.flaps ?? 0,
          A0 = at(top, 1.06, z + 0.7),
          B0 = at(top, 1.18, z - 1.3),
          wide = Math.hypot(...add(at(base, 1.06, z + 0.7), A0, -1)),
          /* (from hanging down along the shell to standing out from it) */
          way = Math.atan2(at(base, 1.06, 0)[1] - A0[1], s * (at(base, 1.06, 0)[0] - A0[0])) + k * 1.75,
          d: V3 = [s * Math.cos(way) * wide, Math.sin(way) * wide, 0];
        b.face([A0, B0, add(B0, d, 1.08), add(A0, d)], [0, 5.7, z], i % 2 ? P.b : P.a, { dark: 0.1, lit: 0.44, two: true, det: louvres(0.2, 0.8, 0.2, 0.8, 3) });
        if (k < 0.04) continue;
        /* the well under it, with a barb standing ready in it */
        const C = at((top + base) / 2, 0.98, z - 0.3),
          out: V3 = [s * Math.cos((top + base) / 2), Math.sin((top + base) / 2), 0];
        b.tube(add(C, out, -0.5), add(C, out, 0.15 + k * 0.3), 0.5, 0.62, 8, P.s, { lit: 0.46 });
        lathe(on(b, add(C, out, k * 0.5), out), [0, 0, 0], [[-0.3, 0.36, 0.36], [0.2, 0.42, 0.42], [1.1, 0.04, 0.04]], 7, P.l, () => ({ dark: 0.35, lit: 0.45 }));
        b.glow(add(C, out, 0.6), 1.7, P.l, 0.6 * k);
      }
    if (fine && !part2) spike(b, [0, 5.7 + R * 1.1, z - 0.6], [0, 5.7 + R * 1.1 + 0.9, z - 1.7], 0.2, P.s);
  }
  if (o.boss && op > 0.05) {
    const h = op * 0.8;
    lathe(on(b, [BUD[0], BUD[1] - 1.1, BUD[2]], [0, 1, 0.2]), [0, 0, 0], [[-0.6, 1.5, 1.5], [0.2, 1.3 * h + 0.2, 1.3 * h + 0.2], [0.8 * h + 0.2, 0.7, 0.7]], 10, P.l, () => ({ dark: 0.3, lit: 0.42 }));
    b.glow(BUD, 3, P.l, 0.5 * op, 0.3);
  }
  /* an egg launcher on each flank: five bone tubes, an egg lit in each */
  for (const s of [-1, 1]) {
    const g = s > 0 ? 8 : 9,
      p = nest(s);
    limb(b, [s * 2.6, 6, -2.6], add(p, [-s * 0.5, -0.2, 0]), 0.5, 0.42, P.b);
    if (off(g)) {
      stump(b, add(p, [-s * 0.5, -0.2, 0]), add(p, [s * 0.2, 0.4, 0.2]), 0.5);
      continue;
    }
    const d = o.aim?.(g) ?? ([s * 0.25, 0.75, 0.6] as V3),
      q = on(part(b, g), p, d);
    lathe(q, [0, 0, 0], [[-1.1, 0.5, 0.5], [-0.5, 1.15, 1], [0.3, 1.2, 1.05], [0.7, 0.95, 0.8]], 10, P.a, (_, j) => ({ dark: 0.1, lit: 0.4, det: j % 2 ? seams(0.5) : undefined }));
    TUBES.forEach(([x, z], k) => {
      q.tube([x, z, 0.4], [x, z, 1.8], 0.36, 0.42, 8, k % 2 ? P.b : P.s, { lit: 0.46 });
      lathe(q, [x, z, 1.7], [[-0.3, 0.24, 0.24], [0, 0.32, 0.32], [0.34, 0.12, 0.12]], 7, P.l, () => ({ dark: 0.35, lit: 0.45 }));
      q.glow([x, z, 1.9], 0.7, P.l, 0.35 + 0.12 * Math.sin(t * 2.4 + k));
    });
    for (let k = 0; k < 3; k++) bone(q, [[(k - 1) * 0.8, -0.9, -0.5], [(k - 1) * 1.1, -1.35, 0.4], [(k - 1) * 0.8, -1, 1.5]], 0.15, 0.08, 5, P.b, [0.5], 5);
  }
  /* her body, and the shield over her shoulders */
  trunk(b, [[0, 5, -1.4], [0, 4.6, 1.2], [0, 3.9, 3.4]], (k) => 1.9 - k * 0.55, P, { n: 5, ribs: 4, fine, blade: 0 });
  loft(b, [[-1.4, 2.5, 5.7, 7.1], [1.2, 2.7, 5.2, 6.7], [3.6, 1.5, 4.8, 5.6]], P.a);
  for (const s of [-1, 1]) {
    pipe(b, [[s * 1.2, 7, -0.8], [s * 1.7, 7.1, 0.8], [s * 1.1, 6, 2.9]], 0.12, P.s);
    /* a bone gun on each shoulder */
    const g = s > 0 ? 2 : 3,
      p = small(s);
    b.tube([s * 2.2, 6.3, 1], add(p, [0, -0.4, 0]), 0.6, 0.48, 9, P.b, { lit: 0.46 });
    if (off(g)) b.glow(add(p, [0, -0.3, 0]), 1.2, P.l, 0.5);
    else boneGun(on(part(b, g), p, aim(g)), t);
    /* her pincers, held low in front, closing and opening */
    const k = s > 0 ? 0 : 1,
      up = o.lift?.(k) ?? 0,
      sh = shoulder(s);
    if (off(k)) {
      limb(b, sh, add(sh, [s * 1.1, -0.2, 1]), 0.72, 0.5, P.a);
      stump(b, add(sh, [s * 1.1, -0.2, 1]), add(sh, [s * 1.5, -0.5, 1.5]), 0.5);
      continue;
    }
    const wr = add(hand(s, op, up), [0, Math.sin(t * 1.1 + s) * 0.2, 0]),
      el = knee(sh, wr, 2.8, 3.2, [s, 0.7, 0]),
      n = part(b, k),
      gape = 0.25 + 0.14 * Math.sin(t * 1.6 + s) + up * 0.7;
    limb(n, sh, el, 0.72, 0.6, P.a);
    limb(n, el, wr, 0.66, 0.6, P.a);
    drum(n, el, [0, 1, 0], 0.62, 0.5, P.b, P.l);
    const c = on(n, wr, [-s * 0.3, -0.05 + up * 0.5, 1]);
    loft(c, [[-0.4, 0.6, -0.55, 0.55], [0.8, 1.25, -0.75, 0.75], [1.8, 0.8, -0.6, 0.6]], P.b);
    for (const j of [-1, 1]) {
      bone(c, [[j * 0.7, 0, 1.3], [j * (1.25 + gape), 0, 2.6], [j * (0.3 + gape), 0, 4.2]], 0.5, 0.2, 6, j * s > 0 ? P.a : P.b, [0.4], 8);
      if (fine) for (const u of [2, 2.7, 3.3]) spike(c, [j * (1 + gape * 0.9 - (u - 2) * 0.35), 0, u], [j * (0.55 + gape * 0.9 - (u - 2) * 0.35), 0, u + 0.1], 0.12, P.s);
    }
    /* (an egg held in it, ready to throw) */
    c.glow([0, 0, 2.2], 1.5, P.l, 0.45 + up * 0.3);
  }
  /* her head, under a tall crown: in three parts, her left, the middle and her right. Folded back as she walks in, then it opens */
  const h = on(b, FACE, [Math.sin(t * 0.5) * 0.14, -0.12 + op * 0.08, 1]);
  lathe(h, [0, 0, 0], [[-0.5, 0.8, 0.7], [0.5, 1.05, 0.8], [1.5, 0.7, 0.5], [2, 0.36, 0.28]], 10, P.a, (_, j) => ({ dark: 0.08, lit: 0.42, det: j % 2 ? seams(0.5) : undefined }));
  const sec = (i: number) => (i < 2 ? 4 : i < 5 ? 5 : 6),
    horn = (i: number, k: number): V3 => {
      const c = (i - 3) * 0.33 * (0.35 + 0.65 * fl),
        L = 0.85 + k * (2.3 - Math.abs(i - 3) * 0.36);
      return [Math.sin(c) * L, 0.55 + Math.cos(c) * L * (0.55 + 0.45 * fl), -k * k * (1.1 + (1 - fl) * 2.4)];
    };
  for (let i = 0; i < 7; i++) {
    if (off(sec(i))) {
      stump(h, horn(i, 0), horn(i, 0.24), 0.2);
      continue;
    }
    const q = part(h, sec(i));
    bone(q, [horn(i, 0), horn(i, 0.55), horn(i, 1)], 0.24, 0.13, 5, i % 2 ? P.a : P.b, [0.5], 6);
    q.glow(horn(i, 1), 0.6, P.l, 0.55);
    if (i && !off(sec(i - 1))) skin(q, (k) => horn(i - 1, k * 0.86), (k) => horn(i, k * 0.86), [0, 0, -0.12], P, { n: 3, j: 1, fine });
  }
  eyes(h, [-0.62, -0.3, 0.3, 0.62].map((x): V3 => [x, 0.42, 1.25 - Math.abs(x) * 0.5]), 0.15, t);
  for (const s of [-1, 1]) bone(h, [[s * 0.45, -0.25, 1.5], [s * (0.8 + op * 0.3), -0.45, 2.3], [s * (0.2 + op * 0.3), -0.5, 2.9]], 0.2, 0.09, 5, P.b, [0.4], 6);
  h.glow([0, -0.2, 2], 0.9, P.l, 0.3 + op * 0.4);
  /* the lamp on her tail: what sends the seekers */
  const T0 = STING.map((p, i): V3 => [p[0], p[1] - low * i * 0.7, p[2]]);
  if (off(7)) tail(b, T0.slice(0, 3), 0.75, 0.5, 7, t * 0.8, P, 0.3, (s) => s.glow([0, 0, 0], 1.1, P.l, 0.45));
  else
    tail(part(b, 7), T0, 0.75, 0.26, 14, t * 0.8, P, 0.35, (s) => {
      lathe(s, [0, 0, 0.75], [[-0.9, 0.24, 0.24], [-0.4, 0.8, 0.8], [0.15, 0.95, 0.95], [0.7, 0.62, 0.62], [1, 0.12, 0.12]], 9, P.l, () => ({ dark: 0.4, lit: 0.5 }));
      s.glow([0, 0, 0.8], 2.8, P.l, 0.55 + 0.15 * Math.sin(t * 2.6));
      for (let i = 0; i < 5; i++) {
        const c = (i / 5) * TAU,
          at = (r: number, z: number): V3 => [Math.cos(c) * r, Math.sin(c) * r, z];
        bone(s, [at(0.2, -0.2), at(1.2, 0.5), at(0.95, 1.7)], 0.14, 0.06, 5, P.b, [0.5], 5);
      }
    });
}
