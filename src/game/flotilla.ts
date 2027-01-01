/* The ships with the enemy's aircraft carrier (from Chris): a destroyer, a missile corvette and two gunboats. They circle it,
   firing in turn, never all at once; sinking them is up to you (all four is one of the sector's goals), and each counts as an enemy ship sunk. Once the carrier's going down, those left break off and run.
   Also the planes on its deck: the very ones it launches. Drawn by render/flotilla.ts. */
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { X } from '../level/track';
import { boom, popText } from '../render/fx';
import { G } from '../state';
import type { Carrier, CarrierGun, Enemy, V3 } from '../types';
import { airVel, blast } from './airfight';
import { puff } from './carrier';
import { mark } from './goals';
import { past, SINKS } from './carrierShape';
import { BOAT } from './navyShape';

type Kind = NonNullable<CarrierGun['sh']>['k'];
const SHIPS: { k: Kind; hp: number; name: string; len: number; top: number; r: number; spd: number; pts: number; /** at first: across from your way (+ the carrier's side), and along from the carrier */ x: number; z: number }[] = [
  { k: 'destroyer', hp: 110, name: 'Destroyer', len: 100, top: 32, r: 250, spd: 15, pts: 1000, x: -66, z: 20 },
  { k: 'corvette', hp: 70, name: 'Missile corvette', len: 44, top: 20, r: 205, spd: 19, pts: 600, x: 44, z: -160 },
  { k: 'gunboat', hp: 26, name: 'Gunboat', len: 16, top: 10, r: 165, spd: 27, pts: 300, x: 25, z: -90 },
  { k: 'gunboat', hp: 26, name: 'Gunboat', len: 16, top: 10, r: 165, spd: 27, pts: 300, x: -26, z: -70 },
];
const of = (g: CarrierGun) => SHIPS[g.sh!.i],
  /** how far off they fire from */
  REACH = 340;
export const shipName = (g: CarrierGun) => of(g).name;
/** the ships still afloat */
export const escorts = (c: Carrier | null | undefined) => (c?.esc ?? []).filter((g) => !g.gone);

