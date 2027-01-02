import { beforeEach, describe, expect, it } from 'vitest';
import { armed, engineBare, gunsLeft } from '../../src/game/trainShape';
import { startTrain, stepTrain, trainLeft, trainPartDown } from '../../src/game/train';
import { setCam } from '../../src/render/camera';
import { G as live } from '../../src/state';
import { story } from './help';

/* (blasts are placed by the camera) */
beforeEach(() => void setCam({ x: 0, y: 0, z: 0, sy: 0, cy: 1, sp: 0, cp: 1, sr: 0, cr: 1 } as never));

/* Sector 8's train, hauling the War Machine (Chris: "this train needs guns and needs to be heavily armoured so that it can get away") */
function haul() {
  const G = story(8);
  G.z = G.L.train!.z;
  startTrain();
  return G;
}
/** run on for so many seconds, holding back its escort */
function run(s: number, each?: () => void) {
  const dt = 1 / 30;
  for (let i = 0; i < s / dt && live.train; i++) {
    live.z += live.v * dt;
    live.en.length = 0;
    stepTrain(dt, true);
    each?.();
  }
}

describe('the train hauling the War Machine', () => {
  it('carries its pieces, with plenty of armoured guns to shoot at', () => {
    const G = haul();
    expect(G.train!.cars.filter((c) => c.load).map((c) => c.load)).toEqual(['head', 'leg', 'tusk', 'dish', 'leg']);
    expect(gunsLeft()).toBeGreaterThanOrEqual(14);
    for (const c of G.train!.cars) for (const p of c.parts) expect(p.arm).toBeGreaterThan(0);
  });
  it('shoots at you', () => {
    const G = haul();
    let most = 0;
    run(25, () => (most = Math.max(most, G.bul.length)));
    expect(most).toBeGreaterThan(2);
  });
  it('loses a gun and its health, but never a car', () => {
    const G = haul(),
      was = [gunsLeft(), trainLeft()],
      last = G.train!.cars.at(-1)!;
    for (const p of last.parts) trainPartDown(p);
    expect(gunsLeft()).toBe(was[0] - last.parts.length);
    expect(trainLeft()).toBeLessThan(was[1]);
    expect(armed(last)).toBe(false);
    expect(last.wreck).toBeUndefined();
  });
  it('gets away even with every gun shot off, and pays a bonus', () => {
    const G = haul();
    run(8);
    const score = G.score;
    for (const c of G.train!.cars) for (const p of c.parts) if (p.kind !== 'eng') trainPartDown(p);
    expect(gunsLeft()).toBe(0);
    expect(G.score).toBeGreaterThan(score + 3000);
    expect(engineBare()).toBe(false);
    run(6);
    expect(G.train?.ph).toBe('out');
  });
  it('gets away if you leave it alone', () => {
    const G = haul();
    run(60);
    expect(G.train === null || G.train!.ph === 'out').toBe(true);
  });
});

it('an ordinary armoured train can still be wrecked', () => {
  const G = story(2);
  G.z = G.L.train!.z;
  startTrain();
  const c = G.train!.cars.at(-1)!;
  for (const p of c.parts) trainPartDown(p);
  expect(c.wreck).toBe(0);
});
