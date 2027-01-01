/* The enemy's fighters, solid and in detail: the Raider, a hooked strike jet with forward-swept wings, and the Dart ship, a one-shot arrowhead with an
   engine. Kept free of game logic, so the model viewer can draw them too. */
import { ECOL } from '../config';
import { S } from '../settings';
import type { V3 } from '../types';
import { skin } from './bossGunship';
import { cs } from './camera';
import { rec } from './record';
import { dets, louvres, piping, seams, Solid } from './solid';

const STEEL = '#b4c6d8',
  AMBER = '#ffb02e',
  GLASS = '#ffd98a',
  FIRE = '#ff5a2a';
/** a six-sided slice: along, half width, bottom, top */
const slice = ([z, w, y0, y1]: number[]): V3[] => [[-w * 0.55, y0, z], [w * 0.55, y0, z], [w, y0 + (y1 - y0) * 0.42, z], [w * 0.45, y1, z], [-w * 0.45, y1, z], [-w, y0 + (y1 - y0) * 0.42, z]];
/** a slice of a wing: how far out, how high, its front and back edges, and how thick */
const sec = (s: number, x: number, y: number, z0: number, z1: number, h: number): V3[] => [[s * x, y, z1], [s * x, y + h, z1 - (z1 - z0) * 0.35], [s * x, y, z0], [s * x, y - h, z1 - (z1 - z0) * 0.35]];

