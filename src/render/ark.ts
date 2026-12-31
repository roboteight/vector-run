/* Orbit and the Ark Citadel: the stars and the world below, the reactor hall the Matriarch is fought in, and what's out there as you fly: the
   satellite growing ahead of you, the Ark with its doors open, and the craft racked in its bays. The heavens and the hall are drawn through a
   brush, so the flat view and the headset (vr/arena.ts, vr/vr.ts) show the same place. */
import { F, FAR, H, W } from '../config';
import { ctx } from '../dom';
import { DECKS, lostShip, RACK_X, racksIn } from '../game/docks';
import { blaze } from '../game/flee';
import { NIGHT_AT, mWorld, nightLens, NK, throat } from '../game/arkShape';
import { bWorld } from '../game/bossShape';
import { bayAt, doorsAt, isArkIn, isOrbit } from '../level/orbit';
import { X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Boss, V3 } from '../types';
import { levBeam } from './bossLev';
import { C, clipN, cs } from './camera';
import { glow } from './canvas';
import { drawGuard } from './fighter';
import { clamps, innards, type Walls } from './inner';
import { drawMatriarch } from './matriarch';
import { drawMothership, MS } from './mothership';
import { drawNightfall } from './nightfall';
import { drawRaider } from './raider';
import { rec } from './record';
import { Solid } from './solid';

