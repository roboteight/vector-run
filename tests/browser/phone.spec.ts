import type { Page } from '@playwright/test';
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

/** a finger put down at a place on the pad, slid by dx, held there for ms, and lifted; and where that leaves your aim */
const thumb = async (page: Page) => {
  const pad = page.getByRole('group', { name: 'Aim', exact: true }),
    box = (await pad.boundingBox())!;
  return {
    aim: () => page.evaluate(() => [window.__inp.rx, window.__inp.ry]),
    finger: (fx: number, fy: number, dx: number, ms: number) =>
      pad.evaluate(
        async (el, [x, y, dx, ms]) => {
          const on = document.elementFromPoint(x, y) ?? el,
            at = (type: string, x: number) => on.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: x, clientY: y }));
          el.setPointerCapture = () => {};
          at('pointerdown', x);
          if (dx) at('pointermove', x + dx);
          await new Promise((r) => setTimeout(r, ms));
          at('pointerup', x + dx);
        },
        [box.x + box.width * fx, box.y + box.height * fy, dx, ms],
      ),
  };
};

test.describe('the aiming pad', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  test('as a trackpad, follows even a tiny slide, and a tap nudges or centres your aim', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('vector-run-settings', JSON.stringify({ pad: 'slide' })));
    await fly(page, '?cheat=unstoppable');
    const { aim, finger } = await thumb(page);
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
    for (const name of ['Aim up', 'Aim right', 'Aim down', 'Aim left', 'Centre your aim']) await expect(page.getByRole('button', { name })).toBeVisible();
  });
  test('starts as a joystick: held, your aim keeps moving, further out is faster, and let go, it stops', async ({ page }) => {
    await fly(page, '?cheat=unstoppable');
    const { aim, finger } = await thumb(page);
    await finger(0.5, 0.5, 0, 20);
    const mid = await aim();
    await finger(0.5, 0.5, 20, 300);
    const near = await aim();
    await finger(0.5, 0.5, 0, 20);
    expect(await aim(), 'a tap in the middle').toEqual(mid);
    await finger(0.5, 0.5, -60, 300);
    const far = await aim();
    expect(near[0], 'to the right').toBeGreaterThan(mid[0] + 15);
    expect(mid[0] - far[0], 'further out, to the left').toBeGreaterThan((near[0] - mid[0]) * 1.4);
    await page.waitForTimeout(200);
    expect(await aim(), 'let go').toEqual(far);
    await finger(0.5, 0.15, 0, 20);
    expect((await aim())[1], 'an arrow still nudges').toBeLessThan(far[1]);
  });
  test('Options changes it there and then, and remembers', async ({ page }) => {
    await fly(page, '?cheat=unstoppable');
    const isStick = () => page.locator('#pad').evaluate((e) => 'joystick' in (e as HTMLElement).dataset);
    expect(await isStick()).toBe(true);
    await page.evaluate(() => {
      const o = document.querySelector<HTMLSelectElement>('#o-pad')!;
      o.value = 'slide';
      o.dispatchEvent(new Event('change'));
    });
    expect(await isStick()).toBe(false);
    const { aim, finger } = await thumb(page);
    await finger(0.5, 0.5, 0, 20);
    const was = await aim();
    await finger(0.5, 0.5, 12, 30);
    const now = await aim();
    await page.waitForTimeout(200);
    expect(now[0]).toBeGreaterThan(was[0]);
    await fly(page, '?cheat=unstoppable');
    expect(await isStick()).toBe(false);
  });
});

test('a computer keeps the messages as they were', async ({ page }) => {
  await fly(page);
  await expect(page.locator('#h-chat')).toBeHidden();
  await expect(page.locator('#h-toasts')).toBeVisible();
});

