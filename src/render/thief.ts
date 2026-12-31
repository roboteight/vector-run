/* The key thief: the carrier that steals the firing key, and that you follow from world to world. Nothing like the fat violet carriers that bring dogfights (from
   Chris): long, narrow and hooked, a spine of plated rings behind a split beak, with bone ribs standing open round its hold, two swept wings, and a
   fan of four long engines. Drawn in the carrier's own frame (nose toward +z), with nothing here that needs the game's page. */
import type { V3 } from '../types';
import type { Solid } from './solid';

export const THIEF = '#c3e04a';
const BONE = '#ead9b0',
  DARK = '#5d6b2c',
  FIRE = '#ff5a3c';
/** its hull, as rings: [z, half width, half height, middle height] */
const HULL: [number, number, number, number][] = [
  [-66, 5, 5, 7],
  [-54, 10, 9, 7],
  [-40, 12, 11, 5],
  [-24, 8, 8, 5],
  [-6, 9, 8, 6],
  [14, 10, 9, 6],
  [32, 12, 9, 5],
  [46, 10, 7, 4],
  [56, 6, 5, 3],
];
const mirror = [-1, 1];
/** t: seconds; lit: how bright its lights are (0: wrecked) */
export function drawThief(m: Solid, t: number, lit = 1) {
  const N = 10,
    at = ([z, w, h, y]: (typeof HULL)[number], i: number): V3 => {
      const a = (i / N) * Math.PI * 2 + Math.PI / N;
      return [Math.cos(a) * w, y + Math.sin(a) * h, z];
    };
  for (let k = 0; k < HULL.length - 1; k++) {
    const a = HULL[k],
      b = HULL[k + 1];
    for (let i = 0; i < N; i++)
      m.face([at(a, i), at(a, i + 1), at(b, i + 1), at(b, i)], [0, (a[3] + b[3]) / 2, (a[0] + b[0]) / 2], (i + k) % 3 ? THIEF : DARK, { dark: 0.14, lit: 0.42, lw: 1.1, edge: THIEF });
  }
  /* the plates down its back, each lapping the next and swept toward its tail */
  for (let i = 0; i < 9; i++) {
    const z = 38 - i * 11,
      y = 14 - Math.abs(i - 4) * 0.4,
      h = 7 + 5 * Math.sin(i * 0.5 + 0.5);
    for (const s of mirror) m.face([[0, y, z + 6], [s * 3, y - 2, z - 3], [0, y + h, z - 12]], [-s, y, z], BONE, { dark: 0.2, lit: 0.5, lw: 1, two: true });
  }
  /* its split beak: two hooked jaws, open, with a light between them */
  for (const s of mirror) {
    const J: [V3, number][] = [[[s * 6, 3, 50], 5], [[s * 13, 1, 66], 4.4], [[s * 12, -2, 82], 3], [[s * 5, -6, 95], 0.4]];
    for (let i = 0; i < 3; i++) m.tube(J[i][0], J[i + 1][0], J[i][1], J[i + 1][1], 6, i === 2 ? BONE : THIEF, { dark: 0.16, lit: 0.45, lw: 1.1 });
    /* swept wings, each a blade with a hooked tip */
    const W: V3[] = [[s * 9, 7, 22], [s * 48, 15, -20], [s * 62, 11, -52], [s * 40, 11, -36], [s * 10, 6, -26]];
    m.face(W, [0, -40, -10], THIEF, { dark: 0.16, lit: 0.4, lw: 1.3, two: true });
    m.lines([[W[0], W[3]], [[s * 28, 11, 1], W[3]], [W[4], W[1]]], THIEF, 1, 0.6, 1);
    m.tube(W[1], [s * 58, 6, 4], 2, 0.4, 5, BONE, { dark: 0.2, lit: 0.5 });
    /* the ribs round its open hold: that's where the key hangs */
    for (let i = 0; i < 6; i++) {
      const z = 27 - i * 10,
        r = 15 + 3 * Math.sin((i / 5) * Math.PI),
        P = (k: number): V3 => [s * Math.sin(k) * r, 2 - r * 0.75 + Math.cos(k) * r * 1.05, z - k * 2];
      for (let k = 0; k < 3; k++) m.tube(P(0.95 + k * 0.55), P(0.95 + (k + 1) * 0.55), 1.7 - k * 0.45, 1.25 - k * 0.45, 5, BONE, { dark: 0.2, lit: 0.55, lw: 0.9 });
    }
    /* its engines: a fan of four, long and flared */
    for (const [x, y] of [[9, 14], [17, 2]]) {
      m.tube([s * x * 0.6, y * 0.5 + 4, -44], [s * x, y, -80], 4, 5.5, 8, DARK, { dark: 0.2, lit: 0.45, lw: 1, edge: THIEF });
      if (lit > 0.05) m.glow([s * x, y, -83], 13, FIRE, 0.75 * lit, 2);
    }
    if (lit > 0.05) m.glow([s * 62, 11, -52], 4, FIRE, 0.7 * lit, 1);
  }
  if (lit > 0.05) m.glow([0, 0, 66], 13, FIRE, (0.55 + 0.25 * Math.sin(t * 3)) * lit, 2);
}
