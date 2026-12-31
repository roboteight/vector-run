/* What's in the streets under the Vesper's fight (from Chris, 2026-12-29): everyday traffic, caught in the middle of it, and an enemy blockade holding one
   crossing, firing up at you. A tower coming down crushes whatever is beside it, theirs or not. You can't shoot the traffic; it turns back from rubble
   and from the blockade. */
import { mark } from './goals';
import { H, W } from '../config';
import { announce } from '../dom';
import { X, Y } from '../level/track';
import { popText } from '../render/fx';
import { G } from '../state';
import type { AirFight, CarKind2, Enemy, GroundType, StreetCar, V2 } from '../types';
import { radio } from '../ui/radio';
import { kill, live } from './combat';
import { guns } from './ground';
import { GROUND } from './groundShape';
import { groundHp } from './tough';

/** the avenues (render/city.ts airBlock leaves them clear): how far apart each way, the middle of one, and how far to the side of it you drive */
const AX = 120,
  AZ = 150,
  MID = 15,
  LANE = 6.5,
  CARS = 26,
  /** how far a falling tower reaches */
  REACH = 19;
const KINDS: CarKind2[] = ['sedan', 'taxi', 'van', 'suv', 'sport', 'pickup', 'coupe', 'wagon', 'taxi', 'sedan', 'hover', 'police', 'ambulance'];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** as the fight begins, before the towers go up: returns the stretch of street the blockade holds, just by a crossing */
export function fillStreets(f: AirFight): V2 | null {
  let at: V2 | null = null;
  for (let n = 0; n < 60 && !at; n++) {
    const a = Math.random() * 6.283,
      r = 170 + Math.random() * 90,
      p: V2 = [Math.round((f.c[0] + Math.sin(a) * r - MID) / AX) * AX + MID, Math.round((f.c[2] + Math.cos(a) * r - MID) / AZ) * AZ + MID],
      d = Math.hypot(p[0] - f.c[0], p[1] - f.c[2]);
    if (d > 165 && d < 290 && Math.hypot(p[0] - f.p[0], p[1] - f.p[2]) > 120) at = [p[0], p[1] + 30];
  }
  f.block = [];
  if (at)
    for (const [i, [type, x, z, h]] of ([
      ['heavy', 0, 13, 0],
      ['tank', 13, -2, Math.PI / 2],
      ['apc', -13, 3, -Math.PI / 2],
      ['tank', -2, -13, Math.PI],
      ['jeep', 3, 1, 0.7],
    ] as [GroundType, number, number, number][]).entries()) {
      const wz = at[1] + z,
        wx = at[0] + x;
      f.block.push({ type, z: wz, ox: wx - X(wz), oy: f.ground + GROUND[type].h - Y(wz), bx: 0, by: 0, hp: groundHp(type), t: i, ph: i * 1.7, fire: 5 + i * 1.3, hold: 0, life: 1, hit: 0, gv: { yw: 0 }, gw: h } as Enemy);
    }
  G.en.push(...f.block);
  f.hold = at ?? undefined;
  f.cars = [];
  for (let n = 0; n < 300 && f.cars.length < CARS; n++) {
    const ns = Math.random() < 0.55,
      gap = ns ? AX : AZ,
      mid = ns ? f.c[0] : f.c[2],
      line = Math.round((mid + (Math.random() - 0.5) * f.R * 1.7 - MID) / gap) * gap + MID,
      s = (ns ? f.c[2] : f.c[0]) + (Math.random() - 0.5) * f.R * 1.7,
      dir = Math.random() < 0.5 ? -1 : 1,
      c: StreetCar = { k: KINDS[Math.floor(Math.random() * KINDS.length)], ns, line, s, dir, off: dir * LANE, v: 0, max: 10 + Math.random() * 6, h: 0, col: Math.floor(Math.random() * 6), t: Math.random() * 9 };
    c.h = facing(c);
    if (!inside(f, c, 40) || blocked(f, c, 0) || f.cars.some((o) => o.ns === ns && o.line === line && o.dir === dir && Math.abs(o.s - s) < 16)) continue;
    f.cars.push(c);
  }
  return at;
}
const facing = (c: StreetCar) => (c.ns ? (c.dir > 0 ? 0 : Math.PI) : (c.dir * Math.PI) / 2);
/** where one is */
export const carAt = (c: StreetCar, on = 0): V2 => (c.ns ? [c.line + c.off, c.s + c.dir * on] : [c.s + c.dir * on, c.line - c.off]);
const inside = (f: AirFight, c: StreetCar, room: number, on = 0) => {
  const [x, z] = carAt(c, on);
  return Math.hypot(x - f.c[0], z - f.c[2]) < f.R - room;
};
/** rubble or the blockade, this far on */
function blocked(f: AirFight, c: StreetCar, on: number) {
  const [x, z] = carAt(c, on);
  return (!!f.hold && Math.hypot(x - f.hold[0], z - f.hold[1]) < 34) || !!f.heaps?.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 7);
}

