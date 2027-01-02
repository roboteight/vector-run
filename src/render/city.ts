/* Drawing the city and the expressway. Streets, buildings, bridges, wires, lamps and lights go into the landscape's
   paint queue (so the headset draws them too); cars, rooftop guns, roadblocks and jumpers are solid models drawn after
   it, left out when a building is in front of them. Layout: level/city.ts; behaviour: game/city.ts. */
import { towerCell } from '../game/towerSight';
import { CLOUD, planeAt } from '../game/crash';
import { FALL_T } from '../level/crash';
import { drawCloud } from './nuke';
import { airSize } from '../game/civShape';
import { F, FAR, H, HIT, NEAR, W } from '../config';
import { cvAt, cvWorld } from '../game/carrierShape';
import { CRACK_T, crumbled, dropped, FALLER, heaped, LIES, lights, SAG, sagAt } from '../game/cityShape';
import { AWAY, ends, jagged, laneAt, laneRun, LAST, ruin, STREET, trailX } from '../level/city';
import { hsh } from '../level/rng';
import { biomeAt, BX, groundAt, LOW, streetsAt, X, Y, rockBetween } from '../level/track';
import { P, S, shade } from '../settings';
import { G } from '../state';
import type { Block, Car, CityBit, Hop, Span, V3 } from '../types';
import { through } from './bore';
import { C, cs, toScr } from './camera';
import { civCol, drawCiv } from './civ';
import { hidden, near } from './hide';
import { shutIn } from '../game/city';
import { louvres, piping, seams, Solid } from './solid';
import { rec } from './record';
import { queue, type Line, type QItem } from './world';
import { queueBridge } from './bridge';

const h01 = (a: number, b: number) => hsh(a, b) + 0.5;
const AMBER = '#ffb347',
  RED = '#ff3b4d',
  GUNCOL = '#ff6a5c';
/** neon accents: signs, roof edges */
const NEON = ['#2ee8ff', '#ff4fd8', '#a17bff', '#ffe14d', '#4dffb0'];
const bone = () => S.pal === 'bone';
/** a building's line colour: the sector's and cool neons where it's kept up, going to rust and ash as it decays */
function tint(b: Block) {
  if (bone()) return '#e9e2d6';
  const base = [P()[0], '#5fb8ff', P()[0], '#8f8bff', '#54d6e8'][b.seed % 5],
    k = b.dk;
  const a = [1, 3, 5].map((i) => parseInt(base.slice(i, i + 2), 16)),
    r = [154, 128, 108];
  return '#' + a.map((v, i) => Math.round(v * 0.85 * (1 - k * 0.85) + r[i] * k * 0.85).toString(16).padStart(2, '0')).join('');
}

/** a building coming down: broken into chunks, floor by floor, that tumble into the street and lie there in a heap */
function rubble(b: Block) {
  const dz = b.z - C.z;
  if (dz > FAR || dz + b.d < -2) return;
  const t = b.fell!,
    base = LOW.city! - 0.5,
    { h } = ruin(b),
    sd = C.x - BX(b.z) < (b.x0 + b.x1) / 2 ? 1 : -1,
    col = tint(b),
    fill = bone() ? '#14120f' : shade(col, 0.075),
    warm = bone() ? '#fff3dc' : b.seed % 3 ? '#ffd9a0' : '#bfefff',
    floors = Math.max(2, Math.min(b.back || dz > 130 ? 4 : 6, Math.round(h / 6))),
    deep = b.back || dz > 130 ? 1 : 2,
    fh = h / floors,
    /* (the near ones break up smaller) */
    wide = deep > 1 && b.x1 - b.x0 > 9 ? 2 : 1,
    w = (b.x1 - b.x0) / wide / 2,
    d = b.d / deep / 2;
  for (let j = 0; j < floors; j++)
    for (let k = 0; k < deep * wide; k++) {
      const n = j * 7 + k * 3,
        row = Math.floor(k / wide),
        [r1, r2, r3] = [h01(b.seed + 11, n), h01(b.seed + 12, n), h01(b.seed + 13, n)],
        z0 = b.z + d * (2 * row + 1),
        q = crumbled(t, (j + 0.5) * fh, (j + 0.5) / floors, r1, r2, r3, !!b.back),
        turn = q.turn * (S.calm ? 0.35 : 1),
        [ca, sa] = [Math.cos(turn), Math.sin(turn)],
        [cb, sb] = [Math.cos((r3 - 0.5) * turn), Math.sin((r3 - 0.5) * turn)],
        cx = BX(z0) + b.x0 + w * (2 * (k % wide) + 1) - sd * q.out,
        cy = Y(z0) + base + q.y,
        cz = z0 + q.along,
        /* (its corners are knocked off as it goes) */
        chip = 1 - q.left,
        at = (x: number, y: number, z: number): V3 => {
          const [x1, y1] = [x * ca - sd * -y * -sa, y * ca + sd * x * sa];
          return cs(cx + x1, cy + y1 * cb - z * sb, cz + z * cb + y1 * sb);
        },
        v = Array.from({ length: 8 }, (_, i) => {
          const m = (a: number) => q.left - chip * 0.9 * h01(b.seed + n, i * 3 + a);
          return at((i & 1 ? w : -w) * m(0), (i & 2 ? fh / 2 : -fh / 2) * m(1), (i & 4 ? d : -d) * m(2));
        });
      if (cz - C.z < -4) continue;
      const it: QItem = { dz: cz - C.z, quads: [], lines: [], nodes: [], fill, col },
        lit: Line[] = [],
        seen = new Set<number>();
      for (const [f, side] of CHUNK) {
        const [A, B, D, E] = f.map((i) => v[i]),
          [ux, uy, uz, vx, vy, vz] = [B[0] - A[0], B[1] - A[1], B[2] - A[2], E[0] - A[0], E[1] - A[1], E[2] - A[2]];
        /* (only the faces turned to you) */
        if ((uy * vz - uz * vy) * A[0] + (uz * vx - ux * vz) * A[1] + (ux * vy - uy * vx) * A[2] >= 0) continue;
        it.quads.push([[A, B, D, E], 1]);
        f.forEach((i, e) => {
          const o = f[(e + 1) % 4],
            key = Math.min(i, o) * 8 + Math.max(i, o);
          if (!seen.has(key)) seen.add(key), it.lines.push([v[i], v[o], 0.9]);
        });
        if (!side || dz > 110) continue;
        /* the floors across its walls, a crack, and the lights that haven't gone out yet */
        const on = (a: number, c: number) => A.map((_, i) => (A[i] * (1 - a) + B[i] * a) * (1 - c) + (E[i] * (1 - a) + D[i] * a) * c) as V3;
        for (const c of [0.36, 0.7]) it.lines.push([on(0.02, c), on(0.98, c), 0.35]);
        it.lines.push([on(r1, 0), on(r2, 0.5), 0.7], [on(r2, 0.5), on(r3, 1), 0.7]);
        if (t < 0.2 + 0.7 * r2 && !b.back) for (const a of [0.12, 0.42, 0.72]) if (h01(b.seed + n, a * 50) < 0.5 - b.dk * 0.4) lit.push([on(a, 0.55), on(a + 0.15, 0.55), 1]);
      }
      queue(it);
      if (lit.length) queue({ dz: it.dz - 0.02, quads: [], lines: lit, nodes: [], col: warm });
    }
}
/** one loose chunk of masonry: its middle in the world, half its size each way, how far it has tumbled (across, and end over end), and how much of it is
    left (its corners are knocked off) */
