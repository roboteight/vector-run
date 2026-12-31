/* The boss viewer's moves: for every boss, the states you can put it in and the attacks you can set off. The poses use the
   same fields the game sets in a fight, so the game's own drawing does the rest. */
import { S } from '../settings';
import { heft, turnWheels, UP } from '../game/whiteoutShape';
import { queenAim, queenArc } from '../game/hiveQueenShape';
import { newWorm, rear, throatPos } from '../game/wormShape';
import { X } from '../level/track';
import { BASTION_H, bastionArc, CHAMBER, footRest, isKnee } from '../game/bastionShape';
import { bLocal, levAim } from '../game/bossShape';
import { ACT, CALL, isKneeGun, NECK, nightAt, rearing, SIT, SIT_LOW, sitting, STRIKE, WALK, WAR_BASE, warArc, warAt, warLens, warStage } from '../game/warShape';
import { gunshipArc, swivels } from '../game/gunshipShape';
import { hydraArc } from '../game/hydraShape';
import { ironArc } from '../game/ironShape';
import { HOVER } from '../game/krakenShape';
import { onScythe, reaperArc, REST } from '../game/reaperShape';
import { LIES, restAt, spiderLens, STAND } from '../game/spiderShape';
import { BALL, G_LIES, G_STAND, gRest, gyreArc, gyrePos, isGat, isGLeg, isGPod, podSearch } from '../game/gyreShape';
import { crowArc, CROW_POS, isCGat } from '../game/crowShape';
import { isVGun, TILT, V_LASER, vesperArc, VESPER_POS } from '../game/vesperShape';
import { nightLens, STING, throat } from '../game/arkShape';
import type { Boss, BossKind, V3 } from '../types';

/** what the viewer keeps about the boss it's showing */
export interface Show {
  b: Boss;
  /** seconds into the current attack (it loops), and in all */
  a: number;
  t: number;
  dt: number;
  /** the target it shoots at (world), and the ground or water under it */
  at: V3;
  ground: number;
  /** how far through its walk it is, how much it's walking (0 to 1), and how fast the ground slides by (units a second) */
  gait: number;
  walk: number;
  slide: number;
  /** a shot, from weapon i's barrel k (sp: how far to one side) */
  fire: (i: number, k: number, sp?: number) => void;
  /** a shot from anywhere on it (its own frame), or in the world */
  shot: (from: V3, how: How, o?: { arc?: number; T?: number; sp?: number; world?: true; big?: number }) => void;
  /** once, as the attack passes this moment */
  when: (at: number) => boolean;
}
export type How = 'rocket' | 'missile' | 'tracer' | 'rail' | 'ball';
export interface State {
  name: string;
  gone?: number[];
  open?: 1;
  /** anything else, set every frame */
  pose?: (s: Show) => void;
  /** a tag its attacks can ask for */
  tag?: string;
}
export interface Attack {
  name: string;
  /** seconds before it starts over */
  T: number;
  /** the weapons it fires: n shots each, one every so many seconds, the next weapon starting `gap` later */
  w?: { i: number[]; n: number; every: number; at?: number; gap?: number; sweep?: number }[];
  /** the rest of the move */
  pose?: (s: Show) => void;
  /** only in a state with this tag (or, starting with !, not in it) */
  only?: string;
}
export interface Fight {
  states: State[];
  attacks: Attack[];
  /** how high its middle is over the ground: otherwise it stands on its lowest point */
  high?: number;
  /** it hangs in the air */
  air?: 1;
  sea?: 1;
  /** which way a weapon may turn, and how far */
  arc?: (b: Boss, i: number) => [number, number] | null;
  /** its launchers' boxes tip up from 0 to 1, rather than by an angle */
  tips?: 1;
  /** every frame, before the attack poses it, and after (its feet, once its body is in place) */
  live?: (s: Show) => void;
  feet?: (s: Show) => void;
}

const range = (n: number, a = 0) => Array.from({ length: n }, (_, i) => a + i);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (u: number) => {
  const k = clamp(u, 0, 1);
  return k * k * (3 - 2 * k);
};
/** up from 0 to 1 between a and b, held, then back down between c and d */
const hump = (t: number, a: number, b: number, c: number, d: number) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));

/** a foot of something walking on the spot while the ground slides under it (duty: how much of a stride it's planted) */
function step(s: Show, off: number, stride: number, lift: number, duty = 0.6): { z: number; up: number; t: number } {
  const ph = (s.gait + off) % 1,
    air = ph >= duty,
    u = air ? (ph - duty) / (1 - duty) : ph / duty,
    e = u * u * (3 - 2 * u);
  return { z: (air ? 0.5 - e : u - 0.5) * stride * s.walk, up: air ? Math.sin(u * Math.PI) * lift * s.walk : 0, t: air && s.walk > 0.05 ? Math.min(0.999, u) : 1 };
}
/** a charge: it rears back, comes at you, and drops back where it was */
const charge = (far = 90): Attack => ({
  name: 'Charge',
  T: 5,
  pose: (s) => {
    const k = s.a < 1.2 ? -0.12 * ease(s.a / 1.2) : s.a < 2 ? -0.12 + 1.12 * ((s.a - 1.2) / 0.8) ** 2 : 1 - ease((s.a - 2.2) / 2.2);
    s.b.z -= k * far;
    s.b.pitch = (s.b.pitch ?? 0) + (s.a < 1.2 ? 0.16 * ease(s.a / 1.2) : s.a < 2.1 ? -0.14 : 0);
    s.b.ram = s.a < 1.2 ? 'aim' : s.a < 2.1 ? 'go' : undefined;
  },
});
/** a laser that charges, then sweeps across the target */
function beam(s: Show, tip: V3) {
  const b = s.b,
    q = bLocal(s.at);
  b.lzY = Math.atan2(q[0] - tip[0], tip[2] - q[2]);
  b.lz = s.a < 1.4 ? 'aim' : s.a < 3.2 ? 'fire' : undefined;
  b.lzT = s.a < 1.4 ? s.a : s.a - 1.4;
  b.lzO = { p: s.at, v: [0, 0, 0] };
  b.lzB = -45;
  b.lzD = 1;
  b.lzS = clamp((s.a - 1.4) / 1.8, 0, 1) * 90;
  if (b.lz === 'fire') b.lzY += (-45 + b.lzS) / 170;
}

