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
/** the gap between two cars */
const GAP = PITCH - HALF * 2;
/** the railhead, from your rail */
export const BED = -4.6;
export const TRAIN_COL = '#ff8a4d';
/** its cars from the engine back; a later sector's train has more of them */
const ORDER: CarKind[] = ['gat', 'flat', 'msl', 'can', 'gat', 'flat', 'msl', 'can', 'gat', 'msl', 'flat', 'can'];
/** how much of a part's strength is its armour plating */
const PLATING = 0.45;
/** a flatbed is as long as its load: the room each Screamer needs, nose to tail, and how high it sits in its cradle */
const BERTH = 12.2;
export const PERCH = 6.2;
/** a car's half length */
export const halfOf = (c: TrainCar) => c.half ?? HALF;
/** from the engine's middle to the middle of car i */
export const backTo = (cars: TrainCar[], i: number) => {
  let d = 0;
  for (let k = 1; k <= i; k++) d += halfOf(cars[k - 1]) + GAP + halfOf(cars[k]);
  return d;
};
/** how much shorter the train is without this car */
export const roomOf = (c: TrainCar) => halfOf(c) * 2 + GAP;

/** a gun still working on this car */
export const armed = (c: TrainCar) => c.wreck == null && c.parts.some((p) => !p.gone && p.kind !== 'eng');
/** how many guns are left on the train */
export const gunsLeft = () => G.train?.cars.reduce((n, c) => n + c.parts.filter((p) => !p.gone && p.kind !== 'eng').length, 0) ?? 0;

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
/** is the engine the only car left to fight? (every car behind it wrecked) */
export const engineAlone = () => !!G.train && G.train.cars.every((c) => c.kind === 'loco' || c.wreck != null);
/** can the engine's reactor be hit yet? Only once it's alone, and its own guns are gone as well */
export const engineBare = () =>
  !!G.train && !G.train.haul && (!!G.train.bare || (engineAlone() && G.train.cars.every((c) => c.kind !== 'loco' || c.parts.every((p) => p.gone || p.kind === 'eng'))));
/** how much of a full battle the train is, 0 (the first one, in sector 2) to 1 (sector 13): the early ones have fewer cars,
    lighter guns and plates, and fewer cars firing at once */
export const trainFull = (n: number) => Math.max(0, Math.min(1, (n - 2) / 11));
/** sector 8's, from behind the engine back: the War Machine in pieces on flatbeds, with gun cars between them (Chris: it has to be heavily
    armed, and armoured well enough to get away) */
const HAUL: (Exclude<CarKind, 'loco' | 'flat' | 'haul'> | NonNullable<TrainCar['load']>)[] = ['gat', 'head', 'can', 'leg', 'msl', 'tusk', 'gat', 'dish', 'leg', 'msl'];
export function makeHaul(z0: (span: number) => number): TrainCar[] {
  /* (most of each gun's strength is its armour) */
  const gun = (kind: 'gat' | 'msl' | 'can', p: V3, hp: number): TrainPart => ({ tp: 1, kind, p, hp, max: hp, arm: hp * 0.4, hit: 0, sx: null }),
    guns = {
      loco: () => [gun('gat', [0, 9.4, 3], 26), gun('msl', [0, 11.2, -7], 20), { tp: 1, kind: 'eng', p: [0, 5.6, -10.6], hp: 99, max: 99, arm: 50, hit: 0, sx: null } as TrainPart],
      gat: () => [gun('gat', [0, 7, -5], 26), gun('gat', [0, 7, 5], 26), gun('msl', [0, 8.6, 0], 20)],
      msl: () => [gun('msl', [0, 5.6, -5], 26), gun('msl', [0, 5.6, 5], 26), gun('gat', [0, 8.4, 0], 20)],
      can: () => [gun('can', [0, 5.8, 1], 40), gun('gat', [0, 7.9, 7.8], 20)],
    },
    car = (k: 'loco' | (typeof HAUL)[number], i: number): TrainCar => {
      const base = { z: 0, fireT: 1 + (i % 3) * 0.8, launchT: 9 };
      return k === 'loco' || k === 'gat' || k === 'msl' || k === 'can' ? { ...base, kind: k, parts: guns[k]() } : { ...base, kind: 'haul', load: k, parts: [] };
    },
    cars = (['loco', ...HAUL] as const).map(car),
    z = z0(backTo(cars, cars.length - 1));
  cars.forEach((c, i) => (c.z = z - backTo(cars, i)));
  return cars;
}
/** a train's cars for sector n, the engine at z0 and the rest behind it */
export function makeCars(n: number, pass: boolean, z0: (span: number) => number): TrainCar[] {
  const part = (kind: TrainPart['kind'], p: V3, hp: number): TrainPart => ({ tp: 1, kind, p, hp, max: hp, hit: 0, sx: null, ...(kind === 'drone' ? {} : { arm: hp * (1 - PLATING) }) }),
    /* (its strength stops growing at sector 5: after that it only gets longer) */
    m = Math.min(5, n),
    /* (lighter armour on one you overtake: you've only moments at each car) */
    full = trainFull(n),
    k = (pass ? 0.6 : 0.88) * (0.45 + 0.3 * full),
    gun = (18 + m * 4) * k,
    /* a second row of guns between the main ones (not on one you overtake: there isn't time) */
    more = (kind: 'gat' | 'msl', p: V3) => (pass || n < 6 ? [] : [part(kind, p, gun * 0.7)]),
    /* a flatbed's Screamers, and its half length to hold them and their hut */
    load = n < 5 ? 2 : 3,
    bed = (load * BERTH + 5) / 2,
    make: Record<CarKind, () => TrainPart[]> = {
      /* (the hardest car by far: bringing it down finishes the whole train) */
      loco: () => [part('gat', [0, 9.4, 3], gun), part('msl', [0, 11.2, -7], gun * 0.7), part('eng', [0, 5.6, -10.6], (54 + m * 10) * (pass ? 1.1 : 1.6) * (0.4 + 0.3 * full))],
      gat: () => [part('gat', [0, 7, -5], gun), part('gat', [0, 7, 5], gun), ...more('msl', [0, 8.6, 0])],
      msl: () => [part('msl', [0, 5.6, -5], gun), part('msl', [0, 5.6, 5], gun), ...more('gat', [0, 8.4, 0])],
      can: () => [part('can', [0, 5.8, 1], (31 + m * 5) * k), ...more('gat', [0, 7.9, 7.8])],
      haul: () => [],
      flat: () => [part('hut', [0, 4.6, bed - 2], (16 + m * 4) * k), ...Array.from({ length: load }, (_, i) => part('drone', [0, PERCH, -bed + 5.8 + i * BERTH], TYPES.drone.hp))],
    },
    kinds: CarKind[] = ['loco', ...ORDER.slice(0, pass ? Math.min(6, 4 + Math.floor(n / 6)) : Math.min(6, 2 + Math.floor(n / 2)))],
    cars = kinds.map((kind, i): TrainCar => ({ kind, z: 0, ...(kind === 'flat' ? { half: bed } : {}), parts: make[kind](), fireT: 1 + (i % 3) * 0.8, launchT: 2 })),
    z = z0(backTo(cars, cars.length - 1));
  cars.forEach((c, i) => (c.z = z - backTo(cars, i)));
  return cars;
}
