/* Drawing the boss. The parts you can shoot (armour blocks, the open core) are solid fluorescent;
   everything else is outline. */
import { drawWhite } from './whiteout';
import { drawQueen } from './hiveQueen';
import { drawWormBoss, throatShut } from './worm';
import { drawIce } from './ice';
import { drawMatronBoss, drawNightBoss } from './ark';
import { drawBastion } from './bossBastion';
import { levBeam, levFar, levHides, levStands } from './bossLev';
import { drawGunship } from './bossGunship';
import { drawGyre } from './bossGyre';
import { drawWar } from './bossWar';
import { warLens } from '../game/warShape';
import { drawIronclad } from './bossIron';
import { drawHydra } from './bossHydra';
import { CLOUD_T } from '../game/bastionShape';
import { drawCloud, drawNuke } from './nuke';
import { drawKraken } from './bossKraken';
import { drawReaper } from './bossReaper';
import { drawSpider } from './bossSpider';
import { hidden } from '../game/bossBody';
import { spiderLens } from '../game/spiderShape';
import { F, H, HIT, NEAR, W } from '../config';
import { ctx } from '../dom';
import { isTread, bLocal, boxMesh, bWorld, look, segPos } from '../game/bossShape';
import { mixW, shade } from '../settings';
import { G } from '../state';
import type { Boss, BossSeg, Mesh3, V3 } from '../types';
import { C, cs, toScr } from './camera';
import { glow } from './canvas';
import { ico, type Mesh } from './meshes';
import { circ } from './shapes';
import { aboveWater, bLines, flushLayers, layers, paint, plates, projV, strokeQ, water, occ } from './bossKit';
import { heart } from './solid';
import { milExtras } from './bossMil';
import { drawCrow } from './bossCrow';
import { drawVesper } from './bossVesper';
import { vesperLens, V_LASER } from '../game/vesperShape';
import { milOver } from './bossMil';
import { rec } from './record';

/** boss meshes: an armour block and the crystal core */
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
  const core = ico(7, 0.2, 99),
    n = core.v.length;
  core.v.push([0, 0, 0]);
  for (let i = 0; i < 12; i++) core.e.push(i, n);
  return { seg, core };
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
  const C1 = look.col;
  if (b.kind === 'vesper') {
    drawVesper(b, fade);
    levBeam(b, fade, vesperLens(b), V_LASER);
  } else if (b.kind === 'nightfall') drawNightBoss(b, fade);
  else if (b.kind === 'matriarch') drawMatronBoss(b, fade);
  else if (b.kind === 'stormcrow') drawCrow(b, fade);
  else if (milExtras(b, fade)) {
    /* (the military bosses draw themselves: bossMil.ts) */
  } else if (b.kind === 'bastion') drawBastion(b, fade);
  else if (b.kind === 'warmachine') {
    drawWar(b, fade);
    levBeam(b, fade, warLens(b), -1);
  } else if (b.kind === 'ironclad') drawIronclad(b, fade);
  else if (b.kind === 'maw') drawGunship(b, fade);
  else if (b.kind === 'gyre') drawGyre(b, fade);
  else if (b.kind === 'devourer') drawWormBoss(b, fade);
  else if (b.kind === 'icebreaker') drawIce(b, fade);
  else if (b.kind === 'whiteout') drawWhite(b, fade);
  else if (b.kind === 'hivequeen') drawQueen(b, fade);
  else if (b.kind === 'widow') {
    drawSpider(b, fade);
    levBeam(b, fade, spiderLens(b), 13);
  } else if (b.kind === 'hydra') drawHydra(b, fade);
  else if (b.kind === 'kraken') drawKraken(b, fade);
  else drawReaper(b, fade);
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
/** (headset) a boss is hundreds of lines close together, and their glows add up to plain white with every detail lost. So its
    lines have no glow round them, and get finer and dimmer the further off it is, as the carrier's do */