/** what the heavens and the hall are drawn with: colours as text, points as the camera sees them */
export interface Pen {
  line(a: V3, b: V3, c: string, k: number): void;
  poly(p: V3[], c: string, k: number): void;
  glow(v: V3, size: number, c: string, k: number): void;
}
/** the flat view's */
export const flatPen = (al = 1): Pen => ({
  line(a, b, c, k) {
    const p = clipN([a, b]);
    if (p.length < 2) return;
    ctx.strokeStyle = c;
    ctx.globalAlpha = Math.min(1, k * al);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(W / 2 + (p[0][0] / p[0][2]) * F, H / 2 - (p[0][1] / p[0][2]) * F);
    ctx.lineTo(W / 2 + (p[1][0] / p[1][2]) * F, H / 2 - (p[1][1] / p[1][2]) * F);
    ctx.stroke();
    ctx.globalAlpha = 1;
  },
  poly(p, c, k) {
    const q = clipN(p);
    if (q.length < 3) return;
    ctx.beginPath();
    q.forEach((v, i) => {
      const x = W / 2 + (v[0] / v[2]) * F,
        y = H / 2 - (v[1] / v[2]) * F;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.globalAlpha = k * al;
    ctx.fillStyle = ctx.strokeStyle = c;
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  },
  glow(v, size, c, k) {
    if (v[2] < 1) return;
    const r = Math.max(1.4, Math.min(260, (size * F) / v[2] / 2)),
      x = W / 2 + (v[0] / v[2]) * F,
      y = H / 2 - (v[1] / v[2]) * F;
    ctx.globalAlpha = k * al;
    if (r < 3) {
      ctx.fillStyle = c;
      ctx.fillRect(x - r / 2, y - r / 2, r, r);
    } else ctx.drawImage(glow(c), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  },
});

const STARS = Array.from({ length: 260 }, (_, i) => {
    const r = (n: number) => Math.abs(Math.sin((i + 1) * n) * 43758.5) % 1;
    return [r(12.9898) * 6.283, Math.asin(r(78.233) * 1.9 - 0.95), 0.3 + r(39.425) * 0.65, i % 17 ? '#cfe0ff' : '#ffd9a0'] as const;
  }),
  /** the world below: which way it is, how far down, and how much of the sky it fills */
  WORLD = { brg: 0.5, up: -0.98, r: 0.92 };
const away = (brg: number, up: number, R: number): V3 => cs(C.x + Math.sin(brg) * Math.cos(up) * R, C.y + Math.sin(up) * R, C.z + Math.cos(brg) * Math.cos(up) * R);
const gone = () => (G.L.pas ? Math.min(1, Math.max(0, G.z / G.L.len)) ** 0.7 : 0);
/** a point on the world's face: rho from its middle (0) to its rim (1), round it by a */
function onWorld(rho: number, a: number, R: number): V3 {
  /* (flying to another world, the one you left shrinks away below and behind) */
  const away = gone(),
    brg = WORLD.brg,
    up = WORLD.up + 0.34 * away,
    r = WORLD.r * (1 - 0.62 * away),
    g = Math.asin(Math.sin(r) * rho),
    [s, c] = [Math.sin(g), Math.cos(g)],
    /* the middle's direction, and two at right angles to it */
    d: V3 = [Math.sin(brg) * Math.cos(up), Math.sin(up), Math.cos(brg) * Math.cos(up)],
    u: V3 = [Math.cos(brg), 0, -Math.sin(brg)],
    v: V3 = [-Math.sin(brg) * Math.sin(up), Math.cos(up), -Math.cos(brg) * Math.sin(up)];
  return cs(...([0, 1, 2].map((i) => [C.x, C.y, C.z][i] + (d[i] * c + (u[i] * Math.cos(a) + v[i] * Math.sin(a)) * s) * R) as V3));
}
/** stars all round, and the world's great curve below, its night side pricked with cities */
export function heavens(p: Pen, k = 1, w = k) {
  if (k < 0.02) return;
  const N = 56,
    R = 2300,
    ring = (rho: number) => Array.from({ length: N + 1 }, (_, i) => onWorld(rho, (i / N) * 6.2832, R));
  for (const [b, u, a, c] of STARS) p.glow(away(b, u, R), 11, c, a * k);
  /* (and from inside the Ark, only the stars) */
  if (w < 0.02) return;
  k = w;
  const rim = ring(1),
    band = [1, 0.985, 0.95, 0.86, 0.7, 0].map(ring),
    /* (whose world it is: ours, or on the later flights the desert asteroid's or the ice moon's) */
    ice = G.L.pas && G.L.pas.to !== 'dunes',
    sand = G.L.pas?.to === 'moon',
    bone = G.L.pas?.to === 'home',
    pale = sand ? '#ffe0a8' : '#e2dfff',
    cols = bone ? ['#a58fc4', '#7d6a86', '#57485f', '#382e3e', '#241c28'] : sand ? ['#d9a45c', '#a8743a', '#7a5128', '#54371c', '#382413'] : ice ? ['#b7b2ff', '#8580d8', '#5e58b0', '#403b86', '#2b2762'] : ['#4b7be0', '#24479c', '#122a66', '#0a1a45', '#071232'];
  for (let j = 0; j < 5; j++) for (let i = 0; i < N; i++) p.poly([band[j][i], band[j][i + 1], band[j + 1][i + 1], band[j + 1][i]], cols[j], k);
  for (let i = 0; i < N; i++) p.line(rim[i], rim[i + 1], ice ? pale : '#a9c4ff', 0.9 * k);
  if (ice) {
    /* (craters, and no lights at all) */
    for (let i = 0; i < 16; i++) {
      const h = (n: number) => Math.abs(Math.sin((i + 1) * n) * 9137.7) % 1,
        q = 0.03 + h(5.1) * 0.07,
        a = h(7.1) * 6.283,
        rho = 0.15 + h(3.3) * 0.72;
      for (let j = 0; j < 9; j++) {
        const e = (g: number) => onWorld(rho + Math.cos(g) * q, a + (Math.sin(g) * q) / rho, R - 4);
        p.line(e((j / 9) * 6.283), e(((j + 1) / 9) * 6.283), pale, 0.5 * k);
      }
    }
    return;
  }
  /* lines of cities, and coasts */
  for (let i = 0; i < 90; i++) {
    const h = (n: number) => Math.abs(Math.sin((i + 1) * n) * 9137.7) % 1,
      cl = Math.floor(i / 9),
      a = Math.abs(Math.sin(cl * 5.7) * 91.7) % 6.283,
      rho = 0.35 + (Math.abs(Math.sin(cl * 3.1) * 77.3) % 0.52);
    p.glow(onWorld(rho + (h(3.3) - 0.5) * 0.1, a + (h(7.1) - 0.5) * 0.3, R - 4), 13, i % 4 ? '#ffc46b' : '#ff8a3d', (0.35 + h(1.7) * 0.5) * k);
  }
}

/** the reactor hall: a great ribbed drum, with pipes climbing its walls, lit windows, and a well of light in the floor */
export function chamber(p: Pen) {
  const f = G.af!,
    N = 28,
    R = f.R + 34,
    t = S.calm ? 0 : performance.now() / 1000,
    y0 = f.ground,
    top = f.ceil + 34,
    at = (a: number, r: number, y: number): V3 => cs(f.c[0] + Math.sin(a) * r, y, f.c[2] + Math.cos(a) * r),
    A = (i: number) => (i / N) * 6.2832,
    LV: [number, number][] = [[y0, R], [y0 + 34, R + 26], [y0 + (top - y0) * 0.62, R + 26], [top, R * 0.74], [top + 46, R * 0.3], [top + 58, 0]];
  /* the floor, in rings, darker toward the wall */
  const RG = [0.5, 40, 110, 220, R];
  for (let j = 1; j < RG.length; j++) for (let i = 0; i < N; i++) p.poly([at(A(i), RG[j - 1], y0), at(A(i + 1), RG[j - 1], y0), at(A(i + 1), RG[j], y0), at(A(i), RG[j], y0)], ['#3a1024', '#1c0a18', '#120812', '#0c060e'][j - 1], 1);
  /* the walls and the dome, a panel at a time */
  for (let j = 1; j < LV.length; j++)
    for (let i = 0; i < N; i++) {
      const [ya, ra] = LV[j - 1],
        [yb, rb] = LV[j];
      p.poly([at(A(i), ra, ya), at(A(i + 1), ra, ya), at(A(i + 1), rb, yb), at(A(i), rb, yb)], (i + j) % 2 ? '#14101a' : '#1d1720', 1);
    }
  for (let j = 0; j < LV.length - 1; j++) for (let i = 0; i < N; i++) p.line(at(A(i), LV[j][1], LV[j][0]), at(A(i + 1), LV[j][1], LV[j][0]), j === 1 || j === 2 ? '#a39aa8' : '#8a5a50', 0.55);
  for (let i = 0; i < N; i++) {
    const big = i % 2 === 0;
    for (let j = 1; j < LV.length; j++) p.line(at(A(i), LV[j - 1][1], LV[j - 1][0]), at(A(i), LV[j][1], LV[j][0]), big ? '#b8604a' : '#75697c', big ? 0.75 : 0.35);
    /* (each great rib stands out from the wall) */
    if (big) {
      for (let j = 1; j < 4; j++) for (const s of [-0.018, 0.018]) p.line(at(A(i) + s, LV[j - 1][1] - 12, LV[j - 1][0]), at(A(i) + s, LV[j][1] - 12, LV[j][0]), '#a39aa8', 0.55);
      p.glow(at(A(i), R + 10, y0 + 40), 34, '#ffb13d', 0.55);
    } else {
      /* windows, and a pipe up the wall with collars */
      for (let q = 0; q < 5; q++) for (const s of [-0.05, 0.05]) p.line(at(A(i) + s, R + 24, y0 + 52 + q * 17), at(A(i) + s * 0.4, R + 24, y0 + 52 + q * 17), '#ffcf7a', 0.55);
      p.line(at(A(i) + 0.075, R + 16, y0), at(A(i) + 0.075, R + 16, LV[2][0]), '#a9a2c4', 0.45);
    }
  }
  /* two walkways right round it, with their rails, and the braces that hold them up */
  for (const h of [26, 92])
    for (let i = 0; i < N; i++) {
      const w = R + (h > 34 ? 12 : 4);
      p.poly([at(A(i), w, y0 + h), at(A(i + 1), w, y0 + h), at(A(i + 1), w + 14, y0 + h), at(A(i), w + 14, y0 + h)], '#2a2129', 1);
      for (const u of [0, 5]) p.line(at(A(i), w, y0 + h + u), at(A(i + 1), w, y0 + h + u), u ? '#a39aa8' : '#ffb13d', u ? 0.5 : 0.6);
      p.line(at(A(i), w, y0 + h), at(A(i), w, y0 + h + 5), '#a39aa8', 0.5);
      p.line(at(A(i), w, y0 + h), at(A(i), w + 14, y0 + h - 12), '#75697c', 0.6);
    }
  /* the grid of the floor, and the well at its middle */
  for (const r of [40, 75, 110, 165, 220, 300]) for (let i = 0; i < N; i++) p.line(at(A(i), r, y0 + 0.4), at(A(i + 1), r, y0 + 0.4), r < 80 ? '#ffb13d' : '#8a5a50', r < 80 ? 0.8 : 0.5);
  for (let i = 0; i < N; i += 2) p.line(at(A(i), 40, y0 + 0.4), at(A(i), R, y0 + 0.4), '#8a5a50', 0.45);
  p.glow(cs(f.c[0], y0 + 4, f.c[2]), 130, '#ffb13d', 0.42 + 0.1 * Math.sin(t * 1.4));
  /* how near the wall you may go, as a line of lamps */
  for (let i = 0; i < N * 2; i++) p.glow(at(A(i / 2), f.R, f.floor + 6), 9, '#ffd23d', 0.35 + 0.55 * f.warn);
}

/* ---------- the two bosses ---------- */
export function drawNightBoss(b: Boss, fade: number) {
  const m = new Solid((p) => bWorld(p[0] * NK, p[1] * NK, p[2] * NK, 0), false, fade),
    has = (i: number) => !b.segs[i]?.gone;
  m.size = NK;
  drawNightfall(m, b.t, { open: b.jw ?? 1, charge: b.lz === 'aim' ? Math.min(1, (b.lzT ?? 0) / 2.2) : b.lz === 'fire' ? 1 : b.hot ? 0.4 : 0, fine: 1, has, lit: (i) => (b.segs[i]?.hit ?? 0) > 0 });
  m.heart();
  m.paint();
  levBeam(b, fade, nightLens(), -1, 4.2);
}
export function drawMatronBoss(b: Boss, fade: number) {
  const m = new Solid((p) => bWorld(...mWorld(p), 0), false, fade);
  m.size = 3.6;
  drawMatriarch(m, b.t, {
    armour: b.arm ?? 1,
    jaws: b.jw ?? 0.35,
    charge: b.lz === 'aim' ? Math.min(1, (b.lzT ?? 0) / 2.2) : b.lz === 'fire' ? 1 : b.hot ? 0.5 : 0,
    fold: b.fld ?? 0,
    fine: 1,
    has: (i) => !b.segs[i]?.gone,
    lit: (i) => (b.segs[i]?.hit ?? 0) > 0,
  });
  m.heart();
  m.paint();
  levBeam(b, fade, throat(), -1, 2.6);
}
/* ---------- on the way there ---------- */
const clock = () => (S.calm ? 0 : performance.now() / 1000);
/** the satellite, in sight from the moment you leave the air */
function farNight() {
  const z = G.L.len + NIGHT_AT,
    y = Y(G.L.len),
    m = new Solid((p) => [X(z) + p[0] * NK, y + p[1] * NK, z + p[2] * NK], false, Math.min(1, Math.max(0, (G.z - 200) / 300)));
  m.size = NK;
  drawNightfall(m, G.z * 0.02, { open: 1, charge: 0.35 + 0.25 * Math.sin(clock() * 0.8), fine: z - C.z > 900 ? 0 : 1 });
  m.paint();
}
/** the Ark Citadel: its doorway at a place in the world, its trench running on from there toward yaw and pitch */
function ark(at: V3, yaw: number, pitch: number, al = 1, door = 1) {
  const [s, c, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)],
    m = new Solid(
      ([x, y, z]) => {
        const f = (20.8 - z) * MS,
          h = y * MS,
          g = f * cp - h * sp;
        return [at[0] - x * MS * c + g * s, at[1] + h * cp + f * sp, at[2] + x * MS * s + g * c];
      },
      false,
      al,
    );
  m.size = MS;
  drawMothership(m, clock(), { door, heat: 0.6, fine: 1 });
  m.paint();
}
/** clear of the Ark: its light, going up behind you (your squadron isn't seen again until the flight home, render/finale.ts) */
function afterglow(out: [number, () => void][]) {
  /* (in the headset, the Ark's light comes from either side and behind: the flat view has it round its edges, render/render.ts) */
  const lit = blaze();
  if (rec.on && lit)
    for (const [x, d] of [[-70, 24], [70, 24], [0, -60]])
      out.push([90, () => { const m = new Solid(() => [X(C.z) + x, Y(C.z) + 6, C.z + d]); m.glow([0, 0, 0], 60, '#ffb060', lit * 0.5); m.paint(); }]);
}
/** the racks down both sides of the bays, the fighters still too far off to be targets (game/docks.ts), and one craft that doesn't belong */
function racks(out: [number, () => void][]) {
  for (const [z, s] of racksIn(C.z - 5, C.z + FAR - 10)) {
    out.push([z - C.z + 1, () => clamps(z, s)]);
    if (z >= (G.dkz ?? 0)) for (const h of DECKS) out.push([z - C.z, () => drawRaider([X(z) + s * RACK_X, Y(z) + h, z], 0, 0, z + h, false, -s * 1.1)]);
  }
  const z = lostShip();
  if (z && z > C.z - 4 && z < C.z + FAR) out.push([z - C.z, () => drawGuard([X(z) + 20, Y(z) - 3, z], 0.12, 0, 3, -1.9)]);
}
/** everything out there on the rail, each at its own depth */
export function arkScenery(walls: Walls): [number, () => void][] {
  const out: [number, () => void][] = [];
  if (G.L.sky || G.af || G.fin) return out;
  if (isOrbit(G.sector) && !G.boss && G.z > 200) out.push([G.L.len + NIGHT_AT - C.z, farNight]);
  if (isArkIn(G.sector)) {
    const d = doorsAt(G.sector),
      e = bayAt(G.sector);
    /* (behind the bays, which open off the end of its trench) */
    if (C.z < bayAt(G.sector) - 6) out.push([Math.max(FAR + 20, d - C.z), () => ark([X(d), Y(d), d], Math.atan((X(e) - X(d)) / (e - d)), Math.atan((Y(e) - Y(d)) / (e - d)))]);
    racks(out);
    innards(out, walls);
    afterglow(out);
  }
  return out;
}
/** as Nightfall comes apart, what was hiding behind it: seen past it, from wherever you are */
export function reveal() {
  const b = G.boss,
    f = G.af;
  if (!b || !f || b.kind !== 'nightfall' || b.phase !== 'die') return;
  const a = (f.seen ??= Math.atan2(b.at![0] - f.p[0], b.at![1] - f.p[2])),
    k = Math.max(0, Math.min(1, (6.4 - b.dieT) / 2.5));
  /* (nose toward you and a little to one side, its doors shut) */
  if (k) ark([f.p[0] + Math.sin(a + 0.16) * 1150, f.p[1] + 250, f.p[2] + Math.cos(a + 0.16) * 1150], a + 0.55, 0.05, k, 0);
}
