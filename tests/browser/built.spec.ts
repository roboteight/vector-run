import { expect, test } from './help';

/* What gets published: dist/, after `npm run build` */
test.use({ baseURL: 'http://localhost:5291' });

test('the test hooks are left out', async ({ page }) => {
  await page.goto('/play?boss=matriarch&cheat=unstoppable');
  await expect(page.locator('#mb button').first()).toBeAttached();
  expect(await page.evaluate(() => '__G' in window)).toBe(false);
  await expect(page.locator('#mb')).toContainText('Story mode');
});

test('once visited, the game opens and plays with no connection', async ({ page, context }) => {
  await page.goto('/play');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).length))).reduce((a, b) => a + b, 0))).toBeGreaterThan(5);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await page.evaluate(() => document.querySelector<HTMLDialogElement>('#news')!.close());
  await page.getByRole('button', { name: /^Story mode/ }).click();
  await expect(page.locator('#menu')).toBeHidden();
});

test('every page is there', async ({ page }) => {
  for (const url of ['/', '/play', '/vr', '/bestiary', '/gameplay', '/instructions', '/soundtrack', '/site.webmanifest', '/sw.js', '/guns3d.js']) expect((await page.request.get(url)).status(), url).toBe(200);
});
