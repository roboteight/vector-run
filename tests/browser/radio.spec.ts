import { expect, test, type Page } from '@playwright/test';

/* When the radio talks, and when it mustn't. Each clip is counted as it's said (window.__said, in the dev game only) */
type Said = Window & { __said?: string[] };
const said = (page: Page) => page.evaluate(() => (window as Said).__said?.length ?? 0);

/** in a run, with one call being said and another waiting behind it */
async function twoCalls(page: Page) {
  await page.addInitScript(() => localStorage.setItem('vector-run-news', 'seen'));
  await page.goto('/play');
  await page.evaluate(() => document.querySelector<HTMLDialogElement>('#news')?.close());
  await page.getByRole('button', { name: /Story mode/ }).click();
  await page.evaluate(async () => {
    const at = '/src/',
      { radio, radioOff } = await import(/* @vite-ignore */ `${at}ui/radio.ts`),
      { LINES } = await import(/* @vite-ignore */ `${at}audio/lines.ts`);
    radioOff();
    (window as Said).__said = [];
    radio('copilot', LINES['cop-34'], '', true);
    radio('base', LINES['base-63'], '', true);
  });
  await expect.poll(() => said(page)).toBe(1);
}

test('a call still waiting when you leave a run is never heard on the main menu', async ({ page }) => {
  await twoCalls(page);
  await page.evaluate(async () => (await import(/* @vite-ignore */ `${'/src/'}ui/menu.ts`)).titleMenu());
  await page.waitForTimeout(9000);
  expect(await said(page)).toBe(1);
  await expect(page.locator('#h-radio')).toBeHidden();
});

test('a call still waiting when you pause is kept, and heard once you carry on', async ({ page }) => {
  await twoCalls(page);
  await page.evaluate(async () => (await import(/* @vite-ignore */ `${'/src/'}ui/menu.ts`)).pause());
  await page.waitForTimeout(3000);
  expect(await said(page)).toBe(1);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => page.evaluate(() => (window as Said).__said), { timeout: 9000 }).toContain('base-63');
});
