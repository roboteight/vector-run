import { accessible, expect, noSideways, test, title } from './help';

const open = (page: import('@playwright/test').Page, a: string) => page.evaluate(async (a) => (await import('/src/ui/menu.ts' as string)).act(a), a);
const SIZES = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 780 }, 'small phone': { width: 320, height: 640 }, 'phone on its side': { width: 844, height: 390 } };

for (const [size, viewport] of Object.entries(SIZES))
  test.describe(size, () => {
    test.use({ viewport });
    test('every menu is accessible and fits', async ({ page }) => {
      await title(page);
      await accessible(page, 'title');
      await noSideways(page, 'title');
      for (const a of ['opts', 'trophies', 'levels', 'account']) {
        await open(page, a);
        await page.waitForTimeout(350);
        await accessible(page, a);
        await noSideways(page, a);
        await open(page, 'back');
      }
    });
  });

test('an option is still set after a reload', async ({ page }) => {
  await title(page);
  await open(page, 'opts');
  const radar = page.locator('#o-radar'),
    was = await radar.isChecked();
  await radar.focus();
  await page.keyboard.press('Space');
  await expect(radar).toBeChecked({ checked: !was });
  await title(page);
  await expect(page.locator('#o-radar')).toBeChecked({ checked: !was });
});

test('a dropdown works from the keyboard, and Escape closes only the list', async ({ page }) => {
  await title(page);
  await open(page, 'opts');
  const box = page.locator('.o-sel', { has: page.locator('#o-speed') }),
    list = box.getByRole('listbox');
  await box.locator('.picker__button').focus();
  await page.keyboard.press('ArrowDown');
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(page.locator('#mt')).toHaveText('Options');
  const was = await page.locator('#o-speed').inputValue();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  expect(await page.locator('#o-speed').inputValue()).not.toBe(was);
});

test("every switch's knob sits in the middle", async ({ page }) => {
  await title(page);
  await open(page, 'opts');
  const off = await page.locator('.switch:visible').evaluateAll((l) =>
    l.map((w) => {
      const a = w.getBoundingClientRect(),
        b = w.querySelector('.key')!.getBoundingClientRect();
      return Math.abs(a.y + a.height / 2 - b.y - b.height / 2);
    }),
  );
  expect(off.length).toBeGreaterThan(10);
  expect(Math.max(...off)).toBeLessThan(0.6);
});

test('less movement is on when the device asks for it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await title(page);
  await expect(page.locator('#o-calm')).toBeChecked();
});

test('the music download shows how far it has got, and the loading bar goes once the menu is ready', async ({ page }) => {
  await title(page);
  await expect(page.locator('#m-load')).toHaveCount(0);
  await page.getByRole('button', { name: 'Options', exact: true }).first().click();
  const news = (music: object) => page.evaluate((music) => void navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { music } })), music),
    bar = page.getByRole('progressbar', { name: 'Music download' });
  await expect(bar).toBeHidden();
  await news({ n: 5, of: 20 });
  await expect(bar).toBeVisible();
  expect(await bar.evaluate((b: HTMLProgressElement) => b.value / b.max)).toBe(0.25);
  await news({ n: 20, of: 20 });
  await expect(bar).toBeHidden();
  await expect(page.getByText('All the music is saved for offline play.').first()).toBeVisible();
});

for (const [size, viewport] of Object.entries(SIZES))
  test(`a line keeps the bottom row apart from the rest (${size})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await title(page);
    const box = async (sel: string) => (await page.locator(sel).boundingBox())!,
      line = await box('#mb hr'),
      above = await box('.row.quiet'),
      below = await box('.row.foot-l');
    await expect(page.locator('#mb hr')).toHaveCount(1);
    expect(line.y).toBeGreaterThan(above.y + above.height);
    expect(line.y).toBeLessThan(below.y);
    expect(line.width).toBeGreaterThanOrEqual(above.width - 1);
  });

/* (Chris, in the headset: with a run saved, nothing said how to start a new one. The headset draws the same buttons, from menuNow) */
test('with a run to go on with, the menu still has a button that starts a new one', async ({ page }) => {
  await title(page);
  await expect(page.getByRole('button', { name: /^Story mode/ })).toBeVisible();
  const said = await page.evaluate(async () => {
    const path = '/src/',
      menu = await import(/* @vite-ignore */ `${path}ui/menu.ts`),
      { saved } = await import(/* @vite-ignore */ `${path}state.ts`);
    saved.sector = 5;
    menu.titleMenu();
    return menu.menuNow.btns.map((b: [string, string]) => b[0]);
  });
  expect(said).toContain('New story run');
  expect(said.some((s: string) => s.startsWith('Continue'))).toBe(true);
  await page.getByRole('button', { name: /^New story run/ }).click();
  await expect(page.locator('#menu')).toBeHidden();
  expect(await page.evaluate(() => window.__G().sector)).toBe(1);
});
