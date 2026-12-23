/* Fighters: the friendly strike fighter and the enemy raiders share this airframe. Kept free of game logic so
   the bestiary can draw raiders without the rest of the game. */
import { F, H, HIT, NEAR, W } from '../config';
import { ctx } from '../dom';
import { S } from '../settings';
import type { V3 } from '../types';
import { cs } from './camera';
import { glow } from './canvas';
import { polyPart, rec } from './record';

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
  yaw = 0,
  pitch = 0,
): [number, number] | null {
  const SC = SHIP_SCALE * size,
    cr = Math.cos(roll),
    sr = Math.sin(roll),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cyw = Math.cos(yaw),
    syw = Math.sin(yaw),
    /* a point on the airframe to the world: banked (roll), then nose up or down (pitch), then turned (yaw; in a
       dogfight fighters can point any way, on the rail they all fly down the track) */
    wp = (x: number, y: number, zz: number): V3 => {
      const X1 = x * SC * cr - y * SC * sr,
        Y1 = x * SC * sr + y * SC * cr,
        Z1 = zz * SC,
        Y2 = Y1 * cp + Z1 * sp,
        Z2 = -Y1 * sp + Z1 * cp;
      return [cx + X1 * cyw + Z2 * syw, cy + Y2, z - X1 * syw + Z2 * cyw];
    },
    P = PTS.map(([x, y, zz]) => proj(wp(x, y, zz)));
  const c = proj([cx, cy, z]);
  /* (in VR you can turn your head and see what's behind) */
  if (!c && !rec.on) return null;
  if (rec.on) {
    /* recording for the Three.js look: the hull, wings, canards and fins as solid crystal panels, the canopy,
       keel and missiles as lines, and a glowing heart in each afterburner */
    const V = PTS.map(([x, y, zz]) => cs(...wp(x, y, zz))),
      hot = look.line === HIT,
      /* (its own colour rather than the pale line, no glow, and dimmer far off: close-packed pale lines burn out to white) */
      col = hot ? look.line : look.halo,
      k = Math.max(0.4, Math.min(0.85, 40 / Math.max(1, V[0][2])));
    for (const r of [false, true]) {
      for (const [loop] of LOOPS) {
        const v = loop.map((n) => V[IX[mir(n, r)]]),
          e: number[] = [];
        v.forEach((_, i) => e.push(i, (i + 1) % v.length));
        rec.parts.push({ v, e, col, lw: 1, k, quiet: 1, solid: true, hot, faces: [v.map((_, i) => i)], fill: look.hull });
      }
      for (const l of LINES) rec.parts.push(polyPart(l.map((n) => V[IX[mir(n, r)]]), col, 0.8, { hot, k: k * 0.8, quiet: 1 }));
    }
    for (const n of ['n', 'nR']) rec.parts.push({ v: [], e: [], col: look.flare, lw: 1, solid: false, core: { at: V[IX[n]], r: 0.35 * SC } });
    return c;
  }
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
