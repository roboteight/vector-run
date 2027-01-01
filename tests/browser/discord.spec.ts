import type { Page } from '@playwright/test';
import { accessible, expect, test, title } from './help';

/* Signing in with Discord, with stand-ins for Discord and for the accounts server: nothing leaves this machine */
const login = (page: Page) => page.evaluate(async () => (await import('/src/ui/menu.ts' as string)).act('account'));
/** Discord's page: says yes, or no, and sends you back */
async function discord(page: Page, answer: (state: string) => string) {
  const asked: URL[] = [];
  await page.route('https://discord.com/**', (r) => {
    const u = new URL(r.request().url());
    asked.push(u);
    return r.fulfill({ status: 302, headers: { location: `${u.searchParams.get('redirect_uri')}?${answer(u.searchParams.get('state')!)}` } });
  });
  return asked;
}
async function server(page: Page, status = 200) {
  const sent: Record<string, string>[] = [];
  await page.route('**/api/*', (r) => {
    if (!r.request().url().endsWith('/signin')) return r.fulfill({ json: { rev: 1 } });
    sent.push(r.request().postDataJSON());
    return r.fulfill({ status, json: { tag: 'ripley', rev: 0, data: {} } });
  });
  return sent;
}

test('signs you in, and takes the one-time code out of the address', async ({ page }) => {
  await title(page);
  const sent = await server(page),
    asked = await discord(page, (state) => `code=once&state=${state}`);
  await login(page);
  const b = page.getByRole('button', { name: 'Sign in with Discord' });
  await accessible(page, 'log in');
  await b.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#mp')).toContainText('You’re signed in with Discord.');
  const q = asked[0].searchParams;
  expect(q.get('scope')).toBe('identify');
  expect(q.get('code_challenge_method')).toBe('S256');
  expect(sent[0].code).toBe('once');
  /* (the number sent at the end is the one the first step was sealed with) */
  const sum = await page.evaluate(async (v) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))))), sent[0].verifier);
  expect(sum.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')).toBe(q.get('code_challenge'));
  expect(page.url()).not.toMatch(/code|state/);
});
test('saying no there changes nothing, and says so', async ({ page }) => {
  await title(page);
  const sent = await server(page);
  await discord(page, (state) => `error=access_denied&state=${state}`);
  await login(page);
  await page.getByRole('button', { name: 'Sign in with Discord' }).click();
  await expect(page.locator('.acct p')).toContainText('You didn’t finish signing in with Discord');
  await expect(page.getByRole('button', { name: 'Sign in with Discord' })).toBeVisible();
  expect(sent).toHaveLength(0);
});
test("an answer this browser never asked for isn't used", async ({ page }) => {
  await title(page);
  const sent = await server(page);
  await discord(page, () => 'code=theirs&state=someone-else');
  await login(page);
  await page.getByRole('button', { name: 'Sign in with Discord' }).click();
  await expect(page.locator('.acct p')).toContainText('Signing in didn’t work.');
  expect(sent).toHaveLength(0);
});
test('when the accounts server refuses, it says so and you can try again', async ({ page }) => {
  await title(page);
  await server(page, 401);
  await discord(page, (state) => `code=once&state=${state}`);
  await login(page);
  await page.getByRole('button', { name: 'Sign in with Discord' }).click();
  await expect(page.locator('.acct p')).toContainText('Signing in didn’t work.');
  await expect(page.getByRole('button', { name: 'Sign in with Discord' })).toBeVisible();
});

test('its button is laid out like Google\'s: the same size and colours, and a logo beside the words', async ({ page }) => {
  await page.goto('/play#account');
  const b = page.getByRole('button', { name: 'Sign in with Discord', exact: true }),
    logo = b.locator('svg');
  await expect(b).toBeVisible();
  /* (Google's own, measured: 260 by 40, its logo on a white 36px square) */
  const at = (await b.boundingBox())!,
    mark = (await logo.boundingBox())!;
  expect([at.width, at.height, mark.width, mark.height]).toEqual([260, 40, 36, 36]);
  await expect(b).toHaveCSS('background-color', 'rgb(32, 33, 36)');
  await expect(b).toHaveCSS('color', 'rgb(232, 234, 237)');
  await expect(logo).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await b.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(b).toBeFocused();
  expect(await b.evaluate((e) => getComputedStyle(e).outlineStyle)).not.toBe('none');
});
