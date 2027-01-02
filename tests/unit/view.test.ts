import { expect, test } from 'vitest';
import { H0, viewFor, W0 } from '../../src/config';

test('a screen the shape of the picture sees just what a computer does', () => {
  expect(viewFor(W0, H0)).toEqual([W0, H0]);
  expect(viewFor(W0 / 2, H0 / 2)).toEqual([W0, H0]);
});
test('any other screen sees at least that, in its own shape', () => {
  for (const [w, h] of [[390, 844], [844, 390], [320, 568], [820, 1180], [1180, 820]]) {
    const [vw, vh] = viewFor(w, h);
    expect(vw).toBeGreaterThanOrEqual(W0);
    expect(vh).toBeGreaterThanOrEqual(H0);
    expect(vw === W0 || vh === H0).toBe(true);
    expect(vw / vh).toBeCloseTo(w / h, 1);
  }
});
