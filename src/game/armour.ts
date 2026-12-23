/* Ground vehicles under a dogfight: two columns that drive the arena's roads (a city's avenues, or the same grid over
   open country), never far from you. They fire up at you, and they're a bonus: the fight is over without them, and they
   never take the lock off a fighter. None over a lagoon, nor round the War Machine. */
import { popText } from '../render/fx';
import { H, W } from '../config';
import { announce } from '../dom';
import { X, Y } from '../level/track';
import { G } from '../state';
import type { AirFight, Enemy, GroundType, V2 } from '../types';
import { guns } from './ground';
import { GROUND } from './groundShape';
import { groundHp } from './tough';

/** between avenues each way (render/city.ts airBlock leaves these clear), and the middle of one */
const AX = 120,
  AZ = 150,
  MID = 15,
  /** how fast they drive, how far apart, and how far from you a column gets before it turns up again ahead */
  SPEED = 17,
  GAP = 18,
  LOST = 400;

const inside = (f: AirFight, p: V2) => Math.hypot(p[0] - f.c[0], p[1] - f.c[2]) < f.R - 60;
/** the crossing nearest a point */
const near = (x: number, z: number): V2 => [Math.round((x - MID) / AX) * AX + MID, Math.round((z - MID) / AZ) * AZ + MID];
/** the crossings next to one, inside the arena */
const next = (f: AirFight, p: V2) => ([[AX, 0], [-AX, 0], [0, AZ], [0, -AZ]] as V2[]).map(([x, z]): V2 => [p[0] + x, p[1] + z]).filter((q) => inside(f, q));

/** a road for a column to start on, about this far from you and roughly ahead */
function road(f: AirFight, far: number): V2[] | null {
  for (let k = 0; k < 16; k++) {
    const a = f.yaw + (Math.random() - 0.5) * (1.4 + k * 0.4),
      p = near(f.p[0] + Math.sin(a) * far, f.p[2] + Math.cos(a) * far),
      /* (it comes your way, its tail strung out behind it) */
      to = next(f, p).sort((u, v) => Math.hypot(u[0] - f.p[0], u[1] - f.p[2]) - Math.hypot(v[0] - f.p[0], v[1] - f.p[2]))[0];
    if (inside(f, p) && to) return [p, to];
  }
  return null;
}
const len = (a: V2, b: V2) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** a point this far along a road (before its start, on back the way it came) */
function along(pts: V2[], s: number): V2 {
  let i = 0;
  while (i < pts.length - 2 && s > len(pts[i], pts[i + 1])) s -= len(pts[i], pts[i + 1]), i++;
  const k = s / len(pts[i], pts[i + 1]);
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
}
/** over open country the roads wind; a city's avenues are straight */
const bend = (f: AirFight, [x, z]: V2): V2 => (f.city ? [x, z] : [x + 13 * Math.sin(z / 34) + 5 * Math.sin(z / 15), z + 13 * Math.sin(x / 31) + 5 * Math.sin(x / 14)]);
function place(f: AirFight, e: Enemy, pts: V2[], s: number) {
  /* (corners rounded off) */
  const a = along(pts, s - 7),
    b = along(pts, s + 7),
    m = along(pts, s),
    [x, z] = bend(f, [(a[0] + b[0] + m[0]) / 3, (a[1] + b[1] + m[1]) / 3]);
  if (len(a, b) > 0.5) e.gw = Math.atan2(bend(f, b)[0] - bend(f, a)[0], bend(f, b)[1] - bend(f, a)[1]);
  /* (in track terms, which the rest of the game draws and aims by) */
  e.z = z;
  e.ox = x - X(z);
  e.oy = f.ground + GROUND[e.type as GroundType].h - Y(z);
}

export function sendArmour(f: AirFight, lvl: number) {
  const cols: GroundType[][] = [
    ['apc', 'truck', 'truck'],
    lvl >= 5 ? ['tank', 'heavy', 'tank'] : lvl >= 2 ? ['tank', 'tank', 'jeep'] : ['jeep', 'tank'],
  ];
  f.arm = [];
  cols.forEach((types, c) => {
    const pts = road(f, 170 + c * 130);
    if (!pts) return;
    const units = types.map((type, i): Enemy => ({
      type, z: 0, ox: 0, oy: 0, bx: 0, by: 0, hp: groundHp(type), t: i, ph: c * 3 + i * 1.7, fire: 5 + c * 2 + i * 1.5, hold: 0, life: 1, hit: 0, gv: { yw: 0 }, gw: 0,
    }));
    units.forEach((e, i) => place(f, e, pts, 8 - i * GAP));
    f.arm!.push({ pts, s: 8, units });
    G.en.push(...units);
  });
  if (!f.arm.length) return;
  announce('Enemy vehicles on the ground below. Destroying them is a bonus.');
  popText(W / 2, H * 0.38, 'Vehicles below: bonus', '#ffd23d', 2.2);
}

export function stepArmour(dt: number, on: boolean) {
  const f = G.af;
  for (const c of f?.arm ?? []) {
    if (!f || c.units.every((e) => e.gone)) continue;
    c.s += SPEED * dt;
    /* out of sight and well behind: it turns up again ahead of you */
    const h = along(c.pts, c.s);
    if (Math.hypot(h[0] - f.p[0], h[1] - f.p[2]) > LOST) {
      const pts = road(f, 330);
      if (pts) (c.pts = pts), (c.s = 8);
    }
    /* the road ahead: on at each crossing, usually whichever way keeps it nearer you, and never straight back */
    let total = 0;
    for (let i = 1; i < c.pts.length; i++) total += len(c.pts[i - 1], c.pts[i]);
    if (total - c.s < 40) {
      const at = c.pts[c.pts.length - 1],
        was = c.pts[c.pts.length - 2],
        ways = next(f, at).filter((q) => len(q, was) > 1),
        close = [...ways].sort((u, v) => Math.hypot(u[0] - f.p[0], u[1] - f.p[2]) - Math.hypot(v[0] - f.p[0], v[1] - f.p[2]))[0];
      c.pts.push(ways.length ? (Math.random() < 0.65 ? close : ways[Math.floor(Math.random() * ways.length)]) : was);
      /* (the start of the road, once the tail is well past it) */
      if (c.pts.length > 4) c.s -= len(c.pts[0], c.pts[1]), c.pts.shift();
    }
    c.units.forEach((e, i) => {
      if (e.gone) return;
      place(f, e, c.pts, c.s - i * GAP);
      const d = Math.hypot(X(e.z) + e.ox - f.p[0], e.z - f.p[2]);
      guns(e, dt, on && f.ph === 'fight' && d > 25 && d < 210);
    });
  }
}
