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

test('a computer keeps the messages as they were', async ({ page }) => {
  await fly(page);
  await expect(page.locator('#h-chat')).toBeHidden();
  await expect(page.locator('#h-toasts')).toBeVisible();
});