export function startEscorts(c: Carrier, side: number) {
  c.esc = SHIPS.map((s, i) => {
    const z = c.p[2] + s.z;
    return {
      cg: 1, kind: 'ship', l: [0, 0, 0], hp: s.hp, max: s.hp, fire: 3 + i * 1.3, yw: 0, hit: 0, sx: null,
      sh: { k: s.k, i, p: [X(z) + side * s.x, c.pp[1], z], yaw: 0 },
    };
  });
  c.esc.forEach((g) => place(c, g));
}
/** where it is in the carrier's own frame, which is what everything that aims at the carrier's guns goes by */
function place(c: Carrier, g: CarrierGun) {
  const q = g.sh!,
    dx = q.p[0] - c.p[0],
    dz = q.p[2] - c.p[2],
    co = Math.cos(c.yaw),
    si = Math.sin(c.yaw);
  g.l = [dx * co - dz * si, q.p[1] + BOAT[q.k].h * 1.3 - c.p[1], dx * si + dz * co];
}
/** each frame, out in the open */
export function stepEscorts(c: Carrier, dt: number, on: boolean) {
  const f = G.af;
  if (!c.esc || !f) return;
  const run = c.ph === 'crash' || c.ph === 'down' || c.ph === 'gone';
  c.escT = Math.max(0, (c.escT ?? 3) - dt);
  for (const g of c.esc) {
    const q = g.sh!,
      s = of(g);
    g.hit = Math.max(0, g.hit - dt);
    g.mf = Math.max(0, (g.mf ?? 0) - dt);
    if (q.dead != null) {
      q.dead += dt;
      if (q.dead < SINKS && Math.random() < dt * 5) puff(c, g.l, 3 + Math.random() * s.len * 0.06, 2.4, Math.random() < 0.3);
      continue;
    }
    /* round the carrier, each on a ring of its own (or straight out to sea) */
    const dx = q.p[0] - c.p[0],
      dz = q.p[2] - c.p[2],
      a = Math.atan2(dx, dz) + (run ? 0 : 0.35),
      r = run ? 900 : s.r,
      want = Math.atan2(c.p[0] + Math.sin(a) * r - q.p[0], c.p[2] + Math.cos(a) * r - q.p[2]),
      off = Math.atan2(Math.sin(want - q.yaw), Math.cos(want - q.yaw)),
      turn = (q.k === 'gunboat' ? 0.6 : 0.25) * dt;
    q.yaw += Math.max(-turn, Math.min(turn, off));
    q.p[0] += Math.sin(q.yaw) * s.spd * dt;
    q.p[2] += Math.cos(q.yaw) * s.spd * dt;
    q.p[1] = c.pp[1];
    place(c, g);
    g.fire -= dt;
    if (!on || run || g.fire > 0 || c.escT > 0) continue;
    const w: V3 = [q.p[0], q.p[1] + s.top * 0.5, q.p[2]],
      d = Math.hypot(f.p[0] - w[0], f.p[1] - w[1], f.p[2] - w[2]);
    if (d > REACH || !past(c, w, f.p)) continue;
    shoot(c, g, w, d);
  }
}
function shoot(c: Carrier, g: CarrierGun, w: V3, d: number) {
  const f = G.af!,
    v = airVel(f),
    k = g.sh!.k;
  c.escT = 2.2;
  g.mf = 0.18;
  if (k === 'corvette') {
    /* a pair of heat seekers: shoot them down, or roll */
    g.fire = 8 + Math.random() * 2;
    for (const s of [-1, 1]) G.bul.push({ x: w[0] + s * 2, y: w[1], z: w[2], vx: ((f.p[0] - w[0]) / d) * 40 + s * 12, vy: 24, vz: ((f.p[2] - w[2]) / d) * 40, t: 0, hp: 2, hit: 0, hm: 1, rkt: 1 });
    tone(180, 90, 0.4, 'sawtooth', 0.05);
    announce('Heat seekers coming after you.');
    return;
  }
  const big = k === 'destroyer',
    T = d / (big ? 180 : 150),
    j = big ? 6 : 24;
  g.fire = (big ? 5.5 : 3.8) * (0.85 + Math.random() * 0.3);
  for (let i = 0; i < (big ? 2 : 3); i++) {
    const at = [0, 1, 2].map((n) => f.p[n] + v[n] * T + (Math.random() - 0.5) * j);
    G.bul.push({ x: w[0], y: w[1], z: w[2], vx: (at[0] - w[0]) / T, vy: (at[1] - w[1]) / T, vz: (at[2] - w[2]) / T, t: -i * 0.1, hp: big ? 2 : 1, hit: 0 });
  }
  if (big) crunch(0.25, 0.4, 500);
  else tone(260, 420, 0.1, 'square', 0.03);
}
/** sunk */
export function escortDown(g: CarrierGun) {
  const q = g.sh!,
    s = of(g),
    c = G.cv;
  g.gone = 1;
  q.dead = 0;
  G.score += s.pts;
  if (g.sx != null) {
    boom(g.sx, g.sy!, 40, '#ff9a3d', true);
    popText(g.sx, g.sy! - 24, `${s.name} sunk +${s.pts}`, '#fff3e6', 1.6);
  }
  blast(q.p[0], q.p[1] + 5, q.p[2]);
  crunch(0.5, 0.9, 600);
  tone(120, 36, 0.7, 'sine', 0.2);
  mark('ship');
  mark('guard4');
  const left = escorts(c).length;
  announce(`${s.name} sunk. ${left ? `${left} escort${left === 1 ? '' : 's'} left.` : 'That was the last of the escorts.'}`);
}
/** keep your craft up off their decks */
export function escortPush(c: Carrier, p: V3) {
  for (const g of escorts(c)) {
    const q = g.sh!,
      s = of(g),
      dx = p[0] - q.p[0],
      dz = p[2] - q.p[2],
      u = dx * Math.cos(q.yaw) - dz * Math.sin(q.yaw),
      w = dx * Math.sin(q.yaw) + dz * Math.cos(q.yaw);
    if (Math.abs(u) > BOAT[q.k].w + 4 || Math.abs(w) > s.len / 2 + 5 || p[1] > q.p[1] + s.top) continue;
    p[1] = q.p[1] + s.top;
    return true;
  }
  return false;
}

/* ---------- the planes on its deck ---------- */
/** the next to go, off the deck and into the air; another comes up on the lift after a while */
export function nextPlane(c: Carrier): Enemy['type'] | null {
  const up = (c.deck ?? []).filter((d) => d.out <= 0),
    big = G.en.some((e) => e.type === 'rook' && !e.gone),
    d = up.filter((q) => q.k !== 'rook' || !big)[Math.floor(Math.random() * up.length)] ?? up.find((q) => q.k !== 'rook');
  if (!d) return null;
  d.out = 16;
  return d.k;
}
export function stepDeck(c: Carrier, dt: number) {
  if (c.ph === 'fight') for (const d of c.deck ?? []) d.out = Math.max(0, d.out - dt);
}
