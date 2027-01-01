/* Drawing the forcefield gates (game/gate.ts) into the landscape's paint queue, so the VR view draws them too:
   the pane's outline and hexagonal lattice, shimmering and flickering more as it weakens, its white cracks, the
   two generators with arcs of force into the pane's edges, and after it breaks, its glass flying apart. */
import { RING_SEE } from '../level/gate';
import { F, FAR, H, HIT, NEAR, W } from '../config';
import { X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Gate, GatePylon, V3 } from '../types';
import { GATE_COL, PYL_COL } from '../game/gate';
import { C, cs, toScr } from './camera';
import { Solid } from './solid';
import { queue, type Line } from './world';

/** a regular octahedron's corners and edges, for the generators */
const OCT: V3[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ],
  OCT_E = [0, 2, 0, 3, 0, 4, 0, 5, 1, 2, 1, 3, 1, 4, 1, 5, 2, 4, 2, 5, 3, 4, 3, 5];

/** place a target on the screen: its centre, size and depth */
function onScreen(o: Gate | GatePylon, c: V3, r: number, dz = 0) {
  if (c[2] <= NEAR * 2) return;
  [o.sx, o.sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
  o.sr = Math.max(10, (r * F) / c[2]);
  o.cz = c[2] + dz;
}

function pylon(g: Gate, y: GatePylon, P: (u: number, v: number, dz?: number) => V3, t: number) {
  const lines: Line[] = [],
    dim: Line[] = [],
    ln = (to: Line[], a: V3, b: V3, k = 1) => to.push([a, b, k]);
  /* an open-range generator stands on a lattice tower */
  if (g.open && !g.ring) {
    const u0 = y.u - 0.9,
      u1 = y.u + 0.9;
    ln(dim, P(u0, g.bot), P(u0, g.top + 2));
    ln(dim, P(u1, g.bot), P(u1, g.top + 2));
    for (let v = g.bot, i = 0; v < g.top + 2; v += 2.4, i++) ln(dim, P(i % 2 ? u0 : u1, v), P(i % 2 ? u1 : u0, v + 2.4), 0.7);
  }
  if (y.down != null) {
    /* destroyed: a slumped, dark wreck that sparks for a while */
    const s = 1.3,
      a = 0.9;
    for (let i = 0; i < OCT_E.length; i += 2) {
      const p = OCT[OCT_E[i]],
        q = OCT[OCT_E[i + 1]],
        w = (r: V3) => P(y.u + (r[0] * Math.cos(a) - r[1] * Math.sin(a)) * s, y.v - 1.2 + (r[0] * Math.sin(a) + r[1] * Math.cos(a)) * s * 0.6, r[2] * s);
      ln(dim, w(p), w(q), 0.5);
    }
    return { lines: [] as Line[], dim, nodes: y.down < 1.5 && Math.random() < 0.5 ? [P(y.u, y.v - 1)] : [] };
  }
  /* a spinning generator, flashing when hit */
  const s = g.ring ? 2.7 : 1.5,
    a = t * 1.6 * y.side;
  for (let i = 0; i < OCT_E.length; i += 2) {
    const p = OCT[OCT_E[i]],
      q = OCT[OCT_E[i + 1]],
      w = (r: V3) => P(y.u + (r[0] * Math.cos(a) + r[2] * Math.sin(a)) * s, y.v + r[1] * s * 1.3, (-r[0] * Math.sin(a) + r[2] * Math.cos(a)) * s);
    ln(lines, w(p), w(q));
  }
  /* arcs of force from it into the pane's edge, flickering */
  if (!g.gone && g.ring)
    for (const d of [-1, 1]) {
      /* (round the rim, either way, to the field's edge) */
      const a0 = Math.atan2(y.v, y.u);
      let prev = P(y.u, y.v);
      for (let i = 1; i <= 5; i++) {
        const b = a0 + d * i * 0.09,
          r = g.hw + (Math.random() - 0.5) * 1.6,
          nq = P(Math.cos(b) * r, Math.sin(b) * r);
        ln(lines, prev, nq, 0.8);
        prev = nq;
      }
    }
  else if (!g.gone) {
    const edge = y.side * g.hw;
    for (let k = 0; k < 2; k++) {
      let prev = P(y.u, y.v);
      for (let i = 1; i <= 5; i++) {
        const f = i / 5,
          u = y.u + (edge - y.u) * f,
          v = y.v + (Math.random() - 0.5) * 1.4 * (1 - Math.abs(f - 0.5) * 2) + (k ? 2 : -2) * f,
          nq = P(u, v);
        ln(lines, prev, nq, 0.8);
        prev = nq;
      }
    }
  }
  return { lines, dim, nodes: [P(y.u, y.v)] };
}

/** queue every gate in view */
export function queueGates() {
  const t = performance.now() / 1000;
  for (const g of G.L.gates) {
    /* (the Hive city's doors draw themselves: hive.ts) */
    if (g.iris) continue;
    g.sx = null;
    for (const y of g.pyl) y.sx = null;
    const dz = g.z - C.z;
    if (dz < -6 || dz > (g.ring ? RING_SEE : FAR)) continue;
    if (g.broke != null && !g.shards?.length) continue;
    const cx = X(g.z),
      cy = Y(g.z),
      P = (u: number, v: number, d = 0): V3 => cs(cx + u, cy + v, g.z + d);
    /* the generators, standing or wrecked */
    for (const y of g.pyl) {
      const p = pylon(g, y, P, t);
      queue({ dz: dz - 0.5, quads: [], lines: p.lines, nodes: p.nodes, col: y.hit > 0 ? HIT : PYL_COL });
      if (p.dim.length) queue({ dz: dz + 0.5, quads: [], lines: p.dim, nodes: [], col: '#8a6a52' });
      if (!y.gone) {
        onScreen(y, P(y.u, y.v), g.ring ? 4.2 : 2.2, -1.5);
        if (g.ring) y.sr = Math.max(17, y.sr!);
      }
    }
    if (g.broke != null) {
      /* flying glass, fading */
      const fade = Math.max(0, 1 - g.broke / 2.4),
        lines: Line[] = [];
      for (const s of g.shards!) {
        const ca = Math.cos(s.a),
          sa = Math.sin(s.a),
          ct = Math.cos(s.tb),
          st = Math.sin(s.tb),
          pts = s.p.map(([u, v]) => {
            const ru = u * ca - v * sa,
              rv = u * sa + v * ca;
            return P(s.u + ru * ct, s.v + rv, s.dz + ru * st);
          });
        for (let i = 0; i < 3; i++) lines.push([pts[i], pts[(i + 1) % 3], fade]);
      }
      queue({ dz, quads: [], lines, nodes: [], col: '#e8dcff' });
      continue;
    }
    /* the pane: its lattice shimmers, and flickers out in patches as it weakens */
    const k = 1 - Math.max(0, g.hp) / g.max,
      lat: Line[] = [];
    for (const [a, b] of g.hex) {
      if (k > 0.2 && Math.random() < k * 0.35) continue;
      const sh = 0.3 + 0.25 * Math.sin(t * 3 + a[0] * 0.35 + a[1] * 0.2);
      lat.push([P(a[0], a[1]), P(b[0], b[1]), S.calm ? 0.4 : sh]);
    }
    const edge: Line[] = [];
    for (let i = 0; i < g.out.length; i++) {
      const a = g.out[i],
        b = g.out[(i + 1) % g.out.length];
      edge.push([P(a[0], a[1]), P(b[0], b[1]), 1]);
    }
    const col = g.hit > 0 ? HIT : GATE_COL;
    queue({ dz, quads: [], lines: lat, nodes: [], col });
    queue({ dz: dz - 0.1, quads: [], lines: edge, nodes: [], col });
    /* the cracks, white */
    if (g.cracks.length) {
      const cr: Line[] = [];
      for (const c of g.cracks)
        for (let i = 1; i < c.length; i++) cr.push([P(c[i - 1][0], c[i - 1][1], -0.05), P(c[i][0], c[i][1], -0.05), 1]);
      queue({ dz: dz - 0.2, quads: [], lines: cr, nodes: [], col: '#ffffff' });
    }
    if (!g.gone) {
      const mid = (g.bot + g.top) / 2;
      onScreen(g, P(0, mid), Math.hypot(g.hw, (g.top - g.bot) / 2) * 0.92);
    }
  }
}

/** the ring itself, a heavy hull with ribs, a cradle for each generator and lamps between them; it stays when its field has gone. Drawn in two
    halves, so what's behind it and in front of it both sit right */
export function ringHull(g: Gate) {
  const x = X(g.z),
    y = Y(g.z),
    N = 30,
    m = new Solid((p) => [x + p[0], y + p[1], g.z + p[2]]),
    at = (i: number, r: number, z: number): V3 => [Math.cos((i / N) * 6.2832) * r, Math.sin((i / N) * 6.2832) * r, z],
    R0 = g.hw + 0.4,
    R1 = g.hw + 4.6;
  for (let i = 0; i < N; i++) {
    /* (0.25 and so on: the generators sit at the top and two thirds of the way down each side) */
    const cradle = [7, 8, 17, 18, 27, 28].includes(i) || [7.5, 17.5, 27.5].some((c) => Math.abs(i + 0.5 - c) < 1),
      r1 = R1 + (cradle ? 1.8 : 0),
      col = cradle ? '#ff3358' : i % 2 ? '#a95cff' : '#a9a2c4',
      mid = at(i + 0.5, (R0 + r1) / 2, 0),
      ds = { dark: 0.12, lit: 0.44 };
    m.face([at(i, R0, -1.6), at(i + 1, R0, -1.6), at(i + 1, r1, -1.1), at(i, r1, -1.1)], mid, col, { ...ds, det: (q) => [[q(0.12, 0.25), q(0.88, 0.25), q(0.88, 0.75), q(0.12, 0.75), q(0.12, 0.25)]] });
    m.face([at(i, R0, -1.6), at(i + 1, R0, -1.6), at(i + 1, R0, 1.6), at(i, R0, 1.6)], mid, col, ds);
    m.face([at(i, r1, -1.1), at(i + 1, r1, -1.1), at(i + 1, r1, 1.1), at(i, r1, 1.1)], mid, col, ds);
    if (i % 5 === 2 && !cradle) m.glow(at(i + 0.5, R1 - 1.6, -1.7), 0.7, g.gone ? '#8a6a52' : '#ffb13d', 0.8);
  }
  /* its generators, alight from as far off as you can shoot them */
  if (!g.gone) for (const q of g.pyl) if (!q.gone) m.glow([q.u, q.v, -3], 3.4 + (S.calm ? 0 : 0.5 * Math.sin(performance.now() / 160)), q.hit > 0 ? HIT : PYL_COL, 1), m.tube([q.u, q.v, -2.6], [q.u, q.v, 1], 2.2, 1.2, 6, q.hit > 0 ? HIT : PYL_COL, { dark: 0.3, lit: 0.6, bias: 3 });
  m.paint();
}