/* (Chris, 2027-01-01: on a phone the game fills the window, even with the buttons over it; and the buttons are small, with icons) */
const NAMES = ['Dodge', /^Deflector/, /^Satellite/, /^Airstrike/, 'Swap special weapon', /^Special|fire special/, /^Nova/, 'Options', 'Barrel roll left', 'Barrel roll right', 'Fire'];
for (const [width, height] of [[390, 780], [320, 568], [844, 390], [667, 375], [820, 1180]])
  test.describe(`a touch screen ${width} by ${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true });
    test('the game fills it, with every button on it and none over another', async ({ page }) => {
      await fly(page, '?cheat=unstoppable');
      const pic = (await page.locator('.screen > canvas').first().boundingBox())!;
      expect([pic.x, pic.y, Math.round(pic.width), Math.round(pic.height)]).toEqual([0, 0, width, height]);
      await expect(page.locator('header').first()).toBeHidden();
      /* (nothing stretched: the picture is drawn in the shape of the screen) */
      const drawn = await page.locator('.screen > canvas').first().evaluate((c: HTMLCanvasElement) => c.width / c.height);
      expect(Math.abs(drawn / (width / height) - 1)).toBeLessThan(0.01);
      const boxes = [{ name: 'Aim', ...(await page.getByRole('group', { name: 'Aim', exact: true }).boundingBox())! }];
      for (const name of NAMES) boxes.push({ name: String(name), ...(await page.locator('#hud').getByRole('button', { name }).first().boundingBox())! });
      for (const [i, a] of boxes.entries()) {
        expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= width && a.y + a.height <= height, `${a.name} is on the screen`).toBe(true);
        expect(Math.min(a.width, a.height), `${a.name} is big enough to tap`).toBeGreaterThanOrEqual(32);
        /* (they're all round) */
        for (const b of boxes.slice(i + 1)) expect(Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2), `${a.name} and ${b.name}`).toBeGreaterThanOrEqual((a.width + b.width) / 2 - 1);
      }
      /* (with a boss's words up, the readouts take two lines on a narrow phone) */
      await page.evaluate(() => (document.querySelector('#h-pw')!.textContent = 'Circling it · Unstoppable'));
      const gear = (await page.locator('#gear').boundingBox())!,
        rows = await page.locator('#h-sector, #h-score, #h-pw, #h-gun').evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map(({ right, bottom }) => ({ right, bottom })));
      for (const r of rows) expect(gear.y >= r.bottom - 1 || gear.x >= r.right - 1, 'the gear is clear of the readouts').toBe(true);
      for (const id of ['dodge', 'defl', 'sat', 'air', 'spsw', 'spec', 'bomb']) {
        expect((await page.locator('#' + id).boundingBox())!.width, `${id} is small`).toBeLessThanOrEqual(46);
        await expect(page.locator(`#${id} .ic`)).toBeVisible();
      }
      await accessible(page, 'with the icon buttons');
    });
  });
test.describe('a phone turned round', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  test('keeps filling the screen, with your aim where it was', async ({ page }) => {
    await fly(page, '?cheat=unstoppable');
    const share = () =>
      page.evaluate(async () => {
        const c = await import(/* @vite-ignore */ `${'/src/'}config.ts`);
        return [window.__inp.rx / c.W, window.__inp.ry / c.H, c.W / c.H].map((v) => Math.round(v * 20) / 20);
      });
    expect(await share()).toEqual([0.5, 0.5, 0.5]);
    await page.setViewportSize({ width: 780, height: 390 });
    await expect.poll(share).toEqual([0.5, 0.5, 2]);
  });
});
test('a computer keeps its picture, and its buttons their names', async ({ page }) => {
  await fly(page);
  await expect(page.locator('#dodge')).toHaveText('Dodge');
  await expect(page.locator('#sat')).toHaveText(/^Satellite ×\d$/);
  await expect(page.locator('#dodge .ic')).toBeHidden();
  const drawn = await page.locator('.screen > canvas').first().evaluate((c: HTMLCanvasElement) => c.width / c.height);
  expect(drawn).toBeCloseTo(12 / 7, 1);
});

