import { accessible, expect, noSideways, test } from './help';

const PAGES = ['/', '/bestiary', '/gameplay', '/instructions', '/soundtrack'];

for (const url of PAGES)
  test.describe(url, () => {
    test('accessible, and fits every width', async ({ page }) => {
      /* (with nothing fading in, or the words would be measured half drawn: some wait until you scroll to them) */
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(url);
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) {
          scrollTo({ top: y, behavior: 'instant' });
          await new Promise((r) => setTimeout(r, 60));
        }
      });
      await expect(page.locator('h1')).toHaveCount(1);
      for (const width of [1280, 820, 390, 320]) {
        await page.setViewportSize({ width, height: 800 });
        await page.waitForTimeout(150);
        await noSideways(page, `${width} wide`);
        await accessible(page, `${width} wide`);
      }
    });

    test('the menu folds behind an icon on a small screen', async ({ page }) => {
      for (const width of [900, 390]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(url);
        const menu = page.getByRole('button', { name: 'Menu', exact: true }),
          links = page.locator('.top-nav__list a');
        await expect(links.first()).toBeHidden();
        /* (an icon to look at; the word is only for screen readers) */
        expect((await menu.boundingBox())!.width).toBeLessThanOrEqual(44);
        await menu.focus();
        await page.keyboard.press('Enter');
        await expect(links.first()).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(links.first()).toBeHidden();
        await expect(menu).toBeFocused();
        /* (and moving on past the header shuts it, so it never covers where you are) */
        await page.keyboard.press('Enter');
        await expect(links.first()).toBeVisible();
        await page.locator('main a:visible, main button:visible').first().focus();
        await expect(links.first()).toBeHidden();
      }
    });

    test('the header stays at the top as you scroll', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(url);
      await page.evaluate(() => scrollTo({ top: 600, behavior: 'instant' }));
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(300);
      expect((await page.locator('.top-nav').boundingBox())!.y).toBe(0);
    });

    test('the links end with How to play, then Soundtrack', async ({ page }) => {
      await page.goto(url);
      expect((await page.locator('.top-nav__list a').allTextContents()).slice(-2)).toEqual(['How to play', 'Soundtrack']);
    });
  });

test('with no script, every page still has its links', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 }, baseURL: 'http://localhost:5291' }),
    page = await context.newPage();
  for (const url of PAGES) {
    await page.goto(url);
    await expect(page.locator('.top-nav__list a').first()).toBeVisible();
  }
  await context.close();
});

test.describe('the Bestiary viewer', () => {
  test('the camera buttons are one row, each with a name and a tooltip', async ({ page }) => {
    await page.goto('/bestiary');
    const keys = page.locator('.cam .key:visible');
    await expect(keys).toHaveCount(9);
    const top = await keys.evaluateAll((l) => new Set(l.map((k) => Math.round(k.getBoundingClientRect().y))).size);
    expect(top).toBe(1);
    await page.getByRole('button', { name: 'Reset camera' }).focus();
    await page.keyboard.press('Tab');
    /* (the last one fades out as this one comes in) */
    await expect(page.getByRole('tooltip').filter({ visible: true })).toHaveText(['Full screen']);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip').filter({ visible: true })).toHaveCount(0);
  });
  test('Save picture is only for large screens', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/bestiary');
    await expect(page.locator('#hg-save')).toBeHidden();
  });
});

test('logged in on a small phone: your picture shows, and the home link keeps its name', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('vector-run-account', JSON.stringify({ tag: 'Ellen Ripley', on: true }));
    localStorage.setItem('vector-run-face', JSON.stringify('data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA='));
  });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await expect(page.locator('.nav .avatar')).toBeVisible();
  await expect(page.locator('.nav').getByRole('link', { name: /Vector Run/i }).first()).toBeVisible();
  await noSideways(page);
});