function chunk(p: V3, w: number, h: number, d: number, turn: number, over: number, left: number, seed: number, col: string, fill: string) {
  if (p[2] - C.z < -4 || p[2] - C.z > FAR) return;
  const [ca, sa, cb, sb] = [Math.cos(turn), Math.sin(turn), Math.cos(over), Math.sin(over)],
    v = Array.from({ length: 8 }, (_, i) => {
      const m = (a: number) => left - (0.04 + (1 - left) * 0.9) * h01(seed, i * 3 + a),
        [x, y, z] = [(i & 1 ? w : -w) * m(0), (i & 2 ? h : -h) * m(1), (i & 4 ? d : -d) * m(2)],
        [x1, y1] = [x * ca - y * sa, y * ca + x * sa];
      return cs(p[0] + x1, p[1] + y1 * cb - z * sb, p[2] + z * cb + y1 * sb);
    }),
    q: QItem = { dz: p[2] - C.z, quads: [], lines: [], nodes: [], fill, col },
    seen = new Set<number>();
  for (const [f, side] of CHUNK) {
    const [A, B, D, E] = f.map((i) => v[i]),
      [ux, uy, uz, vx, vy, vz] = [B[0] - A[0], B[1] - A[1], B[2] - A[2], E[0] - A[0], E[1] - A[1], E[2] - A[2]];
    if ((uy * vz - uz * vy) * A[0] + (uz * vx - ux * vz) * A[1] + (ux * vy - uy * vx) * A[2] >= 0) continue;
    q.quads.push([[A, B, D, E], 1]);
    f.forEach((i, e) => {
      const o = f[(e + 1) % 4],
        key = Math.min(i, o) * 8 + Math.max(i, o);
      if (!seen.has(key)) seen.add(key), q.lines.push([v[i], v[o], 0.95]);
    });
    /* a crack across each broken side */
    if (side && q.dz < 110) {
      const m = (a: V3, b: V3, k: number) => a.map((c, i) => c + (b[i] - c) * k) as V3,
        mid = m(m(A, B, 0.3 + 0.4 * h01(seed, 31)), m(E, D, 0.3 + 0.4 * h01(seed, 32)), 0.5);
      q.lines.push([m(A, B, h01(seed, 33)), mid, 0.6], [mid, m(E, D, h01(seed, 34)), 0.6]);
    }
  }
  queue(q);
}
/** a chunk's faces, wound to face outward (corner bits: 1 right, 2 up, 4 far); its walls are marked */
const CHUNK: [number[], boolean][] = [
  [[0, 1, 3, 2], true],
  [[5, 4, 6, 7], true],
  [[4, 0, 2, 6], true],
  [[1, 5, 7, 3], true],
  [[2, 3, 7, 6], false],
  [[4, 5, 1, 0], false],
];

