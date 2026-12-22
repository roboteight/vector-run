/* The armoured train's shape: its cars, what each carries and how strong it is, and where everything on it is in the world.
   Shared by the battle (game/train.ts), the drawing (render/train.ts) and the enemy viewer, so it must not import anything
   that needs the game's page. */
import { TYPES } from '../config';
import { dY, Y } from '../level/track';
import { railX } from '../level/rail';
import { rotY } from '../render/solid';
import { G } from '../state';
import type { CarKind, TrainCar, TrainPart, V3 } from '../types';
import { aimAt } from './groundShape';

/** from one car's middle to the next, and a car's half length */
export const PITCH = 23;
export const HALF = 10.4;
/** the railhead, from your rail */
export const BED = -4.6;
export const TRAIN_COL = '#ff8a4d';
/** its cars from the engine back; a later sector's train has more of them */
const ORDER: CarKind[] = ['gat', 'flat', 'msl', 'can', 'gat', 'flat', 'msl', 'can', 'gat', 'msl', 'flat', 'can'];
/** how much of a part's strength is its armour plating */
const PLATING = 0.45;
/** where a flatbed's drones stand: only as many as fit */
const BAYS = [-7.4, -1.4, 4.6];

/** a car's place in the world, and which way it heads */
export function carPose(c: TrainCar) {
  const z = c.z,
    h = Math.atan((railX(z + 8) - railX(z - 8)) / 16),
    b: V3 = [railX(z), Y(z) + BED, z],
    sl = dY(z),
    r = c.roll ?? 0,
    cr = Math.cos(r),
    sr = Math.sin(r);
  return {
    h,
    at: (p: V3): V3 => {
      const q = rotY([p[0] * cr - p[1] * sr + (c.slide ?? 0), p[0] * sr + p[1] * cr, p[2]], h);
      return [b[0] + q[0], b[1] + q[1] + q[2] * sl, b[2] + q[2]];
    },
  };
}
export function partYaw(c: TrainCar, p: TrainPart) {
  const o = carPose(c);
  return aimAt(o.at(p.p), o.h);
}
/** where a gun's barrel k ends, from its pivot and toward -z */
export const MUZ: Record<'gat' | 'msl' | 'can', V3[]> = {
  gat: [[-0.7, 1, -4.4], [0.7, 1, -4.4]],
  msl: [[-0.9, 1.9, -3], [0.9, 1.9, -3], [-0.9, 0.9, -3], [0.9, 0.9, -3], [0, 1.9, -3], [0, 0.9, -3]],
  can: [[0, 1.4, -10.5]],
};
/** (overtaking it) a car you've already gone past */
export const passed = (c: TrainCar) => !!G.train?.pass && c.z < G.z + 8;
/** is the engine the only car left to fight? (every car behind it wrecked or, when you're overtaking, passed) */
export const engineAlone = () => !!G.train && G.train.cars.every((c) => c.kind === 'loco' || c.wreck != null || passed(c));
/** can the engine's reactor be hit yet? Only once it's alone, and its own guns are gone as well */
export const engineBare = () =>
  !!G.train && (!!G.train.bare || (engineAlone() && G.train.cars.every((c) => c.kind !== 'loco' || c.parts.every((p) => p.gone || p.kind === 'eng'))));
/** a train's cars for sector n, the engine at z0 and the rest behind it */
export function makeCars(n: number, pass: boolean, z0: (cars: number) => number): TrainCar[] {
  const part = (kind: TrainPart['kind'], p: V3, hp: number): TrainPart => ({ tp: 1, kind, p, hp, max: hp, hit: 0, sx: null, ...(kind === 'drone' ? {} : { arm: hp * (1 - PLATING) }) }),
    /* (its strength stops growing at sector 8: after that it only gets longer) */
    m = Math.min(8, n),
    /* (lighter armour on one you overtake: you've only moments at each car) */
    k = pass ? 0.6 : 0.88,
    gun = (18 + m * 4) * k,
    /* a second row of guns between the main ones (not on one you overtake: there isn't time) */
    more = (kind: 'gat' | 'msl', p: V3) => (pass ? [] : [part(kind, p, gun * 0.7)]),
    make: Record<CarKind, () => TrainPart[]> = {
      /* (the hardest car by far: bringing it down finishes the whole train) */
      loco: () => [part('gat', [0, 9.4, 3], gun), part('msl', [0, 11.2, -7], gun * 0.7), part('eng', [0, 5.6, -10.6], (54 + m * 10) * (pass ? 1.1 : 1.6))],
      gat: () => [part('gat', [0, 7, -5], gun), part('gat', [0, 7, 5], gun), ...more('msl', [0, 8.6, 0])],
      msl: () => [part('msl', [0, 5.6, -5], gun), part('msl', [0, 5.6, 5], gun), ...more('gat', [0, 8.4, 0])],
      can: () => [part('can', [0, 5.8, 1], (31 + m * 5) * k), ...more('gat', [0, 7.9, 7.8])],
      flat: () => [part('hut', [0, 4.6, 8.4], (16 + m * 4) * k), ...BAYS.slice(0, n < 5 ? 2 : 3).map((z) => part('drone', [0, 7.6, z], TYPES.drone.hp))],
    },
    kinds: CarKind[] = ['loco', ...ORDER.slice(0, pass ? Math.min(8, 3 + Math.ceil(n / 2)) : Math.min(ORDER.length, 6 + Math.floor(n / 2)))],
    z = z0(kinds.length);
  return kinds.map((kind, i) => ({ kind, z: z - i * PITCH, parts: make[kind](), fireT: 1 + (i % 3) * 0.8, launchT: 2 }));
}