/** the Devourer, reared up out of the sand in the viewer and leaning at you, its jaws this wide */
function rearUp({ b, ground, t }: Show, jaw: number) {
  const h: V3 = [X(b.z) + b.ox, ground, b.z + 30];
  b.wm ??= newWorm([h[0], ground - 24, h[2]], () => ground);
  b.wm.g = () => ground;
  b.wm.jaw = jaw;
  rear(b.wm, h, Math.PI, 1, 104, 62, Math.sin(t * 0.9) * 10);
}
const CORE: State[] = [{ name: 'Core sealed' }, { name: 'Core open', open: 1 }];

export const FIGHTS: Record<BossKind, Fight> = {
  nightfall: {
    air: 1,
    states: [
      { name: 'Open, fully armed', pose: ({ b }) => ((b.jw = 1), (b.pitch = 0.34)) },
      { name: 'Turned on you', pose: ({ b }) => ((b.jw = 1), (b.pitch = 1.45)) },
      { name: 'Overheated, reactor open', open: 1, pose: ({ b }) => ((b.jw = 0.82), (b.pitch = 0.95), (b.hot = 3)) },
      { name: 'Claws broken off', gone: range(8, 4), pose: ({ b }) => ((b.jw = 1), (b.pitch = 0.34)) },
      { name: 'Stripped, reactor open', open: 1, gone: range(12), pose: ({ b }) => ((b.jw = 1), (b.pitch = 0.34)) },
      { name: 'Folded', pose: ({ b }) => ((b.jw = 0), (b.pitch = 0)) },
    ],
    live: ({ b }) => {
      b.lz = undefined;
      b.hot = 0;
    },
    attacks: [
      { name: 'Gun pods', T: 3.4, w: [{ i: [0, 1, 2, 3], n: 20, every: 0.065, at: 0.4, gap: 0.3, sweep: 24 }] },
      { name: 'Claws', T: 3.4, w: [{ i: range(8, 4), n: 1, every: 1, at: 0.5, gap: 0.16 }] },
      {
        name: 'Beam',
        T: 5,
        pose: (s) => {
          s.b.pitch = 1.45;
          beam(s, nightLens());
        },
      },
    ],
  },
  devourer: {
    states: [
      { name: 'Reared up, fully armed', pose: (s) => rearUp(s, 0.15) },
      { name: 'Jaws open', open: 1, pose: (s) => rearUp(s, 1) },
      { name: 'Every ring broken', open: 1, gone: range(8), pose: (s) => rearUp(s, 1) },
    ],
    attacks: [
      {
        name: 'Rocks',
        T: 3.6,
        pose: (s) => {
          rearUp(s, s.a < 0.5 || s.a > 1.9 ? 0.15 : 1);
          for (let k = 0; k < 4; k++) if (s.when(0.6 + k * 0.28)) s.shot(throatPos(s.b), 'ball', { arc: 7, sp: k % 2 ? 8 : 0 });
        },
      },
      { name: 'Spines', T: 3, w: [{ i: [0, 1], n: 11, every: 0.08, at: 0.4, gap: 0.8, sweep: 26 }] },
    ],
  },
  matriarch: {
    air: 1,
    states: [
      { name: 'Prowling, fully armed', pose: ({ b }) => ((b.jw = 0.35), (b.fld = 0), (b.arm = 1)) },
      { name: 'Jaws open, reactor lit', open: 1, pose: ({ b }) => ((b.jw = 1), (b.fld = 0), (b.arm = 1), (b.hot = 3)) },
      { name: 'Weapons gone', gone: range(7), pose: ({ b }) => ((b.jw = 0.75), (b.fld = 0), (b.arm = 0)) },
      { name: 'Jaws broken', open: 1, gone: range(11), pose: ({ b }) => ((b.jw = 1), (b.fld = 0), (b.arm = 0)) },
      { name: 'Wings folded', pose: ({ b }) => ((b.jw = 0.35), (b.fld = 0.9), (b.arm = 1)) },
    ],
    live: ({ b }) => {
      b.lz = undefined;
      b.hot = 0;
    },
    attacks: [
      { name: 'Wing cannons', T: 3.4, w: [{ i: [0, 1], n: 22, every: 0.06, at: 0.35, gap: 0.25, sweep: 26 }] },
      { name: 'Missile racks', T: 3.4, w: [{ i: [2, 3, 4, 5], n: 5, every: 0.14, at: 0.4, gap: 0.2, sweep: 18 }] },
      { name: 'Sting', T: 3, w: [{ i: [STING], n: 3, every: 0.5, at: 0.5 }] },
      { name: 'Spit', T: 2.6, w: [{ i: range(4, 7), n: 2, every: 0.4, at: 0.3, gap: 0.1 }] },
      {
        name: 'Throat beam',
        T: 5,
        pose: (s) => {
          s.b.jw = 1;
          beam(s, throat());
        },
      },
      {
        ...charge(),
        name: 'Lunge',
        pose: (s) => {
          charge().pose!(s);
          s.b.fld = s.a > 1 && s.a < 2.6 ? 0.75 : 0;
          s.b.jw = 0.9;
        },
      },
    ],
  },
  bastion: {
    high: BASTION_H,
    states: [
      { name: 'Standing, fully armed' },
      {
        name: 'Down, leg broken, core open',
        open: 1,
        gone: [9],
        tag: 'down',
        pose: ({ b }) => {
          b.downT = 2;
          b.lame = 1;
          b.hgt = 30;
          b.roll = 0.34;
          b.pitch = -0.17;
        },
      },
      { name: 'Down, stripped to the core', open: 1, gone: [0, 1, 2, 3, 4, 5, 6, 7, 9], tag: 'down', pose: ({ b }) => Object.assign(b, { downT: 2, lame: 1, hgt: 30, roll: 0.34, pitch: -0.17 }) },
    ],
    arc: (b, i) => (isKnee(i) ? null : bastionArc(b, i)),
    feet: (s) => {
      const b = s.b,
        S = b.S;
      b.ty = 0;
      s.slide = (17 * S) / 0.6 / 1.7;
      /* (it dips over the foot it's standing on) */
      if (b.downT == null) {
        const up = [0, 1].reduce((n, i) => {
          const t = step(s, i * 0.5, 17, 7).t;
          return n + (t < 1 ? (i ? -1 : 1) * Math.sin(t * Math.PI) : 0);
        }, 0);
        b.roll = up * 0.11 * s.walk;
        b.oy -= Math.abs(up) * 1.5 * S * s.walk;
      }
      b.legs = [0, 1].map((i) => {
        const r = footRest(i),
          f = step(s, i * 0.5, 17, 7);
        return { now: bLocal([b.ox + r[0] * S, s.ground + f.up * S, b.z + (r[1] + f.z) * S]), at: [0, 0], from: [0, 0], to: [0, 0], t: f.t };
      });
      for (const i of [1, 2]) {
        const g = b.segs[i];
        /* the cylinder turns to the next chamber after each shot */
        g.spn = (g.spn ?? 0) + ((g.chm ?? 0) * CHAMBER - (g.spn ?? 0)) * Math.min(1, s.dt * 12);
      }
    },
    attacks: [
      { name: 'Gatling guns', T: 4, w: [{ i: [5, 6, 7], n: 34, every: 0.07, at: 0.4, gap: 0.12, sweep: 26 }] },
      { name: 'Heat-seeking grenades', T: 4, w: [{ i: [3, 4], n: 4, every: 0.35, at: 0.3, gap: 0.18 }] },
      { name: 'Revolver missiles', T: 4.5, w: [{ i: [1, 2], n: 6, every: 0.32, at: 0.4, gap: 0.16 }] },
      { name: 'Back turret', T: 4, w: [{ i: [0], n: 6, every: 0.18, at: 0.6, sweep: 12 }] },
      {
        name: 'Braced full barrage',
        T: 6,
        only: '!down',
        w: [
          { i: [1, 2], n: 6, every: 0.05, at: 1.6, gap: 0.05 },
          { i: [0, 3, 4], n: 6, every: 0.12, at: 1.9, gap: 0.1 },
          { i: [5, 6, 7], n: 30, every: 0.07, at: 1.6, gap: 0.05, sweep: 20 },
        ],
        pose: ({ b, a }) => {
          b.hgt = BASTION_H - 12 * hump(a, 0, 0.9, 4.6, 5.6);
          for (const i of [1, 2]) b.segs[i].door = hump(a, 0.6, 1.4, 4, 5);
        },
      },
    ],
  },
  maw: {
    air: 1,
    states: [{ name: 'Fully armed' }, { name: 'Reactor out', open: 1 }, { name: 'Wings stripped, reactor out', open: 1, gone: [0, 1, 2, 3, 4, 5, 10, 11, 12, 13] }],
    arc: (_, i) => (swivels(i) ? gunshipArc(i) : null),
    attacks: [
      { name: 'Rocket ripple', T: 3.6, w: [{ i: [2, 3], n: 7, every: 0.13, at: 0.3, gap: 0.07, sweep: 16 }] },
      { name: 'Missile boxes', T: 4, w: [{ i: [0, 1, 10, 11], n: 4, every: 0.25, at: 0.3, gap: 0.12, sweep: 24 }] },
      { name: 'Guns and cannon', T: 3.6, w: [{ i: [4, 5, 6, 7, 8, 9, 12, 13, 14], n: 22, every: 0.09, at: 0.3, gap: 0.04, sweep: 24 }] },
      charge(),
    ],
  },
  widow: {
    high: STAND,
    tips: 1,
    states: [
      { name: 'Standing, eight legs' },
      { name: 'Two legs gone', gone: [1, 4], pose: ({ b }) => Object.assign(b, { hgt: STAND - 6, pitch: 0 }) },
      {
        name: 'Down, turrets up, core open',
        open: 1,
        gone: [1, 2, 4, 7, 13],
        tag: 'down',
        pose: ({ b }) => {
          b.crip = 'down';
          b.hgt = LIES;
          b.tur = 1;
        },
      },
    ],
    arc: (_, i) => (i !== 13 ? [0, 3.14] : null),
    live: ({ b }) => {
      for (const g of b.segs) if (g.i > 13) g.hide = b.crip === 'down' ? 0 : 1;
      b.lz = undefined;
    },
    feet: (s) => {
      const b = s.b,
        S = b.S,
        down = b.crip === 'down';
      if (down) s.walk = 0;
      s.slide = (34 * S) / 0.62 / 1.7;
      b.legs = range(8).map((i) => {
        const r = restAt(i, down),
          f = step(s, ((i + (i >> 1)) % 2) * 0.5 + (i >> 1) * 0.04, 34, 22, 0.62);
        return { now: bLocal([b.ox + r[0] * S, s.ground + f.up * S, b.z + (r[1] + f.z) * S]), at: [0, 0], from: [0, 0], to: [0, 0], t: f.t };
      });
      const o = spiderLens(b),
        q = bLocal(s.at);
      b.lzE = clamp(Math.atan2(q[1] - o[1], Math.hypot(q[0] - o[0], q[2] - o[2])), -1.4, 0.45);
    },
    attacks: [
      { name: 'Missile racks', T: 4, only: '!down', w: [{ i: [8, 9], n: 6, every: 0.2, at: 0.4, gap: 0.1, sweep: 24 }] },
      { name: 'Gun turrets', T: 3.6, w: [{ i: [10, 11], n: 24, every: 0.08, at: 0.4, gap: 0.05, sweep: 26 }] },
      { name: 'Leg miniguns', T: 3.6, w: [{ i: range(8), n: 16, every: 0.07, at: 0.4, gap: 0.12, sweep: 20 }] },
      { name: 'Mortar', T: 4.4, w: [{ i: [12], n: 4, every: 0.35, at: 0.3, sweep: 40 }] },
      { name: 'Belly laser', T: 4.6, only: '!down', pose: (s) => beam(s, spiderLens(s.b)) },
      { name: 'Big missile turrets', T: 4, only: 'down', w: [{ i: [14, 15], n: 3, every: 0.7, at: 0.4, gap: 0.35 }] },
      {
        name: 'Pounce',
        T: 5,
        only: 'down',
        pose: ({ b, a }) => {
          const up = a > 1 && a < 2.4 ? Math.sin(((a - 1) / 1.4) * Math.PI) : 0;
          b.hgt = LIES - 3 * hump(a, 0, 0.8, 0.9, 1) + up * 42;
          b.z -= 70 * (a < 1 ? 0 : a < 2.4 ? (a - 1) / 1.4 : 1 - ease((a - 3) / 1.8));
        },
      },
    ],
  },
  reaper: {
    air: 1,
    states: [{ name: 'Shield up' }, { name: 'Reactor risen', open: 1 }, { name: 'Scythes only, reactor risen', open: 1, gone: [0, 1, 2, 3, 6, 7, 8, 9] }],
    arc: (_, i) => (i < 4 ? reaperArc(i) : null),
    live: ({ b }) => {
      for (const i of [4, 5]) Object.assign(b.segs[i], { el: REST, yw: 0.1 });
    },
    attacks: [
      { name: 'Gatling cannons', T: 3.6, w: [{ i: [0, 1], n: 30, every: 0.08, at: 0.3, gap: 0.04, sweep: 26 }] },
      { name: 'Missile salvo', T: 4, w: [{ i: [2, 3], n: 6, every: 0.17, at: 0.4, gap: 0.09, sweep: 22 }] },
      {
        name: 'Scythe sweep',
        T: 4,
        pose: (s) => {
          const up = hump(s.a, 0.1, 1.3, 1.5, 1.8),
            cut = hump(s.a, 1.5, 1.8, 2.3, 3.2);
          for (const i of [4, 5]) {
            const g = s.b.segs[i];
            if (g.gone) continue;
            g.el = REST + up * 0.75 - cut * 0.35;
            g.yw = 0.1 + cut * 1.05 - up * 0.25;
            g.lock = s.b.t + (s.a > 0.6 && s.a < 2.2 ? 0.3 : -1);
            for (let k = 0; k < 7; k++) if (s.when(1.6 + k * 0.03)) s.shot(onScythe(s.b, i, 32 + k * 2.4), 'tracer', { sp: (i === 4 ? -1 : 1) * (k * 9 - 6) });
          }
        },
      },
      charge(),
    ],
  },
  hydra: {
    air: 1,
    states: [
      { name: 'Three hulls' },
      { name: 'Side hulls broken away', gone: [0, 2], tag: 'drones' },
      { name: 'Reactor out', open: 1, gone: [0, 1, 2] },
    ],
    arc: (_, i) => (i > 7 && i < 10 ? null : hydraArc(i)),
    attacks: [
      {
        name: 'Great guns',
        T: 4.2,
        pose: (s) => {
          for (const i of [0, 1, 2]) {
            const g = s.b.segs[i],
              t0 = i * 0.9;
            g.out = hump(s.a, t0, t0 + 0.6, t0 + 1.5, t0 + 2.1);
            if (!g.gone) for (let k = 0; k < 8; k++) if (s.when(t0 + 0.6 + k * 0.09)) s.fire(i, k, (k - 3.5) * 7);
          }
        },
      },
      {
        name: 'Railgun',
        T: 3.6,
        w: [{ i: [3], n: 4, every: 0.22, at: 1.4 }],
        pose: ({ b, a }) => {
          b.chg = a < 1.4 ? 1.4 - a : 0;
          b.rec = a > 1.4 && a < 2.4 ? 0.6 * (1 - ((a - 1.4) % 0.22) / 0.22) : 0;
        },
      },
      { name: 'Missile pods', T: 4, w: [{ i: [4, 5], n: 6, every: 0.16, at: 0.3, gap: 0.08, sweep: 24 }] },
      { name: 'Quick turrets', T: 3.4, w: [{ i: [6, 7], n: 26, every: 0.08, at: 0.3, gap: 0.04, sweep: 26 }] },
      { name: 'Artillery', T: 5, w: [{ i: [10, 11], n: 4, every: 0.35, at: 0.3, gap: 0.17, sweep: 44 }] },
      charge(),
    ],
  },
  kraken: {
    high: HOVER,
    sea: 1,
    states: [
      { name: 'Hovering, eight arms' },
      { name: 'Front arms only', gone: [0, 3, 4, 5, 6, 7] },
      { name: 'Under water', tag: 'under', pose: ({ b }) => (b.dv = 'under') },
      {
        name: 'Split open, drone out',
        gone: range(10),
        open: 1,
        tag: 'split',
        pose: (s) => {
          const b = s.b,
            a = s.t * 0.5,
            r = 58;
          Object.assign(b, { crip: 'down', cleft: 1, hgt: 6 });
          b.dr = {
            p: [b.ox + Math.sin(a) * r, s.ground + 62 + Math.sin(s.t) * 4, b.z + Math.cos(a) * r],
            v: [0, 0, 0],
            yaw: a - Math.PI / 2 + Math.PI,
            pitch: 0,
            bank: -0.35,
            a: 0,
            t: s.t,
          };
        },
      },
    ],
    arc: (_, i) => (i > 7 ? [0, 1.7] : null),
    live: ({ b }) => {
      Object.assign(b, { gr: 0, bk: 0.1, grb: undefined, sky: undefined });
      for (const g of b.segs) g.out = 0;
    },
    attacks: [
      { name: 'Rocket launcher', T: 4, only: '!under', w: [{ i: [8], n: 6, every: 0.2, at: 0.3, sweep: 26 }] },
      { name: 'Gun battery', T: 3.6, only: '!under', w: [{ i: [9], n: 30, every: 0.07, at: 0.3, sweep: 34 }] },
      {
        name: 'Beak grab',
        T: 5.5,
        only: 'arms',
        pose: (s) => {
          s.b.grb = s.a < 4.4 ? 'aim' : undefined;
          s.b.gr = hump(s.a, 0.2, 1.4, 3.6, 4.6);
          s.b.bk = hump(s.a, 1.2, 2.2, 2.9, 3.05);
          /* its catch is hauled in to its beak */
          const k = ease((s.a - 1.5) / 1.3) * (1 - ease((s.a - 4) / 1));
          s.at[0] += (s.b.ox - s.at[0]) * k * 0.9;
          s.at[1] += (s.b.oy - 4 - s.at[1]) * k * 0.9;
          s.at[2] += (s.b.z - 24 * s.b.S - s.at[2]) * k * 0.95;
        },
      },
      {
        name: 'Arm slam',
        T: 3.8,
        only: 'arms',
        pose: (s) => {
          for (const g of s.b.segs) if (g.i < 8 && !g.gone) g.out = hump(s.a, 0.1, 1.2, 1.3, 1.5) - 0.25 * hump(s.a, 1.35, 1.5, 1.8, 2.4);
          for (const g of s.b.segs)
            if (g.i < 8 && !g.gone)
              for (let k = 0; k < 4; k++)
                if (s.when(1.5 + k * 0.02)) s.shot([Math.cos((g.i / 8) * 6.283) * 44, 4 - HOVER, -Math.sin((g.i / 8) * 6.283) * 44], 'ball', { arc: 14, T: 1.6, sp: (k - 1.5) * 26 + (g.i - 3.5) * 5 });
        },
      },
      {
        name: 'Torpedoes',
        T: 4,
        only: 'under',
        pose: (s) => {
          for (let k = 0; k < 6; k++) if (s.when(0.3 + k * 0.25)) s.shot([s.b.ox + (k - 2.5) * 11, s.ground - 1, s.b.z - 14], 'rocket', { world: true, arc: 24, T: 2.2, sp: (k - 2.5) * 6 });
        },
      },
      {
        name: 'Satellite strike',
        T: 9,
        only: 'split',
        pose: (s) => {
          s.b.sky = { t: Math.min(1, s.a / 7) * (s.b.loop ? 20 : 25), said: 0, hit: s.a > 7.4 ? s.a - 7.4 : undefined };
        },
      },
    ],
  },
  vesper: {
    air: 1,
    states: [
      { name: 'Hovering, fully armed' },
      { name: 'Flying, rotors forward', pose: ({ b }) => (b.dash = 1) },
      { name: 'Left side stripped, sinking', gone: VESPER_POS.flatMap((p, i) => (p[0] < -4 ? [i] : [])), pose: ({ b }) => (b.sag = 0.27) },
      { name: 'Reactor out', open: 1 },
      { name: 'Wings stripped, reactor out', open: 1, gone: range(8) },
    ],
    arc: (_, i) => (i === V_LASER ? null : vesperArc(i)),
    live: (s) => {
      const b = s.b,
        /* (its rotors tip forward to fly, and for a charge) */
        fly = b.dash ? TILT : 0;
      b.tlt = (b.tlt ?? 0) + (fly - (b.tlt ?? 0)) * Math.min(1, s.dt * 3);
      s.slide = b.dash ? 60 : 0;
      b.dash = 0;
      for (const g of b.segs) if (isVGun(g.i)) g.spn = (g.spn ?? 0) + s.dt * ((g.lock ?? 0) > b.t ? 26 : 1.2);
    },
    attacks: [
      { name: 'Wing guns', T: 3.6, w: [{ i: [0, 1, 2, 3, 4, 5, 11], n: 28, every: 0.08, at: 0.3, gap: 0.04, sweep: 24 }] },
      { name: 'Missile launchers', T: 4, w: [{ i: [6, 7, 9, 10], n: 6, every: 0.17, at: 0.4, gap: 0.09, sweep: 26 }] },
      {
        name: 'Laser cannon',
        T: 4.4,
        pose: (s) => {
          if (!s.b.segs[V_LASER].gone) beam(s, VESPER_POS[V_LASER]);
        },
      },
      {
        ...charge(),
        pose: (s) => {
          charge().pose!(s);
          s.b.dash = s.b.ram ? 1 : 0;
        },
      },
    ],
  },
  gyre: {
    high: G_STAND,
    states: [
      { name: 'Standing, six legs' },
      { name: 'Rolled up', tag: 'ball', pose: (s) => Object.assign(s.b, { orb: 1, hgt: BALL }) },
      { name: 'Down, reactor risen', open: 1, gone: [1, 2, 5], tag: 'down', pose: ({ b }) => Object.assign(b, { crip: 'down', orb: 0, hgt: G_LIES }) },
    ],
    arc: (b, i) => (isGLeg(i) ? null : isGPod(i) && (b.segs[i].lock ?? 0) <= b.t ? [levAim(b, gyrePos(i, b)) + podSearch(b, i), 0] : gyreArc(b, i)),
    live: (s) => {
      const b = s.b;
      if (!b.crip && b.orb !== 1) Object.assign(b, { orb: 0, hgt: G_STAND });
      if (b.orb === 1) {
        b.tw = 0;
        b.rla = (b.rla ?? 0) + s.dt * 2.6;
        s.slide = 2.6 * BALL * b.S;
        s.walk = 1;
      } else {
        b.rla = 0;
        b.tw = levAim(b, [0, 10, 0]);
      }
      for (const g of b.segs) {
        if (isGat(g.i)) g.spn = (g.spn ?? 0) + s.dt * ((g.lock ?? 0) > b.t ? 26 : 1);
        g.hide = 0;
      }
    },
    feet: (s) => {
      const b = s.b;
      if (b.crip) s.walk = 0;
      if (b.orb === 1) return void (b.legs = undefined);
      s.slide = (24 * b.S) / 0.55 / 1.7;
      b.legs = range(6).map((i) => {
        const r = gRest(i, !!b.crip),
          f = step(s, (((i >> 1) + i) % 2) * 0.5, 24, 13, 0.55);
        return { now: bLocal([b.ox + r[0] * b.S, s.ground + f.up * b.S, b.z + (r[1] + f.z) * b.S]), at: [0, 0], from: [0, 0], to: [0, 0], t: f.t };
      });
    },
    attacks: [
      { name: 'Missile turrets', T: 4, only: '!ball', w: [{ i: [6, 7], n: 6, every: 0.17, at: 0.4, gap: 0.09, sweep: 24 }] },
      { name: 'Gatling guns', T: 3.6, w: [{ i: [8, 9], n: 30, every: 0.08, at: 0.3, gap: 0.04, sweep: 26 }] },
      { name: 'Grenades (Prime)', T: 4, only: '!ball', w: [{ i: [10, 11], n: 3, every: 0.35, at: 0.4, gap: 0.15, sweep: 30 }] },
      {
        name: 'Fold and unfold',
        T: 7,
        only: '!ball',
        pose: (s) => {
          const b = s.b;
          if (b.crip) return;
          const k = hump(s.a, 0.4, 1.8, 4.6, 6.2);
          b.orb = k;
          b.hgt = G_STAND + (BALL - G_STAND) * ease(k);
          b.tw = (b.tw ?? 0) * (1 - k);
          b.rla = s.a > 1.8 && s.a < 4.6 ? ((s.a - 1.8) / 2.8) * 12.566 : 0;
          if (k > 0.4) b.legs = undefined;
        },
      },
      {
        name: 'Rolling charge',
        T: 4.5,
        only: 'ball',
        pose: ({ b, a }) => {
          const up = a > 1 && a < 2.4 ? Math.sin(((a - 1) / 1.4) * Math.PI) : 0;
          b.hgt = BALL + up * 34;
          b.z -= 80 * (a < 1 ? 0 : a < 2.4 ? (a - 1) / 1.4 : 1 - ease(Math.min(1, (a - 2.6) / 1.7)));
        },
      },
    ],
  },
  ironclad: {
    states: [{ name: 'Fully armed' }, { name: 'Reactor raised', open: 1 }, { name: 'Stripped, reactor raised', open: 1, gone: range(6) }],
    arc: (_, i) => ironArc(i),
    live: (s) => {
      s.slide = 26;
      s.b.mv = [0, (s.b.mv?.[1] ?? 0) + s.walk * s.slide * s.dt];
      s.b.msl = 0;
    },
    attacks: [
      { name: 'Rocket pods', T: 4, w: [{ i: [0, 1, 2, 3], n: 6, every: 0.18, at: 0.3, gap: 0.1, sweep: 26 }] },
      { name: 'Gun turrets', T: 3.4, w: [{ i: [4, 5], n: 24, every: 0.08, at: 0.3, gap: 0.04, sweep: 24 }] },
      {
        name: 'Big missile',
        T: 7,
        pose: (s) => {
          s.b.msl = hump(s.a, 0.2, 2.2, 3, 5);
          if (s.when(2.6)) s.shot([0, 22, 30], 'rocket', { arc: 44, T: 3.4, big: 2.6 });
        },
      },
    ],
  },
  stormcrow: {
    air: 1,
    states: [
      { name: 'Hovering, fully armed' },
      { name: 'Flying, nozzles back', pose: ({ b }) => (b.dash = 1) },
      { name: 'Left side stripped, sinking', gone: CROW_POS.flatMap((p, i) => (p[0] < -4 ? [i] : [])), pose: ({ b }) => (b.sag = 0.27) },
      { name: 'Reactor out', open: 1 },
      { name: 'Stripped, reactor out', open: 1, gone: range(20) },
    ],
    arc: (_, i) => crowArc(i),
    live: (s) => {
      const b = s.b;
      b.noz = (b.noz ?? 0) + ((b.dash ? 1 : 0) - (b.noz ?? 0)) * Math.min(1, s.dt * 3);
      s.slide = b.dash ? 90 : 0;
      b.dash = 0;
      for (const g of b.segs) if (isCGat(g.i)) g.spn = (g.spn ?? 0) + s.dt * ((g.lock ?? 0) > b.t ? 26 : 1.2);
    },
    attacks: [
      { name: 'Gatling guns', T: 3.6, w: [{ i: [0, 1, 10, 14, 15], n: 28, every: 0.08, at: 0.3, gap: 0.04, sweep: 24 }] },
      { name: 'Tail gun', T: 3, w: [{ i: [11], n: 26, every: 0.08, at: 0.3, gap: 0.04, sweep: 20 }] },
      { name: 'Missile boxes', T: 4, w: [{ i: [2, 3, 12, 13], n: 6, every: 0.17, at: 0.4, gap: 0.09, sweep: 26 }] },
      { name: 'Rocket pods', T: 3.8, w: [{ i: [4, 5, 6, 7], n: 7, every: 0.13, at: 0.3, gap: 0.08, sweep: 26 }] },
      { name: 'Howitzers', T: 4.6, w: [{ i: [8, 9], n: 3, every: 0.35, at: 0.3, gap: 0.17, sweep: 30 }] },
      {
        ...charge(),
        name: 'Gun run',
        pose: (s) => {
          charge().pose!(s);
          s.b.ram = undefined;
          s.b.dash = s.a > 0.6 && s.a < 3.4 ? 1 : 0;
        },
      },
    ],
  },
  icebreaker: {
    states: [{ name: 'Fully armed' }, { name: 'Tracks broken, stuck', gone: [0, 1, 2, 3] }, { name: 'Torn open, heart bare', open: 1, gone: [4, 5, 6, 7, 8, 9, 10], pose: ({ b }) => (b.xf = 1) }],
    live: ({ b }) => {
      b.xf = b.segs.slice(4).every((g) => g.gone) ? 1 : 0;
      if (b.segs[4]) b.segs[4].yw = clamp(levAim(b, [0, 8, -14]), -2.6, 2.6);
    },
    attacks: [
      { name: 'Deck gun', T: 3.4, pose: (s) => {
        s.b.chg = s.a < 1.4 ? 1.4 - s.a : 0;
        for (const k of [0, 1]) if (s.when(1.4 + k * 0.4)) s.fire(4, k);
      } },
      { name: 'Watchtowers', T: 3.4, w: [{ i: [5, 6], n: 12, every: 0.1, at: 0.3, gap: 0.05, sweep: 22 }] },
      { name: 'Quill launchers', T: 4.6, w: [{ i: [7, 8], n: 5, every: 0.25, at: 0.3, gap: 0.15, sweep: 36 }] },
      { name: 'Ice spears', T: 3.6, w: [{ i: [9, 10], n: 4, every: 0.15, at: 0.5, gap: 0.2, sweep: 14 }] },
    ],
  },
  whiteout: {
    states: [{ name: 'Fully armed' }, { name: 'Ribs open', open: 1 }, { name: 'In its blizzard', pose: ({ b }) => (b.bzK = 1) }, { name: 'Stripped, heart bare', open: 1, gone: range(6) }],
    live: ({ b, dt }) => {
      b.bzK = 0;
      b.wake = 1;
      turnWheels(b, dt, S.calm);
    },
    feet: (s) => {
      const b = s.b;
      s.slide = 13 * b.S;
      (b.mv ??= [0, 0])[1] += s.dt * 13 * s.walk;
      /* (it leans over the foot it's standing on, and sinks onto it) */
      const dip = heft(b, S.calm ? 0 : s.walk, 1);
      b.hgt = UP - dip;
      b.oy -= dip * b.S;
    },
    attacks: [
      { name: 'Ice boulders', T: 4.2, w: [{ i: [0, 1], n: 2, every: 0.9, at: 0.5, gap: 0.45, sweep: 8 }] },
      { name: 'Spinning guns', T: 3.4, w: [{ i: [2, 3], n: 14, every: 0.08, at: 0.4, gap: 0.04, sweep: 22 }] },
      { name: 'Missile racks', T: 4.4, w: [{ i: [4, 5], n: 4, every: 0.18, at: 0.4, gap: 0.4, sweep: 24 }] },
      { name: 'Windmill', T: 4, pose: (s) => {
        if (s.when(0.3)) s.b.mil = 2.6;
        for (let k = 0; k < 8; k++) if (s.when(1 + k * 0.2)) s.fire(k % 4, 100 + k);
      } },
      { name: 'Breath of ice', T: 3.4, w: [{ i: [-1], n: 11, every: 0.11, at: 0.4, gap: 0, sweep: 24 }] },
    ],
  },
  hivequeen: {
    states: [{ name: 'Fully armed' }, { name: 'Plates parted, sac open', open: 1 }, { name: 'Pincers and guns gone', gone: [0, 1, 2, 3, 10, 11] }, { name: 'Stripped, sac bare', open: 1, gone: range(12) }],
    arc: (_, i) => queenArc(i),
    live: ({ b, dt }) => {
      b.wake = 1;
      queenAim(b, dt);
      (b.mv ??= [0, 0])[1] += dt * 7;
      b.hips = b.yaw;
    },
    attacks: [
      { name: 'Egg clutches', T: 4.2, pose: (s) => {
        for (const i of [0, 1]) {
          if (s.when(0.4 + i * 0.7)) (s.b.thr ??= [0, 0])[i] = 0.01;
          for (let k = 0; k < 3; k++) if (s.when(1.05 + i * 0.7 + k * 0.07)) s.fire(i, k);
        }
      } },
      { name: 'Shoulder guns', T: 3.4, w: [{ i: [2, 3], n: 12, every: 0.08, at: 0.4, gap: 0.04, sweep: 22 }] },
      { name: 'Egg launchers', T: 4.4, w: [{ i: [8, 9], n: 5, every: 0.16, at: 0.4, gap: 0.35, sweep: 40 }] },
      { name: 'Spine guns', T: 3.6, w: [{ i: [10, 11], n: 11, every: 0.1, at: 0.4, gap: 0.05, sweep: 26 }] },
      { name: 'Crown volley', T: 3.8, w: [{ i: [4, 5, 6], n: 3, every: 0.1, at: 0.4, gap: 0.28, sweep: 22 }] },
      { name: 'Lamp seekers', T: 4, w: [{ i: [7], n: 2, every: 0.5, at: 0.5, gap: 0 }] },
      { name: 'Back flaps', T: 4.6, pose: (s) => {
        if (s.when(0.2)) s.b.flpT = s.b.t + 2.4;
        for (let k = 0; k < 8; k++) if (s.when(0.8 + k * 0.13)) s.fire(-3, k);
      } },
      { name: 'Eggs from the sac', T: 4.4, w: [{ i: [-2], n: 7, every: 0.17, at: 0.4, gap: 0, sweep: 44 }] },
    ],
  },
  juggernaut: {
    tips: 1,
    states: [...CORE, { name: 'Tracks broken, stuck', gone: [8, 9, 10, 11] }, { name: 'Stripped, core open', open: 1, gone: range(20) }],
    arc: (_, i) => (i < 4 ? [0, 1.2] : i === 6 || i === 7 ? [0, 3] : null),
    live: ({ b, at }) => {
      b.ty = clamp(levAim(b, [0, 0, 5]), -1.2, 1.2) * (at[2] < b.z ? 1 : 0);
      b.chg = 0;
      b.rec = 0;
    },
    attacks: [
      {
        name: 'Twin rail cannon',
        T: 4,
        pose: (s) => {
          s.b.chg = s.a < 1.6 ? 1.6 - s.a : 0;
          s.b.rec = s.a > 1.6 ? Math.max(0, 0.6 - (s.a - 1.6)) : 0;
          for (const k of [0, 1]) if (s.when(1.6 + k * 0.03)) s.fire(-1, k);
        },
      },
      { name: 'Corner turrets', T: 3.6, w: [{ i: [0, 1, 2, 3], n: 18, every: 0.1, at: 0.3, gap: 0.05, sweep: 22 }] },
      { name: 'Mortars', T: 4.6, w: [{ i: [4, 5], n: 4, every: 0.3, at: 0.3, gap: 0.15, sweep: 40 }] },
      { name: 'Missile launchers', T: 4, w: [{ i: [6, 7], n: 4, every: 0.2, at: 0.6, gap: 0.1, sweep: 20 }] },
    ],
  },
  leviathan: {
    air: 1,
    sea: 1,
    tips: 1,
    states: [
      { name: 'Flying, four turbines' },
      { name: 'Two turbines gone, listing', gone: [11, 14], pose: ({ b }) => Object.assign(b, { roll: 0.05 }) },
      { name: 'Crashed on the lagoon, core open', open: 1, gone: [11, 12, 13, 14], tag: 'down', pose: ({ b }) => Object.assign(b, { crip: 'down', hgt: 5 }) },
    ],
    arc: (_, i) => (i < 4 ? [(i % 2 ? 1 : -1) * 1.3, 1.44] : i > 14 ? [(i % 2 ? -1 : 1) * 1.1, 2.1] : null),
    live: ({ b }) => Object.assign(b, { dv: 'up', dvT: 9, msE: 1, lz: undefined, lzE: 0, bay: 0 }),
    attacks: [
      { name: 'Gun batteries', T: 3.4, w: [{ i: [0, 1, 2, 3], n: 18, every: 0.08, at: 0.3, gap: 0.1, sweep: 20 }] },
      {
        name: 'Missile cells',
        T: 5,
        w: [{ i: [4, 5], n: 6, every: 0.16, at: 0.7, gap: 0.3, sweep: 26 }],
        pose: ({ b, a }) => {
          for (const i of [4, 5]) b.segs[i].door = hump(a, 0, 0.6, 3, 4);
        },
      },
      { name: 'Bow torpedoes', T: 4, w: [{ i: [6, 7], n: 2, every: 0.9, at: 0.4, gap: 0.45 }], pose: ({ b, a }) => (b.tpo = hump(a, 0, 0.4, 2.4, 3)) },
      { name: 'Flank missile turrets', T: 4, w: [{ i: [15, 16], n: 6, every: 0.15, at: 0.6, gap: 0.3, sweep: 18 }] },
      {
        name: 'Deck laser',
        T: 6.4,
        pose: (s) => {
          const a = s.a;
          s.a = clamp(a - 1.4, 0, 9);
          beam(s, [0, 17.6, 16]);
          s.a = a;
          if (a < 1.4 || a > 4.6) s.b.lz = a < 1.4 ? 'out' : a < 6 ? 'back' : undefined;
          s.b.lzE = hump(a, 0, 1.3, 4.7, 6);
        },
      },
    ],
  },
  warmachine: {
    high: WAR_BASE,
    states: [
      { name: 'Fully armed, tower down' },
      { name: 'Trunk and tusks gone', gone: [0, 1, 2] },
      { name: 'Tower up', gone: range(9), tag: 'tower' },
      { name: 'Tower gone, core open', open: 1, gone: range(14), tag: 'core' },
    ],
    arc: (_, i) => warArc(i),
    live: (s) => {
      const b = s.b,
        st = warStage(b);
      for (const g of b.segs) {
        if (g.i > 8) g.hide = st ? 0 : 1;
        if (g.i > 11) g.door = 0;
        if ((!g.i || isKneeGun(g.i)) && (g.lock ?? 0) > b.t) g.spn = (g.spn ?? 0) + s.dt * 26;
      }
      b.twr = clamp((b.twr ?? 0) + (st ? s.dt : -s.dt) * 2, 0, 1);
      b.stp = [0, -1];
      b.gt = (s.t * 0.42) % 1;
      b.pitch = 0;
      b.nod = 0;
      b.sit = 0;
      b.bob = -Math.abs(Math.sin(b.gt * 6.283)) * 1.1;
      b.hgt = WAR_BASE + b.bob;
      b.wa = undefined;
      b.lz = undefined;
      b.nf = undefined;
      b.lzY = clamp(levAim(b, warAt(...NECK)), -0.5, 0.5);
      b.lzE = 0;
      s.slide = 12;
    },
    attacks: [
      { name: 'Trunk swing', T: ACT.swing.T + 0.6, pose: ({ b, a }) => {
        if (!b.segs[0].gone && a < ACT.swing.T) b.wa = { k: 'swing', t: a, i: 1 };
      } },
      { name: 'Tusk railguns', T: ACT.lance.T + 0.4, pose: (s) => {
        if (s.a < ACT.lance.T && !(s.b.segs[1].gone && s.b.segs[2].gone)) s.b.wa = { k: 'lance', t: s.a };
        for (let k = 0; k < 4; k++) if (s.when(ACT.lance.hit + k * 0.36)) s.fire(1 + (k % 2), k);
      } },
      { name: 'Trunk storm gun', T: 3.4, w: [{ i: [0], n: 24, every: 0.07, at: 0.4, sweep: 20 }] },
      { name: 'Leg missiles', T: 4.6, w: [{ i: [3, 4], n: 6, every: 0.13, at: 0.5, gap: 0.4, sweep: 24 }] },
      { name: 'Knee Gatling guns', T: 3.2, w: [{ i: [5, 6, 7, 8], n: 14, every: 0.09, at: 0.4, sweep: 34 }] },
      { name: 'Tower missiles', T: 4, only: 'tower', w: [{ i: [9, 10], n: 6, every: 0.13, at: 0.5, gap: 0.4, sweep: 26 }] },
      { name: 'Tower gun', T: 3.4, only: 'tower', w: [{ i: [11], n: 5, every: 0.4, at: 0.5, sweep: 14 }] },
      { name: 'Fighter bays', T: 4, only: 'tower', pose: ({ b, a }) => {
        for (const i of [12, 13]) b.segs[i].door = clamp(Math.min((a - 0.3) * 1.6, (3.4 - a) * 1.6), 0, 1);
      } },
      { name: 'Stamp', T: ACT.stomp.T + 0.4, pose: ({ b, a }) => {
        if (a >= ACT.stomp.T) return;
        b.wa = { k: 'stomp', t: a };
        b.stp = [0, 0];
        b.pitch = 0.3 * rearing(b);
      } },
      { name: 'Mortars', T: 4, w: [{ i: [-2], n: 8, every: 0.16, at: 0.3, sweep: 26 }] },
      { name: 'Lens beam', T: 4.6, only: 'core', pose: (s) => beam(s, warLens(s.b)) },
      { name: 'Call Nightfall', T: CALL * 0.5 + STRIKE + 1, only: 'core', pose: ({ b, a, at }) => {
        /* (the call is sped up here) */
        const c = CALL * 0.5;
        b.nf = a < c ? { ph: 'call', t: a * 2, bm: a > 1.8 && a < 1.8 + WALK + 0.8 ? { t: a - 1.8, at: nightAt(b, at, Math.min(1.25, (a - 1.8) / WALK)) } : undefined } : a < c + STRIKE ? { ph: 'fall', t: a - c } : undefined;
        b.sit = clamp(Math.min(a / 1.3, (c + STRIKE + 0.8 - a) / 0.7), 0, 1);
        b.stp = [0, 0];
        b.pitch = SIT * sitting(b);
        b.hgt = WAR_BASE - SIT_LOW * sitting(b);
      } },
      { ...charge(60), name: 'Charge' },
    ],
  },
};