function block(b: Block) {
  if (b.fell! > CRACK_T) return rubble(b);
  const dz = b.z - C.z;
  if (dz > FAR || dz + b.d < -2) return;
  const base = LOW.city! - 0.5,
    ax = BX(b.z),
    ay = Y(b.z),
    ex = BX(b.z + b.d),
    ey = Y(b.z + b.d),
    { h, worn, lean: tilt, tI, tO, tB } = ruin(b),
    camX = C.x - ax,
    camY = C.y - ay,
    sd = b.over || camX < (b.x0 + b.x1) / 2 ? 1 : -1,
    /* its face to the avenue, and its far side */
    xi = sd > 0 ? b.x0 : b.x1,
    xo = sd > 0 ? b.x1 : b.x0,
    /* the worst of them lean */
    lean = sd * tilt,
    /* hit: it shudders for a moment before it goes */
    shake = b.fell != null && !S.calm ? Math.sin(b.fell * 70 + b.seed) * 0.25 : 0,
    P3 = (x: number, y: number, u: number): V3 => {
      const px = x + ((lean + shake) * (y - base)) / h;
      return cs(ax + (ex - ax) * u + px, ay + (ey - ay) * u + y, b.z + b.d * u);
    },
    col = tint(b),
    q: QItem = { dz, quads: [], lines: [], nodes: [], fill: bone() ? '#14120f' : shade(col, 0.075), col },
    L = q.lines,
    beside = sd > 0 ? camX < xi : camX > xi,
    house = b.st === 4,
    /* (broken tops) */
    jag = (y0: number, y1: number, s: number) => jagged(b, y0, y1, s);
  if (b.fell == null) near.push({ x0: ax + b.x0, x1: ax + b.x1, z0: b.z, z1: b.z + b.d, top: ay + b.top - (worn ? 3 : 0) });
  /* faces: the end toward you, the side to the avenue, the roof if you're above it */
  const front: V3[] = [P3(xi, base, 0), P3(xo, base, 0), P3(xo, tO, 0), ...jag(tO, tI, 5).map(([k, y]) => P3(xo + (xi - xo) * k, y, 0)), P3(xi, tI, 0)],
    side: V3[] = [P3(xi, base, 0), P3(xi, base, 1), P3(xi, tB, 1), ...jag(tB, tI, 9).map(([k, y]) => P3(xi, y, 1 - k)), P3(xi, tI, 0)];
  if (camY > b.top - 1) q.quads.push([[P3(xi, tI, 0), P3(xo, tO, 0), P3(xo, tO, 1), P3(xi, tB, 1)], 1]);
  if (beside) q.quads.push([side, 1]);
  if (dz > 0) q.quads.push([front, 1]);
  /* its roof, as you come over it: a parapet, seams, vents and lit skylights. (Bare, a row of them filled everything beneath you with black) */
  if (!house && camY > b.top - 1 && dz < 95 && b.fell == null) {
    const at = (s: number, u: number): V3 => {
        const y0 = tI + (tO - tI) * s,
          y1 = tB + (tO - tB) * s;
        return P3(xi + (xo - xi) * s, y0 + (y1 - y0) * u + 0.05, u);
      },
      wide = Math.abs(xo - xi),
      nx = Math.max(2, Math.round(wide / 5)),
      nz = Math.max(2, Math.round(b.d / 5)),
      m = 0.9;
    const [sx, sz] = [m / wide, m / b.d],
      rim = [at(sx, sz), at(1 - sx, sz), at(1 - sx, 1 - sz), at(sx, 1 - sz)];
    rim.forEach((p, i) => L.push([p, rim[(i + 1) % 4], 0.6]));
    for (let i = 1; i < nx; i++) L.push([at(i / nx, sz), at(i / nx, 1 - sz), 0.3]);
    for (let i = 1; i < nz; i++) L.push([at(sx, i / nz), at(1 - sx, i / nz), 0.3]);
    const lit: Line[] = [];
    for (let i = 0; i < nx; i++)
      for (let k = 0; k < nz; k++) {
        const v = h01(b.seed + 61, i * 9 + k);
        if (v > 0.4) continue;
        const [s0, s1, u0, u1] = [(i + 0.25) / nx, (i + 0.75) / nx, (k + 0.25) / nz, (k + 0.75) / nz],
          q4 = [at(s0, u0), at(s1, u0), at(s1, u1), at(s0, u1)];
        q4.forEach((p, j) => (v < 0.16 && b.dk < 0.6 ? lit : L).push([p, q4[(j + 1) % 4], 0.8]));
        if (v >= 0.16) L.push([q4[0], q4[2], 0.5], [q4[1], q4[3], 0.5]);
      }
    if (lit.length) queue({ dz: dz - 0.02, quads: [], lines: lit, nodes: [], col: '#ffd9a0' });
  }
  const run = (pl: V3[], from: number, w: number) => {
    for (let i = from; i < pl.length; i++) L.push([pl[i - 1], pl[i], w]);
  };
  const far = dz > 120;
  if (dz > 0) run(front, 2, 1);
  if (dz > 0) L.push([front[0], front[front.length - 1], 1]);
  if (beside) {
    run(side, 2, 0.8);
    if (!far) L.push([P3(xi, base, 0), P3(xi, base, 1), 0.5]);
  }
  if (house) {
    /* a pitched roof */
    const rh = b.top + 2.6,
      m = (xi + xo) / 2;
    q.quads.push([[P3(xi, b.top, 0), P3(m, rh, 0), P3(m, rh, 1), P3(xi, b.top, 1)], 1]);
    if (camX * sd > m * sd || camY > rh) q.quads.push([[P3(xo, b.top, 0), P3(m, rh, 0), P3(m, rh, 1), P3(xo, b.top, 1)], 1]);
    if (dz > 0) q.quads.push([[P3(xi, b.top, 0), P3(m, rh, 0), P3(xo, b.top, 0)], 1]);
    L.push([P3(xi, b.top, 0), P3(m, rh, 0), 1], [P3(m, rh, 0), P3(xo, b.top, 0), 1], [P3(m, rh, 0), P3(m, rh, 1), 0.9], [P3(xi, b.top, 1), P3(m, rh, 1), 0.5]);
  } else if (camY > b.top) L.push([P3(xo, tO, 0), P3(xo, tO, 1), 0.6], [P3(xo, tO, 1), P3(xi, tB, 1), 0.6]);
  const lit: Line[] = [],
    warm = b.seed % 3 ? '#ffd9a0' : '#bfefff';
  if (!b.back && !far) {
    /* floors, mullions or bracing, by its style */
    const step = house ? 3 : b.st === 1 ? 2.8 : 4,
      nr = dz < 70,
      top = Math.min(tI, tB);
    for (let y = base + step; y < top - 0.5; y += step * (nr ? 1 : 2)) {
      if (beside) L.push([P3(xi, y, 0), P3(xi, y, 1), b.st === 1 ? 0.5 : 0.28]);
      if (dz > 0 && y < Math.min(tI, tO)) L.push([P3(xi, y, 0), P3(xo, y, 0), b.st === 1 ? 0.5 : 0.28]);
    }
    if (nr && b.st === 0) for (const u of [0.25, 0.5, 0.75]) if (beside) L.push([P3(xi, base, u), P3(xi, top, u), 0.25]);
    if (b.st === 2 && beside) for (let y = base + 2; y + 9 < top; y += 9) L.push([P3(xi, y, 0), P3(xi, y + 9, 1), 0.45], [P3(xi, y, 1), P3(xi, y + 9, 0), 0.45]);
    /* windows: lit where someone's home, fewer and fewer as it goes to ruin */
    const chance = 0.46 * (1 - b.dk) + 0.04,
      n = Math.max(2, Math.round(b.d / 4)),
      m = Math.max(2, Math.round(Math.abs(xo - xi) / 4));
    for (let y = base + step * 0.6, j = 0; y < top - 1; y += step, j++) {
      if (beside) for (let i = 0; i < n; i++) if (h01(b.seed + i * 13, j) < chance) lit.push([P3(xi - sd * 0.06, y, (i + 0.25) / n), P3(xi - sd * 0.06, y, (i + 0.75) / n), 1]);
      if (dz > 0 && y < Math.min(tI, tO) - 1) for (let i = 0; i < m; i++) if (h01(b.seed + i * 17 + 5, j) < chance) lit.push([P3(xi + ((xo - xi) * (i + 0.25)) / m, y, -0.004), P3(xi + ((xo - xi) * (i + 0.75)) / m, y, -0.004), 1]);
    }
  } else if (b.back && dz < 170) for (let i = 0; i < 9; i++) if (h01(b.seed, i + 40) > b.dk * 0.8) lit.push([P3(xi, base + h * (0.35 + h01(b.seed, i) * 0.6), h01(b.seed, i + 20) * 0.9), P3(xi, base + h * (0.35 + h01(b.seed, i) * 0.6), h01(b.seed, i + 20) * 0.9 + 0.08), 1]);
  /* cracks and holes */
  if ((b.dk > 0.3 || b.fell != null) && !b.back && dz < 100 && beside)
    for (let i = 0; i < (b.fell != null ? 8 : Math.floor(b.dk * 6)); i++) {
      let u = h01(b.seed + 1, i),
        y = base + h * h01(b.seed + 2, i);
      for (let s = 0; s < 4; s++) {
        const u2 = Math.max(0, Math.min(1, u + (h01(b.seed + 3, i * 9 + s) - 0.4) * 0.22)),
          y2 = Math.max(base, y - h01(b.seed + 4, i * 9 + s) * 3.5);
        if (Math.max(y, y2) < Math.min(tI, tB)) L.push([P3(xi - sd * 0.05, y, u), P3(xi - sd * 0.05, y2, u2), 0.9]);
        u = u2;
        y = y2;
      }
    }
  queue(q);
  if (lit.length) queue({ dz: dz - 0.02, quads: [], lines: lit, nodes: [], col: bone() ? '#fff3dc' : warm });
  if (b.back || far) return;
  /* a fire burning in the worst */
  if (b.dk > 0.65 && b.seed % 3 === 0 && beside) {
    const now = S.calm ? 1 : performance.now() / 1000,
      fl: Line[] = [];
    for (let i = 0; i < 3; i++) {
      const u = 0.2 + h01(b.seed, i + 60) * 0.6,
        y = base + h * (0.3 + h01(b.seed, i + 70) * 0.45),
        k = 1.4 + (S.calm ? 0.4 : 0.8 * Math.sin(now * 8 + i * 2));
      fl.push([P3(xi - sd * 0.1, y, u - 0.03), P3(xi - sd * 0.1, y + k, u), 1], [P3(xi - sd * 0.1, y + k, u), P3(xi - sd * 0.1, y, u + 0.03), 1]);
    }
    queue({ dz: dz - 0.03, quads: [], lines: fl, nodes: [], col: '#ff6a2a' });
  }
  /* a neon sign hung out over the street, or a billboard on the wall */
  if (b.fell == null && !house && !b.over && b.seed % 5 < 2 && h > 12 && b.dk < 0.8) {
    const c2 = bone() ? '#ffffff' : NEON[b.seed % NEON.length],
      y0 = base + h * 0.35,
      dead = b.dk > 0.5 && b.seed % 2 === 0,
      w = dead ? 0.3 : 1,
      sq: QItem = { dz: dz - 0.05, quads: [], lines: [], nodes: [], fill: '#05060a', col: c2 };
    if (b.seed % 5 === 0) {
      const a = xi - sd * 0.3,
        z = xi - sd * 2.9,
        u = 0.12,
        hh = Math.min(10, h * 0.45);
      sq.quads.push([[P3(a, y0, u), P3(z, y0, u), P3(z, y0 + hh, u), P3(a, y0 + hh, u)], 1]);
      sq.lines.push([P3(a, y0, u), P3(z, y0, u), w], [P3(z, y0, u), P3(z, y0 + hh, u), w], [P3(z, y0 + hh, u), P3(a, y0 + hh, u), w], [P3(a, y0 + hh, u), P3(a, y0, u), w]);
      for (let i = 0; i < 4; i++) {
        const y = y0 + hh * (0.12 + i * 0.22),
          g = hh * 0.15,
          l = a - sd * 0.6,
          r = z + sd * 0.6;
        sq.lines.push([P3(l, y, u), P3(r, y + g * (b.seed % 2 ? 1 : 0), u), w], [P3(l, y + g, u), P3(r, y + g, u), w], [P3(i % 2 ? l : r, y, u), P3(i % 2 ? l : r, y + g, u), w]);
      }
    } else if (beside) {
      const a = xi - sd * 0.25,
        hh = Math.min(6, h * 0.3);
      sq.quads.push([[P3(a, y0, 0.15), P3(a, y0, 0.85), P3(a, y0 + hh, 0.85), P3(a, y0 + hh, 0.15)], 1]);
      sq.lines.push([P3(a, y0, 0.15), P3(a, y0, 0.85), w], [P3(a, y0, 0.85), P3(a, y0 + hh, 0.85), w], [P3(a, y0 + hh, 0.85), P3(a, y0 + hh, 0.15), w], [P3(a, y0 + hh, 0.15), P3(a, y0, 0.15), w]);
      for (let i = 0; i < 3; i++) sq.lines.push([P3(a, y0 + hh * (0.25 + i * 0.25), 0.22), P3(a, y0 + hh * (0.25 + i * 0.25), 0.35 + h01(b.seed, i + 80) * 0.42), w * 0.8]);
    }
    queue(sq);
  }
  /* a mast with a red light on the tall ones */
  if (b.fell == null && b.top > 20 && b.seed % 2) {
    const m = (xi + xo) / 2;
    queue({ dz: dz - 0.01, quads: [], lines: [[P3(m, b.top, 0.5), P3(m, b.top + 6, 0.5), 0.9], [P3(m - 0.5, b.top + 6, 0.5), P3(m + 0.5, b.top + 6, 0.5), 1], [P3(m, b.top + 5.5, 0.5), P3(m, b.top + 6.5, 0.5), 1]], nodes: [], col: RED });
  }
}