/** how big a Raider is drawn: about 14 across, a little bigger than you */
export const RAIDER = 1.5;
/** at a place in the world, its nose along +z when yaw is 0 (away from you, down the track). seed sets its wingtip lights blinking */
export function drawRaider(at: V3, roll: number, t: number, seed: number, hit: boolean, yaw = 0, pitch = 0, col = ECOL.raider, dead?: 1 | -1, big = 1) {
  const [cr, sr, cp, sp, cy, sy] = [Math.cos(roll), Math.sin(roll), Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw)],
    m = new Solid((p) => {
      const x = (p[0] * cr - p[1] * sr) * RAIDER * big,
        y = (p[0] * sr + p[1] * cr) * RAIDER * big,
        z = p[2] * RAIDER * big,
        Z = -y * sp + z * cp;
      return [at[0] + x * cy + Z * sy, at[1] + y * cp + z * sp, at[2] - x * sy + Z * cy];
    }, hit, 1, undefined, 0.36);
  raiderOn(m, t, seed, rec.full || Math.hypot(...cs(...at)) < 110, col, dead);
  m.paint();
}
/** its parts, in a frame of their own (in the air, or parked on a deck) */
export function raiderOn(m: Solid, t: number, seed: number, fine: boolean, col = ECOL.raider, dead?: 1 | -1) {
  /* (dead: a burnt-out wreck, drawn in two pieces: -1 the hull with one wing, 1 the other wing) */
  const AM = dead ? '#6e5a50' : AMBER,
    GL = dead ? '#3c3644' : GLASS,
    ST = dead ? '#77707e' : STEEL,
    A = { dark: 0.11, lit: 0.36 };
  if (dead !== 1) {
  /* the hull: a drooping beak, a hump behind the cockpit, a flat tail */
  skin(m, [[-2.9, 0.9, -0.3, 0.42], [-1.4, 1.08, -0.5, 0.78], [0.5, 1, -0.6, 0.85], [2.2, 0.74, -0.62, 0.6], [3.9, 0.42, -0.6, 0.2], [5.7, 0.07, -0.56, -0.42]].map(slice), col, A, (i, j) =>
    !fine ? undefined : i === 0 && j === 3 ? louvres(0.2, 0.8, 0.2, 0.8, 4) : j === 1 || j === 5 ? dets(piping(0.35), seams(0.6)) : i < 4 ? seams(0.5) : undefined,
  );
  /* a long canopy of amber glass, framed, with the spine running back from it */
  m.block([-0.5, 0.5, 0.9, 3.3], 0.42, [-0.26, 0.26, 1.1, 2.3], 1.12, GL, { dark: 0.2, lit: 0.46, bias: 0.3 }, { left: seams(0.35, 0.68), right: seams(0.32, 0.65), front: seams(0.5) });
  m.block([-0.32, 0.32, -2.5, 1], 0.72, [-0.16, 0.16, -2.2, 0.95], 1.14, ST, { lit: 0.42, bias: 0.3 }, { top: fine ? louvres(0.1, 0.9, 0.06, 0.94, 7) : undefined });
  }
  for (const s of dead ? [dead] : [-1, 1]) {
    /* the engines: an intake, a drum with cooling bands, and petals round the flame */
    m.block([s * 1.15 - 0.42, s * 1.15 + 0.42, -1.2, 1.5], -0.5, [s * 1.1 - 0.36, s * 1.1 + 0.36, -1.2, 1.15], 0.42, col, { ...A, bias: 0.2 }, { front: louvres(0.12, 0.88, 0.12, 0.88, 3), left: fine ? seams(0.4, 0.7) : undefined, right: fine ? seams(0.3, 0.6) : undefined });
    m.tube([s * 1.1, -0.04, -1.2], [s * 1.1, -0.04, -3], 0.56, 0.5, 9, ST, { lit: 0.42, bias: 0.3, det: fine ? seams(0.35, 0.7) : undefined });
    m.tube([s * 1.1, -0.04, -3], [s * 1.1, -0.04, -3.6], 0.52, 0.36, 9, AM, { dark: 0.16, lit: 0.42, bias: 0.4 });
    if (!dead) m.glow([s * 1.1, -0.04, -3.7], 1.25, FIRE, 0.8 + (S.calm ? 0 : Math.sin(t * 37 + seed * 9 + s) * 0.12), 0.6);
    /* wings: out, down and swept forward, like a hook */
    skin(m, [sec(s, 1.2, 0.05, -2.2, 0.9, 0.22), sec(s, 2.9, -0.3, -1.3, 0.8, 0.15), sec(s, 4.3, -0.75, 0, 1.7, 0.09), sec(s, 4.75, -0.95, 1.7, 2.9, 0.03)], col, { dark: 0.12, lit: 0.4 }, (i, j) =>
      !fine || j > 1 ? undefined : i === 0 ? dets(seams(0.4, 0.75), louvres(0.15, 0.85, 0.3, 0.6, 1)) : i === 1 ? seams(0.33, 0.66) : undefined,
    );
    /* bright leading edges, and a pair of flashes across each wing */
    m.lines([[[s * 1.2, 0.08, 0.92], [s * 2.9, -0.27, 0.82], [s * 4.3, -0.72, 1.72], [s * 4.75, -0.93, 2.92]]], AM, 1.5, 0.95, 0.4);
    if (fine) m.lines([0, 0.34].map((d): V3[] => [[s * (2.2 + d), 0.06 - d * 0.2, -1.4], [s * (2.6 + d), -0.02 - d * 0.2, -0.3], [s * (2.2 + d), 0.08 - d * 0.2, 0.5]]), AM, 1.3, 0.85, 0.5);
    /* a cannon slung under the bend of each wing, and a missile inboard of it */
    m.block([s * 3.1 - 0.24, s * 3.1 + 0.24, -1, 1.2], -0.95, [s * 3.1 - 0.18, s * 3.1 + 0.18, -0.8, 0.9], -0.4, ST, { bias: 0.3 }, fine ? { left: louvres(0.15, 0.85, 0.2, 0.8, 3), right: louvres(0.15, 0.85, 0.2, 0.8, 3) } : {});
    m.tube([s * 3.1, -0.7, 1.1], [s * 3.1, -0.7, 3.4], 0.13, 0.11, 7, ST, { lit: 0.5, bias: 0.4 });
    m.tube([s * 3.1, -0.7, 3], [s * 3.1, -0.7, 3.5], 0.2, 0.2, 7, AM, { lit: 0.46, bias: 0.5 });
    if (fine) {
      m.tube([s * 2.1, -0.75, -1.3], [s * 2.1, -0.75, 1.1], 0.17, 0.17, 7, ST, { bias: 0.2 });
      m.tube([s * 2.1, -0.75, 1.1], [s * 2.1, -0.75, 1.65], 0.17, 0.03, 7, FIRE, { dark: 0.3, lit: 0.4, bias: 0.2 });
      m.lines([[[s * 2.1, -0.75, -1.3], [s * 2.42, -0.75, -1.5]], [[s * 2.1, -0.75, -1.3], [s * 2.1, -1.07, -1.5]], [[s * 2.1, -0.75, -1.3], [s * 1.78, -0.75, -1.5]]], ST, 1.1, 0.9, 0.3);
      /* canards, and an eye painted on its beak */
      skin(m, [sec(s, 0.6, -0.1, 2.3, 3.2, 0.07), sec(s, 1.75, -0.05, 2, 2.5, 0.03)], col, { ...A, bias: 0.2 });
      m.lines([[[s * 0.58, -0.05, 3.3], [s * 0.42, 0, 3.9], [s * 0.36, -0.22, 4.1], [s * 0.58, -0.05, 3.3]]], AM, 1.6, 1, 0.6);
    }
    /* tail fins raked back and leaning out, with a small one under each engine */
    const fin = (x: number, y: number, z0: number, z1: number): V3[] => [[s * x - 0.06, y, z0], [s * x + 0.06, y, z0], [s * x + 0.06, y, z1], [s * x - 0.06, y, z1]];
    skin(m, [fin(0.95, 0.4, -2.8, -0.9), fin(1.75, 2.35, -3.7, -2.7)], col, { dark: 0.12, lit: 0.42, bias: 0.3 }, (_, j) => (fine && j % 2 ? dets(seams(0.4), louvres(0.5, 0.9, 0.55, 0.8, 1)) : undefined));
    m.lines([[[s * 1.75, 2.37, -3.7], [s * 1.75, 2.37, -2.7]]], AM, 1.8, 1, 0.5);
    skin(m, [fin(1.25, -0.5, -2.9, -1.6), fin(1.6, -1.35, -3.3, -2.7)], col, { ...A, bias: 0.1 });
    if (!dead && (S.calm || Math.sin(t * 5 + seed) > 0)) m.glow([s * 4.75, -0.95, 2.4], 0.55, '#ffe14d', 0.9, 0.6);
  }
}