function calmLines(from: number) {
  if (!rec.on) return;
  for (let i = from; i < rec.parts.length; i++) {
    const p = rec.parts[i],
      d = p.v[0] ? Math.hypot(...p.v[0]) : 0;
    if (!p.e.length || p.beam) continue;
    p.quiet = 1;
    p.k = (p.k ?? Math.min(1, 0.6 + p.lw * 0.4)) * Math.max(rec.all ? 0.65 : 0.45, Math.min(1, 60 / Math.max(1, d)));
  }
}
/** the bosses drawn as one solid model, weapons and all: here their weapons only need finding on the screen */
const solid = (b: Boss) => b.kind === 'icebreaker' || b.kind === 'whiteout' || b.kind === 'hivequeen' || b.kind === 'devourer' || b.kind === 'nightfall' || b.kind === 'matriarch' || b.kind === 'stormcrow' || b.kind === 'vesper' || b.kind === 'gyre' || b.kind === 'bastion' || b.kind === 'reaper' || b.kind === 'hydra' || b.kind === 'kraken' || b.kind === 'maw' || b.kind === 'widow' || b.kind === 'ironclad' || b.kind === 'warmachine';
/** what its hull hides from you */
function hides(b: Boss): (p: V3) => boolean {
  const eye = bLocal([C.x, C.y, C.z]);
  return (p) => hidden(b, eye, p);
}
/** where a weapon is on the screen, for aiming at it (nowhere, round the far side of the hull) */
function seat(b: Boss, g: BossSeg) {
  g.rc = null;
  const c = b.def.pos!(g.i, b);
  if (occ.test?.(c)) return;
  const h = b.def.box!(g.i),
    m = cs(...bWorld(c[0], c[1], c[2], 0));
  if (m[2] <= NEAR) return;
  [g.sx, g.sy] = toScr(W / 2 + (m[0] / m[2]) * F, H / 2 - (m[1] / m[2]) * F);
  g.sr = (Math.max(...h) * 0.9 * (b.S || 1) * F) / m[2];
  g.cz = m[2];
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (let k = 0; k < 8; k++) {
    const q = cs(...bWorld(c[0] + (k & 1 ? h[0] : -h[0]), c[1] + (k & 2 ? h[1] : -h[1]), c[2] + (k & 4 ? h[2] : -h[2]), 0));
    if (q[2] < NEAR) return;
    const x = W / 2 + (q[0] / q[2]) * F,
      y = H / 2 - (q[1] / q[2]) * F;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  const px = Math.max(0, 10 - (x1 - x0)) / 2,
    py = Math.max(0, 10 - (y1 - y0)) / 2;
  g.rc = [x0 - px, y0 - py, x1 + px, y1 + py];
}
const EDGES = new WeakMap<number[][], number[]>();
/** a military boss's turret, pod, missile or nozzle: a solid in its own shape (a box unless the boss gives
    one), shaded by how each face meets the light, outlined in neon and in orange when struck */
function milSeg(b: Boss, g: BossSeg, fade: number) {
  g.rc = null;
  /* (an armour piece round the far side of a solid hull: not drawn, and not a target until it comes round) */
  const far = !!occ.test && !rec.on && occ.test(b.def.pos!(g.i, b));
  if (far && !layers.on) return;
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
  /* (the Juggernaut's tracks are drawn with its hull: here only their outline, as they're struck) */
  const own = b.kind === 'juggernaut' && isTread(g.i);
  let E = EDGES.get(M.f);
  if (!E) EDGES.set(M.f, (E = meshEdges(M)));
  if (wet) {
    plates(faces, c, BCOL, fade, { dark: 0.12, lit: 0.42, lw: 1.6 });
  } else if (Q && !rec.on && !own) {
    plates(faces, c, BCOL, fade, { dark: 0.12, lit: 0.42, lw: 1 });
  }
  const edges = E,
    ec = g.hit > 0 ? HIT : BCOL;
  if (!wet && (!own || g.hit > 0)) paint(c, () => strokeQ(Q, edges, ec, 2, 0.3, fade));
  /* (painted, so its near edge shows past the hull, but out of reach) */
  if (far) return;
  /* (in VR the piece is solid too, and tints orange when struck) */
  if (rec.on && Q && !wet && !own) {
    const p = rec.parts[rec.parts.length - 1];
    if (p) Object.assign(p, { faces: M.f, fill: shade(BCOL, 0.55 * fade), flash: fl * 0.5 });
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
    [g.sx, g.sy] = toScr(W / 2 + (m[0] / m[2]) * F, H / 2 - (m[1] / m[2]) * F);
    g.sr = (ext * 0.9 * (b.S || 1) * F) / m[2];
    g.cz = m[2];
    /* the whole piece counts for aiming and auto-fire, not just a circle at its middle */
    if (Q && !V.some((v) => cs(...bWorld(v[0], v[1], v[2], 0))[2] < NEAR)) {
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
  water.on = !!G.boss?.def.sea && G.cut?.film?.k !== 'sink';
  /* (and the Leviathan's hull hides what's behind it) */
  const lev = G.boss?.kind === 'leviathan';
  occ.test = lev ? levHides() : G.af?.bs && G.boss && solid(G.boss) ? hides(G.boss) : null;
  const from = rec.parts.length;
  rec.all = rec.on && !!G.af?.bs;
  layers.on = lev && !rec.on;
  layers.far = layers.on ? levFar() : null;
  layers.tower = layers.on ? levHides(true) : null;
  layers.stands = layers.on ? levStands() : null;
  try {
    drawBoss();
  } finally {
    calmLines(from);
    if (rec.on) rec.boss = rec.parts.slice(from);
    rec.all = false;
    flushLayers();
    layers.on = false;
    water.on = false;
    occ.test = null;
  }
}
function drawBoss() {
  /* (nothing left of it but the cloud) */
  if (G.boss!.cloud != null) {
    const b = G.boss!;
    /* (gone: just the cloud over where it fell) */
    b.core.sx = null;
    for (const g of b.segs) g.sx = null;
    const f = G.af;
    if (f && b.at) drawCloud([b.at[0], f.ground + 0.2, b.at[1]], 0.75 + (b.cloud ?? 0) * 1.1, 0.42, Math.min(1, (CLOUD_T - (b.cloud ?? 0)) / 0.9));
    return;
  }
  if (G.nk && G.nk.t > 0.2) {
    G.boss!.core.sx = null;
    for (const g of G.boss!.segs) g.sx = null;
    return drawNuke();
  }
  const b = G.boss!,
    dying = b.phase === 'die',
    /* (the Bastion stays solid as it falls, then blows up) */
    fade = dying && b.kind !== 'bastion' ? Math.max(0, Math.min(1, b.dieT / (b.sunk != null ? 0.7 : b.kind === 'devourer' ? 0.5 : 2.2))) : 1;
  const co = b.def.coreAt ? b.def.coreAt(b) : ([0, 0, 0] as V3),
    cc = cs(...bWorld(co[0], co[1], co[2], 0));
  /* (in the open its middle can be behind you while its bow is still ahead, and nothing's a target until it's drawn) */
  const wide = !!G.af?.bs;
  if (wide) for (const g of [...b.segs, b.core]) g.sx = null;
  if (!rec.all && cc[2] < (wide ? -80 * (b.S || 1) : NEAR * 2)) return;
  const k = (F / Math.max(NEAR * 2, cc[2])) * (b.S || 1);
  const BCORE = look.core;
  const coreNow = () => {
    const ro = 9 + b.open * 6;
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
    const gr = Math.min(130, (6 + open * 8) * k * cr);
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
    strokeQ(Qc, BM.core.e, hot ? HIT : BCORE, 2, 0.3 + open * 0.5, (0.45 + open * 0.55) * fade * hid);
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
          flash: Math.max(0, (b.core.fl ?? 0) / 0.16) * 0.5,
        });
      }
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
  };
  /* (a core sorted in among the faces of its hull is covered by whatever of the hull is nearer) */
  const shut = (b.kind === 'devourer' && (!b.wm || throatShut(b))) || (b.kind === 'gyre' && !!b.orb) || (b.kind === 'warmachine' && b.open < 0.05) || (b.kind === 'bastion' && !!b.core.gone),
    inside = !rec.on && solid(b) && !shut && cc[2] > NEAR * 2;
  heart.item = inside ? { d: cc[2] - 6 * (b.def.cr ?? 1) * (b.S || 1), draw: coreNow } : null;
  bossExtras(b, fade);
  const rot = b.rot * b.def.spin,
    rs = b.def.rs,
    BCOL = look.col;
  for (const g of b.segs) {
    g.sx = null;
    if (g.gone || g.hide || b.dv === 'under') continue;
    if (solid(b)) {
      seat(b, g);
      continue;
    }
    if (b.def.box || b.def.mesh) {
      milSeg(b, g, fade);
      continue;
    }
    const ca = Math.cos(g.a),
      sa = Math.sin(g.a),
      Q = projV(BM.seg.v, (v) => {
        const w = bWorld((v[0] * ca - v[1] * sa) * rs, (v[0] * sa + v[1] * ca) * rs, v[2], rot);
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
    strokeQ(Q, BM.seg.e, g.hit > 0 ? HIT : BCOL, 2, 0.3, fade);
    /* (in VR the block is solid too, and tints orange when struck) */
    if (rec.on && Q) {
      const p = rec.parts[rec.parts.length - 1];
      if (p) Object.assign(p, { faces: SEG_FACES, fill: shade(BCOL, 0.55 * fade), flash: Math.max(0, (g.fl ?? 0) / 0.16) * 0.5 });
    }
    const sp = segPos(g, b, 21.5),
      m = cs(...bWorld(sp[0], sp[1], -3 + sp[2], rot));
    if (m[2] > NEAR) {
      [g.sx, g.sy] = toScr(W / 2 + (m[0] / m[2]) * F, H / 2 - (m[1] / m[2]) * F);
      g.sr = (5.5 * rs * (b.S || 1) * F) / m[2];
      g.cz = m[2];
    }
  }
  /* detail on a military boss's turrets and pods, over their solid boxes */
  milOver(b, fade);
  flushLayers();
  /* a core under the water is out of sight and out of reach */
  if (water.on && (b.dv === 'under' || aboveWater(bWorld(co[0], co[1], co[2], 0)) < 0)) {
    b.core.sx = null;
    return;
  }
  /* (in the open: weapons round the far side of its hull are out of reach, in VR too, and so is a core behind its tower) */
  if (wide && rec.on && occ.test) for (const g of b.segs) if (g.sx != null && occ.test(b.def.pos!(g.i, b))) g.sx = null;
  if (wide && (cc[2] < NEAR * 2 || occ.test?.(co))) return;
  /* (the Devourer's throat, under the sand) */
  if (b.kind === 'devourer' && (!b.wm || throatShut(b))) {
    b.core.sx = null;
    return;
  }
  /* (the Gyre, with its plates shut over it) */
  if (b.kind === 'gyre' && b.orb) {
    b.core.sx = null;
    return;
  }
  /* (the War Machine's, behind the doors in its chest) */
  if (b.kind === 'warmachine' && b.open < 0.05) {
    b.core.sx = null;
    return;
  }
  /* (the Bastion, fighting on without its reactor) */
  if (b.kind === 'bastion' && b.core.gone) {
    b.core.sx = null;
    return;
  }
  /* (already in among its hull, if it's all one model) */
  if (heart.item || !inside) coreNow();
  heart.item = null;
  const cr = b.def.cr ?? 1;
  [b.core.sx, b.core.sy] = toScr(W / 2 + (cc[0] / cc[2]) * F, H / 2 - (cc[1] / cc[2]) * F);
  b.core.sr = 7 * k * cr;
  b.core.cz = cc[2];
}