/** an air bridge: overhead ones in the buildings' own lines, low ones in hazard amber with chevrons */
function bridge(s: Span) {
  s.sx = null;
  s.rc = null;
  const dz = s.z - C.z;
  if (dz > FAR || dz + s.d < -1) return;
  if (s.fall != null) return slabs(s);
  if (s.hold) broken(s);
  const x = X(s.z),
    y = Y(s.z) + s.y,
    col = s.hit > 0 ? HIT : s.low || s.hold ? AMBER : bone() ? '#e9e2d6' : s.dk > 0.5 ? '#a08e80' : NEON[s.seed % 3],
    q: QItem = { dz, quads: [], lines: [], nodes: [], fill: '#070a12', col },
    P3 = (u: number, v: number, w: number) => cs(x + u, y + v, s.z + w),
    us = [-16, -10.7, -5.3, 0, 5.3, 10.7, 16],
    t = s.th;
  for (let i = 1; i < us.length && !s.hold; i++) {
    const a = us[i - 1],
      b = us[i];
    if (C.y > y + t) q.quads.push([[P3(a, t, 0), P3(b, t, 0), P3(b, t, s.d), P3(a, t, s.d)], 1]);
    if (C.y < y - t) q.quads.push([[P3(a, -t, 0), P3(b, -t, 0), P3(b, -t, s.d), P3(a, -t, s.d)], 1]);
    if (dz > 0) q.quads.push([[P3(a, -t, 0), P3(b, -t, 0), P3(b, t, 0), P3(a, t, 0)], 1]);
    q.lines.push([P3(a, t, 0), P3(b, t, 0), 1], [P3(a, -t, 0), P3(b, -t, 0), 1], [P3(b, -t, 0), P3(b, t, 0), 0.6]);
    if (C.y < y - t) q.lines.push([P3(a, -t, s.d), P3(b, -t, s.d), 0.7], [P3(b, -t, 0), P3(b, -t, s.d), 0.4]);
    if (C.y > y + t) q.lines.push([P3(a, t, s.d), P3(b, t, s.d), 0.7]);
    if (s.low) {
      /* chevrons, pointing out to either side of the danger */
      const m = (a + b) / 2;
      for (const k of [-1.2, 0.6]) q.lines.push([P3(m + k - 0.6, -t * 0.7, -0.05), P3(m + k + 0.6, 0, -0.05), 0.9], [P3(m + k + 0.6, 0, -0.05), P3(m + k - 0.6, t * 0.7, -0.05), 0.9]);
    } else if (h01(s.seed, i) > s.dk * 0.8) q.lines.push([P3(a + 1, 0, -0.05), P3(b - 1, 0, -0.05), 0.8]);
  }
  if (!s.gone) {
    const k = 1 - s.hp / s.max;
    for (let i = 0; i < Math.floor(k * 8) && !s.hold; i++) {
      const u = (h01(s.seed, i) - 0.5) * 26;
      q.lines.push([P3(u, t, -0.06), P3(u + 1.2, 0, -0.06), 1], [P3(u + 1.2, 0, -0.06), P3(u - 0.4, -t, -0.06), 1]);
    }
    const c = P3(0, -sagAt(s, 0), 0);
    if (c[2] > NEAR * 2) {
      const k2 = F / c[2],
        px = W / 2 + c[0] * k2,
        py = H / 2 - c[1] * k2;
      if (!s.hold) s.rc = [px - 15 * k2, py - t * k2, px + 15 * k2, py + t * k2];
      [s.sx, s.sy] = toScr(px, py);
      s.sr = Math.max(8, (s.hold ? 4 : t) * k2);
      s.cz = c[2];
    }
  }
  queue(q);
}

const slabFill = () => (bone() ? '#14120f' : '#0b0d14');
/** a bridge brought down: it breaks into lumps that tumble into the street, and lie there */
function slabs(s: Span) {
  const col = s.low || s.hold ? AMBER : bone() ? '#e9e2d6' : s.dk > 0.5 ? '#a08e80' : NEON[s.seed % 3];
  for (let i = 0; i < 9; i++)
    for (const k of [0, 1])
      for (const top of [0, 1]) {
        const n = i * 4 + k * 2 + top,
          u = (i - 4) * 3.55,
          [r1, r2, r3] = [h01(s.seed + 21, n), h01(s.seed + 22, n), h01(s.seed + 23, n)],
          y0 = s.y - sagAt(s, u) + (top - 0.5) * s.th,
          q = dropped(s.fall!, u, y0 - LOW.city! - 0.6 - r2 * (top ? 3 : 1.2), r1);
        /* (no two the same size, and they scatter as they fall) */
        chunk([X(s.z) + u + (r2 - 0.5) * 5 * q.out, Y(s.z) + y0 - q.drop, s.z + s.d * (0.25 + 0.5 * k) + (r3 - 0.5) * 9 * q.out], 1.78 - 0.5 * r3 * q.out, s.th / 2, s.d / 4, q.turn * (S.calm ? 0.4 : 1), (r2 - 0.5) * q.turn, 1 - 0.18 * q.out, s.seed + n, col, slabFill());
      }
}
/** the big pieces of one you shot down: hazard amber, swinging from their bars, then dropping */
function hanging(s: Span) {
  const rods: Line[] = [];
  for (const b of s.slabs!) {
    b.sx = null;
    if (b.gone) continue;
    const sway = S.calm || b.drop != null ? 0 : Math.sin(performance.now() / 260 + b.seed) * 0.12,
      p: V3 = [X(b.z) + b.x + sway * 4, Y(b.z) + b.y, b.z];
    chunk(p, 2.5, 1.5, 1.8, sway + (S.calm ? 0.2 : b.dy * 0.09), b.dy * 0.06, 0.92, b.seed, b.hit > 0 ? HIT : AMBER, slabFill());
    if (b.drop == null) for (const k of [-1, 1]) rods.push([cs(p[0] + k * 1.6, p[1] + 1.1, p[2]), cs(X(b.z) + (b.x > 0 ? 16 : -16), Y(b.z) + s.y + 1.4 + k * 0.5, b.z), 0.8]);
    const c = cs(...p);
    if (c[2] < NEAR * 2) continue;
    [b.sx, b.sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F);
    b.sr = Math.max(9, (2.6 * F) / c[2]);
    b.cz = c[2];
  }
  if (rods.length) queue({ dz: s.z - C.z, quads: [], lines: rods, nodes: [], col: AMBER });
}
/** one that has given way at one end: it cracks apart from the loose end back, and hangs there in slabs, held together by its reinforcing bars, while bits
    of it go on down into the street */
function broken(s: Span) {
  const col = s.hit > 0 ? HIT : AMBER,
    rods: Line[] = [];
  let was: V3 | null = null;
  for (let i = 0; i < 7; i++) {
    const u = (i - 3) * 4.6,
      /* (0 at the loose end, 1 where it still holds) */
      far = (1 + (s.hold! * u) / 13.8) / 2,
      k = Math.min(1, Math.max(0, ((s.sag ?? 0) - far * 0.22) / SAG) ** 2),
      [r1, r2] = [h01(s.seed + 21, i), h01(s.seed + 22, i)],
      y = s.y - sagAt({ ...s, sag: SAG } as Span, u) * k,
      p: V3 = [X(s.z) + u, Y(s.z) + y + (r1 - 0.5) * 1.1 * k, s.z + s.d / 2 + (r2 - 0.5) * 1.4 * k];
    chunk(p, 2.05, s.th, s.d / 2, (s.hold! * 0.45 + (r2 - 0.5) * 0.7) * k * (1 - far * 0.6), (r1 - 0.5) * 0.3 * k, 0.97, s.seed + i, col, slabFill());
    if (was) for (const o of [-0.6, 0.6]) rods.push([cs(was[0] + 1.8, was[1] + o * s.th, was[2]), cs(p[0] - 1.8, p[1] + o * s.th, p[2]), 0.7]);
    was = p;
    if (i % 2 === 0 && s.sag) {
      const h = s.y - LOW.city! - 1,
        q = dropped(s.sag, u, h, r2);
      chunk([X(s.z) + u + (r1 - 0.5) * 3, Y(s.z) + s.y - q.drop, s.z + (r2 - 0.2) * s.d], 0.9, 0.7, 1, q.turn * 2, q.turn, 0.85, s.seed + 40 + i, col, slabFill());
    }
  }
  queue({ dz: s.z - C.z, quads: [], lines: rods, nodes: [], col });
}

