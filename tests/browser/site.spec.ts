import type { Page } from '@playwright/test';
import { accessible, expect, noSideways, test } from './help';

const PAGES = ['/', '/bestiary', '/gameplay', '/instructions', '/soundtrack'];

/** open a page with everything on it drawn: nothing fading in, or the words would be measured half drawn (some wait until you scroll to them) */
async function drawn(page: Page, url: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url);
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 60));
    }
    scrollTo({ top: 0, behavior: 'instant' });
  });
}

for (const url of PAGES)
  test.describe(url, () => {
    test('accessible, and fits every width', async ({ page }) => {
      await drawn(page, url);
      await expect(page.locator('h1')).toHaveCount(1);
      for (const width of [1280, 820, 390, 320]) {
        await page.setViewportSize({ width, height: 800 });
        await page.waitForTimeout(150);
        await noSideways(page, `${width} wide`);
        await accessible(page, `${width} wide`);
      }
    });

    test('the menu folds behind an icon on a phone', async ({ page }) => {
      for (const width of [700, 390]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(url);
        const menu = page.getByRole('button', { name: 'Menu', exact: true }),
          links = page.locator('.top-nav__list a[href="/gameplay"]');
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

    test('on a tablet: About, Game play and Soundtrack, and no hamburger', async ({ page }) => {
      await page.setViewportSize({ width: 800, height: 700 });
      await drawn(page, url);
      await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeHidden();
      const about = page.locator('.top-nav summary'),
        story = page.getByRole('list', { name: 'On the home page' }),
        pages = page.getByRole('list', { name: 'More pages' });
      expect((await page.locator('.top-nav__list > li:visible').allInnerTexts()).map((t) => t.toLowerCase())).toEqual(['about', 'game play', 'soundtrack']);
      /* (its heading is drawn as just an ellipsis; its words are for screen readers) */
  await expect(page.locator('#about-0 [aria-hidden]')).toHaveText('…');
  expect((await page.locator('#about-0 .vh').evaluate((e) => e.getBoundingClientRect().width))).toBeLessThanOrEqual(1);
  await expect(story).toBeHidden();
      await about.focus();
      await page.keyboard.press('Enter');
      await expect(story.getByRole('link')).toHaveText(['Story', 'The run', 'Arsenal', 'Enemies', 'Bosses']);
      await expect(pages.getByRole('link')).toHaveText(['Bestiary', 'How to play']);
      /* (each link starts right under its heading) */
      const left = (sel: string) => page.locator(sel).evaluate((e) => Math.round(e.getBoundingClientRect().left + parseFloat(getComputedStyle(e).paddingLeft)));
      expect(await left('.about a[href$="#story"]')).toBe(await left('#about-0'));
      await accessible(page, 'About open on a tablet');
      await noSideways(page, 'About open on a tablet');
      await page.keyboard.press('Escape');
      await expect(story).toBeHidden();
      await expect(about).toBeFocused();
      /* (a press anywhere else shuts it too) */
      await about.click();
      await expect(story).toBeVisible();
      await page.mouse.click(780, 600);
      await expect(story).toBeHidden();
    });

    test('on a phone, About opens out inside the menu, and Escape shuts one at a time', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await drawn(page, url);
      const menu = page.getByRole('button', { name: 'Menu', exact: true }),
        about = page.locator('.top-nav summary'),
        story = page.getByRole('link', { name: 'Story', exact: true });
      await menu.click();
      await about.click();
      await expect(story).toBeVisible();
      await accessible(page, 'About open on a phone');
      await noSideways(page, 'About open on a phone');
      await page.keyboard.press('Escape');
      await expect(story).toBeHidden();
      await expect(about).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(about).toBeHidden();
      await menu.click();
      await about.click();
      await story.click();
      await expect(page).toHaveURL(/\/#story$/);
      await expect(page.locator('.top-nav summary')).toBeHidden();
    });
  });

test('with no script, every page still has its links', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 }, baseURL: 'http://localhost:5291' }),
    page = await context.newPage();
  for (const url of PAGES) {
    await page.goto(url);
    await expect(page.locator('.top-nav__list a[href="/gameplay"]')).toBeVisible();
    /* (About opens by itself, with no script) */
    await page.locator('.top-nav summary').click();
    for (const name of ['Story', 'Bosses', 'Bestiary', 'How to play']) await expect(page.locator('.top-nav .about').getByRole('link', { name, exact: true })).toBeVisible();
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

test('in high contrast, the header\'s icons take the colours you chose', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/');
  const yours = await page.evaluate(() => {
    const e = document.body.appendChild(Object.assign(document.createElement('i'), { style: 'color: ButtonText' }));
    return getComputedStyle(e).color;
  });
  for (const sel of ['.nav .login', '.nav .top-nav__menu .key']) await expect(page.locator(sel)).toHaveCSS('color', yours);
});
for (const url of PAGES)
  test(`${url} has a way to log in, at every size, and it opens the log-in screen`, async ({ page }) => {
    await page.goto(url);
    const login = page.locator('.top-nav').getByRole('link', { name: 'Log in', exact: true });
    for (const width of [1280, 1140, 1000, 800, 390, 320]) {
      await page.setViewportSize({ width, height: 700 });
      await expect(login).toBeVisible();
      const b = (await login.boundingBox())!;
      expect(Math.min(b.width, b.height), `${width} wide`).toBeGreaterThanOrEqual(36);
      /* (one line of links, never two) */
      expect((await page.locator('.top-nav').boundingBox())!.height, `${width} wide`).toBeLessThan(80);
      await noSideways(page, `${width} wide`);
    }
    await login.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#mt')).toHaveText('Log in');
    /* (What's new, which opens on a first visit, doesn't get in the way) */
    await expect(page.locator('#news')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Sign in with Discord' })).toBeVisible();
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

/* (Chris: Nightfall "never was" our weapon, it's an alien one) */
test('the home page never calls Nightfall ours', async ({ page }) => {
  await page.goto('/');
  const words = await page.locator('main').innerText();
  expect(words).toContain('Nightfall');
  expect(words).not.toMatch(/our defen[cs]e satellite|got into Nightfall|our (own )?satellite/i);
});
