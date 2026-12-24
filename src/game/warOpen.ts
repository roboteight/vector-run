/* The War Machine in the open: the last of the bosses, and it never lets up. It gallops after you wherever you go, keeping its head to
   you. Its big moves come one after another: it drops onto the treads on its lower legs and charges (roll as it reaches you), or
   springs into the air and slams down in front of you, throwing up a wall of rubble. A third of its armour gone, it charges twice in a
   row; two thirds, three times, with hardly a pause. Panels on its flanks open and let Vortexes out, the only place they're ever met:
   shoot the panels off and no more come. */
import { crunch, tone } from '../audio/sfx';
import { H, W } from '../config';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import type { AirFight, Boss, V3 } from '../types';
import { rollNow } from '../ui/rollWarn';
import { radio } from '../ui/radio';
import { bWorld, look, WAR_PANELS, warPos } from './bossShape';
import { airVel } from './airfight';
import { ease } from '../level/track';
import { blastAt } from './blast';
import { hurt, shootAt } from './combat';
import { bigMissile } from './ironclad';
import { sendFoe } from './open';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const TROT = 40,
  /** (flat out after you when you're far off) */
  GALLOP = 74,
  RUN = 84,
  /** how near it comes on foot; how long it takes to kneel (and between the charges of a run of them); how close a charge has to pass to hit you */
  NEAR = 74,
  KNEEL = 1.4,
  AGAIN = 0.95,
  REACH = 34,
  /** a leap: crouching, in the air, how high, and how far from you it comes down */
  CROUCH = 0.8,
  AIR = 1.35,
  HIGH = 58,
  LAND = 66,
  /** how far out from the middle it may go */
  EDGE = 260;
/** how much of its armour is gone: 0, then 1 from a third, and 2 from two thirds. Each makes it faster and angrier */
const stageOf = (b: Boss) => {
  const k = b.segs.filter((g) => g.gone).length / b.segs.length;
  return k >= 0.66 ? 2 : k >= 0.33 ? 1 : 0;
};
/** seconds between its big moves, by stage */
const GAP = [6.5, 4.6, 3.2];