/** the building that comes down at a crossing, once it has begun to go: it crumbles, floor by floor, into a heap that blocks the avenue */
function heap(h: Hop) {
  const f = h.fall!,
    { tall, wide, deep, floors } = FALLER,
    z0 = h.z + h.len * LIES - deep / 2;
  for (let j = 0; j < floors; j++)
    for (const a of [0, 1])
      for (const c of [0, 1]) {
        const n = j * 4 + a * 2 + c,
          [r1, r2] = [h01(f.seed + 11, n), h01(f.seed + 12, n)],
          q = heaped(f.t!, j, a, c, r1, r2),
          turn = q.turn * (S.calm ? 0.4 : 1);
        chunk([BX(z0 + deep / 2) + f.s * q.x, Y(z0 + deep / 2) + q.y, z0 + q.z], wide / 4, tall / floors / 2, deep / 4, turn, turn * (r1 - 0.5), q.left, f.seed + n, AMBER, '#0d0a08');
      }
}
/** the building at a crossing that's about to come down: standing on the row beside the avenue, shuddering as it cracks */
function faller(h: Hop) {
  const f = h.fall!,
    { tall: LONG, wide: WIDE, deep: D } = FALLER,
    z0 = h.z + h.len * LIES - D / 2,
    dz = z0 - C.z;
  if (f.hit || dz > FAR || dz + D < -2) return;
  if (f.t != null && f.t > CRACK_T) return heap(h);
  const x0 = BX(z0 + D / 2) + (f.t && !S.calm ? Math.sin(f.t * 70) * 0.25 : 0),
    y0 = Y(z0 + D / 2) - 8,
    s = f.s,
    /* u: away from the avenue, v: up the building */
    P3 = (u: number, v: number, w: number): V3 => cs(x0 + s * (17 + u), y0 + v, z0 + w),
    col = f.t == null ? '#c9a06a' : AMBER,
    q: QItem = { dz, quads: [], lines: [], nodes: [], fill: '#0d0a08', col },
    L = q.lines,
    quad = (p: V3[]) => q.quads.push([p, 1]),
    cu = (C.x - x0) * s - 17,
    cv = C.y - y0;
  if (cu < 0) quad([P3(0, 0, 0), P3(0, LONG, 0), P3(0, LONG, D), P3(0, 0, D)]);
  if (cu > WIDE) quad([P3(WIDE, 0, 0), P3(WIDE, LONG, 0), P3(WIDE, LONG, D), P3(WIDE, 0, D)]);
  if (cv > LONG) quad([P3(0, LONG, 0), P3(WIDE, LONG, 0), P3(WIDE, LONG, D), P3(0, LONG, D)]);
  if (dz > 0) quad([P3(0, 0, 0), P3(WIDE, 0, 0), P3(WIDE, LONG, 0), P3(0, LONG, 0)]);
  for (const u of [0, WIDE]) L.push([P3(u, 0, 0), P3(u, LONG, 0), 1], [P3(u, LONG, 0), P3(u, LONG, D), 0.8], [P3(u, 0, D), P3(u, LONG, D), 0.5]);
  L.push([P3(0, LONG, 0), P3(WIDE, LONG, 0), 1], [P3(0, LONG, D), P3(WIDE, LONG, D), 0.6], [P3(0, 0, 0), P3(WIDE, 0, 0), 1]);
  const lit: Line[] = [];
  for (let v = 3.2; v < LONG; v += 3.2) {
    L.push([P3(0, v, 0), P3(WIDE, v, 0), 0.35]);
    if (cu < 0 && dz < 130) L.push([P3(0, v, 0), P3(0, v, D), 0.3]);
    for (let u = 1; u < WIDE - 1; u += 2.5) if (h01(f.seed + Math.round(u * 9), Math.round(v * 5)) > 0.55) lit.push([P3(u, v - 1.5, -0.05), P3(u + 1.4, v - 1.5, -0.05), 1]);
  }
  queue(q);
  if (lit.length) queue({ dz: dz - 0.02, quads: [], lines: lit, nodes: [], col: '#ffd9a0' });
}

/** street furniture: lamps, traffic lights and crossings at each corner, the side streets, and power lines */
function street() {
  const c = G.L.city!,
    base = LOW.city!,
    lamp: QItem = { dz: FAR - 1, quads: [], lines: [], nodes: [], col: bone() ? '#fff3dc' : '#8fd8ff' };
  const at = (x: number, y: number, z: number) => cs(BX(z) + x, Y(z) + y, z);
  for (let z = Math.ceil((C.z - 4) / 32) * 32; z < C.z + 170; z += 32) {
    /* (none past its last street) */
    const { z0, z1 } = ends(G.L, z);
    if (biomeAt(z) !== 'city' || z < z0 - 10 || z > z1 + 10 || c.stops.some((s) => Math.abs(s - z) < 13)) continue;
    const dark = c.blocks.length && (G.L.zones.filter((q) => q.z0 <= z).pop()?.dk ?? 0) > 0.5,
      l: Line[] = [];
    for (const [c0, s] of streetsAt(G.L, z).flatMap((c) => [[c, -1], [c, 1]])) {
      /* (where things have gone to pieces, half the lamps are out or down) */
      if (dark && h01(z, s) < 0.5) continue;
      l.push([at(c0 + s * 13.6, base, z), at(c0 + s * 13.6, base + 6, z), 0.7], [at(c0 + s * 13.6, base + 6, z), at(c0 + s * 11, base + 6.5, z), 0.8], [at(c0 + s * 11.6, base + 6.3, z), at(c0 + s * 10.6, base + 6.3, z), 1]);
    }
    if (l.length) queue({ ...lamp, dz: z - C.z, lines: l });
  }
  const state = lights(G.traf?.t ?? 0);
  for (const s of c.stops) {
    const dz = s - C.z;
    if (dz < -12 || dz > FAR) continue;
    const sts = streetsAt(G.L, s);
    for (const c0 of sts) {
      const out1 = (sd: number) => (sts.some((o) => (o - c0) * sd > 0) ? 37 : 70),
        h = STREET / 2 - 1.5,
        q: QItem = { dz: dz + h, quads: [], lines: [], nodes: [], col: bone() ? '#b8b0a4' : P()[1] };
      for (const sd of [-1, 1]) {
        for (const e of [-h, h]) q.lines.push([at(c0 + sd * 14.5, base, s + e), at(c0 + sd * out1(sd), base, s + e), 0.7]);
        for (let x = 18; x < out1(sd) - 4; x += 8) q.lines.push([at(c0 + sd * x, base, s), at(c0 + sd * (x + 4), base, s), 0.5]);
      }
      /* zebra crossings */
      if (dz < 130) for (const e of [-h - 1, h + 1]) for (let x = -12; x <= 12; x += 3) q.lines.push([at(c0 + x, base, s + e - 1.2), at(c0 + x, base, s + e + 1.2), 0.8]);
      queue(q);
      if (dz > 160) continue;
      /* a mast each side with an arm out over the lanes, three lamps on it */
      const pole: Line[] = [],
        on: Line[] = [],
        out: Line[] = [],
        white: Line[] = [];
      for (const sd of [-1, 1] as const) {
        const z = s + sd * (h + 1),
          key = `${s} ${c0} ${sd}`;
        let o = c.lights.get(key);
        if (!o) c.lights.set(key, (o = { ct: 1, kind: 'light', x: c0 + sd * 7, y: base + 5.4, z, sd, hp: 2, max: 2, hit: 0, t: 0 }));
        if (o.gone) {
          o.sx = null;
          /* shot down: it topples away from you, dark, and lies in the road */
          const a = Math.min(1.5, (o.fall ?? 9) ** 2 * 3),
            T = (x: number, y: number) => at(c0 + sd * x, base + 0.15 + y * Math.cos(a), z + y * Math.sin(a));
          out.push([T(13.4, 0), T(13.4, 7), 0.8], [T(13.4, 7), T(3.5, 7), 0.8]);
          for (const x of [4.5, 9]) out.push([T(x - 0.6, 7), T(x - 0.6, 4.2), 0.7], [T(x + 0.6, 7), T(x + 0.6, 4.2), 0.7], [T(x - 0.6, 4.2), T(x + 0.6, 4.2), 0.7]);
          continue;
        }
        mark(o, 4, 0);
        const from = pole.length;
        pole.push([at(c0 + sd * 13.4, base, z), at(c0 + sd * 13.4, base + 7, z), 0.9], [at(c0 + sd * 13.4, base + 7, z), at(c0 + sd * 3.5, base + 7, z), 0.9]);
        for (const x of [4.5, 9]) {
          pole.push([at(c0 + sd * x - 0.6, base + 7, z), at(c0 + sd * x - 0.6, base + 4.2, z), 0.8], [at(c0 + sd * x + 0.6, base + 7, z), at(c0 + sd * x + 0.6, base + 4.2, z), 0.8], [at(c0 + sd * x - 0.6, base + 4.2, z), at(c0 + sd * x + 0.6, base + 4.2, z), 0.8]);
          (['red', 'amber', 'green'] as const).forEach((k, i) => {
            const y = base + 6.5 - i * 0.85;
            (k === state ? on : out).push([at(c0 + sd * x - 0.35, y, z - 0.1), at(c0 + sd * x + 0.35, y, z - 0.1), k === state ? 1 : 0.3], [at(c0 + sd * x, y - 0.3, z - 0.1), at(c0 + sd * x, y + 0.3, z - 0.1), k === state ? 1 : 0.3]);
          });
        }
        if (o.hit > 0) white.push(...pole.splice(from));
      }
      if (white.length) queue({ dz: dz - h - 0.01, quads: [], lines: white, nodes: [], col: HIT });
      queue({ dz: dz - h, quads: [], lines: [...pole, ...out], nodes: [], col: '#8b97ab' });
      queue({ dz: dz - h - 0.02, quads: [], lines: on, nodes: [], col: { red: '#ff3b4d', amber: '#ffc83d', green: '#3dff8a' }[state] });
    }
  }
  for (const w of c.wires) {
    const dz = w.z - C.z;
    if (dz < 0 || dz > 190) continue;
    const l: Line[] = [],
      c0 = streetsAt(G.L, w.z)[0],
      [a, b] = w.ends;
    /* a mast on each roof, with a crossarm for the lines */
    for (const e of w.ends) l.push([at(c0 + e.x, e.roof, w.z), at(c0 + e.x, e.y + 0.4, w.z), 0.9], [at(c0 + e.x, e.y, w.z - 0.4), at(c0 + e.x, e.y, w.z + w.n * 0.7), 0.9]);
    for (let i = 0; i < w.n; i++) {
      const z = w.z + i * 0.7;
      /* (where the place is falling down one has snapped, and hangs down the front of the building at each end) */
      if (w.dk > 0.6 && i === 0) {
        for (const e of w.ends) {
          const s = Math.sign(e.x),
            to = e.x - s * 2.2;
          l.push([at(c0 + e.x, e.y, z), at(c0 + to, e.y - 1, z), 0.6], [at(c0 + to, e.y - 1, z), at(c0 + to - s * 0.4, e.roof - 6, z), 0.6]);
        }
        continue;
      }
      let p: V3 | null = null;
      for (let k = 0; k <= 8; k++) {
        const u = k / 8,
          v = at(c0 + a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - Math.sin(u * Math.PI) * (2.6 + i * 0.3), z);
        if (p) l.push([p, v, 0.6]);
        p = v;
      }
    }
    queue({ dz, quads: [], lines: l, nodes: [], col: '#9fb4cc' });
  }
}

