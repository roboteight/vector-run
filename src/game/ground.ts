/* Ground units: jeeps with a machine gun in the bed, troop carriers, light tanks and heavy tanks. They drive on the
   open range, through grid halls and along mountain passes, never in water or a tunnel. Jeeps come up from behind you;
   armour is already on the road ahead and you catch it up. Each holds its place ahead for a while, keeping to its own
   lane and steering round towers, its turret turned on you, then pulls off to the side. Drawn by render/ground.ts. */
import { flierHp, groundHp } from './tough';
import { biomeAt, X, Y } from '../level/track';
import { airVel } from './airfight';
import { covered, roadX, trailX } from '../level/city';
import { G } from '../state';
import { rotY } from '../render/solid';
import type { Biome, Enemy, GroundType, V3, Wave } from '../types';
import { announce } from '../dom';
import { crunch, tone } from '../audio/sfx';
import { radio } from '../ui/radio';
import { shootAt } from './combat';
import { convoyAt, convoyOut } from './convoy';
import { floor, GROUND, pose, turretYaw } from './groundShape';

const DRIVE = ['field', 'hall', 'canyon', 'city'];
/** how far from the middle they keep, between walls */
const ROOM: Partial<Record<Biome, number>> = { hall: 7.5, canyon: 5.6, city: 9 };

function muzzle(e: Enemy, k: number): V3 {
  const s = GROUND[e.type as GroundType],
    m = rotY(s.muz[k % s.muz.length], turretYaw(e));
  return pose(e).at([s.piv[0] + m[0], s.piv[1] + m[1], s.piv[2] + m[2]]);
}

/** a group arrives: each offset is its lane and how far behind the first it is */
export function spawnGround(w: Wave) {
  const type = w.type as GroundType,
    s = GROUND[type],
    room = ROOM[biomeAt(w.z)];
  w.offs.forEach(([x, dz], i) => {
    const lane = room ? Math.sign(x || 1) * Math.min(room, Math.abs(x)) : x,
      z = type === 'jeep' ? G.z - 14 - dz : w.z + dz;
    G.en.push({
      type,
      z,
      ox: lane,
      oy: floor(z) + s.h,
      bx: lane,
      by: 0,
      hp: groundHp(type),
      t: Math.random() * 6,
      ph: Math.random() * 6.283,
      fire: 0.8 + i * 0.7,
      hold: s.hold + i * 8,
      life: 0,
      hit: 0,
      gv: { yw: 0 },
    });
  });
  if (type === 'jeep') {
    radio('copilot', 'Gun jeeps coming up behind you!', 'They will pull ahead and open fire. Take them out.');
    tone(300, 420, 0.3, 'sawtooth', 0.05);
  } else if (type === 'heavy') {
    radio('copilot', 'Heavy tank on the road ahead!', 'Twin cannons and rockets. Keep dodging and keep firing.');
    tone(90, 60, 0.8, 'sawtooth', 0.1);
  } else announce(type === 'apc' ? 'Troop carrier ahead. It drops mines from its ramp.' : 'Light tank ahead.');
}

