import { AxeBuilder } from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';
import { cover } from '../coverage.mjs';
import type { Game } from '../../src/types';

declare global {
  interface Window {
    __G: () => Game;
    __inp: { rx: number; ry: number; kFire: boolean };
  }
}

/** every test fails if the page throws an error, whatever else it checks */
export const test = base.extend<{ quiet: void }>({
  quiet: [
    async ({ page }, use) => {
      const wrong: string[] = [];
      page.on('pageerror', (e) => wrong.push(e.message));
      /* (no accounts server here, and nothing leaves this machine) */
      await page.route(/\/api\/|accounts\.google\.com|googletagmanager|google-analytics|fonts\.g/, (r) => r.abort());
      const count = process.env.COVERAGE && (await page.coverage.startJSCoverage({ resetOnNavigation: false }), true);
      await use();
      if (count) await cover(await page.coverage.stopJSCoverage());
      expect(wrong, 'errors on the page').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** WCAG 2.2 AA, every rule on */
export async function accessible(page: Page, what = '') {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`), what).toEqual([]);
}
export const noSideways = async (page: Page, what = '') => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), what).toBeLessThanOrEqual(0);

/** open the game's title menu, with What's new out of the way */
export async function title(page: Page, query = '') {
  await page.goto(`/play${query}`);
  await expect(page.locator('#mb button').first()).toBeVisible();
  await page.evaluate(() => document.querySelector<HTMLDialogElement>('#news')!.close());
}
/** start flying: whatever the menu's first choice is */
export async function fly(page: Page, query = '') {
  await title(page, query);
  await page.locator('#mb button').first().click();
  await expect(page.locator('#menu')).toBeHidden();
  await page.waitForFunction(() => window.__G()?.live);
}
export const game = <T>(page: Page, f: (g: Game) => T) => page.evaluate(`(${f})(window.__G())`) as Promise<T>;
/** lose every shield, one hit at a time, the way the game does */
export const shotDown = (page: Page) =>
  page.evaluate(async () => {
    const { hurt } = await import(/* @vite-ignore */ '/src/game/combat.ts' as string);
    for (let i = 0; i < 12 && window.__G().shield > 0; i++) hurt();
  });
/** let this many seconds of the game go by, without waiting for them: each step is the game's own, drawing and all */
export const pass = (page: Page, secs: number) =>
  page.evaluate(async (secs) => {
    const { step } = await import(/* @vite-ignore */ '/src/loop.ts' as string);
    let now = performance.now();
    for (let i = 0; i < secs * 30; i++) {
      step((now += 1000 / 30));
      /* (let the page breathe) */
      if (i % 30 === 29) await new Promise((r) => setTimeout(r));
    }
  }, secs);
/** fight the boss for this many seconds: answer its prompt if it has one, then aim at whatever part of it can be seen, and shoot.
    Gives back what was chosen, and its health before and at the end (0: beaten) */
export const fight = (page: Page, how: 'free' | 'ring', secs: number) =>
  page.evaluate(
    async ([how, secs]) => {
      const { step } = await import(/* @vite-ignore */ '/src/loop.ts' as string),
        { bossLeft } = await import(/* @vite-ignore */ '/src/game/boss.ts' as string),
        from: number = bossLeft();
      let now = performance.now(),
        chose = '';
      for (let i = 0; i < secs * 30 && window.__G().boss; i++) {
        const g = window.__G(),
          b = g.boss!;
        /* (the prompt ignores a press in its first moment) */
        if (g.af?.ph === 'offer' && i > 40 && !chose) {
          document.querySelector<HTMLButtonElement>(how === 'free' ? '#dfo-join' : '#dfo-stay')!.click();
          chose = how;
        }
        const at = [...b.segs, b.core]
          .filter((s) => !s.gone && s.sx != null && s.cz! > 0 && s.sx > 0 && s.sx < innerWidth && s.sy! > 0 && s.sy! < innerHeight)
          .sort((a, c) => a.cz! - c.cz!)[0];
        /* (let go now and then, so the guns cool) */
        window.__inp.kFire = !!at && i % 90 < 60;
        if (at) [window.__inp.rx, window.__inp.ry] = [at.sx!, at.sy!];
        step((now += 1000 / 30));
        if (i % 30 === 29) await new Promise((r) => setTimeout(r));
      }
      return { chose, from, left: window.__G().boss ? (bossLeft() as number) : 0 };
    },
    [how, secs] as const,
  );