/** the expressway beside the rail: a dark deck with bright kerbs and lane dashes, lamp masts down the middle. At each end it turns away from you
    and runs off out of sight (level/city.ts laneAt) */
function expressway() {
  const base = LOW.road!,
    st = 10;
  for (const [i, { b, z0: from }] of G.L.zones.entries()) {
    const to = G.L.zones[i + 1]?.z0 ?? Infinity;
    if (b !== 'road' || from > C.z + FAR || to < C.z) continue;
    const in_ = Math.max(from, C.z) + 0.01,
      [s0, s1] = laneRun(G.L, in_, 0),
      { z0, z1 } = ends(G.L, in_),
      /* (off to the side it's all at one distance: drawn only if that's in view) */
      a = z0 > C.z - 40 ? s0 : Math.floor(C.z / st) * st,
      e = z1 < C.z + FAR ? s1 : C.z + FAR;
    for (let s = Math.max(a, -60); s < e; ) {
      /* (shorter pieces round the turn) */
      const bend = (s < z0 && s > z0 - 50) || (s + st > z1 && s < z1 + 50),
        on = Math.min(e, s + (bend ? 5 : st)),
        P = [s, on].map((q) => laneAt(G.L, in_, 0, q));
      if (Math.max(P[0][1], P[1][1]) + 14 < C.z || Math.min(P[0][1], P[1][1]) > C.z + FAR) {
        s = on;
        continue;
      }
      const at = (x: number, y: number, u: number) => {
          const [px, pz, yaw] = u === 0 ? P[0] : u === 1 ? P[1] : laneAt(G.L, in_, 0, s + (on - s) * u),
            z = pz - Math.sin(yaw) * x;
          return cs(X(z) + px + Math.cos(yaw) * x, Y(z) + base + y, z);
        },
        dz = (P[0][1] + P[1][1]) / 2 - C.z - 0.1,
        q: QItem = { dz, quads: [[[at(-14, 0.1, 0), at(14, 0.1, 0), at(14, 0.1, 1), at(-14, 0.1, 1)], 1]], lines: [], nodes: [], fill: '#07080d', col: bone() ? '#d8d0c4' : '#7f9cc8' };
      for (const x of [-14, 14]) q.lines.push([at(x, 0.1, 0), at(x, 0.1, 1), 1], [at(x, 1.1, 0), at(x, 1.1, 1), 0.8]);
      q.lines.push([at(-0.4, 0.1, 0), at(-0.4, 0.1, 1), 0.9], [at(0.4, 0.1, 0), at(0.4, 0.1, 1), 0.9]);
      for (const x of [-9.2, -4.9, 4.9, 9.2]) q.lines.push([at(x, 0.1, 0.1), at(x, 0.1, 0.6), 0.6]);
      if (Math.floor(on / 40) !== Math.floor(s / 40) && dz < 150) q.lines.push([at(0, 0, 0), at(0, 7, 0), 0.7], [at(-2.4, 7.4, 0), at(0, 7, 0), 0.9], [at(0, 7, 0), at(2.4, 7.4, 0), 0.9]);
      queue(q);
      s = on;
    }
  }
}

/** where a city ends, its avenue meets one last street, running off to either side; and striped barriers across, as the avenue goes no further */
function lastStreets() {
  const base = LOW.city! + 0.1,
    h = STREET / 2,
    kerb = bone() ? '#d8d0c4' : '#7f9cc8';
  G.L.zones.forEach((q, i) => {
    if (q.b !== 'city') return;
    const nx = G.L.zones[i + 1],
      pv = G.L.zones[i - 1];
    for (const [z, on] of [pv && pv.b !== 'city' ? [q.z0 + LAST, -1] : null, nx && nx.b !== 'city' ? [nx.z0 - LAST, 1] : null].filter((v) => !!v)) {
      const dz = z - C.z;
      if (dz < -h || dz > FAR) continue;
      const { z0, z1 } = ends(G.L, z);
      if (z > z0 && z < z1) continue;
      const c0 = streetsAt(G.L, z)[0],
        /* (e: toward the edge of the city) */
        at = (x: number, y: number, e: number) => cs(BX(z + e * on) + c0 + x, Y(z + e * on) + base + y, z + e * on),
        deck: QItem = { dz: dz + h, quads: [], lines: [], nodes: [], fill: '#07080d', col: kerb };
      for (const sd of [-1, 1]) {
        for (let x = 0; x < AWAY; x += 20) {
          deck.quads.push([[at(sd * x, 0, -h), at(sd * (x + 20), 0, -h), at(sd * (x + 20), 0, h), at(sd * x, 0, h)], 1]);
          for (const u of [3, 13]) deck.lines.push([at(sd * (x + u), 0, -4), at(sd * (x + u + 4), 0, -4), 0.5]);
          deck.lines.push([at(sd * x, 0, h), at(sd * (x + 20), 0, h), 1], [at(sd * x, 1, h), at(sd * (x + 20), 1, h), 0.7]);
          if (x >= 20) deck.lines.push([at(sd * x, 0, -h), at(sd * (x + 20), 0, -h), 1]);
        }
        deck.lines.push([at(sd * 15, 0, -h), at(sd * 20, 0, -h), 1]);
      }
      queue(deck);
      if (dz > 190) continue;
      const wall: QItem = { dz: dz + h * on - 0.05, quads: [[[at(-15, 0, h), at(15, 0, h), at(15, 2.6, h), at(-15, 2.6, h)], 1]], lines: [[at(-15, 0, h), at(15, 0, h), 1], [at(-15, 2.6, h), at(15, 2.6, h), 1]], nodes: [], fill: '#140f05', col: '#ffc83d' };
      for (let x = -15; x < 15; x += 3) wall.lines.push([at(x, 0, h), at(x + 1.5, 2.6, h), 0.9]);
      queue(wall);
    }
  });
}