export function stepGround(e: Enemy, dt: number, on: boolean) {
  const s = GROUND[e.type as GroundType],
    g = e.gv!,
    b = biomeAt(e.z),
    d = e.z - G.z,
    at = G.z + e.hold,
    hall = !!ROOM[b];
  /* off the ground it can drive on (it was already out of the way) */
  if (e.type === 'jeep' && !e.life && d < 8) {
    /* jeeps wait behind you until there's road enough ahead to come past on */
    g.wait = (g.wait ?? 0) + dt;
    const a = biomeAt(G.z + 8);
    if (!DRIVE.includes(a) || biomeAt(G.z + e.hold + 35) !== a) {
      e.z += G.v * dt;
      if (g.wait > 12) e.gone = 1;
      return;
    }
    if (ROOM[a]) e.bx = Math.sign(e.bx) * Math.min(ROOM[a]!, Math.abs(e.bx));
  } else if (!DRIVE.includes(b) && !(b === 'road' && g.con != null)) {
    g.lost = 1;
    return void (e.gone = 1);
  }
  /* the road runs out ahead, or a forcefield bars it: time to pull off */
  if (
    g.con == null &&
    !g.leave &&
    d > 0 &&
    (e.life > s.stay || (b === 'city' && (covered(G.L, e.z + 25) || G.L.hops?.some((h) => e.z > h.z - 25 && e.z < h.z + h.len) || G.L.city?.roads.some((r) => !r.done && r.z > e.z && r.z < e.z + 30))) || biomeAt(e.z + 30) !== b || G.L.gates.some((q) => !q.gone && q.z > e.z - 2 && q.z < e.z + 22) || !!G.boss)
  )
    g.leave = 1;
  const was = e.ox;
  if (g.con != null) {
    /* in a convoy: in its row and lane, all of them at the convoy's speed */
    e.z = G.z + convoyAt(g.con);
    /* (on a winding dirt road over open country, and down the expressway where there is one) */
    const out = convoyOut(g.con),
      lane = e.bx + (b === 'field' ? trailX(G.L, e.z) : b === 'road' ? roadX(G.L, e.z) : 0);
    if (out || !g.on) e.ox = lane + out;
    else e.ox += (lane + Math.sin(e.t * 0.5 + e.ph) * 0.3 - e.ox) * Math.min(1, dt * 6);
    if (!out) g.on = 1;
    if (e.z - G.z > 240 && G.con && G.con.t > 5) {
      g.lost = 1;
      return void (e.gone = 1);
    }
  } else if (g.leave) {
    /* slows and turns away (in a hall it just brakes, and you pass it) */
    g.lt = (g.lt ?? 0) + dt;
    e.z += G.v * Math.max(0.1, 0.7 - g.lt * 1.2) * dt;
    if (!hall) {
      g.vx = Math.min(30, (g.vx ?? 0) + 26 * dt);
      e.ox += (Math.sign(e.ox) || 1) * g.vx * dt;
    }
    if (Math.abs(e.ox) > 46 || d < -6) return void (e.gone = 1);
  } else {
    if (!e.life && e.type === 'jeep') e.z = Math.min(at, e.z + (G.v + 34) * dt);
    else if (!e.life) e.z = Math.max(at, e.z + G.v * 0.25 * dt);
    if (e.life || Math.abs(e.z - at) < 0.01) {
      e.life += dt;
      e.z = at + Math.sin(e.t * 0.6 + e.ph) * 3 - Math.sin(e.ph) * 3 * Math.max(0, 1 - e.life);
    }
    /* its lane, with a little weave (jeeps swerve much more); round any tower in the way */
    let lane = e.bx + Math.sin(e.t * (e.type === 'jeep' ? 1.1 : 0.5) + e.ph) * (e.type === 'jeep' ? (hall ? 1.2 : 5) : hall ? 0.4 : 1.2);
    for (const t of G.L.towers) {
      const ah = t.z - e.z;
      if (ah < 60 && ah > -t.d - 6) {
        const sd = Math.sign(e.ox - t.x) || 1;
        lane = t.x + sd * Math.max(t.hw + s.w + 3, Math.abs(lane - t.x));
      }
    }
    e.ox += Math.max(-20 * dt, Math.min(20 * dt, (lane - e.ox) * Math.min(1, dt * 3)));
  }
  e.oy = floor(e.z) + s.h;
  const want = Math.atan((e.ox - was) / Math.max(0.001, G.v * dt));
  g.yw += (want - g.yw) * Math.min(1, dt * 5);
  if (!guns(e, dt, on && !g.leave && d >= 16 && d <= 150)) return;
  /* the troop carrier drops its ramp once and lets out three yellow mines */
  if (e.type === 'apc') {
    if (e.life > 2.5) g.ramp = Math.min(1, (g.ramp ?? 0) + dt * 1.6);
    if (g.ramp === 1 && !g.out) {
      g.out = 1;
      for (let i = 0; i < 3; i++)
        G.en.push({ type: 'wisp', z: e.z - 6, ox: e.ox, oy: e.oy, bx: e.ox * 0.5 + (i - 1) * 6, by: i % 2 ? 2.5 : 0, hp: flierHp('wisp'), t: 0, ph: i * 2, fire: 2 + i, hold: 34, life: 0, hit: 0, pop: { x: e.ox, y: e.oy } });
      tone(200, 90, 0.4, 'sawtooth', 0.06);
      announce('The troop carrier has let out three mines.');
    }
  }
}
/** its guns, if it has any and you're in range: a burst or a pair of shells, then a pause. False if it's holding fire */
export function guns(e: Enemy, dt: number, on: boolean) {
  const g = e.gv!;
  g.rec = Math.max(0, (g.rec ?? 0) - dt * 3);
  if (!on || e.type === 'truck') return false;
  /* shots already on their way out: a burst, or the second barrel */
  if (g.q) {
    g.qt = (g.qt ?? 0) - dt;
    if (g.qt <= 0) {
      g.q--;
      shot(e, g.n = (g.n ?? 0) + 1);
    }
  }
  e.fire -= dt;
  if (e.fire <= 0) {
    const hurry = Math.max(0.5, 1 - G.sector * 0.05) * (0.8 + Math.random() * 0.4);
    g.turn = (g.turn ?? 0) + 1;
    g.q = e.type === 'jeep' ? 5 : e.type === 'apc' ? 6 : e.type === 'tank' ? 1 : g.turn % 2 ? 2 : 6;
    g.qt = 0;
    e.fire = { jeep: 2.6, apc: 3.4, tank: 2.8, heavy: 2.9, truck: 9 }[e.type as GroundType] * hurry + 0.4 + (e.gw != null ? 2.5 : 0);
  }
  return true;
}
function shot(e: Enemy, n: number) {
  const g = e.gv!,
    /* (under a dogfight: up at where you'll be in the arena) */
    f = e.gw != null ? G.af : null,
    T = (t: number) => (f ? Math.max(1.1, Math.hypot(X(e.z) + e.ox - f.p[0], Y(e.z) + e.oy - f.p[1], e.z - f.p[2]) / 95) : t),
    to = (t: number): V3 | undefined => f ? (airVel(f).map((v, i) => f.p[i] + v * T(t) + (Math.random() - 0.5) * 12) as V3) : undefined;
  g.qt = e.type === 'heavy' ? (g.turn! % 2 ? 0.3 : 0.14) : 0.11;
  if (e.type === 'tank') {
    shootAt(muzzle(e, 0), 0, T(1.5), 0.5, undefined, to(1.5));
    crunch(0.1, 0.2, 900);
    g.rec = 1;
  } else if (e.type === 'heavy') {
    /* both cannons in turn; then rockets from the racks on its shoulders */
    if (g.turn! % 2) {
      shootAt(muzzle(e, n % 2), n % 2 ? 2 : -2, T(1.5), 0.5, undefined, to(1.5));
      crunch(0.14, 0.3, 700);
      g.rec = 1;
    } else shootAt(muzzle(e, 2 + (n % 2)), (Math.random() - 0.5) * 16, T(2.6), 2, { rk: true, arc: 4 }, to(2.6));
  } else shootAt(muzzle(e, n), (Math.random() - 0.5) * 7, T(1.5), 1.2, { tr: true }, to(1.5));
  g.mf = 0.1;
}
