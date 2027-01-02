import type { Page } from '@playwright/test';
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

/** how much of a bar's height is filled near its left end, as the player sees it */
const filled = async (page: Page, sel: string) => {
  const shot = (await page.locator(sel).screenshot()).toString('base64');
  return page.evaluate(async (b64) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob()),
      c = new OffscreenCanvas(img.width, img.height).getContext('2d')!;
    c.drawImage(img, 0, 0);
    const lit = (x: number) => {
      const d = c.getImageData(x, 0, 1, img.height).data;
      return [...Array(img.height).keys()].map((y) => d[y * 4] + d[y * 4 + 1] + d[y * 4 + 2]);
    };
    const on = lit(Math.round(img.width * 0.2)),
      off = lit(Math.round(img.width * 0.9));
    return on.filter((v, y) => v - off[y] > 120).length / img.height;
  }, shot);
};
test("the boss's and the cannon's bars have names, and fill their whole height", async ({ page }) => {
  await fly(page, '?cheat=unstoppable');
  await page.evaluate(() => {
    /* (stop the game's loop, so it doesn't set them back, and hide the picture behind them) */
    window.requestAnimationFrame = () => 0;
    document.querySelector<HTMLElement>('#h-bossw')!.hidden = false;
    for (const s of ['#h-boss', '#h-chg']) {
      const m = document.querySelector<HTMLMeterElement>(s)!;
      m.value = m.max * 0.5;
    }
  });
  await expect(page.getByRole('meter', { name: /health/ })).toBeVisible();
  await expect(page.getByRole('meter', { name: 'Cannon charge' })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Sector progress' })).toBeVisible();
  /* (its edge, a pixel above and below, isn't filled; half-filled, as a browser's own layout has it, would be about a third) */
  expect(await filled(page, '#h-boss')).toBeGreaterThan(0.6);
  expect(await filled(page, '#h-chg')).toBeGreaterThan(0.75);
});

/* (Chris's War Machine: its words ran under the radio box, and off both sides of an upright phone) */
for (const [what, width, height, touch] of [
  ['a computer', 1280, 800, false],
  ['a small window', 900, 620, false],
  ['a narrow window', 640, 700, false],
  ['a phone upright', 390, 780, true],
  ['a phone on its side', 780, 390, true],
  ['a small phone on its side', 667, 375, true],
] as const)
  test.describe(`a boss's words on ${what}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    test('are all on the screen, with nothing over them', async ({ page }) => {
      await fly(page, '?cheat=unstoppable');
      await page.evaluate(async () => {
        const { radio } = await import('/src/ui/radio.ts' as string);
        radio('base', 'Nightfall is charging!', 'Shoot off the dish, and then the antennas beside it.', 'now');
      });
      await page.waitForTimeout(300);
      const over = await page.evaluate(() => {
        window.requestAnimationFrame = () => 0;
        document.querySelector<HTMLElement>('#h-bossw')!.hidden = false;
        document.querySelector('#h-boss-t')!.textContent = 'War Machine · stamping: slip between the rocks';
        /* (the words themselves, not the row they're in) */
        const r = document.createRange();
        r.selectNodeContents(document.querySelector('#h-boss-t')!);
        const a = r.getBoundingClientRect(),
          bar = document.querySelector('#h-boss')!.getBoundingClientRect(),
          s = document.querySelector('.screen')!.getBoundingClientRect(),
          out = [a, bar].some((q) => q.left < s.left || q.right > s.right) ? ['the edge of the screen'] : [];
        for (const e of document.querySelectorAll<HTMLElement>('#hud > span, #hud button, #h-radio, #h-toasts > *, #h-chat-line')) {
          const q = e.getBoundingClientRect();
          if (e.offsetParent && q.width > 1 && q.height > 1 && [a, bar].some((w) => q.left < w.right && q.right > w.left && q.top < w.bottom && q.bottom > w.top)) out.push(e.id || e.className);
        }
        return out;
      });
      expect(over).toEqual([]);
      /* (and every button's name fits inside it) */
      if (!touch) expect(await page.evaluate(() => [...document.querySelectorAll('.btns button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.id))).toEqual([]);
    });
  });

/* (Chris: told to lean left or right, nothing happened. Pointing right at the edge put the mouse on a round roll button, which stopped it steering) */
test.describe('pointing at the edge to lean or cross', () => {
  for (const [what, side] of [
    ['right', 1],
    ['left', -1],
  ] as const)
    test(`steers ${what}, even over the barrel roll button`, async ({ page }) => {
      await fly(page, '?cheat=unstoppable');
      const q = (await page.locator('.screen').boundingBox())!;
      await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2);
      const roll = page.locator(side < 0 ? '#roll-l' : '#roll-r'),
        b = (await roll.boundingBox())!;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
      const aim = await page.evaluate(async () => {
        const s = await import('/src/state.ts' as string),
          c = await import('/src/config.ts' as string);
        return s.aimX() / c.W;
      });
      if (side > 0) expect(aim).toBeGreaterThan(0.8);
      else expect(aim).toBeLessThan(0.2);
    });
  test('moving down to another button still doesn’t steer', async ({ page }) => {
    await fly(page, '?cheat=unstoppable');
    const q = (await page.locator('.screen').boundingBox())!,
      b = (await page.locator('#bomb').boundingBox())!;
    await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
    expect(await page.evaluate(async () => (await import('/src/state.ts' as string)).aimX() / (await import('/src/config.ts' as string)).W)).toBe(0.5);
  });
});

test('in the VR view, pointing to one side crosses into the next street, wherever the mouse was left', async ({ page }) => {
  await fly(page, '?sector=4&cheat=unstoppable');
  const from = await page.evaluate(async () => {
    const G = window.__G(),
      t = await import('/src/level/track.ts' as string),
      h = G.L.hops!.find((q) => !q.valley && !q.fall)!;
    G.L.waves = [];
    G.en.length = 0;
    G.z = h.z - G.v * 5;
    (await import('/src/vr/vr.ts' as string)).preview();
    const { inp } = await import('/src/state.ts' as string),
      { W } = await import('/src/config.ts' as string);
    inp.over = true;
    inp.rx = W * 0.9;
    return { at: h.z, far: h.z + h.len, x: t.X(h.z + h.len) as number };
  });
  await expect.poll(() => page.evaluate((z) => window.__G().L.hops!.find((h) => h.z === z)?.s, from.at), { timeout: 20000 }).toBe(1);
  await expect.poll(() => page.evaluate(async (z) => (await import('/src/level/track.ts' as string)).X(z), from.far)).toBeGreaterThan(from.x + 40);
});

/* (Chris, in the headset: the worm's health bar stayed behind it) */
test.describe("in the VR view, a boss's health bar is over it, never inside or behind it", () => {
  for (const kind of ['devourer', 'bastion', 'leviathan'])
    test(kind, async ({ page }) => {
      await fly(page, `?boss=${kind}&cheat=unstoppable`);
      await page.evaluate(async () => (await import('/src/vr/vr.ts' as string)).preview());
      await page.waitForFunction(
        () => {
          if (window.__G().af?.ph === 'offer') document.querySelector<HTMLButtonElement>('#dfo-stay')!.click();
          return window.__G().boss?.phase === 'fight' && window.__G().boss!.t > 1.5;
        },
        null,
        { timeout: 60_000, polling: 250 },
      );
      for (let i = 0; i < 4; i++) {
        const hid = await page.evaluate(async () => {
          const { meters } = await import('/src/render/meters.ts' as string),
            { rec } = await import('/src/render/record.ts' as string),
            [x, y, z] = meters(true).find((m: { w: number }) => m.w === 190).at as number[],
            far = Math.hypot(x, z);
          /* any of its body nearer than the bar, right where the bar is */
          return rec.boss.filter((p: { faces?: unknown }) => p.faces).flatMap((p: { v: number[][] }) => p.v).filter((v: number[]) => {
            const d = Math.hypot(v[0], v[2]);
            return d < far && v[2] > 0 && Math.abs(v[0] / v[2] - x / z) < 0.18 && Math.abs(v[1] / d - y / far) < 0.02;
          }).length;
        });
        expect(hid).toBe(0);
        await page.waitForTimeout(1200);
      }
    });
});

/* (Chris: not noticing trophies awarded in VR. The card was only on the page, which the headset doesn't show) */
test('a trophy won in VR is shown in the headset', async ({ page }) => {
  await fly(page, '?sector=1');
  await page.evaluate(async () => (await import('/src/vr/vr.ts' as string)).preview());
  const shown = () => page.evaluate(async () => (await import('/src/vr/flag.ts' as string)).vr.trophy);
  expect(await shown()).not.toContain('End of the line');
  await page.evaluate(async () => (await import('/src/game/trophies.ts' as string)).T.train());
  /* (one at a time: another may be showing first) */
  await expect.poll(shown, { timeout: 12_000 }).toContain('End of the line');
  await expect.poll(shown, { timeout: 12_000 }).not.toContain('End of the line');
});

/* (Chris: VR showed your shields twice, over the radar and in the left display) */
test('in VR your shields are in the left display, and nowhere else', async ({ page }) => {
  await fly(page, '?sector=1');
  await page.evaluate(async () => (await import('/src/vr/vr.ts' as string)).preview());
  await page.waitForTimeout(600);
  const look = () =>
    page.evaluate(async () => {
      const { flight, low } = (await import('/src/vr/vr.ts' as string)).readOut(),
        px = flight.getContext('2d').getImageData(0, 270, flight.width, 48).data as Uint8ClampedArray,
        w = flight.width as number;
      /* how many separate shapes the middle of the row crosses that are filled in: one for each shield you have */
      let n = 0,
        run = 0;
      for (let x = 0; x < w; x++) {
        const i = (20 * w + x) * 4,
          c = [px[i], px[i + 1], px[i + 2]];
        run = px[i + 3] > 200 && Math.max(...c) > 150 && Math.max(...c) - Math.min(...c) > 60 ? run + 1 : 0;
        /* (wider than any border) */
        if (run === 14) n++;
      }
      return { low, n, shield: window.__G().shield };
    });
  const all = await look();
  expect(all.low).toBe(false);
  expect(all.n).toBe(all.shield);
  await page.evaluate(async () => (await import('/src/game/combat.ts' as string)).hurt());
  await page.waitForTimeout(1400);
  const less = await look();
  expect(less.low).toBe(false);
  expect(less.shield).toBe(all.shield - 1);
  expect(less.n).toBe(less.shield);
});

test('play time counts while you fly, stops while you are paused, and is on the pause menu', async ({ page }) => {
  await fly(page);
  await expect.poll(() => game(page, (g) => g.time.s), { timeout: 20_000 }).toBeGreaterThan(1);
  await game(page, (g) => void (g.time.s += 3720));
  await page.keyboard.press('Escape');
  await expect(page.locator('#mp')).toContainText('1 hr 2 min played');
  const at = await game(page, (g) => g.time.s);
  await page.waitForTimeout(500);
  expect(await game(page, (g) => g.time.s)).toBe(at);
});

test('play time lasts through a lost try, a retry and a reload', async ({ page }) => {
  await fly(page, '?sector=3');
  await game(page, (g) => {
    g.z = g.L.flags[0].z - 20;
    g.unstop = true;
  });
  await page.waitForFunction(() => localStorage.getItem('vector-run-checkpoint')?.includes('"sector":3'));
  await game(page, (g) => {
    g.time.s += 600;
    g.unstop = false;
    g.pw.inv = 0;
  });
  await shotDown(page);
  await expect(page.getByRole('button', { name: 'Retry from checkpoint' })).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('#mp')).toContainText(/Play time 10 min \d+ sec/);
  /* (close the page here, and come back to it) */
  await title(page);
  await page.getByRole('button', { name: /^Continue sector 3/ }).click();
  await expect(page.locator('#menu')).toBeHidden();
  expect(await game(page, (g) => g.time.s)).toBeGreaterThan(600);
});

test('play time is in a sector’s details', async ({ page }) => {
  await fly(page);
  await page.evaluate(async () => {
    const { clear } = await import('/src/ui/menu.ts' as string);
    window.__G().time.s = 754;
    clear();
  });
  await page.getByRole('button', { name: 'See details' }).click();
  await expect(page.locator('#mp')).toContainText(/Play time 12 min 3\d sec/);
  await accessible(page, 'sector details');
});

test('play time is on the results when you win', async ({ page }) => {
  await title(page, '?finale=1');
  await page.locator('#mb button').first().click();
  await expect(page.locator('#fin-skip')).toBeVisible();
  await game(page, (g) => void (g.time.s = 11520));
  await page.locator('#fin-skip').click();
  await expect(page.locator('#mt')).toHaveText('You win!');
  await expect(page.locator('#mp')).toContainText('Play time 3 hr 12 min');
  await accessible(page, 'the win');
});
