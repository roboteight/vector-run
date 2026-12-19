/* Drawing the boss. The parts you can shoot (armour blocks, the open core) are solid fluorescent;
   everything else is outline. */
import { levHides } from './bossLev';
import { F, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import { boxMesh, bWorld, look, segOff, segPos } from '../game/bossShape';
import { mixW, shade } from '../settings';
import { G } from '../state';
import type { Boss, BossSeg, Mesh3, V3 } from '../types';
import { cs, toScr } from './camera';
import { glow } from './canvas';
import { ico, merge, spike, type Mesh } from './meshes';
import { circ } from './shapes';
import { aboveWater, arcP, bLines, diam, plates, projV, strokeQ, water, occ } from './bossKit';
import { newBossExtras } from './bossNew';
import { milOver } from './bossMil';
import { rec } from './record';

/** boss meshes: an armour block, the Bastion's spikes and wing pods, a core-ring block, and the crystal core */
const BM = (() => {
  const seg: Mesh = { v: [], e: [] },
    A = [-22, 0, 22].map((d) => (d * Math.PI) / 180);
  for (const z of [-3, 3])
    for (let ai = 0; ai < 3; ai++)
      for (const rr of [17, ai === 1 ? 28 : 26]) seg.v.push([Math.cos(A[ai]) * rr, Math.sin(A[ai]) * rr, z]);
  const I = (z: number, ai: number, ri: number) => z * 6 + ai * 2 + ri;
  for (const z of [0, 1])
    seg.e.push(
      I(z, 0, 1),
      I(z, 1, 1),
      I(z, 1, 1),
      I(z, 2, 1),
      I(z, 0, 0),
      I(z, 1, 0),
      I(z, 1, 0),
      I(z, 2, 0),
      I(z, 0, 0),
      I(z, 0, 1),
      I(z, 2, 0),
      I(z, 2, 1),
    );
  for (let i = 0; i < 6; i++) seg.e.push(i, i + 6);
  seg.e.push(I(0, 1, 0), I(0, 0, 1), I(0, 1, 0), I(0, 2, 1), I(0, 1, 0), I(0, 1, 1));
  const deco = merge(
    ...(
      [
        [1, 1, 0],
        [-1, 1, 0],
        [-1, -1, 0],
        [1, -1, 0],
      ] as V3[]
    ).map((d) => spike(d, 25, 44, 3.2)),
    ...[-1, 1].map((s): Mesh => {
      const v: V3[] = [];
      for (const z of [-2, 2]) v.push([s * 26, -7, z], [s * 38, -9, z], [s * 49, 0, z], [s * 38, 9, z], [s * 26, 7, z]);
      const e: number[] = [];
      for (let i = 0; i < 5; i++) e.push(i, (i + 1) % 5, i + 5, 5 + ((i + 1) % 5), i, i + 5);
      e.push(0, 2, 4, 2);
      return { v, e };
    }),
  );
  const blk: Mesh = { v: [], e: [] },
    a8 = (8 * Math.PI) / 180;
  for (const z of [-2, 2]) for (const a of [-a8, a8]) for (const rr of [0, 4]) blk.v.push([a, rr, z]);
  blk.e = [0, 1, 2, 3, 0, 2, 1, 3, 4, 5, 6, 7, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
  const core = ico(7, 0.2, 99),
    n = core.v.length;
  core.v.push([0, 0, 0]);
  for (let i = 0; i < 12; i++) core.e.push(i, n);
  return { seg, deco, blk, core };
})();

/** convex hull of screen points (for filling the core) */
function hull(P: [number, number][]) {
  P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
    L: [number, number][] = [],
    U: [number, number][] = [];
  for (const p of P) {
    while (L.length > 1 && cr(L[L.length - 2], L[L.length - 1], p) <= 0) L.pop();
    L.push(p);
  }
  for (const p of P.reverse()) {
    while (U.length > 1 && cr(U[U.length - 2], U[U.length - 1], p) <= 0) U.pop();
    U.push(p);
  }
  return L.slice(0, -1).concat(U.slice(0, -1));
}
/** each boss's own silhouette: spikes and wings, jaws and fangs, legs and eyes, or blades and horns */
function bossExtras(b: Boss, fade: number) {
  const t = b.t,
    C1 = look.col,
    C2 = look.core;
  if (newBossExtras(b, fade)) {
    /* the Hydra, Kraken, Vesper and Gyre draw themselves (bossNew.ts) */
  } else if (b.kind === 'bastion') {
    strokeQ(
      projV(BM.deco.v, (v) => {
        const w = bWorld(v[0], v[1], v[2], b.rot);
        return cs(w[0], w[1], w[2]);
      }),
      BM.deco.e,
      C1,
      1.6,
      0,
      fade,
    );
  } else if (b.kind === 'maw') {
    const o = 4 + b.open * 12 + Math.sin(t * 9) * (1 - b.open) * 1.2,
      J: V3[][] = [];
    for (const s of [1, -1]) {
      const dy = s * o,
        a0 = s > 0 ? 8 : 188,
        a1 = s > 0 ? 172 : 352;
      J.push(arcP(36, a0, a1, 16, dy), arcP(21, a0 + 6, a1 - 6, 12, dy));
      for (let i = 0; i < 7; i++) {
        /* fangs */
        const a = ((a0 + 18 + (i * (a1 - a0 - 36)) / 6) * Math.PI) / 180,
          w = 0.09,
          L = i % 3 === 0 ? 5 : 9;
        J.push([
          [Math.cos(a - w) * 21, Math.sin(a - w) * 21 + dy, 0],
          [Math.cos(a) * L, Math.sin(a) * L + dy * 0.6, -4],
          [Math.cos(a + w) * 21, Math.sin(a + w) * 21 + dy, 0],
        ]);
      }
    }
    for (const s of [-1, 1])
      J.push(
        [
          [s * 20, 28 + o, 0],
          [s * 34, 52 + o, -6],
          [s * 30, 74 + o, -12],
          [s * 20, 86 + o, -16],
        ],
        [
          [s * 26, 40 + o, -3],
          [s * 38, 46 + o, -4],
        ],
      );
    bLines(J, 0, C1, 2, 0.3, fade);
    bLines([diam(-12, 28 + o, -5, 3.2), diam(12, 28 + o, -5, 3.2)], 0, C2, 2.2, 0.9, fade);
    for (const s of [-1, 1]) {
      const c = cs(...bWorld(s * 12, 28 + o, -5, 0));
      if (c[2] > NEAR) {
        const x = W / 2 + (c[0] / c[2]) * F,
          y = H / 2 - (c[1] / c[2]) * F,
          r = Math.min(60, (5 * F) / c[2]);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.7 * fade;
        ctx.drawImage(glow(C2), x - r, y - r, r * 2, r * 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
  } else if (b.kind === 'widow') {
    const L: V3[][] = [],
      rot = b.rot * 0.5;
    for (let i = 0; i < 8; i++) {
      const a = ((22.5 + 45 * i) * Math.PI) / 180 + Math.sin(t * 3 + i * 1.7) * 0.08,
        ca = Math.cos(a),
        sa = Math.sin(a),
        reach = b.lg * 14,
        tw = Math.sin(t * 4 + i) * 3;
      const hip: V3 = [ca * 16, sa * 16, 0],
        knee: V3 = [ca * 40, sa * 40 + 6, -6],
        foot: V3 = [ca * (58 + reach * 0.3), sa * (58 + reach * 0.3) - 4, -22 - reach + tw];
      L.push(
        [hip, knee, foot],
        [knee, [ca * 44, sa * 44 + 11, -4]],
        [[foot[0] * 0.93, foot[1] * 0.93, foot[2] + 3], foot],
      );
    }
    L.push(arcP(14, 0, 360, 8, 0, 0), arcP(9, 22, 382, 8, 0, -2));
    bLines(L, rot, C1, 1.9, 0.3, fade);
    const E: V3[][] = [];
    for (let i = 0; i < 6; i++) {
      const a = ((55 + i * 14) * Math.PI) / 180,
        r = i % 2 ? 8.5 : 10.5;
      E.push(diam(Math.cos(a) * r, Math.sin(a) * r, -7, 1.4));
    }
    bLines(E, 0, C2, 1.6, 0.9, fade);
  } else {
    const L: V3[][] = [],
      sr = -b.rot * 2.5;
    for (let i = 0; i < 10; i++) {
      const a = (i * 36 * Math.PI) / 180 + sr,
        p = (r: number, da: number, z = 0): V3 => [Math.cos(a + da) * r, Math.sin(a + da) * r, z];
      L.push([p(34, 0), p(50, 0.25), p(58, 0.55, -4), p(46, 0.42), p(36, 0.16), p(34, 0)]);
    }
    bLines(L, 0, C1, 1.7, 0.25, fade);
    const H2: V3[][] = [];
    for (const s of [-1, 1])
      H2.push(
        [
          [s * 16, 32, 0],
          [s * 34, 52, -4],
          [s * 40, 74, -8],
          [s * 30, 94, -10],
          [s * 14, 102, -12],
        ],
        [
          [s * 34, 52, -4],
          [s * 44, 50, -4],
        ],
        [
          [s * 40, 74, -8],
          [s * 50, 76, -8],
        ],
      );
    for (let i = 0; i < 5; i++) {
      const a = ((66 + i * 12) * Math.PI) / 180,
        r2 = 54 + (i === 2 ? 10 : 0);
      H2.push([
        [Math.cos(a) * 36, Math.sin(a) * 36, 0],
        [Math.cos(a) * r2, Math.sin(a) * r2, -3],
      ]);
    }
    bLines(H2, 0, C1, 2.2, 0.35, fade);
    bLines(
      [
        [
          [-15, 0, -9],
          [0, 7, -9],
          [15, 0, -9],
          [0, -7, -9],
          [-15, 0, -9],
        ],
      ],
      0,
      C1,
      2.4,
      0.5,
      fade,
    );
  }
  /* Prime and Omega grow a spiked outer ring (the military bosses get armour of their own instead) */
  if (b.loop > 0 && !b.def.mil) {
    const R: V3[][] = [],
      n = 12 + b.loop * 4;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + b.rot2 * 0.6;
      R.push([
        [Math.cos(a) * 62, Math.sin(a) * 62, 4],
        [Math.cos(a + 0.08) * 80, Math.sin(a + 0.08) * 80, 0],
        [Math.cos(a + 0.16) * 62, Math.sin(a + 0.16) * 62, 4],
      ]);
    }
    bLines(R, 0, C1, 1.3, 0.2, fade * 0.85);
  }
}

/** the edges of a solid, from its faces (each shared edge once) */
const meshEdges = (m: Mesh3) => {
  const seen = new Set<string>(),
    e: number[] = [];
  for (const f of m.f)
    for (let i = 0; i < f.length; i++) {
      const a = f[i],
        c = f[(i + 1) % f.length],
        k = a < c ? a + ',' + c : c + ',' + a;
      if (!seen.has(k)) {
        seen.add(k);
        e.push(a, c);
      }
    }
  return e;
};
/* (keyed by the faces, which stay the same when a piece turns) */
const EDGES = new WeakMap<number[][], number[]>();
/** a military boss's turret, pod, missile or nozzle: a solid in its own shape (a box unless the boss gives
    one), shaded by how each face meets the light, outlined in neon and flashing white when struck */
function milSeg(b: Boss, g: BossSeg, fade: number) {
  g.rc = null;
  /* (an armour piece round the far side of a solid hull: not drawn, and not a target until it comes round) */
  if (occ.test && !rec.on && occ.test(b.def.pos!(g.i, b))) return;
  const c = b.def.pos!(g.i, b),
    M = b.def.mesh ? b.def.mesh(g.i, b) : boxMesh(b.def.box!(g.i)),
    V = M.v.map((v): V3 => [c[0] + v[0], c[1] + v[1], c[2] + v[2]]),
    Q = projV(V, (v) => cs(...bWorld(v[0], v[1], v[2], 0))),
    BCOL = look.col,
    fl = Math.max(0, (g.fl ?? 0) / 0.16),
    faces = M.f.map((f) => f.map((j) => V[j])),
    /* a piece going into the water: drawn cut off at the surface, and out of reach once it's all under */
    wet = water.on ? V.filter((v) => aboveWater(bWorld(v[0], v[1], v[2], 0)) < 0).length : 0;
  if (wet === V.length) return;
  let E = EDGES.get(M.f);
  if (!E) EDGES.set(M.f, (E = meshEdges(M)));
  if (wet) {
    plates(faces, c, BCOL, fade, { dark: 0.12, lit: 0.42, lw: 1.6 });
  } else if (Q && !rec.on) {
    plates(faces, c, BCOL, fade, { dark: 0.12, lit: 0.42, lw: 1 });
    if (fl > 0) plates(faces, c, '#ffffff', fade, { dark: 1, lit: 0, a: fl * 0.5, edge: '#ffffff' });
  }
  if (!wet) strokeQ(Q, E, BCOL, g.hit > 0 ? 3.2 : 2, g.hit > 0 ? 0.9 : 0.3, fade);
  /* (in VR the piece is solid too, and flashes white when struck) */
  if (rec.on && Q && !wet) {
    const p = rec.parts[rec.parts.length - 1];
    if (p) Object.assign(p, { faces: M.f, fill: shade(BCOL, 0.55 * fade), flash: fl * 0.7 });
  }
  /* its size, and the middle of the side toward you, for aiming */
  let ext = 0,
    front = 0;
  for (const v of M.v) {
    ext = Math.max(ext, Math.abs(v[0]), Math.abs(v[1]));
    front = Math.min(front, v[2]);
  }
  const m = cs(...bWorld(c[0], c[1], c[2] + front, 0));
  if (m[2] > NEAR) {
    if (fl > 0 && Q) {
      const fr = Math.min(150, (ext * 1.6 * F) / m[2]);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fl * 0.7;
      ctx.drawImage(glow(BCOL), W / 2 + (m[0] / m[2]) * F - fr, H / 2 - (m[1] / m[2]) * F - fr, fr * 2, fr * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    [g.sx, g.sy] = toScr(W / 2 + (m[0] / m[2]) * F, H / 2 - (m[1] / m[2]) * F);
    g.sr = (ext * 0.9 * (b.S || 1) * F) / m[2];
    g.cz = m[2];
    /* the whole piece counts for aiming and auto-fire, not just a circle at its middle */
    if (Q) {
      let x0 = 1e9,
        y0 = 1e9,
        x1 = -1e9,
        y1 = -1e9;
      for (let i = 0; i < Q.length; i += 2) {
        x0 = Math.min(x0, Q[i]);
        x1 = Math.max(x1, Q[i]);
        y0 = Math.min(y0, Q[i + 1]);
        y1 = Math.max(y1, Q[i + 1]);
      }
      /* (a thin piece, a missile, gets a little room round it) */
      const pad = Math.max(0, 10 - (x1 - x0)) / 2,
        padY = Math.max(0, 10 - (y1 - y0)) / 2;
      g.rc = [x0 - pad, y0 - padY, x1 + pad, y1 + padY];
    }
  }
}

/** an armour block's faces, as convex quads: its front and back (each an arc in two pieces), its outer and inner
    curves and its two ends */
const SEG_FACES = [
  [0, 1, 3, 2],
  [2, 3, 5, 4],
  [6, 7, 9, 8],
  [8, 9, 11, 10],
  [1, 3, 9, 7],
  [3, 5, 11, 9],
  [0, 2, 8, 6],
  [2, 4, 10, 8],
  [0, 1, 7, 6],
  [4, 5, 11, 10],
];

export function bossDraw() {
  /* (a boss that goes into the water is cut off at its surface) */
  /* (the Leviathan's lagoon, and the War Machine's while it wades: its legs stand in the water) */
  water.on = !!G.boss?.def.sea || (G.boss?.kind === 'warmachine' && (G.boss.wade ?? 0) > 0.02);
  /* (and the Leviathan's hull hides what's behind it) */
  occ.test = G.boss?.kind === 'leviathan' ? levHides() : null;
  try {
    drawBoss();
  } finally {
    water.on = false;
    occ.test = null;
  }
}
function drawBoss() {
  const b = G.boss!,
    dying = b.phase === 'die',
    fade = dying ? Math.max(0, b.dieT / 2.2) : 1;
  const co = b.def.coreAt ? b.def.coreAt(b) : ([0, 0, 0] as V3),
    cc = cs(...bWorld(co[0], co[1], co[2], 0));
  if (cc[2] < NEAR * 2) return;
  const k = (F / cc[2]) * (b.S || 1);
  bossExtras(b, fade);
  const rot = b.rot * b.def.spin,
    rs = b.def.rs,
    BCOL = look.col,
    BCORE = look.core;
  for (const g of b.segs) {
    g.sx = null;
    if (g.gone || g.hide || b.dv === 'under') continue;
    if (b.def.box || b.def.mesh) {
      milSeg(b, g, fade);
      continue;
    }
    const ca = Math.cos(g.a),
      sa = Math.sin(g.a),
      o = segOff(g, b),
      Q = projV(BM.seg.v, (v) => {
        const w = bWorld((v[0] * ca - v[1] * sa) * rs + o[0], (v[0] * sa + v[1] * ca) * rs + o[1], v[2] + o[2], rot);
        return cs(w[0], w[1], w[2]);
      });
    if (Q) {
      const face = (ids: number[]) => {
        ctx.beginPath();
        ids.forEach((j, n) => (n ? ctx.lineTo(Q[j * 2], Q[j * 2 + 1]) : ctx.moveTo(Q[j * 2], Q[j * 2 + 1])));
        ctx.closePath();
      };
      ctx.globalAlpha = fade;
      ctx.fillStyle = shade(BCOL, 0.28);
      face([7, 9, 11, 10, 8, 6]);
      ctx.fill();
      for (const [a1, a2] of [
        [1, 3],
        [3, 5],
        [0, 2],
        [2, 4],
      ]) {
        face([a1, a2, a2 + 6, a1 + 6]);
        ctx.fill();
      }
      /* the face toward you brightens toward its outer edge */
      const fx = (Q[2] + Q[10]) / 2,
        fy = (Q[3] + Q[11]) / 2,
        gx = (Q[0] + Q[8]) / 2,
        gy = (Q[1] + Q[9]) / 2,
        lg = ctx.createLinearGradient(gx, gy, fx, fy);
      lg.addColorStop(0, shade(BCOL, 0.42));
      lg.addColorStop(0.7, shade(BCOL, 0.62));
      lg.addColorStop(1, shade(BCOL, 0.75));
      ctx.fillStyle = lg;
      face([1, 3, 5, 4, 2, 0]);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    strokeQ(Q, BM.seg.e, BCOL, g.hit > 0 ? 3.2 : 2, g.hit > 0 ? 0.9 : 0.3, fade);
    /* (in VR the block is solid too, and flashes white when struck) */
    if (rec.on && Q) {
      const p = rec.parts[rec.parts.length - 1];
      if (p) Object.assign(p, { faces: SEG_FACES, fill: shade(BCOL, 0.55 * fade), flash: Math.max(0, (g.fl ?? 0) / 0.16) * 0.7 });
    }
    const sp = segPos(g, b, 21.5),
      m = cs(...bWorld(sp[0], sp[1], -3 + sp[2], rot));
    if ((g.fl ?? 0) > 0 && Q && m[2] > NEAR) {
      /* hit flash on the struck block */
      const f = g.fl! / 0.16;
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      [1, 3, 5, 4, 2, 0].forEach((j, n) =>
        n ? ctx.lineTo(Q[j * 2], Q[j * 2 + 1]) : ctx.moveTo(Q[j * 2], Q[j * 2 + 1]),
      );
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = f * 0.5;
      ctx.fill();
      const fr = Math.min(150, (11 * F) / m[2]),
        fx = W / 2 + (m[0] / m[2]) * F,
        fy = H / 2 - (m[1] / m[2]) * F;
      ctx.globalAlpha = f * 0.7;
      ctx.drawImage(glow(BCOL), fx - fr, fy - fr, fr * 2, fr * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    if (m[2] > NEAR) {
      [g.sx, g.sy] = toScr(W / 2 + (m[0] / m[2]) * F, H / 2 - (m[1] / m[2]) * F);
      g.sr = (5.5 * rs * (b.S || 1) * F) / m[2];
      g.cz = m[2];
    }
  }
  /* detail on a military boss's turrets and pods, over their solid boxes */
  milOver(b, fade);
  /* a core under the water is out of sight and out of reach */
  if (water.on && (b.dv === 'under' || aboveWater(bWorld(co[0], co[1], co[2], 0)) < 0)) {
    b.core.sx = null;
    return;
  }
  /* the inner ring around the core (Bastion and Reaper) */
  const ro = 9 + b.open * 6;
  if (b.kind === 'bastion' || b.kind === 'reaper')
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + b.rot2;
      const Q = projV(BM.blk.v, (v) => {
        const aa = a + v[0],
          rr = ro + v[1];
        const w = bWorld(Math.cos(aa) * rr, Math.sin(aa) * rr, v[2], 0);
        return cs(w[0], w[1], w[2]);
      });
      strokeQ(Q, BM.blk.e, BCOL, 1.6, 0.25, fade);
    }
  /* the core: an outline while shielded, solid when open */
  const spin = b.t * 0.6,
    cs1 = Math.cos(spin),
    sn1 = Math.sin(spin),
    open = b.open,
    hot = b.core.hit > 0,
    /* a military boss's core hides behind its doors or hatch until it opens */
    hid = b.def.mil ? Math.min(1, 0.15 + open * 1.2) : 1;
  const cr = b.def.cr ?? 1,
    Qc = projV(BM.core.v, (v) => {
    const x = (v[0] * cs1 + v[2] * sn1) * cr,
      z = (-v[0] * sn1 + v[2] * cs1) * cr;
    const w = bWorld(co[0] + x, co[1] + v[1] * cr, co[2] + z, 0);
    return cs(w[0], w[1], w[2]);
  });
  const sx = W / 2 + (cc[0] / cc[2]) * F,
    sy = H / 2 - (cc[1] / cc[2]) * F;
  ctx.globalCompositeOperation = 'lighter';
  const gr = Math.min(130, (6 + open * 8) * k * cr * (hot ? 1.2 : 1));
  ctx.globalAlpha = (0.2 + open * 0.45) * fade * hid;
  ctx.drawImage(glow(BCORE), sx - gr, sy - gr, gr * 2, gr * 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  if (Qc && open > 0.05) {
    const pts: [number, number][] = [];
    for (let i = 0; i < Qc.length; i += 2) pts.push([Qc[i], Qc[i + 1]]);
    const h = hull(pts);
    ctx.beginPath();
    h.forEach((p, n) => (n ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(4, 7 * k * cr));
    rg.addColorStop(0, mixW(BCORE, 0.4));
    rg.addColorStop(0.5, shade(BCORE, 0.7));
    rg.addColorStop(1, shade(BCORE, 0.45));
    ctx.fillStyle = rg;
    ctx.globalAlpha = Math.min(1, open * 1.2) * fade;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  strokeQ(Qc, BM.core.e, BCORE, hot ? 3 : 2, 0.3 + open * 0.5, (0.45 + open * 0.55) * fade * hid);
  /* (in VR the open core is solid: a fan from its centre over every edge, so it reads solid from any side) */
  if (rec.on && Qc && open > 0.05) {
    const p = rec.parts[rec.parts.length - 1];
    if (p) {
      const c = p.v.length;
      p.v = [...p.v, p.v.reduce((s, v) => [s[0] + v[0] / c, s[1] + v[1] / c, s[2] + v[2] / c] as V3, [0, 0, 0] as V3)];
      const faces: number[][] = [];
      for (let i = 0; i < BM.core.e.length; i += 2) faces.push([c, BM.core.e[i], BM.core.e[i + 1]]);
      Object.assign(p, {
        faces,
        fill: shade(BCORE, 0.7 * Math.min(1, open * 1.2) * fade),
        flash: Math.max(0, (b.core.fl ?? 0) / 0.16) * 0.8,
      });
    }
  }
  if ((b.core.fl ?? 0) > 0) {
    const f = b.core.fl! / 0.16,
      fr = Math.min(150, 13 * k);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = f * 0.75;
    ctx.drawImage(glow('#ffffff'), sx - fr * 0.6, sy - fr * 0.6, fr * 1.2, fr * 1.2);
    ctx.drawImage(glow(BCORE), sx - fr, sy - fr, fr * 2, fr * 2);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  if (open > 0.6 && !dying) {
    ctx.strokeStyle = BCORE;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785 + b.t;
      circ(sx + Math.cos(a) * ro * k * 0.85, sy + Math.sin(a) * ro * k * 0.85, 1.5);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  [b.core.sx, b.core.sy] = toScr(sx, sy);
  b.core.sr = 7 * k * cr;
  b.core.cz = cc[2];
}
