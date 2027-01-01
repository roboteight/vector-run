import { accessible, expect, fly, test } from './help';

for (const [how, viewport] of Object.entries({ upright: { width: 390, height: 780 }, 'on its side': { width: 844, height: 390 } }))
  test.describe(`a phone ${how}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });
    test('messages come one line at a time, and the chat button brings them back', async ({ page }) => {
      await fly(page, '?cheat=unstoppable');
      await page.evaluate(async () => {
        const { radio } = await import('/src/ui/radio.ts' as string);
        radio('base', 'The Kraken is dead ahead!', 'Guard Vector One, take out its arms before it can signal the satellite. All of them.', 'now');
      });
      const line = page.locator('#h-chat-line'),
        button = page.getByRole('button', { name: 'Last messages' });
      await expect(line).toBeVisible();
      expect((await line.boundingBox())!.height).toBeLessThan(30);
      expect(await line.evaluate((e) => e.scrollWidth - e.clientWidth), 'nothing cut off').toBeLessThanOrEqual(0);
      await expect(page.locator('#h-radio')).toBeHidden();
      await expect(page.locator('#h-toasts')).toBeHidden();
      await button.tap();
      await expect(page.locator('#h-chat-list')).toBeVisible();
      /* (read there and then, before the sector has anything else to say) */
      const last = await page.evaluate(async () => {
        const { radio } = await import('/src/ui/radio.ts' as string);
        radio('base', 'Nightfall is charging!', 'Shoot off the dish, and then the antennas beside it.', 'now');
        return document.querySelector('#h-chat-list li:last-child')!.textContent;
      });
      expect(last).toBe('Base: Nightfall is charging! Shoot off the dish, and then the antennas beside it.');
      await accessible(page, 'with the messages open');
      await button.tap();
      await expect(page.locator('#h-chat-list')).toBeHidden();
    });
  });

test.describe('the aiming pad', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  test('follows even a tiny slide, and a tap nudges or centres your aim', async ({ page }) => {
    await fly(page, '?cheat=unstoppable');
    const pad = page.getByRole('group', { name: 'Aim', exact: true }),
      box = (await pad.boundingBox())!,
      aim = () => page.evaluate(() => [window.__inp.rx, window.__inp.ry]),
      /* (a finger put down at a place on the pad, slid by dx over ms, and lifted) */
      finger = (fx: number, fy: number, dx: number, ms: number) =>
        pad.evaluate(
          async (el, [x, y, dx, ms]) => {
            const at = (type: string, x: number) => (document.elementFromPoint(x, y) ?? el).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: x, clientY: y }));
            el.setPointerCapture = () => {};
            at('pointerdown', x);
            if (dx) at('pointermove', x + dx);
            await new Promise((r) => setTimeout(r, ms));
            at('pointerup', x + dx);
          },
          [box.x + box.width * fx, box.y + box.height * fy, dx, ms],
        );
    await finger(0.5, 0.5, 0, 20);
    const mid = await aim();
    await finger(0.5, 0.5, 3, 400);
    const slid = await aim();
    expect(slid[0], 'three pixels count').toBeGreaterThan(mid[0]);
    await finger(0.85, 0.5, 0, 20);
    const nudged = await aim();
    expect(nudged[0], 'the right arrow').toBeGreaterThan(slid[0] + 10);
    await finger(0.5, 0.15, 0, 20);
    expect((await aim())[1], 'the up arrow').toBeLessThan(nudged[1]);
    await finger(0.5, 0.5, 0, 20);
    expect(await aim(), 'the middle').toEqual(mid);
    for (const name of ['Aim up', 'Aim right', 'Aim down', 'Aim left']) await expect(page.getByRole('button', { name })).toBeVisible();
  });
});

test('a computer keeps the messages as they were', async ({ page }) => {
  await fly(page);
  await expect(page.locator('#h-chat')).toBeHidden();
  await expect(page.locator('#h-toasts')).toBeVisible();
});
