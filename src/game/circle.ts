/* Coming round again: miss an enemy roadblock and your craft banks away over the rooftops and rejoins the same street a
   little before it, with the damage you did still done. The rail can't bend back on itself, so the far half of the turn
   happens in the dark: you bank away, the view dips, and you swing in again from the other side further back. (With
   Reduce motion, and in the headset, just the dip: the view never turns by itself.) */
import { announce } from '../dom';
import { tone } from '../audio/sfx';
import { ease } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import type { RoadBlock } from '../types';
import { radio } from '../ui/radio';
import { vr } from '../vr/flag';

/** how many times you come round for one roadblock, and how long banking away and swinging back in take */
export const ROUNDS = 2;
const OUT = 1.3,
  IN = 1.2;

/** where you'd rejoin the street, or null if you can't come round here */
function rejoin(r: RoadBlock): number | null {
  if ((r.rounds ?? 0) >= ROUNDS || G.boss || G.train || G.af || G.cave || G.dive || G.turn || G.dfOnly || (G.cv && G.cv.ph !== 'gone')) return null;
  /* (never back across a crossing, a forcefield or a fork you've already dealt with) */
  let to = Math.max(20, r.z - G.v * 5.5);
  for (const h of G.L.hops ?? []) if (h.z < r.z) to = Math.max(to, h.z + h.len + 5);
  for (const g of G.L.gates) if (g.z < r.z) to = Math.max(to, g.z + 12);
  for (const f of G.L.forks) if (f.zc < r.z) to = Math.max(to, f.zc + 240);
  for (const s of G.L.secrets) if (s.z < r.z) to = Math.max(to, s.z + 5);
  return r.z - to < G.v * 3 ? null : to;
}
/** you've gone past a roadblock that's still standing: true if you're coming round for it */
export function comeRound(r: RoadBlock): boolean {
  const to = rejoin(r);
  if (to == null) return false;
  r.rounds = (r.rounds ?? 0) + 1;
  G.turn = { t: 0, side: Math.random() < 0.5 ? -1 : 1, to, r };
  radio('copilot', 'Roadblock still standing. Coming round again!', r.rounds === ROUNDS ? 'Last pass: take out both gun posts.' : 'Take out both gun posts to let the traffic through.');
  tone(260, 520, 0.9, 'sawtooth', 0.05);
  return true;
}
export function stepCircle(rdt: number) {
  const u = G.turn;
  if (!u) return;
  u.t += rdt;
  G.inv = Math.max(G.inv, 1);
  if (!u.back) {
    G.afk = Math.max(G.afk ?? 0, Math.min(1, (u.t - OUT + 0.5) / 0.45));
    if (u.t < OUT) return;
    /* (in the dark) */
    const d = G.z - u.to;
    G.z = u.to;
    for (const e of G.en) e.z -= d;
    G.bul = [];
    G.afk = 1;
    u.back = 1;
    u.t = 0;
    announce('Back over the street. Roadblock ahead.');
  } else if (u.t > IN) G.turn = null;
}
/** how the view leans into the turn: turned this far, over to the side, up, and banked */
export function circleView() {
  const u = G.turn;
  if (!u || S.calm || vr.on) return { yaw: 0, x: 0, y: 0, roll: 0 };
  const k = u.back ? 1 - ease(Math.min(1, u.t / IN)) : ease(Math.min(1, u.t / OUT)),
    s = u.back ? -u.side : u.side;
  return { yaw: s * k * 1.1, x: s * k * k * 14, y: k * 12, roll: -s * Math.sin(Math.PI * Math.min(1, k * 0.8)) * 0.45 };
}
