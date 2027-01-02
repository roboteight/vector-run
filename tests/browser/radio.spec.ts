import type { Page } from '@playwright/test';
import { expect, fight, fly, test } from './help';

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
  await expect.poll(() => page.evaluate(() => (window as Said).__said), { timeout: 24_000 }).toContain('base-63');
});

/* (Chris, on a phone: Base said there was an armoured train after it was already beaten) */
const talk = (page: Page) =>
  page.evaluate(async () => {
    const { radio } = await import(/* @vite-ignore */ `${'/src/'}ui/radio.ts`);
    radio('base', 'Base to Guard Vector One, ammo crate inbound!', 'Heavy contacts ahead. Shoot it open early, or scoop it up as you pass.');
    radio('guard', 'Guard Vector One, moving in to assist.', 'Heavy traffic ahead. We’ll fly this stretch with you.');
  });
test('an armoured train is called as it arrives, whoever else is talking', async ({ page }) => {
  await fly(page, '?train=1&cheat=unstoppable');
  await talk(page);
  await page.waitForFunction(() => window.__G().train, null, { timeout: 15_000 });
  await expect(page.locator('#h-radio b')).toContainText('armoured train', { timeout: 1500 });
});
test("a call about something that's already finished is never made", async ({ page }) => {
  await fly(page, '?train=1&cheat=unstoppable');
  await talk(page);
  const left = await page.evaluate(async () => {
    const { radio, queued, tooLate } = await import(/* @vite-ignore */ `${'/src/'}ui/radio.ts`),
      convoy = 'Base to Guard Vector One, enemy supply convoy ahead!',
      crate = 'Base to Guard Vector One, first-aid kit inbound!';
    radio('base', convoy, 'Don’t let it reach their base!');
    radio('base', crate, '');
    const was = [queued(convoy), queued(crate)];
    tooLate(/supply convoy/);
    return [was, [queued(convoy), queued(crate)]];
  });
  expect(left).toEqual([[true, true], [false, true]]);
});
test('beating a boss drops its introduction', async ({ page }) => {
  await fly(page, '?boss=maw&cheat=unstoppable');
  await page.waitForFunction(() => window.__G().boss?.kind === 'maw', null, { timeout: 30_000 });
  const was = await page.evaluate(async () => {
    const { radio, radioOff, queued } = await import(/* @vite-ignore */ `${'/src/'}ui/radio.ts`),
      intro = 'Base to Guard Vector One, the Maw dead ahead!';
    radioOff();
    radio('base', 'Base to Guard Vector One, ammo crate inbound!', 'Heavy contacts ahead. Shoot it open early, or scoop it up as you pass.');
    radio('copilot', 'Hold on.', 'This is a long enough line to keep the radio busy for a good few seconds, so the next one has to wait its turn.', true);
    radio('base', intro, 'They call it the Gunship.');
    (window as unknown as { __intro: () => boolean }).__intro = () => queued(intro);
    return queued(intro);
  });
  expect(was).toBe(true);
  const { left } = await fight(page, 'ring', 60);
  expect(left).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __intro: () => boolean }).__intro())).toBe(false);
});

/* (Chris: "Look at the guns on that one" was said of every carrier, and belongs only to the one that takes the key) */
test('no ordinary carrier is called out for its guns', async ({ page }) => {
  await fly(page, '?sector=5&cheat=unstoppable');
  const said = await page.evaluate(async () => {
    const { startCarrier } = await import('/src/game/carrier.ts' as string),
      out: string[] = [];
    new MutationObserver(() => out.push(document.querySelector('#h-radio')!.textContent!)).observe(document.querySelector('#h-radio')!, { childList: true, subtree: true, characterData: true });
    window.__G().L.waves = [];
    for (const n of [5, 9, 15]) {
      window.__G().cv = null;
      startCarrier(n);
      await new Promise((r) => setTimeout(r, 7000));
    }
    return out.join(' ');
  });
  expect(said).toContain('Large ship coming through');
  expect(said).not.toContain('Look at the guns');
});

/* (Chris: the first Storm Crow announcement came much too late: Base waited for everyone else to finish) */
test("the Storm Crow's first attack is called as it arrives, whoever else is talking", async ({ page }) => {
  await fly(page, '?boss=stormcrow&mid=1&cheat=unstoppable');
  await page.waitForFunction(() => window.__G().z > window.__G().L.mid!.z - window.__G().v * 1.5, null, { timeout: 20_000 });
  await talk(page);
  await page.waitForFunction(() => window.__G().boss?.mid, null, { timeout: 15_000 });
  await expect(page.locator('#h-radio b')).toContainText('Storm Crow dead ahead', { timeout: 1500 });
});

/* (Chris: in the alien city, the copilot said how to open the door after it was open and behind you) */
test('the alien city: how to open a door is said in full before you reach it, and stops once it opens', async ({ page }) => {
  await fly(page, '?sector=14&cheat=unstoppable');
  expect(await page.evaluate(() => !!window.__G().L.hive)).toBe(true);
  await page.evaluate(async () => {
    const g = window.__G();
    (await import('/src/ui/radio.ts' as string)).radioOff();
    g.L.waves = [];
    g.z = g.L.gates[0].z - g.v * 11;
    (window as Said).__said = [];
  });
  await expect(page.locator('#h-radio b')).toContainText('A wall, right across', { timeout: 5000 });
  await expect.poll(() => page.evaluate(() => (window as Said).__said)).toContain('cop-08');
  const left = await page.evaluate(async () => {
    const { callLeft } = await import('/src/audio/voice.ts' as string),
      g = window.__G();
    return { call: callLeft() as number, door: (g.L.gates[0].z - g.z) / g.v };
  });
  expect(left.call).toBeGreaterThan(3);
  expect(left.door).toBeGreaterThan(left.call + 1.5);
  const after = await page.evaluate(async () => {
    (await import('/src/game/gate.ts' as string)).shatter(window.__G().L.gates[0], false);
    return (await import('/src/audio/voice.ts' as string)).callLeft() as number;
  });
  expect(after).toBe(0);
  /* (someone else may have had something waiting to say) */
  await expect(page.locator('#h-radio b').filter({ visible: true, hasText: 'A wall, right across' })).toHaveCount(0);
});
test("what's ahead is said over the story, but never over a warning", async ({ page }) => {
  await fly(page, '?cheat=unstoppable');
  const say = (line: string, detail: string, how?: string) =>
    page.evaluate(async ([line, detail, how]) => {
      window.__G().L.waves = [];
      (await import('/src/ui/radio.ts' as string)).radio('copilot', line, detail, how);
    }, [line, detail, how] as const);
  const clear = () => page.evaluate(async () => (await import('/src/ui/radio.ts' as string)).radioOff());
  const box = page.locator('#h-radio b');
  await clear();
  await say('Temples. Somebody lived here once.', 'The Chitin got to them first.', 'story');
  await say('Heavy tank on the road ahead!', 'Twin cannons and rockets. Keep dodging and keep firing.');
  await expect(box).toContainText('Heavy tank', { timeout: 2500 });
  await clear();
  await say('Rockslide!', 'Lean left, or blast the rocks apart!');
  await say('Gun jeeps on the road ahead!', 'They will swing their guns round on you as you catch them up. Take them out.');
  await page.waitForTimeout(300);
  await expect(box).toContainText('Rockslide');
  await expect(box).toContainText('Gun jeeps', { timeout: 8000 });
});
