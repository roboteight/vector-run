import { tone } from '../audio/sfx';
import { X, Y } from '../level/track';
import { G, mode } from '../state';
import type { Bullet, Flare } from '../types';
import { radio } from '../ui/radio';

/** decoy flares: when a lot of enemy plasma is closing in, the mech fires a fan of flares on its own (no key to
    press). While they burn, incoming shots swerve to chase them and burn out on them instead of hitting you. */
export const FLARE_COL = '#ffe9b0',
  /** flare salvos each sector */
  FLARES = 3,
  /** seconds a salvo burns */
  FLARE_T = 2.4,
  /** how many shots closing in at once set them off */
  FLARE_TRIGGER = 4,
  /** they only go when you're down to this many shields: a rescue when you're in trouble. (Fired whenever there was enough
      coming in, they burned up most of it, and there was no need to dodge at all) */
  FLARE_SHIELD = 2,
  /** seconds before another salvo can go */
  FLARE_COOL = 3;

/** off the rail, in a dogfight (worked out here, since the enemy viewer loads this file without the rest of the game) */
const airOn = () => !!G.af && G.af.ph !== 'offer';
/** where a flare is in the world */
export const flarePos = (f: Flare): [number, number, number] => {
  const a = airOn() ? G.af! : null;
  if (a) {
    /* (in a dogfight: out ahead of your craft, whichever way it points) */
    const s = Math.sin(a.yaw),
      c = Math.cos(a.yaw);
    return [a.p[0] + s * f.rz + c * f.x, a.p[1] + Math.sin(a.pitch) * f.rz + f.y, a.p[2] + c * f.rz - s * f.x];
  }
  const z = G.z + f.rz;
  return [X(z) + f.x, Y(z) + f.y, z];
};

/** shots near enough to be dangerous, and not already lured away (a Gatling gun's stream doesn't count, or it would use
    up every salvo by itself) */
const threats = () => G.bul.filter((b) => !b.gone && !b.dec && !b.gt && away(b) < 70).length;
/** how far off a shot is: down the track, or in a dogfight from any side */
const away = (b: Bullet) => (airOn() ? Math.hypot(b.x - G.af!.p[0], b.y - G.af!.p[1], b.z - G.af!.p[2]) : b.z - G.z);

function deploy() {
  G.flares = (G.flares ?? 0) - 1;
  G.flCool = FLARE_COOL;
  /* (in a dogfight your place already counts the side-step) */
  const off = airOn() ? 0 : G.off || 0,
    lift = airOn() ? 0 : G.lift || 0;
  /* fired out ahead into your view (they keep pace with you), so you can watch them hang, drift down and the
     enemy fire swerve into them */
  G.fl = Array.from({ length: 6 }, (_, i) => {
    const side = i % 2 ? 1 : -1,
      k = Math.floor(i / 2);
    return { x: off + side * 1.5, y: lift - 1, rz: 16 + k * 6, vx: side * (2.2 + k * 1.4), vy: 5.5 - k, t: 0 };
  });
  tone(900, 200, 0.35, 'sawtooth', 0.05);
  tone(1400, 400, 0.25, 'square', 0.03);
  const left = G.flares ? `${G.flares} salvo${G.flares > 1 ? 's' : ''} left` : 'none left this sector';
  radio('ship', 'Flares away!', `Their fire is chasing the flares. ${left[0].toUpperCase() + left.slice(1)}.`);
}

/** burn the flares, lure shots onto them, and fire a salvo when enough fire is coming in */
export function stepFlares(dt: number, on: boolean) {
  G.flCool = Math.max(0, (G.flCool ?? 0) - dt);
  for (const f of G.fl ?? []) {
    f.t += dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vx *= Math.pow(0.45, dt);
    f.vy -= 3.2 * dt;
  }
  G.fl = (G.fl ?? []).filter((f) => f.t < FLARE_T);
  if (on && mode === 'play' && !G.fl.length && !G.flCool && (G.flares ?? 0) > 0 && G.shield <= FLARE_SHIELD && threats() >= FLARE_TRIGGER) deploy();
  if (!G.fl.length) return;
  /* each shot coming in picks a flare and swerves after it, burning out when it gets there */
  G.bul.forEach((b, i) => {
    if (b.gone || away(b) > 90) return;
    const f = G.fl![i % G.fl!.length],
      [fx, fy, fz] = flarePos(f),
      dx = fx - b.x,
      dy = fy - b.y,
      dz = fz - b.z,
      d = Math.hypot(dx, dy, dz);
    b.dec = 1;
    if (d < 1.6) {
      b.gone = 1;
      if (b.sx != null) G.fx.push({ k: 'flash', x: b.sx, y: b.sy!, r: 16, col: FLARE_COL, t: 0, life: 0.2 });
      return;
    }
    const sp = Math.max(30, Math.hypot(b.vx, b.vy, b.vz)),
      k = Math.min(1, dt * 10);
    b.vx += ((dx / d) * sp - b.vx) * k;
    b.vy += ((dy / d) * sp - b.vy) * k;
    b.vz += ((dz / d) * sp - b.vz) * k;
  });
}