export function stepStreets(dt: number, fight: boolean) {
  const f = G.af!;
  for (const c of f.cars ?? []) {
    c.t += dt;
    if (c.out != null) {
      c.out += dt;
      continue;
    }
    /* back the other way, in the other lane, from the edge of the city, rubble or the blockade */
    if ((c.wait = (c.wait ?? 0) - dt) <= 0 && (!inside(f, c, 25, 14) || blocked(f, c, 26))) {
      c.dir = -c.dir;
      c.wait = 4;
    }
    const jam = f.cars!.some((o) => o !== c && o.ns === c.ns && o.line === c.line && (o.dir === c.dir || o.out != null) && (o.s - c.s) * c.dir > 0 && (o.s - c.s) * c.dir < 11 && Math.abs(o.off - c.off) < 4),
      turn = wrap(facing(c) - c.h);
    c.v += ((jam ? 0 : c.max * (Math.abs(turn) > 0.3 ? 0.35 : 1)) - c.v) * Math.min(1, dt * 2);
    c.s += c.dir * c.v * dt;
    c.off += (c.dir * LANE - c.off) * Math.min(1, dt * 1.6);
    c.h += Math.max(-2.4 * dt, Math.min(2.4 * dt, turn));
  }
  const alive = (f.block ?? []).filter((e) => !e.gone);
  for (const e of alive) {
    const d = Math.hypot(X(e.z) + e.ox - f.p[0], e.z - f.p[2]);
    guns(e, dt, fight && d > 25 && d < 210);
  }
  if (fight && f.t > 7 && !f.toldB) {
    f.toldB = 1;
    if (alive.length) {
      popText(W / 2, H * 0.38, 'Blockade below: bonus', '#ffd23d', 2.2);
      radio('copilot', 'They’ve blocked a crossing down there.', 'Shoot them, or bring a tower down on them. Mind the traffic!');
    }
  }
  if (f.block?.length && !alive.length && !f.freed) {
    f.freed = 1;
    f.hold = undefined;
    G.score += 500;
    popText(W / 2, H * 0.3, 'Blockade broken +500', '#7dffb0', 1.8);
    announce('The blockade is broken. 500 bonus points.');
  }
}

/** a tower has come down along here: whatever was under it */
export function crushed(line: V2[], reach = REACH) {
  const f = G.af!,
    under = (x: number, z: number) => line.some((p) => Math.hypot(p[0] - x, p[1] - z) < reach);
  let foes = 0,
    cars = 0;
  for (const e of G.en)
    if (!e.gone && e.gw != null && under(X(e.z) + e.ox, e.z)) {
      foes++;
      if (live(e)) kill(e);
      else {
        e.gone = 1;
        G.score += 50;
      }
    }
  for (const c of f.cars ?? []) {
    const [x, z] = carAt(c);
    if (c.out != null || !under(x, z)) continue;
    c.out = 0;
    cars++;
  }
  if (foes) {
    mark('block');
    popText(W / 2, H * 0.34, foes > 1 ? `Crushed ${foes} vehicles!` : 'Crushed a vehicle!', '#7dffb0', 1.6);
    announce(`The falling tower crushed ${foes} enemy vehicle${foes > 1 ? 's' : ''}.`);
  } else if (cars && !f.toldC) {
    f.toldC = 1;
    radio('base', 'That one landed on the traffic!', 'There are people down there, Guard Vector One. Watch where they fall.');
  }
}