/** the dirt road a supply convoy takes over open country: worn edges and wheel ruts, winding away ahead */
function trail() {
  const c = G.L.convoy,
    st = 8;
  if (!c || c.br || c.z > C.z + FAR) return;
  for (let z = Math.max(Math.floor(C.z / st) * st, Math.floor((c.z - 40) / st) * st); z < Math.min(C.z + FAR, c.end + 150); z += st) {
    if (biomeAt(z) !== 'field' || biomeAt(z + st) !== 'field') continue;
    const at = (x: number, u: number) => cs(X(z + u) + trailX(G.L, z + u) + x, Y(z + u) + groundAt(z + u) + 0.1, z + u),
      rough = (x: number, u: number) => x + Math.sin((z + u) * 1.7 + x) * 0.5,
      q: QItem = { dz: z + st / 2 - C.z - 0.1, quads: [[[at(-10, 0), at(10, 0), at(10, st), at(-10, st)], 1]], lines: [], nodes: [], fill: '#0d0a07', col: '#c79a62' };
    for (const x of [-10, 10]) q.lines.push([at(rough(x, 0), 0), at(rough(x, st), st), 0.9]);
    for (const x of [-6.6, -3.8, 3.8, 6.6]) q.lines.push([at(x, 0.6), at(x, st - 0.6), 0.4]);
    queue(q);
  }
}

export function queueCity() {
  trail();
  queueBridge();
  if (!G.L.city) return;
  for (const t of G.L.towers) {
    if (t.z > C.z + FAR || t.z + t.d < C.z || (t.fall ?? 0) > 1) continue;
    const x = X(t.z) + t.x;
    near.push({ x0: x - t.hw, x1: x + t.hw, z0: t.z, z1: t.z + t.d, top: Y(t.z) - 5 + t.h });
  }
  for (const b of G.L.city.blocks) {
    if (b.z > C.z + FAR) break;
    if (b.z + b.d > C.z - 4) block(b);
  }
  for (const s of G.L.city.spans) {
    bridge(s);
    if (s.slabs) hanging(s);
  }
  for (const h of G.L.hops ?? []) if (h.fall) faller(h);
  if (G.L.city.blocks.length) street();
  lastStreets();
  expressway();
}

/* ---------- solid models ---------- */
/** where it is on screen, so you can aim at it */
function mark(o: CityBit | Car, r: number, up: number) {
  o.sx = null;
  const x = BX(o.z) + o.x,
    y = Y(o.z) + o.y + up,
    c = cs(x, y, o.z);
  if (c[2] < 4 || c[2] > FAR || hidden(x, y, o.z)) return null;
  /* (a car on a road off to the side, from inside a crevasse) */
  if ('car' in o && rockBetween([C.x, C.y, C.z], [x, y, o.z])) return null;
  const px = W / 2 + (c[0] / c[2]) * F;
  if (px < -140 || px > W + 140) return null;
  [o.sx, o.sy] = toScr(px, H / 2 - (c[1] / c[2]) * F);
  o.sr = Math.max(5, (r * F) / c[2]);
  o.cz = c[2];
  return c[2];
}
const CARCOL = ['#58c8ff', '#ff5fae', '#ffd25a', '#8dff9a', '#b69bff', '#ff8a4d'];
/** a little bigger than life, so you can tell them apart from up here */
const BIG = 1.12;
function drawCar(a: Car, cz: number) {
  const col = bone() ? '#efe7da' : (civCol(a.car) ?? CARCOL[a.col]),
    wx = BX(a.z) + a.x,
    wy = Y(a.z) + a.y + ((a.car === 'hover' || a.car === 'hoverpod') && !S.calm ? Math.sin(a.t * 2) * 0.15 : 0),
    /* which way it faces: along the road either way, or across it */
    [sn, cn] = [Math.sin(a.yaw ?? 0) * BIG, Math.cos(a.yaw ?? 0) * BIG],
    m = new Solid(
      a.cross ? (p) => [wx + p[2] * a.dir * BIG, wy + p[1] * BIG, a.z - p[0] * a.dir * BIG] : (p) => [wx + (p[0] * cn + p[2] * sn) * a.dir, wy + p[1] * BIG, a.z + (p[2] * cn - p[0] * sn) * a.dir],
      a.hit > 0,
    );
  /* (the headset has less to spare: its full detail is kept for the ones close by) */
  const [near2, near1] = rec.on ? [24, 62] : [48, 105];
  drawCiv(m, a.car, col, cz < near2 ? 2 : cz < near1 ? 1 : 0, S.calm ? 0 : (a.cross ? a.x : (a.s ?? a.z)) * a.dir, a.t);
  m.paint();
}
/** the airliner or jet far off in the sky, painted before the rest of the scene so everything else is in front of it; or the news helicopter over the
    roofs, close by and in full detail */