export function warRoam(b: Boss, f: AirFight, dt: number) {
  const at = b.at!,
    x = f.p[0] - at[0],
    z = f.p[2] - at[1],
    d = Math.hypot(x, z) || 1,
    y = b.yaw ?? 0;
  /* (you circle the middle of the arena, not it: it's the one that comes to you) */
  b.hub = [f.c[0], f.c[2]];
  let top = 0,
    turn = 0.95;
  if (b.phase === 'fight') {
    const st = stageOf(b);
    if (st > (b.stg ?? 0)) {
      b.stg = st;
      b.ramN = Math.min(b.ramN ?? 9, 1.6);
      popText(W / 2, H * 0.2, st > 1 ? 'It’s gone berserk!' : 'Now it’s angry', look.core, 2);
      radio('copilot', st > 1 ? 'It’s gone berserk! Everything it’s got left!' : 'You’ve made it angry. It’s charging twice now!', st > 1 ? 'Keep rolling, and hit that core!' : 'Roll, and be ready to roll again.');
      tone(70, 260, 1.3, 'sawtooth', 0.1);
    }
    if (!b.ram && !b.jmp && (b.ramN = (b.ramN ?? 5) - dt) <= 0 && d < 280) {
      /* its big moves, turn about: a charge (two in a row once it's angry, three when it's berserk), then a leap */
      b.bigN = (b.bigN ?? 0) + 1;
      if (b.bigN % 2) {
        b.runN = st + (b.loop ? 1 : 0);
        aim(b, false);
      } else {
        b.jmp = { t: 0, from: [at[0], at[1]], to: [at[0], at[1]] };
        popText(W / 2, H * 0.2, 'It’s going to jump!', look.core, 1.6);
        announce(`${look.name} is about to jump at you. Roll when it lands.`);
        tone(90, 300, CROUCH, 'sawtooth', 0.08);
      }
    }
    if (b.jmp) {
      leap(b, f, dt);
      turn = 2.4;
    }
    if (b.ram) {
      b.ramT = (b.ramT ?? 0) + dt;
      b.ramR = G.brl ? 0 : (b.ramR ?? 9) + dt;
      /* (it fires as it comes, but not in the last moment, so the roll is all you have to think about) */
      if (b.ram === 'aim' || d < 110) b.fireT = Math.max(b.fireT, 0.5);
    }
    if (b.ram === 'aim') {
      turn = 2.6;
      if (b.ramT! > (b.again ? AGAIN : KNEEL)) {
        b.ram = 'go';
        b.ramT = 0;
        crunch(0.5, 1.2, 400);
        tone(420, 90, 1.6, 'sawtooth', 0.09);
      }
    } else if (b.ram === 'go') {
      top = RUN + (b.stg ?? 0) * 8;
      /* (it can still steer, until it's nearly on you) */
      turn = d > 60 ? 1.4 : 0.15;
      if (!b.ramW && d < 105) {
        b.ramW = 1;
        rollNow(Math.random() < 0.5 ? -1 : 1, 'It’s charging');
      }
      const ahead = -Math.sin(y) * x - Math.cos(y) * z;
      if (d < REACH && f.p[1] - f.ground < 74) {
        b.ram = 'past';
        b.ramT = 0;
        if (b.ramR! > 0.7) {
          hurt();
          crunch(0.9, 0.8, 300);
          if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.4);
        } else announce('Clear of its charge.');
      } else if ((ahead < 0 && d > 40) || b.ramT! > 5) {
        b.ram = 'past';
        b.ramT = 0;
      }
    } else if (b.ram === 'past') {
      top = RUN * Math.max(0, 1 - b.ramT! / 1.2);
      turn = 0.1;
      if (b.ramT! > 1.2) {
        if ((b.runN ?? 0) > 0) {
          b.runN!--;
          aim(b, true);
        } else {
          b.ram = undefined;
          b.ramN = GAP[b.stg ?? 0] * (b.loop ? 0.8 : 1) + Math.random() * 1.5;
        }
      }
    } else if (!b.jmp) top = d > 170 ? GALLOP : d > NEAR + 12 ? TROT : d < NEAR ? 0 : 10;
  } else {
    b.jmp = undefined;
    b.jy = (b.jy ?? 0) * Math.max(0, 1 - dt * 6);
  }
  b.yaw = wrap(y + (b.phase === 'die' ? 0 : clamp(wrap(Math.atan2(-x, -z) - y), -turn * dt, turn * dt)));
  b.way = (b.way ?? 0) + (top - (b.way ?? 0)) * Math.min(1, dt * (top > (b.way ?? 0) ? 2 : 2.6));
  if (b.phase === 'fight') deploy(b, dt);
  /* (in the air, its leap carries it) */
  if (b.jmp && b.jmp.t > CROUCH) return;
  b.at = keep(f, at[0] - Math.sin(b.yaw) * b.way * dt, at[1] - Math.cos(b.yaw) * b.way * dt);
}
/** a point in the arena, pulled in from its edge */
const keep = (f: AirFight, x: number, z: number): [number, number] => {
  const nx = x - f.c[0],
    nz = z - f.c[2],
    k = Math.min(1, EDGE / (Math.hypot(nx, nz) || 1));
  return [f.c[0] + nx * k, f.c[2] + nz * k];
};
/** down onto its treads, ready to charge; again: straight after the last one */
function aim(b: Boss, again: boolean) {
  b.ram = 'aim';
  b.ramT = 0;
  b.ramW = undefined;
  b.again = again;
  popText(W / 2, H * 0.2, again ? 'It’s coming back!' : 'It’s going to charge!', look.core, 1.6);
  announce(again ? 'It’s turning to charge again. Roll as it reaches you.' : `${look.name} is dropping onto its treads to charge. Barrel roll as it reaches you.`);
  if (!again) radio('copilot', 'It’s going to charge!', 'Roll as it reaches us!');
  tone(110, 480, again ? AGAIN : KNEEL, 'sawtooth', 0.07);
}
/** it crouches, springs, and slams down in front of you, throwing up a wall of rubble with gaps to slip through */
function leap(b: Boss, f: AirFight, dt: number) {
  const j = b.jmp!,
    was = j.t;
  j.t += dt;
  b.fireT = Math.max(b.fireT, 0.4);
  if (j.t < CROUCH) {
    b.jy = -7 * ease(j.t / CROUCH) * (b.S || 1);
    return;
  }
  if (was < CROUCH) {
    /* (for a place just short of where you'll be) */
    const v = airVel(f),
      to: V3 = [f.p[0] + v[0] * AIR, 0, f.p[2] + v[2] * AIR],
      x = to[0] - b.at![0],
      z = to[2] - b.at![1],
      d = Math.hypot(x, z) || 1,
      k = Math.max(0, d - LAND) / d;
    j.from = [b.at![0], b.at![1]];
    j.to = keep(f, b.at![0] + x * k, b.at![1] + z * k);
    crunch(0.5, 0.8, 500);
    tone(140, 520, 0.6, 'sawtooth', 0.08);
  }
  const u = Math.min(1, (j.t - CROUCH) / AIR);
  b.at = [j.from[0] + (j.to[0] - j.from[0]) * u, j.from[1] + (j.to[1] - j.from[1]) * u];
  b.jy = 4 * HIGH * u * (1 - u);
  if (u < 1) return;
  b.jy = 0;
  b.way = 0;
  b.jmp = undefined;
  b.ramN = GAP[b.stg ?? 0] * (b.loop ? 0.8 : 1) + Math.random() * 1.5;
  crunch(0.9, 1.1, 260);
  tone(60, 28, 0.9, 'sine', 0.3);
  if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.5);
  for (let i = 0; i < 6; i++) blastAt(b.at[0] + Math.cos(i * 1.047) * 24, f.ground + 2, b.at[1] + Math.sin(i * 1.047) * 24, 5);
  const p: V3 = [b.at[0], f.ground + 5, b.at[1]],
    n = 4 + (b.stg ?? 0);
  for (let i = -n; i <= n; i++) shootAt(p, i * 11, 1.7, 0.4, { rk: true, arc: 7 });
  rollNow(Math.random() < 0.5 ? -1 : 1, 'Rubble');
}
/** its flank panels open, and a Vortex flies out of one */
function deploy(b: Boss, dt: number) {
  const left = WAR_PANELS.filter((i) => !b.segs[i].gone);
  for (const i of left) {
    const g = b.segs[i];
    g.door = clamp((g.door ?? 0) + ((g.lock ?? 0) > b.t ? dt : -dt) * 1.6, 0, 1);
    if (g.reload2 && b.t > g.reload2) {
      g.reload2 = undefined;
      const p = warPos(i, b),
        s = Math.sign(p[0]),
        w: V3 = bWorld(p[0] + s * 8, p[1] + 2, p[2], 0);
      sendFoe(w, wrap((b.yaw ?? 0) - (s * Math.PI) / 2), 'vortex');
      crunch(0.3, 0.6, 700);
    }
  }
  b.vxT = (b.vxT ?? 9) - dt;
  if (b.vxT > 0 || !left.length || b.ram || b.jmp) return;
  b.vxT = (b.loop ? 9 : 12) + Math.random() * 4;
  if (G.en.filter((e) => e.type === 'vortex' && !e.gone).length >= (b.loop ? 3 : 2)) return;
  const g = b.segs[left[Math.floor(Math.random() * left.length)]];
  g.lock = b.t + 2.6;
  g.reload2 = b.t + 1.1;
  if (!b.vxSaid) radio('copilot', 'Panels opening on its flank! Vortex coming out!', 'Shoot those panels off, or it’ll keep sending them.');
  b.vxSaid = 1;
  announce('A panel on its flank is opening: a Vortex is coming out.');
}
/** the heavy missile off its back: it chases you, so roll or shoot it down */
export function warMissile(b: Boss) {
  const p = warPos(2 + (b.emit % 2), b);
  bigMissile(bWorld(p[0], p[1] + 5, p[2], 0));
  popText(W / 2, H * 0.2, 'Big missile! Shoot it down', look.core, 1.8);
}
