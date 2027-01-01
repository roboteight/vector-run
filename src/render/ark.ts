/* Orbit and the Ark Citadel: the stars and the world below, the reactor hall the Matriarch is fought in, and what's out there as you fly: the
   satellite growing ahead of you, the Ark with its doors open, and the craft racked in its bays. The heavens and the hall are drawn through a
   brush, so the flat view and the headset (vr/arena.ts, vr/vr.ts) show the same place. */
import { F, FAR, H, W } from '../config';
import { ctx } from '../dom';
import { DECKS, lostShip, RACK_X, racksIn } from '../game/docks';
import { blaze } from '../game/flee';
import { ARK_AT, NIGHT_AT, mWorld, nightLens, NK, throat } from '../game/arkShape';
import { bWorld } from '../game/bossShape';
import { bayAt, doorsAt, inArkSector, isOrbit } from '../level/orbit';
import { X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Boss, V3 } from '../types';
import { levBeam } from './bossLev';
import { C, clipN, cs } from './camera';
import { glow } from './canvas';
import { globe, type Placed, type World } from './globe';
import { drawGuard } from './fighter';
import { clamps, innards, type Walls } from './inner';
import { drawMatriarch } from './matriarch';
import { nest } from './nest';
import { drawMothership, MS, SHIP_COL } from './mothership';
import { drawNightfall } from './nightfall';
import { drawRaider } from './raider';
import { rec } from './record';
import { seams, Solid } from './solid';