/** a Dart ship at a place in the world, its nose toward -z, turned a about the vertical, then tipped b, after rolling r */
export function drawDart(at: V3, a: number, b: number, r: number, t: number, hit: boolean, col = ECOL.imp, dead = false) {
  const [ca, sa, cb, sb, cr, sr] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(r), Math.sin(r)],
    m = new Solid((p) => {
      const x = p[0] * cr - p[1] * sr,
        y = p[0] * sr + p[1] * cr,
        X = x * ca + p[2] * sa,
        Z = -x * sa + p[2] * ca;
      return [at[0] + X, at[1] + y * cb - Z * sb, at[2] + y * sb + Z * cb];
    }, hit, 1, undefined, 0.36),
    fine = rec.full || Math.hypot(...cs(...at)) < 75,
    A = { dark: 0.13, lit: 0.4 },
    PALE = dead ? '#7a6f80' : '#ffc4f8',
    wing = (s: number, x: number, y: number, z0: number, z1: number, h: number): V3[] => [[s * x, y, z0], [s * x, y + h, z0 + (z1 - z0) * 0.4], [s * x, y, z1], [s * x, y - h, z0 + (z1 - z0) * 0.4]];
  /* the body: a long beak, widest at the shoulders */
  skin(m, [[-2.9, 0.04, -0.06, 0.02], [-1.7, 0.3, -0.24, 0.18], [-0.4, 0.56, -0.36, 0.38], [0.8, 0.5, -0.32, 0.42], [1.5, 0.36, -0.24, 0.3]].map(slice), col, A, (i, j) => (!fine ? undefined : i > 0 && (j === 1 || j === 5) ? seams(0.5) : i === 2 && j === 3 ? louvres(0.2, 0.8, 0.15, 0.85, 3) : undefined));
  /* one long eye of pale glass, and the warhead's collar behind the nose */
  m.block([-0.24, 0.24, -1.5, 0], 0.2, [-0.12, 0.12, -0.9, -0.1], 0.56, PALE, { dark: 0.3, lit: 0.5, bias: 0.15 }, fine ? { left: seams(0.5), right: seams(0.5) } : {});
  if (fine) m.lines([-1.75, -1.55].map((z) => { const q = slice([z, 0.34, -0.27, 0.21]); return [...q, q[0]]; }), '#ffe14d', 1.4, 0.95, 0.2);
  m.tube([0, 0.03, 1.4], [0, 0.03, 1.95], 0.34, 0.26, 8, STEEL, { lit: 0.44, bias: 0.1 });
  if (!dead) m.glow([0, 0.03, 2.1], 0.95, '#ff9af2', 0.8 + (S.calm ? 0 : Math.sin(t * 31) * 0.12), 0.3);
  for (const s of [-1, 1]) {
    /* swept wings with a notch cut in the back, pale along the front edge */
    skin(m, [wing(s, 0.45, 0, -1.1, 1.1, 0.14), wing(s, 1.4, -0.08, 0.1, 1.05, 0.09), wing(s, 2.5, -0.2, 1.2, 1.95, 0.03)], col, A, (i, j) => (fine && !i && j < 2 ? seams(0.5) : undefined));
    m.lines([[[s * 0.45, 0.02, -1.12], [s * 1.4, -0.06, 0.08], [s * 2.5, -0.18, 1.18]]], PALE, 1.5, 0.95, 0.2);
    /* prongs reaching forward, a fin each side of the tail, and a strake below */
    m.tube([s * 0.95, -0.08, 0.5], [s * 0.95, -0.1, -1.1], 0.12, 0.09, 6, STEEL, { lit: 0.48, bias: 0.2 });
    m.tube([s * 0.95, -0.1, -1.1], [s * 0.95, -0.1, -1.7], 0.09, 0.02, 6, '#ffe14d', { dark: 0.3, lit: 0.4, bias: 0.2 });
    m.face([[s * 0.36, 0.3, 0.4], [s * 0.36, 0.3, 1.4], [s * 0.85, 1.35, 2], [s * 0.8, 1.3, 1.5]], [0, 0, 1], col, { ...A, two: true, bias: 0.2, det: fine ? seams(0.5) : undefined });
    if (fine) m.face([[s * 0.3, -0.28, 0.6], [s * 0.3, -0.28, 1.4], [s * 0.55, -0.85, 1.7], [s * 0.5, -0.8, 1.35]], [0, 0, 1], col, { ...A, two: true });
  }
  m.paint();
}
