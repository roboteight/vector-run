/* The fighters racked down both sides of the Ark Citadel's docking bays. Each can be shot where it's parked (its rack is left empty); and as
   you come by, one every few seconds fires up, slides off its rack and joins the fight like any other. (Racks: render/inner.ts.) */
import { tone } from '../audio/sfx';
import { bayAt, isArkIn } from '../level/orbit';
import { G, mode } from '../state';
import type { Enemy } from '../types';
import { radio } from '../ui/radio';

/** how far apart the racks are, how far out from the rail, and their two decks */
export const RACK = 58,
  RACK_X = 29,
  DECKS = [-3, 9];
/** how far ahead they become real targets; before that they're only drawn */
export const RACK_SEE = 230;
/** where the empty Guard ship is: seconds into the first bay */
export const LOST_T = 8.5;
const lostAt = () => Math.round(bayAt(G.sector) + G.v * LOST_T);
export const lostShip = () => (isArkIn(G.sector) && !G.fin && mode !== 'title' && !G.L.sky ? lostAt() : 0);
/** the racks between z0 and z1: where along the rail, and which side */
export function racksIn(z0: number, z1: number): [number, number][] {
  const out: [number, number][] = [];
  for (const q of G.L.zones) {
    if (q.b !== 'bay') continue;
    const end = (G.L.zones.find((o) => o.z0 > q.z0)?.z0 ?? q.z0) - 40;
    for (let z = Math.ceil(Math.max(q.z0 + 60, z0) / RACK) * RACK; z < Math.min(end, z1); z += RACK)
      for (const s of [-1, 1]) if (s < 0 || Math.abs(z - lostAt()) >= 40) out.push([z, s]);
  }
  return out;
}

/** seconds firing up on the rack, and sliding off it into the fight */
const WARM = 0.7,
  SLIDE = 1.7;
/** each frame on the rail: more of them come within reach, and one in a while sets off (busy: enough on you already) */
export function stepDocks(dt: number, on: boolean, busy: boolean) {
  if (!isArkIn(G.sector) || G.fin) return;
  const from = Math.max(G.dkz ?? 0, G.z + 6),
    to = G.z + RACK_SEE;
  if (to > from) {
    for (const [z, s] of racksIn(from, to))
      for (const h of DECKS)
        G.en.push({ type: 'raider', z, ox: s * RACK_X, oy: h, bx: s * RACK_X, by: h, hp: 1, t: 0, ph: z + h, fire: 9, hold: 0, life: 0, hit: 0, dk: { yaw: -s * 1.1 } });
    G.dkz = to;
  }
  G.dkt = (G.dkt ?? 1.2) - dt;
  if (!on || busy || G.dkt > 0 || G.flee || G.boss || G.en.filter((e) => e.dk?.t != null && !e.gone).length > 1) return;
  /* (not with a shaft or the reactor coming up: there'd be no room to fight) */
  const next = G.L.zones.find((q) => q.z0 > G.z && q.b !== 'bay')?.z0 ?? G.L.len;
  if (Math.min(next, G.L.len) - G.z < G.v * 6) return;
  const up = G.en.filter((e) => e.dk && e.dk.t == null && !e.gone && e.z - G.z > 95 && e.z - G.z < 165),
    e = up[Math.floor(Math.random() * up.length)];
  if (!e) return;
  G.dkt = 3.8 + Math.random() * 2;
  e.dk!.t = 0;
  e.dk!.z = e.z;
  e.t = Math.random() * 6;
  e.hold = 34 + Math.random() * 10;
  tone(120, 620, WARM, 'sawtooth', 0.05);
  if (!G.dkSaid) {
    G.dkSaid = 1;
    radio('copilot', 'They’re launching off the racks!', 'Hit them while they’re still parked.');
  }
}
/** one that's docked, or on its way off the rack */
export function stepDocked(e: Enemy, dt: number) {
  const k = e.dk!;
  if (e.z < G.z - 3) e.gone = 1;
  if (k.t == null) return;
  k.t += dt;
  if (k.t < WARM) return;
  const u = Math.min(1, (k.t - WARM) / SLIDE),
    q = u * u * (3 - 2 * u),
    /* (sideways first, then ahead: it clears its rack before it turns down the track) */
    w = Math.min(1, u * 1.5),
    p = w * w * (3 - 2 * w),
    s = Math.sign(e.bx),
    x = s * 6,
    y = 2.5,
    X1 = x + Math.sin(e.t * 1.25 + e.ph) * 5,
    Y1 = y + Math.cos(e.t * 0.8 + e.ph) * 1.5;
  e.ox = e.bx + (X1 - e.bx) * p;
  e.oy = e.by + (Y1 - e.by) * p;
  e.z = k.z! + (G.z + e.hold - k.z!) * q;
  k.yaw = -s * 1.1 * (1 - q);
  e.ang = s * 0.6 * Math.sin(u * Math.PI);
  if (u < 1) return;
  /* clear: from here it flies like the rest */
  e.dk = undefined;
  e.hp = Math.max(e.hp, 2);
  e.bx = x;
  e.by = y;
  e.life = 0.01;
  e.fire = 0.6 + Math.random() * 0.6;
}
