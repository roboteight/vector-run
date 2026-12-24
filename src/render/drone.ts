/* The Leviathan's drone fighters: a ball cockpit with a round front window, a short pylon out to each side and a
   tall hexagonal wing panel on the end of each, stretched long top to bottom and braced with struts. Hostile red,
   flashing white when hit. Kept free of game logic, like fighter.ts, so the bestiary can draw one too. */
import { F, H, HIT, NEAR, W } from '../config';
import { ctx } from '../dom';
import { S } from '../settings';
import type { V3 } from '../types';
import { cs } from './camera';
import { glow } from './canvas';
import { polyPart, rec } from './record';

const LINE = '#ff5a3d',
  HALO = '#ff2a1a',
  HULL = '#1a0606',
  HOT = HIT;
/** the wing panel, in the plane across the craft (y up, z along): a long hexagon */
const WING: [number, number][] = [
  [4.4, 0],
  [2.6, 1.7],
  [-2.6, 1.7],
  [-4.4, 0],
  [-2.6, -1.7],
  [2.6, -1.7],
];
/** where the wings sit out to each side, and the cockpit's size */
const WX = 2.8,
  BALL = 1.15;
const ring = (n: number, f: (a: number) => V3): V3[] => Array.from({ length: n + 1 }, (_, i) => f((i / n) * 6.283));

