/* Aggression: how boldly a sector's enemies fight. Every ordinary enemy draws its nerve the first time it's hurt: some
   hold it and fight on, some turn and run (sooner or later, as their damage mounts). In the first sectors many do; by the
   last hardly any. A runaway stops shooting and makes off, and can still be shot down for full points until it's gone.
   Those a single shot destroys can lose their nerve when one next to them goes. Never bosses, Wardens, a train, a
   carrier's guns or the many-part worms, dragons and eels. */
import { ECOL } from '../config';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { G } from '../state';
import type { Enemy } from '../types';

/** the last sector with its own setting: any after it are as bold */
export const LAST = 31;
/** aggression by sector, 0 (all run) to 1 (none do). Sector 1 first: tune any of them by hand */
export const AGGRESSION = [
  /* the 17 bosses' first round */
  0.35, 0.38, 0.41, 0.44, 0.47, 0.5, 0.52, 0.55, 0.58, 0.6, 0.62, 0.62, 0.63, 0.65, 0.68, 0.8, 0.85,
  /* their second */
  0.7, 0.72, 0.74, 0.77, 0.79, 0.81, 0.84, 0.86, 0.88, 0.9, 0.92, 0.94, 0.96,
  /* and the last sector of all */
  1,
];
export const aggression = (n = G.sector) => AGGRESSION[Math.max(1, Math.min(LAST, n)) - 1];

/* (nobody runs while a boss is still fighting) */
const steady = (e: Enemy) => (!!G.af?.bs && G.boss?.phase === 'fight') || !!G.af?.ship || e.type === 'pu' || e.gv?.con != null || e.gw != null || !!e.dk || !!e.wd || !!e.grp || !!e.drop || !!e.sub || !!e.esc || !!e.fierce || e.type === 'kami' || e.type === 'manta' || !!e.gone;
let toldAt = -1e9;

function run(e: Enemy) {
  e.nv = { ...e.nv!, t: 0, life: Math.min(e.life, 1) };
  if (e.sx != null) popText(e.sx, e.sy! - (e.sr ?? 12) - 10, 'Retreating', ECOL[e.type] ?? '#ffffff', 1.1);
  const now = performance.now();
  if (now - toldAt > 12000) {
    toldAt = now;
    announce('An enemy is retreating. You can still shoot it down.');
  }
  if (e.gv) e.gv.leave = 1;
  else if (e.ap) e.ap.mode = 'flee';
}

/** each frame, for each enemy, once its damage is in: does it run? True if it's running */
export function nerve(e: Enemy): boolean {
  if (e.nv?.t != null) return true;
  if (steady(e)) return false;
  const n = (e.nv ??= { hp: e.hp });
  if (e.hp >= n.hp - 0.01 || e.hp <= 0) return false;
  /* (hurt for the first time: it makes up its mind, and how much more it will take first) */
  n.at ??= Math.random() < 1 - aggression() ? n.hp * (0.35 + Math.random() * 0.6) : 0;
  if (e.hp > n.at) return false;
  run(e);
  return true;
}

/** one has just been destroyed: any small fry right beside it may bolt */
export function spook(o: Enemy) {
  if (o.type === 'pu' || o.ap || o.gw != null) return;
  for (const e of G.en)
    if (e !== o && !steady(e) && e.nv?.t == null && (e.nv?.hp ?? e.hp) <= 1 && !e.gv && !e.ap && e.life > 0 && Math.abs(e.z - o.z) < 25 && Math.hypot(e.ox - o.ox, e.oy - o.oy) < 14 && Math.random() < (1 - aggression()) * 0.5) {
      e.nv = { hp: e.hp };
      run(e);
    }
}

/** a runaway off the ground and on the rail makes off down the track, faster and faster, rising as it goes */
export function flee(e: Enemy, dt: number) {
  const n = e.nv!;
  n.t! += dt;
  e.hold += (14 + n.t! * 26) * dt;
  e.z = Math.max(e.z, G.z + e.hold);
  e.by += 3.5 * dt;
  e.life = n.life!;
  if (e.z - G.z > 235 || n.t! > 7) e.gone = 1;
}