export function drawAir() {
  const a = G.traf?.air;
  if (!a || shutIn(G.z, Math.min(a.z, G.z + 60))) return;
  const wx = X(G.z) + a.x,
    wy = Y(G.z) + a.y,
    c = cs(wx, wy, a.z);
  if (c[2] < 4) return;
  const heli = a.k === 'newsheli',
    /* (the same scale as the cars below) */
    k = airSize(a.k) * BIG,
    y = Math.atan2(a.vx, a.vz) + (heli ? 0.5 * Math.sign(a.x) : 0),
    [sn, cn] = [Math.sin(y) * k, Math.cos(y) * k],
    m = new Solid((p) => [wx + p[0] * cn + p[2] * sn, wy + p[1] * k, a.z + p[2] * cn - p[0] * sn]);
  drawCiv(m, a.k, a.far ? shade(bone() ? '#efe7da' : civCol(a.k)!, 0.75 * a.on) : bone() ? '#efe7da' : civCol(a.k)!, a.far ? 0 : 2, 0, a.t, a.reg);
  m.paint();
}
function drawBit(o: CityBit) {
  const wx = BX(o.z) + o.x,
    wy = Y(o.z) + o.y,
    sd = Math.sign(wx - X(o.z)) || 1,
    /* guns turn on you */
    an = Math.atan2(C.x - wx, C.z - o.z),
    ca = Math.cos(an),
    sa = Math.sin(an),
    m = new Solid((p) => [wx + p[0], wy + p[1], o.z + p[2]], o.hit > 0),
    up = Math.atan2(C.y - wy - 2, Math.hypot(C.x - wx, C.z - o.z)),
    /* (a turret's frame: z toward you) */
    t = m.sub((p) => {
      const y = p[1] * Math.cos(up) + p[2] * Math.sin(up),
        z = p[2] * Math.cos(up) - p[1] * Math.sin(up);
      return [p[0] * ca + z * sa, 2 + y, -p[0] * sa + z * ca];
    }),
    c = bone() ? '#ffffff' : GUNCOL,
    mf = o.mf ?? 0;
  if (o.kind === 'bar') m.block([-1.4, 1.4, -0.5, 0.5], 0, [-1.3, 1.3, -0.2, 0.2], 1.3, AMBER, {}, { back: seams(0.25, 0.5, 0.75) });
  else if (o.kind === 'dish') {
    m.tube([0, 0, 0], [0, 1.6, 0], 0.25, 0.2, 6, '#9fd8ff');
    const r = 2.1,
      n: V3 = [-sd * 0.55, 0.6, -0.58],
      rim = Array.from({ length: 12 }, (_, i): V3 => {
        const k = (i / 12) * 6.283;
        return [Math.cos(k) * r * 0.8 - n[0] * 0.9 + -sd * 0.4, 2.4 + Math.sin(k) * r * 0.8, Math.cos(k) * r * 0.4 * -sd - 0.6];
      });
    m.face(rim, [sd * 0.8, 2, 1], '#9fd8ff', { two: true, lit: 0.25 });
    m.lines([...[0, 4, 8].map((i): V3[] => [rim[i], [-sd * 1.5, 2.9, -1.6]]), [rim[0], rim[6]], [rim[3], rim[9]]], '#9fd8ff', 0.8);
  } else if (o.kind === 'tank') {
    for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) m.lines([[[x, 0, z], [x * 0.9, 1.6, z * 0.9]]], '#86b9d8', 1.2);
    m.tube([0, 1.6, 0], [0, 4.2, 0], 1.7, 1.7, 9, '#86b9d8', {});
    m.tube([0, 4.2, 0], [0, 5.2, 0], 1.75, 0.1, 9, '#86b9d8', { lit: 0.5 });
  } else {
    /* a gun: an armoured drum, and its weapon on top, turning to follow you */
    m.block([-2, 2, -2, 2], 0, [-1.5, 1.5, -1.5, 1.5], 1.4, c, { dark: 0.08 }, { back: louvres(0.15, 0.85, 0.25, 0.75, 3), left: piping(0.4), right: piping(0.4) });
    t.box([-1, 1, -1.2, 0.8], -0.7, 0.9, c, { bias: 0.8 }, { left: louvres(0.2, 0.8, 0.2, 0.8, 3), right: louvres(0.2, 0.8, 0.2, 0.8, 3) });
    if (o.kind === 'msl') {
      for (const s of [-1, 1]) {
        t.box([s > 0 ? 1.05 : -2.4, s > 0 ? 2.4 : -1.05, -1, 1.6], -0.6, 0.9, c, { bias: 1 }, { front: louvres(0.1, 0.9, 0.1, 0.9, 2) });
        for (const x of [1.4, 2.05]) for (const y of [-0.2, 0.5]) t.tube([s * x, y, 1.5], [s * x, y, 2], 0.24, 0.05, 5, '#ffd25a', { bias: 1.5 });
      }
    } else if (o.kind === 'art') {
      t.tube([0, 0.2, 0.6], [0, 0.2, 5.4 - mf * 8], 0.5, 0.36, 8, c, { lit: 0.5, bias: 1.4 });
      t.tube([0, 0.2, 4.9 - mf * 8], [0, 0.2, 5.8 - mf * 8], 0.62, 0.62, 8, c, { lit: 0.5, bias: 1.8 });
    } else for (const s of [-0.45, 0.45]) t.tube([s, 0.1, 0.6], [s, 0.1, 3.4], 0.2, 0.15, 6, c, { lit: 0.5, bias: 1.4 });
    if (o.kind === 'post') m.lines([[[-3, 0, -1.8], [-2.6, 1.2, -2], [2.6, 1.2, -2], [3, 0, -1.8]]], AMBER, 1.4);
    if (mf > 0) t.glow([0, 0.2, 5], 2.6, '#ffe14d', mf * 9, 2);
    /* a warning lamp, so you can pick it out on a roof */
    m.glow([0, 4, 0], 1.1, RED, S.calm ? 0.8 : 0.5 + 0.4 * Math.sin(performance.now() / 220));
  }
  m.paint();
}
/** a jumper: a lean robot strapped with charges; arms out and burning as he comes at you */
/** cars, guns and roadblocks, far to near */
export function drawCity() {
  const c = G.L.city;
  if (!c) return;
  const L: [number, () => void][] = [];
  for (const a of G.traf?.cars ?? []) {
    const d = a.gone ? null : mark(a, 2.6, 1);
    if (d) L.push([d, () => drawCar(a, d)]);
  }
  const bit = (o: CityBit, r: number, up: number) => {
    if (o.gone || o.z < C.z + 3 || o.z > C.z + 190) return void (o.sx = null);
    const d = mark(o, r, up);
    if (d) L.push([d, () => drawBit(o)]);
  };
  for (const o of c.guns) bit(o, 3, 2);
  for (const o of c.props) bit(o, 2.2, 2.4);
  for (const r of c.roads) {
    r.posts.forEach((o) => bit(o, 3, 1.8));
    r.bars.forEach((o) => bit(o, 1.6, 0.7));
  }
  const k = G.crash;
  if (k) {
    const q = cs(...k.p);
    k.sx = null;
    if (q[2] > 4) {
      [k.sx, k.sy] = toScr(W / 2 + (q[0] / q[2]) * F, H / 2 - (q[1] / q[2]) * F);
      k.sr = Math.min(60, (14 * F) / q[2]);
    }
    if (q[2] > -30) L.push([q[2], drawPlane]);
  }
  L.sort((a, b) => b[0] - a[0]);
  for (const [d, f] of L) through(d, f);
  if (k) drawAfter();
}
/** the airliner coming down (game/crash.ts): burnt black once it's a wreck */
function drawPlane() {
  const k = G.crash!,
    m = new Solid(planeAt);
  drawCiv(m, 'airliner', k.blown ? '#8d6a58' : bone() ? '#efe7da' : civCol('airliner')!, 2, 0, k.blown ? 0 : k.t, k.reg, true);
  m.paint();
}
/** the cloud over it, thinning out before you fly through, and the fighters' shots at the traffic */
function drawAfter() {
  const k = G.crash!,
    t = k.t - (FALL_T + 1.4),
    d = k.p[2] - C.z;
  if (k.blown && t < CLOUD && d > 30) drawCloud([k.p[0], k.p[1] - 3.4, k.p[2]], t, 0.36, Math.min(1, (d - 30) / 55, (CLOUD - t) / 1.4));
  if (k.zap) {
    const m = new Solid((p) => p);
    m.lines([[k.zap.from, k.zap.to]], RED, 2.6, Math.min(1, k.zap.t * 8), 4);
    m.paint();
  }
}

/* ---------- from a dogfight ---------- */
/** the city under a dogfight: one building to each cell of the ground grid (30 across), low enough to fly over, with
    towers only out past the edge of the combat area. Null for a street or a square */
export function airBlock(i: number, j: number) {
  if (i % 4 === 0 || j % 5 === 0 || h01(i * 3, j * 7) < 0.12 || towerCell(i, j)) return null;
  const f = G.af!,
    out = Math.hypot(i * 30 + 15 - f.c[0], j * 30 + 15 - f.c[2]) > f.R + 25,
    r = h01(i, j);
  const h = out ? 18 + h01(j, i) * 52 : 3 + h01(j, i) * 7.5;
  return { x0: i * 30 + 4 + r * 3, x1: i * 30 + 27 - r * 4, z0: j * 30 + 4 + r * 2, z1: j * 30 + 26, h: Math.min(h, crushedTo(i * 30 + 15, j * 30 + 15)), lit: r };
}
/** a carrier coming down on the city flattens what's under it: how high anything there can still stand */
function crushedTo(x: number, z: number) {
  const c = G.cv;
  if (!c || (c.ph !== 'crash' && c.ph !== 'down')) return Infinity;
  const dx = x - c.p[0],
    dz = z - c.p[2],
    on = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw);
  if (Math.abs(on) > 68 || Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)) > cvAt(on)[0] + 14 || c.flat) return Infinity;
  const [, hh, yc] = cvAt(on);
  return Math.max(0.6 + h01(x, z) * 1.6, cvWorld(c, [0, yc - hh, Math.max(-56, Math.min(56, on))])[1] - G.af!.ground);
}
