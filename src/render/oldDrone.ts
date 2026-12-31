/* The Leviathan's first drone, from before the Screamers, solid now: a ball of a cockpit slung between two tall six-sided wings. One turns up
   now and then in place of an ordinary raider, and nobody says a word about it until the credits (and a trophy). */
import { ECOL } from '../config';
import type { V3 } from '../types';
import { cs } from './camera';
import { hoop, lathe } from './mothership';
import { louvres, seams, Solid } from './solid';

const STEEL = '#b4c6d8',
  AMBER = '#ffc05a',
  TAU = 6.2832,
  /** how far out each wing stands, and the cockpit's radius */
  WX = 2.8,
  BALL = 1.15,
  /** a wing: a long hexagon, up and along */
  WING: [number, number][] = [[4.4, 0], [2.6, 1.7], [-2.6, 1.7], [-4.4, 0], [-2.6, -1.7], [2.6, -1.7]];

/** one at c, rolled; yaw and pitch are its heading, or leave yaw out to have it face you down the track */
export function drawOldDrone(c: V3, roll: number, t: number, hit: boolean, yaw?: number, pitch = 0, size = 1.25) {
  const [cr, sr, cp, sp, cyw, syw] = [Math.cos(roll), Math.sin(roll), Math.cos(pitch), Math.sin(pitch), Math.cos(yaw ?? 0), Math.sin(yaw ?? 0)],
    m = new Solid((p) => {
      const x = (p[0] * cr - p[1] * sr) * size,
        y = (p[0] * sr + p[1] * cr) * size,
        z = p[2] * size;
      if (yaw == null) return [c[0] + x, c[1] + y, c[2] + z];
      const Y2 = y * cp - z * sp,
        Z2 = -y * sp - z * cp;
      return [c[0] - x * cyw + Z2 * syw, c[1] + Y2, c[2] + x * syw + Z2 * cyw];
    }, hit, 1, undefined, 0.36),
    fine = Math.hypot(...cs(c[0], c[1], c[2])) < 130,
    col = ECOL.drone;
  /* the cockpit: a riveted ball with a round window of eight panes in front, two guns under it and twin engines behind */
  lathe(m, [0, 0, 0], [[-BALL * 0.9, 0.56, 0.56], [-BALL * 0.55, 0.96, 0.96], [0, BALL, BALL], [BALL * 0.55, 0.96, 0.96], [BALL * 0.95, 0.4, 0.4]], 12, col, (_, j) => ({ dark: 0.1, lit: 0.36, det: fine && j % 2 ? seams(0.5) : undefined }));
  hoop(m, [0, 0, -BALL * 0.92], 0.58, 0.12, 0.09, 12, 0, STEEL, { lit: 0.5 });
  m.face(Array.from({ length: 8 }, (_, i): V3 => [Math.cos((i / 8) * TAU) * 0.55, Math.sin((i / 8) * TAU) * 0.55, -BALL * 0.96]), [0, 0, 0], AMBER, { dark: 0.24, lit: 0.1, bias: 0.3 });
  m.lines(Array.from({ length: 8 }, (_, i) => [0.2, 0.55].map((r): V3 => [Math.cos((i / 8) * TAU) * r, Math.sin((i / 8) * TAU) * r, -BALL * 0.99])), AMBER, 1, 0.9, 0.5);
  for (const s of [-1, 1]) {
    m.tube([s * 0.34, -0.72, -0.5], [s * 0.34, -0.74, -1.5], 0.1, 0.07, 6, STEEL, { lit: 0.5 });
    m.tube([s * 0.36, 0, BALL * 0.8], [s * 0.36, 0, BALL * 1.12], 0.2, 0.17, 7, AMBER, { dark: 0.3, lit: 0.4 });
    m.glow([s * 0.36, 0, BALL * 1.2], 0.7, '#ffb070', 0.5 + 0.1 * Math.sin(t * 19 + s));
    /* the pylon: a tapering strut with a collar at each end */
    m.tube([s * BALL * 0.8, 0, 0], [s * WX, 0, 0], 0.46, 0.27, 8, col, { lit: 0.42, det: fine ? louvres(0.2, 0.8, 0.2, 0.8, 3) : undefined });
    m.tube([s * BALL * 0.98, 0, 0], [s * (BALL + 0.24), 0, 0], 0.56, 0.52, 8, STEEL, { lit: 0.5 });
    /* the wing: six dark panels between struts, in a heavy frame, with a hub on each face */
    const at = (i: number, k: number): V3 => {
      const [y, z] = WING[((i % 6) + 6) % 6];
      return [s * WX, y * k, z * k];
    };
    for (let i = 0; i < 6; i++) m.face([at(i, 0.2), at(i + 1, 0.2), at(i + 1, 1), at(i, 1)], [0, 0, 0], col, { two: true, dark: 0.06, lit: 0.2, det: fine ? louvres(0.1, 0.9, 0.15, 0.85, 3) : undefined });
    for (let i = 0; i < 6; i++) {
      m.tube(at(i, 1), at(i + 1, 1), 0.13, 0.13, 6, STEEL, { lit: 0.5 });
      m.tube(at(i, 0.16), at(i, 1), 0.1, 0.08, 5, STEEL, { lit: 0.46 });
    }
    m.tube([s * WX - 0.2, 0, 0], [s * WX + 0.2, 0, 0], 0.62, 0.62, 6, col, { lit: 0.46 });
    m.tube([s * (WX + 0.18), 0, 0], [s * (WX + 0.3), 0, 0], 0.3, 0.2, 6, AMBER, { dark: 0.24, lit: 0.4 });
  }
  m.paint();
}
