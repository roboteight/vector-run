import { accessible, expect, fly, game, shotDown, test, title } from './help';

test('a run starts from the keyboard, and the sector goes by', async ({ page }) => {
  await title(page);
  await page.getByRole('button', { name: /^Story mode/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#menu')).toBeHidden();
  const from = await game(page, (g) => g.z);
  await expect.poll(() => game(page, (g) => g.z), { timeout: 20_000 }).toBeGreaterThan(from + 30);
  expect(await game(page, (g) => g.sector)).toBe(1);
});

test('aiming and firing shoots enemies down, and scores', async ({ page }) => {
  await fly(page, '?sector=1');
  await page.evaluate(() => {
    window.__G().unstop = true;
    setInterval(() => {
      const e = window.__G().en.find((o) => !o.gone && o.type !== 'pu' && o.sx != null && o.z > window.__G().z + 4);
      window.__inp.kFire = !!e;
      if (e) [window.__inp.rx, window.__inp.ry] = [e.sx!, e.sy!];
    }, 16);
  });
  await expect.poll(() => game(page, (g) => g.tly!.hit), { timeout: 35_000 }).toBeGreaterThan(2);
  expect(await game(page, (g) => g.score)).toBeGreaterThan(0);
});

test('Escape pauses, the sector waits, and Resume goes on', async ({ page }) => {
  await fly(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#mt')).toHaveText(/Paused/);
  const at = await game(page, (g) => g.z);
  await page.waitForTimeout(500);
  expect(await game(page, (g) => g.z)).toBe(at);
  await accessible(page, 'pause menu');
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => game(page, (g) => g.z)).toBeGreaterThan(at);
});

test('a hit costs one shield, and the next has to wait', async ({ page }) => {
  await fly(page);
  const [was, now, safe] = await page.evaluate(async () => {
    const { hurt } = await import('/src/game/combat.ts' as string),
      g = window.__G(),
      was = g.shield;
    hurt();
    return [was, g.shield, g.inv];
  });
  expect(now).toBe(was - 1);
  expect(safe).toBeGreaterThan(1);
});

test('out of shields: the run ends, and carries on from the last checkpoint', async ({ page }) => {
  await fly(page, '?sector=3');
  /* (to just short of the first gold gate, and through it) */
  await game(page, (g) => {
    g.z = g.L.flags[0].z - 20;
    g.unstop = true;
  });
  await page.waitForFunction(() => localStorage.getItem('vector-run-checkpoint')?.includes('"sector":3'));
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('vector-run-checkpoint')!));
  await game(page, (g) => {
    g.unstop = false;
    g.pw.inv = 0;
  });
  await shotDown(page);
  const retry = page.getByRole('button', { name: 'Retry from checkpoint' });
  await expect(retry).toBeVisible({ timeout: 10_000 });
  await accessible(page, 'game over');
  await retry.click();
  await expect(page.locator('#menu')).toBeHidden();
  const g = await game(page, (g) => ({ sector: g.sector, z: g.z, shield: g.shield }));
  expect(g.sector).toBe(3);
  expect(g.shield).toBeGreaterThan(0);
  expect(Math.abs(g.z - kept.z)).toBeLessThan(150);
});

test('cheats are off unless asked for', async ({ page }) => {
  await fly(page);
  expect(await game(page, (g) => [!!g.unstop, !!g.tr?.cheat])).toEqual([false, false]);
});
