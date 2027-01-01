import { describe, expect, it } from 'vitest';
import { END } from '../../src/config';
import { level } from '../../src/level/generate';
import { lockedSeed } from '../../src/level/locked';
import { rng } from '../../src/level/rng';
import { broken } from '../../src/level/rules';

/* (many more layouts: `npm run check:levels`) */
describe('sectors', () => {
  const all = Array.from({ length: END }, (_, i) => i + 1);
  it.each(all)('sector %i, as the game ships it, keeps every level rule', (n) => {
    const seed = lockedSeed(n);
    expect(seed).not.toBeNull();
    expect(broken(level(seed!, n), n)).toEqual([]);
  });
  it.each(all)('sector %i keeps them with other seeds', (n) => {
    for (const seed of [1, 2024, 77777]) expect(broken(level(seed, n), n)).toEqual([]);
  });
  it('the same seed always builds the same sector', () => {
    const plan = () => JSON.stringify(level(42, 5).waves.map((w) => [w.type, w.z, w.offs]));
    expect(plan()).toBe(plan());
  });
  it('enemies come in the order you meet them', () => {
    for (const n of all) {
      const z = level(lockedSeed(n)!, n).waves.map((w) => w.z);
      expect(z).toEqual([...z].sort((a, b) => a - b));
    }
  });
});

describe('seeded random numbers', () => {
  it('repeat for a seed, and stay from 0 up to 1', () => {
    const a = rng(9),
      b = rng(9);
    for (let i = 0; i < 1000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});
