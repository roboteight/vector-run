/* A satellite strike landing, the Kraken's or the War Machine's: a blinding flash, a fireball and a mushroom cloud over the lagoon, then back to the last
   checkpoint. Everything else stands still while it plays. The flash is one slow swell and fade, never a flicker; with Reduce
   motion on, the view dims to a deep amber instead. (Drawn by render/nuke.ts; the flash by render.ts and vr.ts.) */
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { stepFx } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import { maxShield } from './upgrades';
import type { Boss, V3 } from '../types';
import { over } from '../ui/menu';
import { rollWarnOff, stepRollWarn } from '../ui/rollWarn';
import { bWorld, waterAt } from './bossShape';
import { fromCp, retried } from './run';

/** when the flash is at its full, when the screen starts to go dark, and when the checkpoint loads */
const FULL = 0.22,
  DARK = 5,
  BACK = 5.8;

export function detonate(b: Boss, ground?: number) {
  const w = bWorld(0, 0, 0, 0),
    at: V3 = [w[0], (ground ?? waterAt(w[2])) + 0.3, w[2]];
  b.rip = [];
  G.bul = [];
  G.ms = [];
  G.nk = { t: 0, at };
  announce('The satellite strike has landed. Everything here is gone, you included. Starting again from the last checkpoint.');
  tone(2400, 1900, 1.4, 'sine', 0.05);
  crunch(0.9, 0.5, 5000);
}
/** a frame of it. Returns true while the rest of the game should wait */
export function stepNuke(rdt: number): boolean {
  const n = G.nk;
  if (!n) return false;
  const was = n.t,
    t = (n.t += rdt),
    f = G.af;
  stepFx(rdt);
  G.hurt = 0;
  if (f) f.warn = 0;
  stepRollWarn(rdt);
  if (was < FULL && t >= FULL) {
    /* (behind the flash, you're thrown back to where you can see all of it) */
    G.en = [];
    /* (it takes every shield you have) */
    G.shield = 0;
    G.lz = 0;
    rollWarnOff();
    if (f) {
      const x = f.p[0] - n.at[0],
        z = f.p[2] - n.at[2],
        d = Math.hypot(x, z) || 1;
      f.p = [n.at[0] + (x / d) * 175, f.ground + 34, n.at[2] + (z / d) * 175];
      f.yaw = Math.atan2(-x, -z);
      f.pitch = 0.14;
      f.bank = 0;
      f.cv = undefined;
    }
  }
  /* (the sound arrives after the light) */
  if (was < 0.9 && t >= 0.9) {
    crunch(1, 3.6, 240);
    tone(58, 22, 3.6, 'sine', 0.3);
    tone(90, 30, 2.4, 'sawtooth', 0.08);
  }
  const sh = PS.calm || t < 0.9 ? 0 : 16 * Math.max(0, 1 - (t - 0.9) / 2.8);
  G.shx = (Math.random() - 0.5) * sh;
  G.shy = (Math.random() - 0.5) * sh;
  if (t > DARK) G.afk = Math.min(1, (t - DARK) / (BACK - DARK - 0.1));
  if (t < BACK) return true;
  G.shx = G.shy = 0;
  G.nk = null;
  if (!G.cp) {
    G.shield = 0;
    over();
    return true;
  }
  /* (cheats you have on stay on) */
  const { unstop, loaded } = G;
  retried();
  fromCp(G.cp);
  if (unstop) {
    G.unstop = unstop;
    G.shield = maxShield();
  }
  if (loaded) G.loaded = loaded;
  G.afk = 1;
  return true;
}
