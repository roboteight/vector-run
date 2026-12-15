/* Drawing support from base: the friendly fighters, and the satellite strike's targeting beam and the beam itself. */
import { F, GUN, H, NEAR, W } from '../config';
import { ctx } from '../dom';
import { X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { V3 } from '../types';
import { ALLY, SAT_LOCK, satFront } from '../game/support';
import { CHEST_FALL, chestAt } from '../game/special';
import { cs, seg2 } from './camera';
import { glow } from './canvas';
import { boom } from './fx';

/** a friendly strike fighter, seen from behind (x right, y up, z forward): a needle nose and raised canopy,
    canards, cranked wings with a sawtooth trailing edge, twin canted tail fins, twin engines and a missile under
    each wing. Built for the left half and mirrored. */
const HALF: Record<string, V3> = {
  nose: [0, 0, 5.4],
  can0: [0, 0.75, 1.9],
  can1: [0, 0.6, 0.1],
  spine: [0, 0.45, -1.6],
  belly: [0, -0.55, 0.4],
  tail: [0, 0.1, -2.6],
  side0: [-0.55, 0.05, 2.6],
  side1: [-0.85, 0, 0.6],
  side2: [-0.95, -0.05, -2.5],
  cd0: [-0.6, 0.05, 2.7],
  cd1: [-1.9, 0.1, 1.8],
  cd2: [-0.75, 0.05, 1.6],
  w0: [-0.9, 0, 0.5],
  w1: [-2.6, -0.15, -0.9],
  w2: [-4.6, -0.4, -1.7],
  w3: [-4.7, -0.4, -2.3],
  w4: [-3.3, -0.25, -1.9],
  w5: [-2.6, -0.2, -2.5],
  w6: [-0.95, -0.05, -2.3],
  f0: [-0.7, 0.05, -1.0],
  f1: [-1.75, 2.0, -2.2],
  f2: [-1.9, 2.0, -2.8],
  f3: [-0.9, 0.05, -2.6],
  m0: [-2.4, -0.55, 0.4],
  m1: [-2.4, -0.55, -1.5],
  n: [-0.48, -0.1, -2.7],
};
const NAMES = Object.keys(HALF),
  /* each named point, and its mirror on the right where it has one */
  PTS: V3[] = [],
  IX: Record<string, number> = {};
for (const n of NAMES) {
  IX[n] = PTS.length;
  PTS.push(HALF[n]);
  if (HALF[n][0] !== 0) {
    IX[n + 'R'] = PTS.length;
    PTS.push([-HALF[n][0], HALF[n][1], HALF[n][2]]);
  }
}
/** the outline of each part as a closed loop of point names (L-side; each is drawn mirrored too unless it is
    on the centre line) */
const LOOPS: [string[], boolean][] = [
  [['nose', 'side0', 'side1', 'side2', 'tail'], true],
  [['side0', 'cd0', 'cd1', 'cd2'], true],
  [['w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6'], true],
  [['f0', 'f1', 'f2', 'f3'], true],
];
/** extra lines: the canopy, spine and belly keel, the missiles */
const LINES: string[][] = [
  ['nose', 'can0', 'can1', 'spine', 'tail'],
  ['side0', 'can0'],
  ['side1', 'can1'],
  ['nose', 'belly', 'tail'],
  ['m0', 'm1'],
  ['w1', 'w5'],
];
const SHIP_SCALE = 1.15;
const mir = (n: string, r: boolean) => (r && HALF[n][0] !== 0 ? n + 'R' : n);

const proj = (p: V3): [number, number] | null => {
  const c = cs(p[0], p[1], p[2]);
  return c[2] < NEAR ? null : [W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F];
};

/** how a fighter is painted: its neon lines and their glow, the hull, the afterburner flare and core, and the
    wingtip lights */
export interface FighterLook {
  line: string;
  halo: string;
  hull: string;
  flare: string;
  core: string;
  tip: string;
}
export const ALLY_LOOK: FighterLook = { line: ALLY, halo: GUN, hull: '#04121a', flare: GUN, core: '#ff9a3d', tip: '#ff3b3b' };

/** draw one fighter flying down the track at (cx, cy, z) in world space, banked by roll; t and seed drive the
    flicker and the blinking. Returns where its centre is on screen, or null if it's behind you */
export function drawFighter(
  cx: number,
  cy: number,
  z: number,
  roll: number,
  t: number,
  seed: number,
  look: FighterLook,
  size = 1,
): [number, number] | null {
  const SC = SHIP_SCALE * size,
    cr = Math.cos(roll),
    sr = Math.sin(roll),
    P = PTS.map(([x, y, zz]) => {
      const X1 = x * SC,
        Y1 = y * SC;
      return proj([cx + X1 * cr - Y1 * sr, cy + X1 * sr + Y1 * cr, z + zz * SC]);
    });
  const c = proj([cx, cy, z]);
  if (!c) return null;
  const k = F / Math.max(NEAR, cs(cx, cy, z)[2]),
    lw = Math.min(2.4, 0.7 + k * 0.025),
    fl = S.calm ? 1 : 0.8 + 0.2 * Math.sin(t * 37 + seed * 9);
  /* the dark hull first, so the craft reads as solid, not a paper outline */
  ctx.beginPath();
  for (const [loop] of LOOPS)
    for (const r of [false, true]) {
      const pts = loop.map((n) => P[IX[mir(n, r)]]);
      if (pts.some((p) => !p)) continue;
      pts.forEach((p, i) => (i ? ctx.lineTo(p![0], p![1]) : ctx.moveTo(p![0], p![1])));
      ctx.closePath();
    }
  ctx.fillStyle = look.hull;
  ctx.globalAlpha = 0.9;
  ctx.fill('nonzero');
  ctx.globalAlpha = 1;
  /* every line: the loops and the details, both sides */
  ctx.beginPath();
  const line = (names: string[], closed: boolean, r: boolean) => {
    const pts = names.map((n) => P[IX[mir(n, r)]]);
    for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length];
      if (!a || !b) continue;
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
    }
  };
  for (const r of [false, true]) {
    for (const [loop] of LOOPS) line(loop, true, r);
    for (const l of LINES) line(l, false, r);
  }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = look.halo;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = lw * 3.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = look.line;
  ctx.lineWidth = lw;
  ctx.stroke();
  /* twin afterburners: a hot core in a flare */
  ctx.globalCompositeOperation = 'lighter';
  for (const n of ['n', 'nR']) {
    const e = P[IX[n]];
    if (!e) continue;
    const r = Math.min(34, k * 0.9) * fl;
    ctx.globalAlpha = 0.65;
    ctx.drawImage(glow(look.flare), e[0] - r, e[1] - r, r * 2, r * 2);
    ctx.globalAlpha = 0.9;
    ctx.drawImage(glow(look.core), e[0] - r * 0.45, e[1] - r * 0.45, r * 0.9, r * 0.9);
  }
  /* lights blinking at the wingtips */
  if (S.calm || Math.sin(t * 5 + seed) > 0)
    for (const n of ['w3', 'w3R']) {
      const e = P[IX[n]];
      if (!e) continue;
      const r = Math.min(14, 3 + k * 0.25);
      ctx.globalAlpha = 0.95;
      ctx.drawImage(glow(look.tip), e[0] - r, e[1] - r, r * 2, r * 2);
    }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  return c;
}

