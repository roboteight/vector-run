import { readFileSync } from 'node:fs';
import { beforeEach, expect, test, vi } from 'vitest';
import { track } from '../../src/analytics';

vi.mock('../../src/analytics', () => ({ track: vi.fn() }));
const as = async (app: boolean) => {
  vi.resetModules();
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: app && q.includes('standalone') }));
  (await import('../../src/install')).initInstall();
};
beforeEach(() => void vi.mocked(track).mockClear());

test('installing it is counted, once', async () => {
  await as(false);
  expect(track).not.toHaveBeenCalled();
  dispatchEvent(new Event('appinstalled'));
  expect(vi.mocked(track).mock.calls).toEqual([['app_installed']]);
});
test('opening it as an app is counted', async () => {
  await as(true);
  expect(vi.mocked(track).mock.calls).toEqual([['app_open']]);
});
/* (anything counted before analytics starts is lost) */
test.each(['src/main.ts', 'src/site/main.ts'])('%s starts analytics before the install offer', (f) => {
  const code = readFileSync(f, 'utf8');
  expect(code.indexOf('\ninitAnalytics(')).toBeGreaterThan(0);
  expect(code.indexOf('\ninitInstall(')).toBeGreaterThan(code.indexOf('\ninitAnalytics('));
});
