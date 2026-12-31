/* Coming down onto a new world, or leaving ours (game/arriveFilm.ts): the world hanging ahead, your craft burning down through its air, and the ground
   rising under it */
import { vr } from '../vr/flag';
import { H, W } from '../config';
import { ctx } from '../dom';
import { burning, craftAt, height, inSpace, legTime, type Leg, through, WORLD } from '../game/arriveFilm';
import type { Cut } from '../game/strikeCut';
import { S } from '../settings';
import type { V3 } from '../types';
import { flatPen, heavens } from './ark';
import { drawCraft } from './craft';
import { drawNightfall } from './nightfall';
import { FROM } from '../game/departFilm';
import { drawDepart } from './departFilm';
import { dustRock, earth, hiveRock, iceMoon } from './passage';
import { Solid } from './solid';

const n = (i: number, j = 0) => {
    const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5;
    return q - Math.floor(q);
  },
  TAU = 6.2832,
  /** each world's sky low down and at its rim, its ground, the lines on it, and what stands on it */
  LOOK: Record<Leg, { sky: string; rim: string; face: string; line: string; far: string }> = {
    dunes: { sky: '#3a2408', rim: '#b9782c', face: '#3a2510', line: '#f0a83c', far: '#8a5a24' },
    moon: { sky: '#14143a', rim: '#6d68c8', face: '#1c1c48', line: '#a9a4ff', far: '#5e58b0' },
    hive: { sky: '#1c1520', rim: '#6a5478', face: '#241c22', line: '#d9cfae', far: '#75667c' },
    home: { sky: '#0a1c48', rim: '#4b7be0', face: '#08183a', line: '#5f8ff0', far: '#2c4f9c' },
    launch: { sky: '#0a1c48', rim: '#4b7be0', face: '#0c1a24', line: '#4fb8a8', far: '#2a5c66' },
  };

/** behind it all: space, and the sky coming up over it (the headset has only the stars: its sky is black) */
export function filmSky(c: Cut, k: number) {
  const L = LOOK[c.out ? FROM[c.out] : (c.leg ?? 'moon')];
  ctx.fillStyle = '#010208';
  ctx.fillRect(-W, -H, W * 3, H * 3);
  heavens(flatPen(), 1 - k, 0);
  if (k <= 0) return;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, L.sky);
  g.addColorStop(0.75, L.rim);
  g.addColorStop(1, L.sky);
  ctx.globalAlpha = k * 0.75;
  ctx.fillStyle = g;
  ctx.fillRect(-W, -H, W * 3, H * 3);
  ctx.globalAlpha = 1;
}

