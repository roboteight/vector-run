/* Supply convoys: a column of enemy trucks, with tanks among them later on, all heading the same way as you for their
   base. It's a good deal slower than you: you come up behind it and pass over it row by row, and whatever you've flown past gets
   away. Trucks don't shoot. */
import { mark } from './goals';
import { ECOL, H, TYPES, W } from '../config';
import { tone } from '../audio/sfx';
import { announce } from '../dom';
import { biomeAt, ease } from '../level/track';
import { popText } from '../render/fx';
import { G } from '../state';
import type { Enemy, GroundType } from '../types';
import { radio, tooLate } from '../ui/radio';
import { floor, GROUND } from './groundShape';
import { T } from './trophies';

/** how far ahead its back row starts, and between rows; and the slowest and fastest you close on it, as a share of your own speed */
const START = 215,
  SLOW = 0.42,
  FAST = 0.65,
  /** coming in from the side over open ground: from how far out, how long each row takes, and how long after the row ahead */
  WIDE = 135,
  SWING = 3.4,
  AFTER = 0.45,
  ROW = 17;

function start(c: { z: number; end: number }) {
  const rows = Math.min(5, 3 + Math.floor(G.sector / 5)),
    units: Enemy[] = [];
  for (let i = 0; i < rows * 2; i++) {
    const row = Math.floor(i / 2),
      /* (from sector 4 a tank at the back, and later one in the middle too) */
      type: GroundType = (G.sector >= 4 && i === 1) || (G.sector >= 9 && i === 4) ? 'tank' : 'truck',
      x = i % 2 ? 5.2 : -5.2,
      z = G.z + START + row * ROW;
    units.push({ type, z, ox: x, oy: floor(z) + GROUND[type].h, bx: x, by: 0, hp: Math.round(TYPES[type].hp * (1 + G.sector * 0.05)), t: i, ph: i * 1.7, fire: 2 + i, hold: 0, life: 1, hit: 0, gv: { yw: 0, con: row } });
  }
  /* over open ground it usually comes in from one side, and swings onto your road ahead of you */
  let open = true;
  for (let z = G.z; z < G.z + 330; z += 20) if (biomeAt(z) !== 'field') open = false;
  const side = open && Math.random() < 0.75 ? (Math.random() < 0.5 ? -1 : 1) : 0;
  if (side) for (const e of units) (e.z = G.z + 110 + e.gv!.con! * ROW), (e.ox = e.bx + side * WIDE);
  G.en.push(...units);
  G.con = { side, rows, t: 0, T: (c.end - c.z) / G.v, units, all: units.filter((e) => e.type === 'truck').length };
  radio('base', `Base to Guard Vector One, enemy supply convoy ${side ? `coming in from your ${side < 0 ? 'left' : 'right'}` : 'ahead'}!`, "Don't let it reach their base!");
  tone(110, 160, 0.9, 'sawtooth', 0.06);
}
/** how far in from the side a row has come (0 to 1): the front row leads */
const swing = (row: number) => ease(Math.max(0, Math.min(1, (G.con!.t - (G.con!.rows - 1 - row) * AFTER) / SWING)));
/** and how far out to the side that leaves it */
export const convoyOut = (row: number) => (G.con?.side ? G.con.side * WIDE * (1 - swing(row)) : 0);
/** how far ahead of you a unit in this row drives */
export function convoyAt(row: number) {
  const c = G.con;
  if (!c) return 400;
  const a = c.side ? (1 - swing(row)) * 0.35 : 0,
    len = START + (c.rows - 1) * ROW,
    /* (you've passed the last of it as its stretch of road runs out) */
    v = Math.max(SLOW, Math.min(FAST, len / c.T / G.v)) * G.v;
  return START + row * ROW + a * 60 - v * c.t;
}
export function stepConvoy(dt: number, on: boolean) {
  const at = G.L.convoy?.br ? undefined : G.L.convoy;
  if (!G.con) {
    if (at && on && !at.done && G.z >= at.z && G.z < at.z + G.v * 2 && !G.boss && !G.af && !G.cave && !G.train) {
      at.done = 1;
      start(at);
    }
    return;
  }
  const c = G.con,
    trucks = c.units.filter((e) => e.type === 'truck'),
    left = trucks.filter((e) => !e.gone).length;
  c.t += dt;
  if (left && c.t < c.T * 1.6 + 3 && !G.boss && !G.cave) return;
  const got = c.all - c.units.filter((e) => e.type === 'truck' && (!e.gone || e.gv!.lost)).length,
    pts = got === c.all ? 1500 : got * 100;
  for (const e of c.units) if (!e.gone && e.type === 'truck') e.gone = 1;
  /* (its tanks fight on without it) */
  for (const e of c.units) if (e.gv) (e.gv.con = undefined), (e.hold = Math.max(GROUND.tank.hold, e.z - G.z));
  G.con = null;
  tooLate(/supply convoy/);
  G.score += pts;
  T.score();
  popText(W / 2, H * 0.26, got === c.all ? `Convoy destroyed +${pts}` : `Convoy: ${got} of ${c.all} trucks stopped${pts ? ` +${pts}` : ''}`, ECOL.pu, 2.4);
  announce(got === c.all ? `Convoy destroyed. None of the supplies got through. ${pts} bonus points.` : `The convoy got away. You stopped ${got} of ${c.all} trucks. ${pts} bonus points.`);
  if (got === c.all) mark('convoy');
  if (got === c.all) tone(660, 1320, 0.35, 'triangle', 0.08);
}