/** can it do this now? */
export function able(st: State, at: Attack, b: Boss): boolean {
  if (at.only === 'arms') return !st.tag;
  if (at.only && (at.only[0] === '!' ? st.tag === at.only.slice(1) : st.tag !== at.only)) return false;
  if (st.tag === 'down' && at.name === 'Charge') return false;
  if (at.name === 'Block volley') return !st.gone;
  if (at.name === 'Scythe sweep') return !st.gone?.includes(4);
  if (at.name === 'Head barrage') return !(st.gone?.includes(0) && st.gone.includes(1));
  if (at.name === 'Hammer') return !st.gone?.includes(2);
  if (at.name === 'Great blade') return !st.gone?.includes(3);
  if (at.name === 'Rail lance') return !st.gone?.includes(1);
  return !at.w || at.w.some((w) => w.i.some((i) => b.segs[i] && !st.gone?.includes(i)));
}
/** every weapon it has, together */
export function allAtOnce(f: Fight): Attack {
  const w = f.attacks.filter((a) => !a.only || a.only[0] === '!').flatMap((a) => (a.name.startsWith('Braced') ? [] : (a.w ?? [])));
  return { name: 'Full assault', T: 5.5, w: w.map((x, n) => ({ ...x, at: 0.4 + (n % 3) * 0.5 })), pose: f.attacks[0].w ? undefined : f.attacks[0].pose };
}
