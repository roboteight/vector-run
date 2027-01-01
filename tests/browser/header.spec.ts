import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/* The play page has the site's own header: the same links, which never cost you a run */
const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' });
async function open(page: Page, width = 1280, height = 800) {
  await page.setViewportSize({ width, height });
  await page.goto('/play');
  await page.evaluate(() => document.querySelector<HTMLDialogElement>('#news')?.close());
  await expect(page.getByRole('button', { name: /Story mode/ })).toBeVisible();
}
const fly = async (page: Page) => {
  await page.getByRole('button', { name: /Story mode/ }).click();
  await expect(page.locator('#menu')).toBeHidden();
};

test('the same links as the rest of the site, in the same order', async ({ page }) => {
  const links = () => nav(page).locator('.top-nav__list a').evaluateAll((l) => l.map((a) => `${a.textContent} ${a.getAttribute('href')}`));
  await page.goto('/soundtrack');
  const site = await links();
  await open(page);
  expect(await links()).toEqual(site);
  expect(site.length).toBeGreaterThan(6);
});

for (const [width, height] of [[1280, 800], [900, 700], [390, 780], [320, 640]])
  test(`the header is clear of the menus, and nothing scrolls (${width} wide)`, async ({ page }) => {
    await open(page, width, height);
    const bar = (await nav(page).boundingBox())!,
      title = (await page.locator('#mt').boundingBox())!;
    expect(title.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
    for (const sel of ['#vr-top', '#me-top']) {
      const b = (await page.locator(sel).boundingBox())!;
      expect([b.width, b.height]).toEqual([40, 40]);
    }
    /* (your menu stays shut until you open it) */
    await expect(page.locator('#me-list')).toBeHidden();
    expect(await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight])).toEqual([true, true]);
    if (width < 768) {
      const before = (await page.locator('.visor').boundingBox())!;
      await nav(page).getByRole('button', { name: /menu/i }).first().click();
      await expect(nav(page).getByRole('link', { name: 'Game play' })).toBeVisible();
      /* (over the game, which doesn't move) */
      expect((await page.locator('.visor').boundingBox())!.y).toBeCloseTo(before.y, -1);
    }
    expect((await new AxeBuilder({ page }).include('header').analyze()).violations.map((v) => v.id)).toEqual([]);
  });

test('a link pressed while you fly pauses the game; pressed again, it opens beside your run', async ({ page, context }) => {
  await open(page);
  await fly(page);
  const link = nav(page).getByRole('link', { name: 'Soundtrack' });
  await link.click();
  await expect(page.locator('#mt')).toHaveText('Paused');
  expect(new URL(page.url()).pathname).toBe('/play');
  const [beside] = await Promise.all([context.waitForEvent('page'), link.click()]);
  await expect(beside).toHaveURL(/\/soundtrack/);
  await expect(page.locator('#mt')).toHaveText('Paused');
});

test('with no run on, a link simply goes there, from the keyboard too', async ({ page }) => {
  await open(page);
  await nav(page).getByRole('link', { name: 'Soundtrack' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/soundtrack/);
});

test('the header scrolls away with the play page, where it follows you on the rest of the site', async ({ page }) => {
  await open(page);
  await expect(nav(page)).toHaveCSS('position', 'relative');
  await page.goto('/soundtrack');
  await expect(nav(page)).toHaveCSS('position', 'fixed');
});
