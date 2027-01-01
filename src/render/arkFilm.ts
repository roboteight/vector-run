/* The Ark Citadel blowing apart behind you (game/arkFilm.ts) */
import { arkTime, doorAt, GOES, GONE, holeAt, HULL_YAW, OUT, shipAt, shipRoll } from '../game/arkFilm';
import type { Cut } from '../game/strikeCut';
import type { V3 } from '../types';
import { drawCraft } from './craft';
import { drawRaider } from './raider';
import { drawMothership, MS } from './mothership';
import { Solid } from './solid';

const TAU = 6.2832,
  n = (i: number, j = 0) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5; return q - Math.floor(q); },
  clamp = (v: number) => Math.max(0, Math.min(1, v));
/** where it breaks: stern, middle and bow, each with which way it drifts and turns */
const PIECES: { z: [number, number]; go: V3; turn: V3 }[] = [
  { z: [-99, -9], go: [1.1, -0.35, -1.5], turn: [0.05, 0.03, 0.06] },
  { z: [-9, 6], go: [-0.4, 0.9, 0.1], turn: [-0.09, 0.05, -0.05] },
  { z: [6, 99], go: [-0.5, -0.4, 1.7], turn: [0.07, -0.05, 0.09] },
];
/** only what lies between two places along the hull is drawn with it */
function only(m: Solid, z0: number, z1: number, at: (p: V3) => V3 = (p) => p): Solid {
  const inn = (ps: V3[]) => {
      const z = ps.reduce((s, p) => s + at(p)[2], 0) / ps.length;
      return z >= z0 && z < z1;
    },
    face = m.face.bind(m),
    lines = m.lines.bind(m),
    glow = m.glow.bind(m),
    sub = m.sub.bind(m);
  m.face = (pts, ...a) => { if (inn(pts)) face(pts, ...a); };
  m.lines = (pls, ...a) => lines(pls.filter(inn), ...a);
  m.glow = (p, ...a) => { if (inn([p])) glow(p, ...a); };
  m.sub = (f, ...a) => only(sub(f, ...a), z0, z1, (p) => at(f(p)));
  return m;
}
const spin = ([x, y, z]: V3, [a, b, c]: V3): V3 => {
  [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
  return [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c), z];
};
export function drawArkFilm(c: Cut) {
  const t = arkTime(c),
    u = Math.max(0, t - GOES),
    d = doorAt(c),
    s = Math.sin(HULL_YAW),
    k = Math.cos(HULL_YAW),
    root = new Solid((p) => p),
    /* (its model's own frame, its bow at 20.8, to the world) */
    hull = (p: V3): V3 => {
      const f = (20.8 - p[2]) * MS;
      return [d[0] - p[0] * MS * k + f * s, d[1] + p[1] * MS, d[2] + p[0] * MS * s + f * k];
    },
    heat = clamp(t / GOES);
  if (!u) {
    const m = root.sub(hull);
    m.size = MS;
    drawMothership(m, t, { door: 1, heat, fine: 1 });
  } else
    for (const q of PIECES) {
      const mid = (Math.max(-26, q.z[0]) + Math.min(20, q.z[1])) / 2,
        go = 9 * (1 - Math.exp(-u * 0.32)) + u * 0.25,
        m = root.sub((p) => {
          const r = spin([p[0], p[1], p[2] - mid], q.turn.map((v) => v * u) as V3);
          return hull([r[0] + q.go[0] * go, r[1] + q.go[1] * go, r[2] + mid + q.go[2] * go]);
        });
      m.size = MS;
      drawMothership(only(m, ...q.z), t, { door: 1, heat: 1, fine: 1 });
      /* the raw ends, burning */
      for (const z of q.z) if (Math.abs(z) < 50) for (let i = 0; i < 4; i++) m.glow([Math.cos(i * 1.6) * 2.4, Math.sin(i * 1.6) * 2, z], 4.5, '#ff7a2e', 0.65 * Math.exp(-u * 0.16));
    }
  const f = root.sub(hull);
  f.size = MS;
  /* before: blasts breaking out along its hull, more and more of them */
  for (let i = 0; i < 16; i++) {
    const at = 0.8 + (GOES - 1) * Math.sqrt(i / 16),
      v = t - at;
    if (v < 0 || v > 1.7) continue;
    const a = n(i, 1) * TAU,
      z = -20 + n(i, 2) * 37;
    f.glow([Math.cos(a) * 4.4, Math.sin(a) * 3.6, z], 2 + v * 3.4, i % 3 ? '#ff8a2e' : '#ffd08a', 0.85 * Math.sin(Math.PI * Math.min(1, (v + 0.12) / 1.82)), 60);
  }
  if (u) {
    /* the reactor: one great swell of light that dies away slowly */
    const swell = clamp(u / 0.45) * Math.exp(-Math.max(0, u - 0.45) * 0.75);
    for (const [r, col, a] of [[30, '#ff7a2e', 0.8], [17, '#ffc46b', 0.9], [8, '#fff0d0', 1]] as const) f.glow([0, 0, -1.5], r * (0.6 + 0.5 * clamp(u)), col, a * swell, 300);
    /* fire rolling out of the breaks */
    for (let i = 0; i < 26; i++) {
      const v = u - n(i, 5) * 0.9;
      if (v < 0) continue;
      const a = n(i, 6) * TAU,
        b = (n(i, 7) - 0.5) * 2.4,
        r = 3 + (6 + n(i, 8) * 13) * (1 - Math.exp(-v * 0.8));
      f.glow([Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r * 0.8, (i % 2 ? -9 : 6) + Math.sin(a) * Math.cos(b) * r], 4 + v * 1.8, i % 3 ? '#ff6a2a' : '#ffb04a', 0.6 * Math.exp(-v * 0.5));
    }
    /* the shock wave: a ring racing outward, tilted across the hull */
    const R = 58 * (1 - Math.exp(-u * 0.75)),
      ring = (q: number) => Array.from({ length: 61 }, (_, i): V3 => [Math.cos((i / 60) * TAU) * q, Math.sin((i / 60) * TAU) * q * 0.35, -1.5 + Math.sin((i / 60) * TAU) * q * 0.94]),
      seg = (l: V3[]) => l.slice(1).map((p, i) => [l[i], p]),
      fade = Math.exp(-u * 0.6);
    f.lines(seg(ring(R)), '#ffd9a0', 3, 0.9 * fade);
    f.lines(seg(ring(R * 0.94)), '#ff8a3d', 1.8, 0.6 * fade);
    /* sparks flung out ahead of the wreckage */
    f.lines(
      Array.from({ length: 90 }, (_, i): V3[] => {
        const y = 1 - ((i + 0.5) / 90) * 2,
          q = Math.sqrt(1 - y * y),
          a = i * 2.39996,
          e = (0.5 + n(i, 10)) * 26,
          o = (w: number) => 2 + e * (1 - Math.exp(-Math.max(0, w) * 0.7)),
          P = (r: number): V3 => [Math.cos(a) * q * r, y * r, -1.5 + Math.sin(a) * q * r];
        return [P(o(u - 0.22)), P(o(u))];
      }),
      '#ffb45a',
      1.8,
      0.95 * Math.exp(-u * 0.38),
    );
    /* plates and girders turning over as they go, some toward you */
    for (let i = 0; i < 34; i++) {
      const a = n(i, 11) * TAU,
        b = (n(i, 12) - 0.5) * 2.6,
        r = 3 + (8 + n(i, 13) * 16) * (1 - Math.exp(-u * 0.45)) + u * 0.5,
        l = 0.4 + n(i, 14) * 1.1,
        g = u * (0.6 + n(i, 15) * 1.6) + i,
        p: V3 = [Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r * 0.8, -1.5 + (n(i, 16) - 0.5) * 22 + Math.sin(a) * Math.cos(b) * r],
        x: V3 = [Math.cos(g) * l, Math.sin(g) * l * 0.8, Math.sin(g * 0.7) * l];
      f.tube([p[0] - x[0], p[1] - x[1], p[2] - x[2]], [p[0] + x[0], p[1] + x[1], p[2] + x[2]], l * 0.45, l * 0.3, 4, i % 3 ? '#8d8494' : '#b8604a', { dark: 0.12, lit: 0.45 });
    }
  }
  /* the one that got away */
  const h = holeAt(c),
    open = clamp((t - OUT - 0.3) / 0.5) * clamp((GONE + 0.5 - t) / 0.4);
  if (open) {
    const ring = (q: number): V3[] => Array.from({ length: 33 }, (_, i): V3 => [h[0] + Math.cos((i / 32) * TAU) * q, h[1] + Math.sin((i / 32) * TAU) * q, h[2]]);
    root.glow(h, 24 * open, '#8a5cff', 0.8 * open);
    root.glow(h, 11 * open, '#e6d8ff', 0.9 * open);
    root.lines([ring(16 * open)], '#c9a8ff', 3, 0.95);
    root.lines([ring(13 * open)], '#ff7ad9', 1.6, 0.8);
  }
  root.paint();
  if (t > OUT && t < GONE) {
    const w = (t - OUT) / (GONE - OUT),
      q = 1 - (1 - w) ** 2.2,
      p: V3 = [d[0] + (h[0] - d[0]) * q, d[1] + (h[1] - d[1]) * q + Math.sin(q * Math.PI) * 6, d[2] + (h[2] - d[2]) * q];
    const back = (k: number): V3 => [p[0] + (d[0] - h[0]) * k, p[1] + (d[1] - h[1]) * k, p[2] + (d[2] - h[2]) * k],
      big = 2.6,
      mine = new Solid((v) => v);
    /* (its engines burning bright, or it's lost against the hull) */
    mine.glow(back(0.03), 9, '#7fe0ff', 0.9);
    mine.lines([[back(0.02), back(0.2)]], '#bff2ff', 3.4, 0.9);
    mine.paint();
    drawRaider(p, Math.sin(q * 5) * 0.5, t, 3, false, Math.atan2(h[0] - d[0], h[2] - d[2]), 0, '#ffd23d', undefined, big);
  }
  if (t > 0.5) drawCraft(shipAt(c), Math.PI, t, shipRoll(c), 0);
}