/** what the heavens and the hall are drawn with: colours as text, points as the camera sees them */
export interface Pen {
  line(a: V3, b: V3, c: string, k: number): void;
  poly(p: V3[], c: string, k: number): void;
  glow(v: V3, size: number, c: string, k: number): void;
  /** (the headset's) a whole world, put in place rather than drawn */
  world?(w: Placed): void;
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

const sr = (i: number, n: number) => Math.abs(Math.sin((i + 1) * n) * 43758.5) % 1,
  /** the great band of stars right across the sky, and the clouds of gas along it: where on it (0 to 1), and how far to one side */
  BANDED = (u: number, off: number): [number, number] => {
    const a = u * 6.283;
    return [a, 0.62 * Math.sin(a + 0.9) + off];
  },
  STARS = Array.from({ length: 520 }, (_, i) => {
    const band = i % 5 > 1,
      [b, u] = band ? BANDED(sr(i, 12.9898), (sr(i, 78.233) + sr(i, 31.7) + sr(i, 53.1) - 1.5) * 0.42) : [sr(i, 12.9898) * 6.283, Math.asin(sr(i, 78.233) * 1.9 - 0.95)],
      big = i % 23 === 0;
    return { b, u, size: big ? 26 : band ? 7 : 11, k: big ? 0.95 : (band ? 0.16 : 0.3) + sr(i, 39.425) ** 2 * 0.62, col: big && i % 2 ? '#ffd9a0' : i % 17 ? (i % 7 ? '#cfe0ff' : '#b9b4ff') : '#ffd9a0', big };
  }),
  GAS = Array.from({ length: 22 }, (_, i) => {
    const [b, u] = BANDED(i / 22 + sr(i, 5.1) * 0.03, (sr(i, 9.7) - 0.5) * 0.3);
    return { b, u, size: 900 + sr(i, 3.3) * 1000, k: 0.05 + sr(i, 7.7) * 0.07, c: i % 3 };
  }),
  /** the world below: which way it is, how far down, and how much of the sky it fills */
  WORLD = { brg: 0.5, up: -0.98, r: 0.92 };
const away = (brg: number, up: number, R: number): V3 => cs(C.x + Math.sin(brg) * Math.cos(up) * R, C.y + Math.sin(up) * R, C.z + Math.cos(brg) * Math.cos(up) * R);
const gone = () => (G.L.pas ? Math.min(1, Math.max(0, G.z / G.L.len)) ** 0.7 : 0);
/** which world you've just left, or are over */
const below = (): World => { const to = G.L.pas?.to; return to === 'moon' ? 'dunes' : to === 'hive' ? 'moon' : to === 'home' ? 'hive' : 'home'; };
/** stars all round, thick along one great band with gas glowing in it, and the world's great curve below, lit from one side */
export function heavens(p: Pen, k = 1, w = k) {
  if (k < 0.02) return;
  const R = 2300,
    /* (colder at home, stranger toward the hive) */
    odd = below() === 'moon' || below() === 'hive' || G.cut?.leg === 'hive',
    GASES = odd ? ['#7a3fc0', '#c04a8a', '#3f4fc0'] : ['#3a55c8', '#6a48c4', '#2a7aa8'];
  for (const g of GAS) p.glow(away(g.b, g.u, R), g.size, GASES[g.c], g.k * k);
  for (const s of STARS) {
    const v = away(s.b, s.u, R);
    p.glow(v, s.size, s.col, s.k * k);
    if (s.big && v[2] > 1) for (const [x, y] of [[17, 0], [0, 17]]) p.line([v[0] - x, v[1] - y, v[2]], [v[0] + x, v[1] + y, v[2]], s.col, 0.5 * k);
  }
  /* (and from inside the Ark, only the stars) */
  if (w < 0.02) return;
  /* (flying to another world, the one you left shrinks away below and behind) */
  const left = G.L.pas?.to === 'ark' ? 0 : gone(),
    up = WORLD.up + 0.34 * left,
    r = WORLD.r * (1 - 0.62 * left);
  globe(below(), [C.x + Math.sin(WORLD.brg) * Math.cos(up) * R, C.y + Math.sin(up) * R, C.z + Math.cos(WORLD.brg) * Math.cos(up) * R], R * Math.sin(r) / (below() === 'dunes' ? 1.15 : 1), 5, w * 0.8, p.world, true);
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
/** the Matriarch, folded up at the far end of the last hall: a shape in the dark from a long way off, and clearer the nearer you get */
function farMatron() {
  const z = G.L.len + ARK_AT,
    y = Y(G.L.len),
    m = new Solid((p) => { const q = mWorld(p); return [X(z) + q[0], y + q[1], z + q[2]]; }, false, Math.min(1, Math.max(0, (MATRON_SEEN - (z - G.z)) / 420)));
  m.size = 3.6;
  drawMatriarch(m, clock(), { armour: 1, jaws: 0, charge: 0.2 + 0.2 * Math.sin(clock() * 0.9), fold: 1, fine: z - C.z > 500 ? 0 : 1, has: () => true, lit: () => false });
  m.paint();
}
/** how far off she's first made out */
const MATRON_SEEN = 1000;
/** the Ark Citadel: its doorway at a place in the world, its trench running on from there toward yaw and pitch */
export function ark(at: V3, yaw: number, pitch: number, al = 1, door = 1) {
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
  if (z && z > C.z - 4 && z < C.z + FAR) out.push([z - C.z, () => drawGuard([X(z) + 8.5, Y(z) + 1.5, z], 0.5, 0, 3, -2.2)]);
}
/** torn pieces of its hull and girders, coming down as you get out */
function torn(out: [number, () => void][]) {
  for (const d of G.L.deco) {
    const dz = d.z - C.z;
    if (!d.hull || d.gone || dz < 1 || dz > FAR) continue;
    out.push([dz, () => {
      const a = d.a + G.z * 0.02 * d.sp,
        [c, s] = [Math.cos(a), Math.sin(a)],
        [ct, st] = [Math.cos(a * 0.7), Math.sin(a * 0.7)],
        [x0, y0] = [X(d.z) + d.x, Y(d.z) + d.y],
        m = new Solid(([x, y, z]) => {
          const u = x * c - z * s,
            w = x * s + z * c;
          return [x0 + (u * ct - y * st) * d.r, y0 + (u * st + y * ct) * d.r, d.z + w * d.r];
        }, d.hit > 0),
        o = { dark: 0.16, lit: 0.55 };
      if (Math.floor(d.a * 7) % 3) {
        /* (a square plate, ribbed on the back, with one end ripped) */
        m.box([-1.3, 0.9, -0.95, 0.95], -0.1, 0.1, SHIP_COL, o, { top: seams(0.33, 0.66) });
        for (const z of [-0.6, 0.6]) m.box([-1.3, 0.9, z - 0.09, z + 0.09], -0.34, -0.1, '#a9a2c4', o);
        for (const [z, e] of [[-0.6, 1.7], [0.05, 1.35], [0.65, 1.6]]) m.face([[0.9, 0, z - 0.32], [e, 0.08, z], [0.9, 0, z + 0.32]], [0, -1, 0], SHIP_COL, { ...o, two: true });
      } else {
        /* (a length of girder) */
        for (const y of [-0.4, 0.4]) m.box([-1.7, 1.7, -0.32, 0.32], y - 0.09, y + 0.09, '#a9a2c4', o);
        m.box([-1.6, 1.6, -0.08, 0.08], -0.32, 0.32, SHIP_COL, o);
      }
      m.paint();
    }]);
  }
}
/** everything out there on the rail, each at its own depth */
export function arkScenery(walls: Walls): [number, () => void][] {
  const out: [number, () => void][] = [];
  if (G.L.sky || G.af || G.fin) return out;
  if (isOrbit(G.sector) && !G.boss && G.z > 200) out.push([G.L.len + NIGHT_AT - C.z, farNight]);
  if (inArkSector()) {
    const d = doorsAt(G.sector),
      e = bayAt(G.sector);
    /* (behind the bays, which open off the end of its trench) */
    if (C.z < bayAt(G.sector) - 6) out.push([Math.max(FAR + 20, d - C.z), () => ark([X(d), Y(d), d], Math.atan((X(e) - X(d)) / (e - d)), Math.atan((Y(e) - Y(d)) / (e - d)))]);
    if (!G.boss && !G.flee && !G.cut && G.L.len + ARK_AT - G.z < MATRON_SEEN) out.push([G.L.len + ARK_AT - C.z, farMatron]);
    racks(out);
    torn(out);
    innards(out, walls);
    nest(out, walls);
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
  /* (its stern toward you and a little to one side, its engines lit: it has turned its back on you, so the way in is at the far end) */
  if (k) ark([f.p[0] + Math.sin(a + 0.16) * 1150, f.p[1] + 250, f.p[2] + Math.cos(a + 0.16) * 1150], a + Math.PI + 0.55, 0.05, k, 0);
}