/* (Chris, 2027-01-02: the trophy card was covered by the messages, and your shields were on screen twice) */
for (const [width, height, touch] of [[1280, 800, false], [1920, 1080, false], [760, 700, false], [390, 780, true], [320, 568, true], [844, 390, true]] as const)
  test.describe(`the readouts at ${width} by ${height}${touch ? ', touch' : ''}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    test('a trophy is clear of every message, and the messages are on the left, clear of Options', async ({ page }) => {
      /* (no trophies with a cheat on) */
      await fly(page, '?sector=1');
      await page.evaluate(async () => {
        const { radio } = await import('/src/ui/radio.ts' as string),
          { T } = await import('/src/game/trophies.ts' as string),
          { toast } = await import('/src/ui/toasts.ts' as string);
        radio('base', 'Base to Guard Vector One, good work.', 'There is plenty more of them where that came from.', 'now');
        for (const t of ['Extra: Shoot down every segment of a neon worm', 'Lower path', 'Bonus path!']) toast(t, '#ffd23d', 9);
        T.train();
      });
      await expect(page.locator('#h-trophy')).toBeVisible();
      await page.waitForTimeout(700);
      const box = (q: string) => page.locator(q).evaluateAll((l) => l.filter((e) => (e as HTMLElement).checkVisibility() && e.getBoundingClientRect().width > 0).map((e) => (({ x, y, right, bottom }) => ({ x, y, right, bottom }))(e.getBoundingClientRect()))),
        [card] = await box('#h-trophy'),
        [gear] = await box('#gear'),
        words = await box('#h-radio, #h-toasts .toast, #h-chat-line, #h-chat, #h-chat-list, #h-gun, #h-score'),
        clash = (a: typeof card, b: typeof card) => a.x < b.right - 1 && b.x < a.right - 1 && a.y < b.bottom - 1 && b.y < a.bottom - 1;
      expect(words.length).toBeGreaterThan(3);
      expect(words.filter((w) => clash(w, card))).toEqual([]);
      expect([card, ...words].filter((w) => clash(w, gear))).toEqual([]);
      const [column] = await box('#h-left');
      expect(column.x).toBeLessThan(width / 3);
      expect(card.x >= 0 && card.right <= width).toBe(true);
    });
    test('however many messages there are, they stop above your shields', async ({ page }) => {
      await fly(page, '?sector=1');
      await page.evaluate(async () => {
        const { radio } = await import('/src/ui/radio.ts' as string),
          { T } = await import('/src/game/trophies.ts' as string),
          { toast } = await import('/src/ui/toasts.ts' as string);
        radio('base', 'Base to Guard Vector One, good work.', 'There is plenty more of them where that came from.', 'now');
        /* (a short one beside long ones: the next must not show past the end of it) */
        for (let i = 0; i < 6; i++) toast(i % 2 ? `Path ${i}` : `Extra: Shoot down every segment of neon worm ${i}`, '#ffd23d', 9);
        T.train();
      });
      await expect(page.locator('#h-trophy')).toBeVisible();
      await page.waitForTimeout(700);
      const { foot, top } = await page.evaluate(() => ({
        foot: document.querySelector('#h-left')!.getBoundingClientRect().bottom,
        /* (they're drawn just above the buttons: render/shields.ts. On its side, a phone has its buttons at the top, and they're at the foot) */
        top: Math.min(...[document.querySelector('.btns.l')!.getBoundingClientRect().top, document.querySelector('.screen > canvas')!.getBoundingClientRect().bottom].filter((y) => y > innerHeight * 0.3)) - 31,
      }));
      expect(foot).toBeLessThanOrEqual(top);
      /* (and not far short of it while lines are waiting for room) */
      if (!touch) expect(await page.locator('#h-toasts .toast').evaluateAll((l) => l.filter((e) => e.getBoundingClientRect().right <= document.querySelector('#h-left')!.getBoundingClientRect().right + 1).length)).toBeGreaterThan(0);
      /* and no line is cut through */
      const cut = await page.evaluate(() => {
        const b = document.querySelector('#h-toasts')!.getBoundingClientRect();
        return [...document.querySelectorAll('#h-toasts .toast')]
          .map((e) => e.getBoundingClientRect())
          .filter((r) => r.left < b.right - 1 && r.top < b.bottom - 1 && (r.bottom > b.bottom + 1 || r.right > b.right + 1)).length;
      });
      expect(cut).toBe(0);
      const squashed = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#h-toasts .toast')].filter((e) => e.scrollHeight > e.clientHeight + 3).length);
      expect(squashed).toBe(0);
    });
    test('your shields are on screen once, and still read out', async ({ page }) => {
      await fly(page, '?sector=1');
      await expect(page.locator('#hud .pips')).toHaveCount(0);
      /* (the one left is for screen readers alone) */
      const seen = await page.locator('#hud :text("Shield")').evaluateAll((l) => l.filter((e) => e.children.length === 0 && /^Shield \d/.test(e.textContent!) && e.getBoundingClientRect().width > 2).length);
      expect(seen).toBe(0);
      const said = page.locator('#h-shield-t'),
        before = await said.textContent();
      expect(before).toMatch(/^Shield \d of 5$/);
      await page.evaluate(async () => (await import('/src/game/combat.ts' as string)).hurt());
      await expect(said).not.toHaveText(before!);
    });
  });