/** friendlies in a dogfight, chasing the raiders round you (and any going down in flames) */
export function drawDog() {
  const d = G.dog;
  if (!d) return;
  for (const s of d.ships) {
    const z = G.z + s.dz;
    if (s.dz < 2) {
      s.sx = null;
      continue;
    }
    const c = drawFighter(X(z) + s.x, Y(z) + s.y, z, s.ang, d.t, s.seed, ALLY_LOOK);
    s.sx = c ? c[0] : null;
    s.sy = c ? c[1] : undefined;
  }
}

export function drawWing() {
  const w = G.wing;
  if (!w) return;
  for (const s of w.ships) {
    const z = G.z + s.dz,
      /* bank into the sway */
      c = drawFighter(X(z) + s.x, Y(z) + s.y, z, Math.sin(w.t * 0.72 + s.fx) * 0.25, w.t, s.fx, ALLY_LOOK);
    s.sx = c ? c[0] : null;
    s.sy = c ? c[1] : undefined;
  }
}

/** the satellite strike: a thin targeting beam while it locks on, then a column of light sweeping down the track */
export function drawSat() {
  const s = G.sat;
  if (!s) return;
  const front = satFront();
  ctx.globalCompositeOperation = 'lighter';
  if (front == null) {
    /* targeting: a flickering thin line from the sky onto the track ahead, with a closing ring where it lands */
    const z = G.z + 40,
      foot = proj([X(z), Y(z) - 6, z]),
      sky = proj([X(z), Y(z) + 400, z]);
    if (foot && sky) {
      const u = s.t / SAT_LOCK,
        fl = S.calm ? 1 : 0.6 + 0.4 * Math.sin(s.t * 40);
      ctx.globalAlpha = 0.8 * fl;
      ctx.strokeStyle = '#ff5a5a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sky[0], Math.max(-10, sky[1]));
      ctx.lineTo(foot[0], foot[1]);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(foot[0], foot[1], 60 * (1 - u) + 8, (60 * (1 - u) + 8) * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    const fade = Math.min(1, (SAT_LOCK + 2.5 - s.t) / 0.5),
      z = front,
      foot = proj([X(z), Y(z) - 6, z]),
      sky = proj([X(z), Y(z) + 400, z]);
    if (foot && sky) {
      const k = F / Math.max(NEAR, cs(X(z), Y(z), z)[2]),
        wd = Math.max(10, k * 7);
      /* the column: a wide soft glow, then a white-hot core */
      const g = ctx.createLinearGradient(foot[0] - wd, 0, foot[0] + wd, 0);
      g.addColorStop(0, '#2ee8ff00');
      g.addColorStop(0.5, '#bff8ffcc');
      g.addColorStop(1, '#2ee8ff00');
      ctx.globalAlpha = fade;
      ctx.fillStyle = g;
      ctx.fillRect(foot[0] - wd, Math.max(-10, sky[1]), wd * 2, foot[1] - Math.max(-10, sky[1]));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, wd * 0.25);
      ctx.beginPath();
      ctx.moveTo(foot[0], Math.max(-10, sky[1]));
      ctx.lineTo(foot[0], foot[1]);
      ctx.stroke();
      /* where it hits the ground, throwing up fire as it goes */
      if (s.t > s.fx) {
        s.fx = s.t + 0.09;
        boom(foot[0] + (Math.random() - 0.5) * wd, foot[1], Math.min(50, wd * 1.5), '#ffb36b', false);
      }
      const r = Math.min(160, wd * 3.2);
      ctx.drawImage(glow('#bff8ff'), foot[0] - r, foot[1] - r * 0.6, r * 2, r * 1.2);
      /* a scorched glowing trail back toward you */
      const near = proj([X(G.z + 12), Y(G.z + 12) - 6, G.z + 12]);
      if (near) {
        ctx.globalAlpha = fade * 0.5;
        ctx.strokeStyle = '#ff9a3d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(near[0], near[1]);
        ctx.lineTo(foot[0], foot[1]);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

/* ---------- the ARMED supply drop: a gold wireframe ammo chest under a cyan parachute ---------- */
export function drawChest() {
  const c = G.chest;
  if (!c) return;
  const [d, h] = chestAt(c.t),
    z = G.z + d,
    ox = X(z),
    oy = Y(z) + h,
    spin = c.t < CHEST_FALL ? Math.sin(c.t * 2.2) * 0.5 : 0,
    cy = Math.cos(spin),
    sy = Math.sin(spin),
    /* a point on the chest, in its own frame (x across, y up, z along the track) */
    P = (x: number, y: number, w: number): V3 => cs(ox + x * cy - w * sy, oy + y, z + x * sy + w * cy),
    A = 1.7,
    B = 1.1,
    D = 1.2,
    box: V3[] = [];
  for (const y of [-B, B]) for (const [x, w] of [[-A, -D], [A, -D], [A, D], [-A, D]]) box.push(P(x, y, w));
  const lines = (col: string, pairs: [V3, V3][], al = 1, lw = 2) => {
    ctx.beginPath();
    for (const [a, b] of pairs) seg2(a, b);
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.3 * al;
    ctx.lineWidth = lw * 3;
    ctx.stroke();
    ctx.globalAlpha = al;
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.6 * al;
    ctx.lineWidth = lw * 0.4;
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  const E: [V3, V3][] = [];
  for (let i = 0; i < 4; i++) E.push([box[i], box[(i + 1) % 4]], [box[i + 4], box[((i + 1) % 4) + 4]], [box[i], box[i + 4]]);
  /* the lid line round the front and sides, and metal bands over the top and down the back */
  E.push([P(-A, B * 0.55, -D), P(A, B * 0.55, -D)], [P(A, B * 0.55, -D), P(A, B * 0.55, D)], [P(-A, B * 0.55, -D), P(-A, B * 0.55, D)]);
  for (const x of [-A * 0.55, A * 0.55]) E.push([P(x, B, -D), P(x, B, D)], [P(x, B, D), P(x, -B, D)]);
  lines(ECOL_GOLD, E);
  /* AMMO stencilled across the front, the face that comes at you */
  const L: [V3, V3][] = [],
    lw = 0.62,
    gap = 0.16,
    lh = 1.15,
    x0 = -(4 * lw + 3 * gap) / 2,
    y0 = -B + 0.25,
    f = -D - 0.02;
  STENCIL.forEach((g, i) => {
    const ax = x0 + i * (lw + gap);
    for (let k = 0; k + 3 < g.length; k += 2)
      if (g[k] >= 0 && g[k + 2] >= 0) L.push([P(ax + g[k] * lw, y0 + g[k + 1] * lh, f), P(ax + g[k + 2] * lw, y0 + g[k + 3] * lh, f)]);
  });
  lines(GUN, L, 1, 2.2);
  /* the parachute: a domed canopy on lines to the chest's top corners, folding away once it lands */
  const fold = Math.max(0, Math.min(1, (c.t - CHEST_FALL) / 0.6));
  if (fold < 1) {
    const top = 6.5 - fold * 4,
      R = 4.2 * (1 - fold * 0.7),
      N = 8,
      ring: V3[] = [],
      mid: V3[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      ring.push(P(Math.cos(a) * R, B + top, Math.sin(a) * R));
      mid.push(P(Math.cos(a) * R * 0.62, B + top + 1.6, Math.sin(a) * R * 0.62));
    }
    const apex = P(0, B + top + 2.3, 0),
      Q: [V3, V3][] = [];
    for (let i = 0; i < N; i++) Q.push([ring[i], ring[(i + 1) % N]], [mid[i], mid[(i + 1) % N]], [ring[i], mid[i]], [mid[i], apex]);
    for (const [k, i] of [[0, 1], [1, 3], [2, 5], [3, 7]]) Q.push([box[k + 4], ring[i]]);
    lines(GUN, Q, 1 - fold);
  }
}
const ECOL_GOLD = '#ffd23d';
/** the letters A, M, M, O as polylines in a unit box (x across, y up); -1, -1 lifts the pen */
const LA = [0, 0, 0.5, 1, 1, 0, -1, -1, 0.22, 0.42, 0.78, 0.42],
  LM = [0, 0, 0, 1, 0.5, 0.45, 1, 1, 1, 0],
  LO = [0.22, 0, 0.78, 0, 1, 0.22, 1, 0.78, 0.78, 1, 0.22, 1, 0, 0.78, 0, 0.22, 0.22, 0];
const STENCIL = [LA, LM, LM, LO];