/** how the ground lies: dunes, broken ice, the hive's humps, or the sea; it drops away with the curve of the world */
function land(leg: Leg, x: number, z: number) {
  const curve = -(x * x + z * z) / 5200,
    a = Math.abs(x);
  if (leg === 'dunes') return curve + 13 * Math.sin(z * 0.021 + x * 0.006) + 8 * Math.sin(x * 0.03 + 1) * Math.min(1, a / 60);
  if (leg === 'moon') return curve + 16 * Math.max(0, Math.sin(z * 0.017 + x * 0.023)) * Math.min(1, a / 70) + 5 * Math.sin(x * 0.05 + z * 0.04);
  if (leg === 'hive') return curve + 20 * Math.abs(Math.sin(z * 0.015 + x * 0.011)) * Math.min(1, a / 60);
  if (leg === 'home') return curve + (S.calm ? 0 : 1.6 * Math.sin(z * 0.05 + x * 0.03));
  return curve + 24 * Math.max(0, Math.sin(x * 0.013 + 1.2) * Math.sin(z * 0.012)) * Math.min(1, a / 80);
}
/** the ground of a world h below you, and go along it (it streams by under you) */
export function ground(leg: Leg, h: number, go: number) {
  const L = LOOK[leg],
    N = 58,
    z0 = Math.floor(go / N) * N,
    m = new Solid((p) => [p[0], p[1] - h, p[2] - go]),
    P = (i: number, j: number): V3 => {
      const x = i * N * (1 + Math.abs(i) * 0.05),
        z = z0 + j * N * (1 + Math.max(0, j) * 0.02);
      return [x, land(leg, x, z) + (x * x + z * z - x * x - (z - go) ** 2) / 5200, z];
    };
  m.size = 12;
  for (let j = 17; j >= -4; j--)
    for (let i = -11; i < 11; i++) {
      const q = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)],
        d = Math.hypot(i, j) / 18;
      m.face(q, [0, -9000, go], d > 0.62 ? L.far : L.line, { dark: 0.13, lit: 0.26, two: true, lw: 1.1 });
    }
  /* what stands on it */
  for (let k = 0; k < 40; k++) {
    const zz = Math.floor((go - 200) / 34) + k,
      s = n(zz, 1) < 0.5 ? -1 : 1,
      x = s * (46 + n(zz, 2) * 330),
      z = zz * 34,
      y = land(leg, x, z) + (z * z - (z - go) ** 2) / 5200,
      r = n(zz, 3);
    if (n(zz, 4) > (leg === 'hive' ? 0.75 : 0.4)) continue;
    if (leg === 'hive') m.tube([x, y - 4, z], [x + (r - 0.5) * 14, y + 40 + r * 60, z], 7 + r * 5, 0.8, 6, '#d9cfae', { dark: 0.14, lit: 0.44 });
    else if (leg === 'moon') m.tube([x, y - 3, z], [x + (r - 0.5) * 20, y + 16 + r * 34, z], 7 + r * 6, 0.4, 5, r > 0.5 ? '#c9c6ff' : '#8a83e0', { dark: 0.16, lit: 0.5 });
    else if (leg === 'dunes') m.lines([[[x, y, z], [x + s * 12, y + 26 + r * 14, z], [x + s * 4, y + 44 + r * 18, z + 4]]], '#efe6cc', 3, 0.9);
    else if (leg === 'launch') m.tube([x, y - 3, z], [x, y + 22 + r * 44, z], 9, 9, 4, '#7fd8c8', { dark: 0.12, lit: 0.36 });
  }
  m.paint();
}
/** home: a tunnel's lit mouth in the side of an island, that you fly into (the Kraken's sector begins inside it) */
function mouth(c: Cut) {
  const k = through(c),
    z = 900 - 890 * Math.min(1, k * k * 0.5 + k * 0.5),
    m = new Solid((p) => [p[0], p[1], p[2] + z]),
    R = 17,
    at = (a: number, r: number, d = 0): V3 => [Math.cos(a) * r, Math.sin(a) * r, d];
  m.size = 8;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU,
      b = ((i + 1) / 16) * TAU,
      out = (g: number): V3 => {
        const [x, y] = [Math.cos(g), Math.sin(g)];
        return y > -0.2 ? [x * (150 + 40 * n(Math.round(g * 9))), y * (90 + 50 * n(Math.round(g * 9), 2)), 60] : [x * 190, -height(c) - 6, 30];
      };
    m.face([at(a, R), at(b, R), out(b), out(a)], [0, 0, 200], i % 2 ? '#3f74b8' : '#355f9c', { dark: 0.16, lit: 0.36, two: true });
    m.face([at(a, R), at(b, R), at(b, R * 0.9, 90), at(a, R * 0.9, 90)], [0, 0, 45], '#e08a2a', { dark: 0.12, lit: 0.3, two: true });
  }
  for (let j = 0; j < 5; j++) m.lines([Array.from({ length: 17 }, (_, i) => at((i / 16) * TAU, R * (1 - j * 0.02), j * 20))], '#ffb13d', 2.4 - j * 0.3, 0.9);
  m.paint();
}
/** the air burning round it as it comes in: a bright bow wave, and fire streaming back off its nose, wings and belly */
function fire(c: Cut) {
  const k = burning(c),
    t = S.calm ? 0.4 : legTime(c);
  if (k < 0.02) return;
  const q = craftAt(c),
    [cp, sp] = [Math.cos(q.pitch), Math.sin(q.pitch)],
    /* (its own frame: x right, y up, z ahead) */
    m = new Solid(([x, y, z]) => [q.p[0] + x, q.p[1] + y * cp + z * sp, q.p[2] + z * cp - y * sp]);
  for (let i = 0; i < 54; i++) {
    const a = n(i, 1) * TAU,
      r = 1.2 + n(i, 2) * 3.4,
      u = (n(i, 3) + t * (1.6 + n(i, 4))) % 1,
      z = 7.5 - u * 34,
      w = r * (0.5 + Math.min(1, u * 3) * 0.7),
      len = 3 + n(i, 5) * 6,
      p: V3 = [Math.cos(a) * w * 1.5, Math.sin(a) * w * 0.8 - 0.8, z];
    m.lines([[p, [p[0] * 1.04, p[1] * 1.04, z - len]]], i % 3 ? '#ff7a2e' : i % 2 ? '#ffd08a' : '#ff4a2a', 1.4 + n(i, 6) * 1.6, k * (1 - u) * 0.9);
  }
  for (const [r, a] of [[3.4, 0.95], [5, 0.6], [7, 0.3]]) m.lines([Array.from({ length: 17 }, (_, i): V3 => { const g = -1.75 + (i / 16) * 3.5; return [Math.sin(g) * r * 1.2, -Math.abs(Math.sin(g)) * 0.4 - 0.5, 8.2 - (1 - Math.cos(g)) * r * 1.5]; })], '#ffb45a', 2.6, a * k);
  m.glow([0, -0.4, 7], 4.4, '#ff7a2e', 0.55 * k);
  m.glow([0, -0.8, 1], 6.5, '#ff5a24', 0.25 * k);
  m.paint();
}

export function drawArrive(c: Cut) {
  if (c.out) return drawDepart(c);
  const leg = c.leg!,
    q = craftAt(c),
    t = S.calm ? 0 : legTime(c);
  if (inSpace(c)) {
    if (leg === 'launch') {
      /* (there it is, far off, its mirrors turning toward the world) */
      const m = new Solid((p) => [60 + p[0] * 5, 40 + p[1] * 5, 640 + p[2] * 5]);
      m.size = 5;
      drawNightfall(m, t, { open: 0.7, charge: 0.4, fine: 0 });
      m.paint();
    } else if (leg === 'home') {
      earth(WORLD);
    } else ({ dunes: dustRock, moon: iceMoon, hive: hiveRock })[leg](WORLD);
  } else {
    ground(leg, height(c), (S.calm ? 0 : legTime(c) * 190) + 400);
    if (leg === 'home') mouth(c);
  }
  /* (once you're nearly in your seat, you don't see it from outside) */
  if (leg === 'launch' || inSpace(c) || through(c) < (vr.on ? 2 : 0.93)) drawCraft(q.p, Math.PI, legTime(c), q.roll, q.pitch);
  if (!inSpace(c)) fire(c);
}
