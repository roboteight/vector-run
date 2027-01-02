import type { Page } from '@playwright/test';
import { accessible, expect, noSideways, test } from './help';

/* (real installing needs a real phone: here the browser's offer is a stand-in) */
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const offered = (page: Page) =>
  page.evaluate(() => {
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => {
        document.body.dataset.asked = 'yes';
        return { outcome: 'accepted' };
      },
    });
    dispatchEvent(e);
  });
const open = async (page: Page, url: string) => {
  /* (the home page's pieces fade in as you reach them, unless you've asked for less motion) */
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url);
  if (url !== '/play') return page.waitForFunction(() => document.querySelector('.nav .login, .nav .avatar'));
  await expect(page.locator('#mb button').first()).toBeVisible();
  await page.evaluate(() => document.querySelector<HTMLDialogElement>('#news')!.close());
};

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  for (const url of ['/', '/play']) {
    test(`${url} offers to install the game, and asks the browser to`, async ({ page }) => {
      await open(page, url);
      const bar = page.getByRole('region', { name: 'Install Vector Run' });
      await expect(bar).toBeHidden();
      await offered(page);
      await expect(bar).toBeVisible();
      await accessible(page, 'with the offer');
      await noSideways(page);
      await bar.getByRole('button', { name: 'Install' }).tap();
      await expect(page.locator('body')).toHaveAttribute('data-asked', 'yes');
      await expect(bar).toBeHidden();
    });
    test(`${url}: Not now is remembered`, async ({ page }) => {
      await open(page, url);
      await offered(page);
      await page.getByRole('button', { name: 'Not now' }).tap();
      await open(page, url);
      await offered(page);
      await expect(page.getByRole('region', { name: 'Install Vector Run' })).toBeHidden();
      if (url === '/play') await expect(page.locator('#mb').getByRole('button', { name: 'Install' })).toBeVisible();
    });
  }
  test('the offer waits for the cookie choice', async ({ page }) => {
    await open(page, '/');
    await offered(page);
    await page.evaluate(() => (window as unknown as { __consent: () => void }).__consent());
    const bar = page.getByRole('region', { name: 'Install Vector Run' });
    await expect(bar).toBeHidden();
    await page.getByRole('button', { name: 'Decline' }).tap();
    await expect(bar).toBeVisible();
  });
  test('the offer is never over a run', async ({ page }) => {
    await open(page, '/play');
    await offered(page);
    await page.locator('#mb button').first().tap();
    await expect(page.locator('#menu')).toBeHidden();
    await expect(page.locator('.install')).toBeHidden();
  });
});
test.describe('on an iPhone', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, userAgent: IPHONE });
  for (const url of ['/', '/play'])
    test(`${url} says how to install it, as the browser never offers`, async ({ page }) => {
      await open(page, url);
      const bar = page.getByRole('region', { name: 'Install Vector Run' });
      await bar.getByRole('button', { name: 'Install' }).tap();
      await expect(bar).toContainText('Add to Home Screen');
      await accessible(page, 'with the steps');
      await noSideways(page);
      await bar.getByRole('button', { name: 'Got it' }).tap();
      await expect(bar).toBeHidden();
    });
});
test('on a computer there is no bar, just a button in the menu, gone once installed', async ({ page }) => {
  await open(page, '/play');
  const b = page.locator('#mb').getByRole('button', { name: 'Install' });
  await expect(b).toBeHidden();
  await offered(page);
  await expect(b).toBeVisible();
  await expect(page.locator('.install')).toBeHidden();
  await page.evaluate(() => dispatchEvent(new Event('appinstalled')));
  await expect(b).toBeHidden();
});
