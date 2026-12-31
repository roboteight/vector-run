/* Breaking into a hidden path. As you reach a cracked wall you're aiming at, your craft banks over to it, smashes
   through, and the dark behind the hole takes you to the tunnel's own stretch of track (enterCave in update.ts), where the
   same turn finishes. With Reduce motion, and in the headset, the view never turns by itself: it only dips to dark. */
import { W, H } from '../config';
import { crunch, tone } from '../audio/sfx';
import { ease, isPipe } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Secret } from '../types';
import { vr } from '../vr/flag';

/** how long banking over to the wall takes at most; how far into it the wall breaks; how long the turn takes to finish
    inside */
const OUT = 0.95,
  BREAK = 0.72;
export const ENTER_T = 1.1;
const calm = () => S.calm || vr.on;

/** how far before the wall you can start */
export const diveRoom = () => (calm() ? 4 : G.v * OUT);
export function startDive(s: Secret) {
  const to = s.z + 5;
  G.dive = { s, t: 0, z0: G.z, z1: to, len: calm() ? 0.45 : Math.max(0.6, Math.min(OUT, (to - G.z) / G.v)) };
  tone(200, 460, 0.7, 'sawtooth', 0.045);
}
/** every frame of it: true once you're through and in the dark */
export function stepDive(rdt: number): boolean {
  const d = G.dive!;
  d.t += rdt;
  const k = Math.min(1, d.t / d.len);
  G.z = d.z0 + (d.z1 - d.z0) * k;
  G.inv = Math.max(G.inv, 1);
  if (k > BREAK && d.s.done !== 2) {
    d.s.done = 2;
    smash(d.s);
  }
  G.afk = Math.max(G.afk ?? 0, Math.min(1, (k - 0.78) / 0.2));
  if (k < 1) return false;
  G.afk = 1;
  G.dive = null;
  return true;
}
/** the wall goes: rock crunches, glass and metal shatter higher, and the pieces fly past you on every side */
function smash(s: Secret) {
  /* (a pipe is open already: only the rush of air as you go in) */
  if (isPipe(s)) {
    crunch(0.4, 1, 700);
    tone(320, 70, 0.9, 'sine', 0.12);
    return;
  }
  const rock = s.surf === 'canyon',
    still = calm(),
    x = still ? W * (s.side < 0 ? 0.18 : 0.82) : W / 2;
  for (let i = 0; i < (still ? 10 : 30); i++) {
    const a = Math.random() * 6.283,
      v = 160 + Math.random() * 420;
    G.fx.push({
      k: 'shard',
      x: x + Math.cos(a) * 40,
      y: H * 0.48 + Math.sin(a) * 30,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v * 0.7,
      g: 260,
      drag: 0.985,
      a: Math.random() * 6,
      va: (Math.random() - 0.5) * 12,
      l: 4 + Math.random() * 10,
      col: rock ? '#ffe9c4' : '#c8f6ff',
      t: 0,
      life: 0.7 + Math.random() * 0.4,
    });
  }
  if (!still) G.shake = Math.max(G.shake, 0.3);
  crunch(0.6, 1.1, rock ? 500 : 2600);
  tone(90, 40, 0.6, 'sawtooth', 0.12);
  if (!rock) tone(2400, 900, 0.35, 'triangle', 0.06);
}
/** how the view goes with it: how far over to the hole (0 to 1), turned this far, a little to the side, and banked */
export function diveView() {
  const none = { over: 0, yaw: 0, x: 0, roll: 0 };
  if (calm()) return none;
  if (G.dive) {
    const k = Math.min(1, G.dive.t / G.dive.len),
      s = G.dive.s.side;
    return { over: k * k * (0.55 + 0.45 * k), yaw: s * 0.85 * ease(Math.min(1, k * 1.15)), x: 0, roll: -s * 0.3 * Math.sin(Math.PI * Math.min(1, k * 0.75)) };
  }
  if (!G.enter) return none;
  /* (inside: the last of the same turn, onto the tunnel's line) */
  const k = 1 - ease(Math.min(1, G.enter.t / ENTER_T)),
    s = G.enter.side;
  return { over: 0, yaw: -s * 0.4 * k, x: -s * 2.2 * k, roll: -s * 0.2 * k };
}
