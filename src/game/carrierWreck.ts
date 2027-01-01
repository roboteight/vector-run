/* The carrier you shot down in a dogfight. Back on the rail it's lying beside the track ahead of you, broken and burning, and you fly past it. */
import { biomeAt, dX, groundAt, LOW, X, Y } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { Carrier, V3 } from '../types';
import { radio } from '../ui/radio';
import { onSkin, puff } from './carrier';
import { cvWorld } from './carrierShape';
import { WATER } from './eel';

/** how far to the side of the track its middle lies, and how much room it needs: along the track, and across */
const SIDE = 66,
  LONG = 66,
  WIDE = 50;
/** where there's room for it: open ground, water or a city (it has brought the buildings down with it) */
const ROOM = ['field', 'lake', 'city'];
const fits = (z: number) => {
  for (let d = -LONG - 20; d <= LONG + 20; d += 20) if (!ROOM.includes(biomeAt(z + d))) return false;
  /* (never with a train coming by, or the great bridge) */
  const t = G.L.train;
  /* (nor over the wall a hidden path is behind) */
  if (G.L.secrets.some((s) => Math.abs(s.z - z) < LONG + 40)) return false;
  return z < G.L.len - 60 && !(t && z + LONG > t.z - 160 && z - LONG < t.end + 160) && !(G.L.sea && Math.abs(z - G.L.sea.br) < 160);
};

/** you're coming back to the rail: if it went down, leave it there, as near to where it fell as there's room for it */
export function leaveWreck() {
  const c = G.cv;
  G.wrk = null;
  if (!c || c.flat || c.ph !== 'down' || G.dfOnly) return;
  let z = Math.max(c.p[2], G.z + 240);
  const last = z + 420;
  while (z < last && !fits(z)) z += 20;
  if (z >= last) return;
  const side = c.p[0] < X(c.p[2]) ? -1 : 1,
    w: Carrier = { ...c, t: 0, hull: undefined, puffs: [], yaw: Math.atan(dX(z)) + Math.PI - side * 0.45, list: side * 0.2, p: [X(z) + side * SIDE, 0, z] };
  /* its nose is dug into the ground (or it lies half under, over water) */
  w.p[1] = Y(z) + (biomeAt(z) === 'lake' ? WATER : biomeAt(z) === 'city' ? LOW.city! : groundAt(z)) - (cvWorld(w, [0, -14, 40])[1] - w.p[1]) - (biomeAt(z) === 'city' ? 7 : 3);
  G.wrk = { c: w, t: 0 };
  /* what stood there went down with it */
  const under = (a: number, b: number, x0: number, x1: number) => b > z - LONG && a < z + LONG && (side > 0 ? x1 > SIDE - WIDE && x0 < SIDE + WIDE : x0 < WIDE - SIDE && x1 > -SIDE - WIDE);
  for (const y of G.L.pylons) if (under(y.z, y.z, y.x, y.x)) (y.gone = 1), (y.fallT = 1), (y.landed = 1);
  const C = G.L.city;
  if (C) {
    /* (and what stood between it and the street, so you can see it) */
    const clear = (a: number, b: number, x0: number, x1: number) => under(a, b, x0, x1) || (b > z - LONG - 90 && a < z + LONG && (side > 0 ? x1 > 9 && x0 < SIDE + WIDE : x0 < -9 && x1 > -SIDE - WIDE));
    /* (they're lying there in heaps, not gone: an empty gap looked wrong) */
    for (const b of C.blocks) if (clear(b.z, b.z + b.d, b.x0, b.x1)) b.fell = 60;
    C.guns = C.guns.filter((g) => !clear(g.z, g.z, g.x, g.x));
    C.props = C.props.filter((g) => !clear(g.z, g.z, g.x, g.x));
  }
  /* (it has been burning a while) */
  for (let i = 0; i < 9; i++) puff(w, high(), 5 + Math.random() * 5, 4 + Math.random() * 3, i % 6 === 0);
}
/** a place along its back, toward its tail: the smoke goes up from there, and never hides the rest of it */
const high = (): V3 => {
  const p = onSkin();
  return [p[0] * 0.5, Math.abs(p[1]) + 4, -Math.abs(p[2])];
};
export function stepWreck(dt: number) {
  const w = G.wrk;
  if (!w) return;
  const c = w.c;
  if (G.boss || c.p[2] < G.z - 90) {
    G.wrk = null;
    return;
  }
  w.t += dt;
  c.t += dt;
  for (const p of c.puffs!) {
    p.t += dt;
    for (let i = 0; i < 3; i++) p.p[i] += (p.v as V3)[i] * dt;
    p.r += dt * (p.hot ? 2 : 2.6);
  }
  c.puffs = c.puffs!.filter((p) => p.t < p.life);
  if (Math.random() < dt * 2.6) puff(c, high(), 5 + Math.random() * 5, 5);
  if (!S.calm && Math.random() < dt * 2.2) puff(c, high(), 5, 1.2, true);
  if (!w.told && w.t > 1.5) {
    w.told = 1;
    radio('copilot', 'There’s the carrier, or what’s left of it.', 'That one isn’t launching anything again.');
  }
}
