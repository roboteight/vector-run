/* Supply convoys: a column of enemy trucks, with tanks among them later on, all heading the same way as you for their
   base. You catch it up and have it ahead of you for a while; then it puts its foot down, and whatever is left gets
   away. Trucks don't shoot. Blinking arrows down the track show which way it's going, until you've hit one. */
import { ECOL, H, TYPES, W } from '../config';
import { tone } from '../audio/sfx';
import { announce } from '../dom';
import { biomeAt, ease } from '../level/track';
import { popText } from '../render/fx';
import { G } from '../state';
import type { Enemy, GroundType } from '../types';
import { radio } from '../ui/radio';
import { floor, GROUND } from './groundShape';
import { T } from './trophies';

/** seconds to catch it up, and for it to get away; how far ahead its back row holds, and between rows */
const CATCH = 4,
  AWAY = 4,
  /** coming in from the side over open ground: from how far out, how long each row takes, and how long after the row ahead */
  WIDE = 135,
  SWING = 3.4,
  AFTER = 0.45,
  NEAR = 42,
  ROW = 17;

function start(c: { z: number; end: number }) {
  const rows = Math.min(5, 3 + Math.floor(G.sector / 5)),
    units: Enemy[] = [];
  for (let i = 0; i < rows * 2; i++) {
    const row = Math.floor(i / 2),
      /* (from sector 4 a tank at the back, and later one in the middle too) */
      type: GroundType = (G.sector >= 4 && i === 1) || (G.sector >= 9 && i === 4) ? 'tank' : 'truck',
      x = i % 2 ? 5.2 : -5.2,
      z = G.z + 230 + row * ROW;
    units.push({ type, z, ox: x, oy: floor(z) + GROUND[type].h, bx: x, by: 0, hp: Math.round(TYPES[type].hp * (1 + G.sector * 0.05)), t: i, ph: i * 1.7, fire: 2 + i, hold: 0, life: 1, hit: 0, gv: { yw: 0, con: row } });
  }
  /* over open ground it usually comes in from one side, and swings onto your road ahead of you */
  let open = true;
  for (let z = G.z; z < G.z + 330; z += 20) if (biomeAt(z) !== 'field') open = false;
  const side = open && Math.random() < 0.75 ? (Math.random() < 0.5 ? -1 : 1) : 0;
  if (side) for (const e of units) (e.z = G.z + 110 + e.gv!.con! * ROW), (e.ox = e.bx + side * WIDE);
  G.en.push(...units);
  G.con = { side, rows, t: 0, T: (c.end - c.z) / G.v, units, all: units.filter((e) => e.type === 'truck').length, seen: 1 };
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
  const a = c.side ? (1 - swing(row)) * 0.35 : 1 - ease(Math.min(1, c.t / CATCH)),
    b = Math.max(0, c.t - (c.T - AWAY));
  return NEAR + row * ROW + a * 190 + b * b * 14;
}
export function stepConvoy(dt: number, on: boolean) {
  const at = G.L.convoy;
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
  /* (the arrows fade once you've hit it, or it's plain enough where it's going) */
  if (c.t > 11 || c.units.some((e) => e.hit > 0 || e.gone)) c.seen = Math.max(0, c.seen - dt);
  if (left && c.t < c.T + 1 && !G.boss && !G.cave) return;
  const got = c.all - c.units.filter((e) => e.type === 'truck' && (!e.gone || e.gv!.lost)).length,
    pts = got === c.all ? 1500 : got * 100;
  for (const e of c.units) if (!e.gone && e.type === 'truck') e.gone = 1;
  /* (its tanks fight on without it) */
  for (const e of c.units) if (e.gv) (e.gv.con = undefined), (e.hold = Math.max(GROUND.tank.hold, e.z - G.z));
  G.con = null;
  G.score += pts;
  T.score();
  popText(W / 2, H * 0.26, got === c.all ? `Convoy destroyed +${pts}` : `Convoy: ${got} of ${c.all} trucks stopped${pts ? ` +${pts}` : ''}`, ECOL.pu, 2.4);
  announce(got === c.all ? `Convoy destroyed. None of the supplies got through. ${pts} bonus points.` : `The convoy got away. You stopped ${got} of ${c.all} trucks. ${pts} bonus points.`);
  if (got === c.all) tone(660, 1320, 0.35, 'triangle', 0.08);
}
/** how strongly to show the arrows down the track: for a convoy, or a roadblock you've come round for */
export function guide(): number {
  if (G.af) return 0;
  if (G.con) return Math.min(1, G.con.seen);
  const r = G.L.city?.roads.find((q) => q.rounds && !q.done && q.z > G.z);
  return r && !G.turn && !r.posts.some((p) => p.hit > 0) ? Math.min(1, (r.z - G.z) / 60) : 0;
}