/** how big a Screamer is drawn: about 15 tall, bigger than a raider */
export const SCREAMER = 1.75;
/** one drone at (cx, cy, z) in world space, banked by roll; t drives its engine flicker. size scales it */
export function drawDrone(cx: number, cy: number, z: number, roll: number, t: number, hit: boolean, size = 1, yaw?: number, pitch = 0) {
  const cr = Math.cos(roll),
    sr = Math.sin(roll),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cyw = Math.cos(yaw ?? 0),
    syw = Math.sin(yaw ?? 0),
    /* a point on the craft (x across, y up, z along, its front toward -z) to the camera. In a dogfight it can
       point any way (yaw and pitch of its heading, as for the fighters); otherwise it faces you down the track */
    P = (p: V3): V3 => {
      const x = (p[0] * cr - p[1] * sr) * size,
        y = (p[0] * sr + p[1] * cr) * size,
        zz = p[2] * size;
      if (yaw == null) return cs(cx + x, cy + y, z + zz);
      /* (turned round so its front is along its heading, then pitched and turned) */
      const X1 = -x,
        Z1 = -zz,
        Y2 = y * cp + Z1 * sp,
        Z2 = -y * sp + Z1 * cp;
      return cs(cx + X1 * cyw + Z2 * syw, cy + Y2, z - X1 * syw + Z2 * cyw);
    },
    col = hit ? HOT : LINE;
  /* the parts: each wing panel (solid), the frames and struts (lines), the cockpit ball's rings and its window */
  const panels: V3[][] = [],
    lines: V3[][] = [];
  for (const s of [-1, 1]) {
    const x = s * WX,
      outer = WING.map(([y, zz]): V3 => [x, y, zz]),
      inner = WING.map(([y, zz]): V3 => [x + s * 0.05, y * 0.28, zz * 0.28]);
    panels.push(outer);
    lines.push([...outer, outer[0]], [...inner, inner[0]]);
    /* the struts bracing the panel, hub to every corner */
    for (let k = 0; k < 6; k++) lines.push([inner[k], outer[k]]);
    /* the pylon from the ball out to the wing: a slim box */
    lines.push(
      [[s * BALL * 0.85, 0.32, 0], [x, 0.32, 0]],
      [[s * BALL * 0.85, -0.32, 0], [x, -0.32, 0]],
      [[s * BALL * 0.85, 0, 0.32], [x, 0, 0.32]],
    );
  }
  /* the ball: rings round it each way */
  lines.push(
    ring(14, (a): V3 => [Math.cos(a) * BALL, Math.sin(a) * BALL, 0]),
    ring(14, (a): V3 => [0, Math.sin(a) * BALL, Math.cos(a) * BALL]),
    ring(14, (a): V3 => [Math.cos(a) * BALL * 0.95, 0.35, Math.sin(a) * BALL * 0.95]),
    ring(14, (a): V3 => [Math.cos(a) * BALL * 0.95, -0.35, Math.sin(a) * BALL * 0.95]),
  );
  /* the round front window, with its frame spokes */
  const win = ring(8, (a): V3 => [Math.cos(a) * 0.62, Math.sin(a) * 0.62, -BALL * 0.98]);
  lines.push(win);
  for (let k = 0; k < 8; k += 2) lines.push([[0, 0, -BALL * 1.02], win[k]]);
  if (rec.on) {
    /* for the Three.js look: the wing panels solid, the rest as lines, and a glow in the window and engine */
    for (const p of panels) {
      const v = p.map(P),
        e: number[] = [];
      v.forEach((_, i) => e.push(i, (i + 1) % v.length));
      rec.parts.push({ v, e, col, lw: 1, solid: true, hot: hit });
    }
    for (const l of lines) rec.parts.push(polyPart(l.map(P), col, 0.8, { hot: hit }));
    rec.parts.push({ v: [], e: [], col: '#ffb070', lw: 1, solid: false, core: { at: P([0, 0, BALL * 0.9]), r: 0.4 * size } });
    return;
  }
  const scr = (c: V3) => (c[2] > NEAR ? ([W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F] as const) : null),
    mid = P([0, 0, 0]);
  if (mid[2] < NEAR * 2) return;
  const k = F / mid[2],
    lw = Math.min(2.4, 0.7 + k * 0.03);
  /* the dark panels and ball first, so it reads as solid */
  ctx.beginPath();
  for (const p of panels) {
    const q = p.map((v) => scr(P(v)));
    if (q.some((v) => !v)) continue;
    q.forEach((v, i) => (i ? ctx.lineTo(v![0], v![1]) : ctx.moveTo(v![0], v![1])));
    ctx.closePath();
  }
  const c0 = scr(mid);
  if (c0) {
    ctx.moveTo(c0[0] + BALL * size * k, c0[1]);
    ctx.arc(c0[0], c0[1], BALL * size * k, 0, 6.283);
  }
  ctx.fillStyle = hit ? '#5a1a1a' : HULL;
  ctx.globalAlpha = 0.9;
  ctx.fill('nonzero');
  /* every line, with a halo */
  ctx.beginPath();
  for (const l of [...panels.map((p) => [...p, p[0]]), ...lines]) {
    const q = l.map((v) => scr(P(v)));
    for (let i = 1; i < q.length; i++) {
      const a = q[i - 1],
        b = q[i];
      if (!a || !b) continue;
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
    }
  }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = HALO;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = lw * 3.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = col;
  ctx.lineWidth = lw;
  ctx.stroke();
  /* a hot glow in the window, flickering, and the engine at the back */
  ctx.globalCompositeOperation = 'lighter';
  const fl = S.calm ? 1 : 0.8 + 0.2 * Math.sin(t * 31),
    w = scr(P([0, 0, -BALL])),
    r = Math.min(26, k * 0.7 * size) * fl;
  if (w) {
    ctx.globalAlpha = 0.7;
    ctx.drawImage(glow('#ffb070'), w[0] - r, w[1] - r, r * 2, r * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

/** a lift fan torn off the Leviathan, tumbling through the air at you (world space): a short thick drum, its
    casing round the outside, a face at each end with a rim, an inner ring and the hub, and the blades spinning
    inside, seen through both faces. Shared by the flat view and the headset */
/** how wide a turbine thrown at you is (its rim's radius) */
export const FAN_THROWN = 8;
export function fanShape(b: { x: number; y: number; z: number; t: number }, R = FAN_THROWN, D = 5) {
  const q = b.t * 1.6,
    p = b.t * 2.7,
    u: V3 = [Math.cos(q), Math.sin(q), 0],
    v: V3 = [-Math.sin(q) * Math.cos(p), Math.cos(q) * Math.cos(p), Math.sin(p)],
    /* its axis, through the hub */
    n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
    at = (a: number, r: number, d: number): V3 => [
      b.x + (Math.cos(a) * u[0] + Math.sin(a) * v[0]) * r + n[0] * d,
      b.y + (Math.cos(a) * u[1] + Math.sin(a) * v[1]) * r + n[1] * d,
      b.z + (Math.cos(a) * u[2] + Math.sin(a) * v[2]) * r + n[2] * d,
    ],
    N = 14,
    face = (d: number) => {
      const spokes: [V3, V3][] = [];
      for (let k = 0; k < 7; k++) {
        const a = b.t * 14 + (k * 6.283) / 7;
        spokes.push([at(a, R * 0.2, d * 0.6), at(a + 0.35, R * 0.8, d * 0.6)]);
      }
      return {
        rim: ring(N, (a) => at(a, R, d)),
        inner: ring(N, (a) => at(a, R * 0.82, d)),
        hub: ring(8, (a) => at(a, R * 0.2, d * 0.9)),
        mid: at(0, 0, d),
        spokes,
      };
    },
    faces = [face(D / 2), face(-D / 2)],
    /* the casing: a band of panels round the outside, with a seam ring round its middle */
    sides: V3[][] = [];
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * 6.283,
      a1 = ((i + 1) / N) * 6.283;
    sides.push([at(a0, R, D / 2), at(a1, R, D / 2), at(a1, R, -D / 2), at(a0, R, -D / 2)]);
  }
  return { faces, sides, seam: ring(N, (a) => at(a, R * 1.04, 0)), mid: [b.x, b.y, b.z] as V3 };
}
