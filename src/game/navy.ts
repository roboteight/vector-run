/* The enemy fleet, out on the ocean (level/ocean.ts): wave bikes in packs, gunboats, hydrofoils that loose rockets, a submarine that comes up
   beside you, a skimmer, a corvette and a destroyer. Like everything on the ground they're slower than you: you catch them up and pass over.
   Between them stand the sea fortresses, floating gun platforms: shoot off all five guns and it goes down. Your craft eases off as it comes up to
   one, so there's time to. Hovercraft go on lagoons and open ground as well. Drawn by render/navy.ts. */
import { cvWorld } from './carrierShape';
import { mark } from './goals';
import { FAR, H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { atSea } from '../level/ocean';
import { biomeAt, X, Y } from '../level/track';
import { popText } from '../render/fx';
import { G } from '../state';
import type { Enemy, SeaType, V3, Wave } from '../types';
import { radio, tooLate } from '../ui/radio';
import { blastAt } from './blast';
import { shootAt } from './combat';
import { floor } from './groundShape';
import { BOAT, FORT, fortAt, FORT_GUNS } from './navyShape';
import { seaAt } from './sea';
import { groundHp } from './tough';
import { T } from './trophies';

const PACE: Record<Exclude<SeaType, 'mount'>, number> = { wavebike: 0.72, gunboat: 0.66, hovercraft: 0.6, hydrofoil: 0.72, skimmer: 0.74, sub: 0.62, corvette: 0.6, destroyer: 0.55 },
  SEEN = 220,
  /** your speed beside a fortress with guns left, as a share of what it was, and from how far off */
  SLOW = 0.5,
  NEAR = 260;
const WARN: Partial<Record<SeaType, [string, string]>> = {
  wavebike: ['Contacts on the water! Wave bikes!', 'Small and quick, and they come in packs.'],
  gunboat: ['Gunboats ahead!', 'They’ll keep a gun on us as we pass.'],
  hovercraft: ['Hovercraft ahead!', 'It goes anywhere flat, land or water.'],
  hydrofoil: ['Hydrofoils, fast ones!', 'Shoot down their rockets.'],
  sub: ['Something’s coming up beside us!', 'An attack sub. Hit it while it’s on the surface.'],
  corvette: ['Missile corvette ahead!', 'Watch for its rockets.'],
  destroyer: ['Destroyer ahead!', 'That’s the biggest gun they have out here. Give it everything.'],
};
/** the water, or for a hovercraft the ground, under this one */
const under = (e: Enemy) => (biomeAt(e.z) === 'lake' ? seaAt(e.ox, e.z) : floor(e.z));

export function spawnBoat(w: Wave) {
  const type = w.type as Exclude<SeaType, 'mount'>,
    s = BOAT[type],
    b = biomeAt(w.z);
  let from = w.z;
  while (from < G.z + SEEN && biomeAt(from + 150) === b) from += 10;
  w.offs.forEach(([x, dz], i) =>
    G.en.push({ type, z: from - dz, ox: x, oy: floor(from) + s.h, bx: x, by: 0, hp: groundHp(type), t: Math.random() * 6, ph: Math.random() * 6.283, fire: 0.7 + i * 0.6, hold: 0, life: 0, hit: 0, gv: { yw: 0 } }),
  );
  const m = WARN[type];
  if (m) radio('copilot', ...m);
  tone(type === 'destroyer' || type === 'corvette' ? 90 : 280, type === 'destroyer' ? 60 : 380, 0.5, 'sawtooth', 0.06);
}

export function stepBoat(e: Enemy, dt: number, on: boolean) {
  if (e.type === 'mount') return stepMount(e, dt, on);
  const type = e.type as Exclude<SeaType, 'mount'>,
    s = BOAT[type],
    g = e.gv!,
    d = e.z - G.z,
    b = biomeAt(e.z),
    v = G.v * (G.ease ?? 1);
  /* (you've gone over it, or it's run out of water) */
  if (d < -12 - s.w || (b !== 'lake' && !(type === 'hovercraft' && b === 'field'))) {
    g.lost = 1;
    return void (e.gone = 1);
  }
  e.life += dt;
  const was = e.ox,
    ends = biomeAt(e.z + 45) !== b,
    small = type === 'wavebike' || type === 'gunboat' || type === 'hydrofoil';
  /* nowhere left to go: it peels off to the side */
  if (ends) g.leave = 1;
  let lane = e.bx + (small ? Math.sin(e.t * (type === 'wavebike' ? 1.3 : 0.8) + e.ph) * (type === 'wavebike' ? 6 : 3.5) : 0),
    held = false;
  if (type === 'hovercraft')
    /* (round anything standing in the way, or stopped at it) */
    for (const t of [...G.L.towers.filter((q) => !q.gone), ...G.L.gates.filter((q) => !q.gone).map((q) => ({ z: q.z, d: 1, x: 0, hw: q.hw }))]) {
      const ah = t.z - e.z;
      if (ah > 70 || ah < -t.d - 6) continue;
      lane = t.x + (Math.sign(e.ox - t.x) || 1) * Math.max(t.hw + s.w + 3, Math.abs(lane - t.x));
      if (ah < s.w + 12 && Math.abs(e.ox - t.x) < t.hw + s.w + 0.5) held = true;
    }
  /* (well clear of a fortress) */
  for (const f of G.sea?.forts ?? []) if (f.z - e.z < 75 && f.z - e.z > -FORT.r - 8 && lane * f.x > 0) lane = Math.sign(lane) * Math.min(Math.abs(lane), 13 - s.w);
  if (g.leave) {
    g.vx = Math.min(34, (g.vx ?? 0) + 30 * dt);
    e.ox += (Math.sign(e.ox) || 1) * g.vx * dt;
    if (Math.abs(e.ox) > 60) return void (e.gone = 1);
  } else e.ox += Math.max(-16 * dt, Math.min(16 * dt, (lane - e.ox) * Math.min(1, dt * 2)));
  if (!held) e.z += v * PACE[type] * (g.leave ? 0.5 : 1) * dt;
  /* the submarine comes up as you near it */
  g.up = type === 'sub' ? -9 * Math.max(0, 1 - e.life / 1.6) : 0;
  e.oy = under(e) + s.h + g.up;
  const want = Math.atan((e.ox - was) / Math.max(0.001, G.v * PACE[type] * dt));
  g.yw += (Math.max(-0.7, Math.min(0.7, want)) - g.yw) * Math.min(1, dt * 4);
  g.mf = Math.max(0, (g.mf ?? 0) - dt);
  if (!on || g.leave || d < 22 || d > 205 || g.up < -1) return;
  fire(e, dt);
}
/** a burst or a salvo, then a pause */
function fire(e: Enemy, dt: number) {
  const g = e.gv!,
    type = e.type as SeaType;
  if (g.q) {
    g.qt = (g.qt ?? 0) - dt;
    if (g.qt <= 0) {
      g.q--;
      shot(e, (g.n = (g.n ?? 0) + 1));
    }
  }
  e.fire -= dt;
  if (e.fire > 0) return;
  g.turn = (g.turn ?? 0) + 1;
  g.qt = 0;
  g.q = { wavebike: 3, gunboat: 5, hovercraft: 5, hydrofoil: 2, skimmer: 1, sub: 2, corvette: 3, destroyer: g.turn % 2 ? 2 : 3, mount: g.side ? 5 : 2 }[type];
  e.fire = ({ wavebike: 2.8, gunboat: 2.8, hovercraft: 2.8, hydrofoil: 3.2, skimmer: 2.4, sub: 3, corvette: 3.2, destroyer: 2.4, mount: 3.4 }[type] ?? 3) * (0.8 + Math.random() * 0.4);
}
function shot(e: Enemy, n: number) {
  const g = e.gv!,
    type = e.type as SeaType;
  let p: V3;
  if (type === 'mount') {
    const a = Math.atan2(X(e.z) + e.ox - X(G.z) - (G.off || 0), e.z - G.z);
    p = [X(e.z) + e.ox - Math.sin(a) * 5.5, Y(e.z) + e.oy + 0.4, e.z - Math.cos(a) * 5.5];
  } else {
    const s = BOAT[type],
      m = s.muz[n % s.muz.length];
    p = [X(e.z) + e.ox + m[0], Y(e.z) + e.oy - s.h + m[1], e.z + m[2]];
  }
  const rocket = type === 'hydrofoil' || type === 'sub' || type === 'corvette' || (type === 'destroyer' && g.turn! % 2 === 0),
    shell = type === 'skimmer' || type === 'destroyer' || (type === 'mount' && !g.side);
  g.qt = rocket ? 0.28 : shell ? 0.32 : 0.12;
  if (rocket) shootAt(p, (Math.random() - 0.5) * 14, 2.6, 2, { rk: true, arc: type === 'sub' ? 10 : 6 });
  else if (shell) {
    shootAt(p, (n % 2 ? 1 : -1) * 1.6, 1.7, 0.6);
    crunch(0.1, 0.25, 800);
  } else shootAt(p, (Math.random() - 0.5) * 7, 1.6, 1.2, { tr: true });
  g.mf = 0.12;
}
/** a fortress's gun: it stays where it's mounted, turning on you */
function stepMount(e: Enemy, dt: number, on: boolean) {
  const f = e.gv!.fort!,
    p = e.gv!.ship && G.cv ? cvWorld(G.cv, e.gv!.at!) : fortAt(f, seaAt(f.x, f.z))(e.gv!.at!);
  e.ox = p[0] - X(p[2]);
  e.oy = p[1] - Y(p[2]) + 1.6;
  e.z = p[2];
  e.gv!.mf = Math.max(0, (e.gv!.mf ?? 0) - dt);
  if (f.dead != null || e.z < G.z - 6) {
    e.gv!.lost = 1;
    return void (e.gone = 1);
  }
  const d = e.z - G.z;
  if (on && d > 20 && d < 225) fire(e, dt);
}

/** each frame on the rail: the fortresses come up and go down, and your craft eases off beside one that's still fighting */
export function stepNavy(dt: number, on: boolean) {
  const s = G.L.sea;
  for (const q of [...(s?.ships ?? []), ...(G.L.boats ?? [])]) {
    q.z += q.dir * (q.far ? 6 : 13) * dt;
    if (q.lim && (q.z < q.lim[0] || q.z > q.lim[1])) q.off = 1;
  }
  if (!s) return;
  const n = (G.sea ??= { forts: [], seen: new Set() });
  for (const q of s.forts) {
    if (n.seen.has(q) || q.z > G.z + FAR * 1.5) continue;
    n.seen.add(q);
    if (q.z < G.z + 60 || G.boss) continue;
    const f = { z: q.z, x: q.x, guns: [] as Enemy[] };
    n.forts.push(f);
    FORT_GUNS.forEach((at, i) => {
      const e: Enemy = { type: 'mount', z: q.z + at[2], ox: q.x + at[0], oy: at[1], bx: 0, by: 0, hp: groundHp('mount'), t: i, ph: 0, fire: 0.6 + i * 0.55, hold: 0, life: 0, hit: 0, gv: { yw: 0, fort: f, at, ...(i % 2 ? { side: 1 as const } : {}) } };
      f.guns.push(e);
      G.en.push(e);
    });
    radio('base', `Base to Guard Vector One, sea fortress on your ${q.x < 0 ? 'left' : 'right'}!`, 'Five guns. Take them all out and it sinks.');
    tone(70, 110, 1, 'sawtooth', 0.09);
  }
  if (!G.sea.told && atSea(G.L, G.z)) {
    G.sea.told = 1;
    if (G.L.fleet && G.z < G.L.fleet.end) {
      radio('copilot', 'That’s the ocean. And that’s their whole fleet!', 'Stay low, and watch both sides.', true);
      if (!G.endless) radio('base', 'That whole fleet is sitting right where the key went down. They’re guarding something.', 'Break through, and find out what.');
    }
  }
  let slow = false;
  for (const f of n.forts) {
    const left = f.guns.filter((e) => !e.gone).length;
    if (f.dead != null) {
      f.dead += dt;
      if ((f.boom ?? 0) < f.dead && f.dead < 2.4) {
        f.boom = f.dead + 0.28;
        blastAt(X(f.z) + f.x + (Math.random() - 0.5) * 26, Y(f.z) + 2 + Math.random() * 10, f.z + (Math.random() - 0.5) * 20, 9);
      }
    } else if (!left && f.guns.every((e) => !e.gv!.lost)) {
      /* (every gun shot off: none of them just left behind) */
      f.dead = 0;
      G.score += 2500;
      popText(W / 2, H * 0.24, 'Fortress sunk +2500', '#ffd23d', 2.2);
      tooLate(/sea fortress on your/);
      announce('Sea fortress sunk. 2500 bonus points.');
      mark('fort');
      T.score();
      crunch(0.6, 1.2, 500);
      tone(90, 30, 1.4, 'sine', 0.2);
    } else if (left && f.z - G.z > 24 && f.z - G.z < NEAR) slow = true;
  }
  n.forts = n.forts.filter((f) => f.z > G.z - 40);
  const to = slow && on ? SLOW : 1,
    was = G.ease ?? 1;
  G.ease = Math.abs(to - was) < 0.004 ? to : was + (to - was) * Math.min(1, dt * 1.4);
  if (s.br > G.z && s.br < G.z + G.v * 5 && !n.br) {
    n.br = 1;
    announce('A great bridge crosses overhead. You are flying under it.');
  }
}
