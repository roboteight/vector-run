import { expect, fly, game, pass, test } from './help';

/* Each boss turns up, moves, and can be fought for half a minute with no errors. (Nothing here says whether a fight is any good.) */
const BOSSES = ['bastion', 'maw', 'reaper', 'hydra', 'juggernaut', 'vesper', 'gyre', 'ironclad', 'widow', 'stormcrow', 'devourer', 'icebreaker', 'whiteout', 'hivequeen', 'kraken', 'leviathan', 'warmachine', 'nightfall', 'matriarch'];

for (const [i, kind] of BOSSES.entries())
  test(`boss ${i + 1}: ${kind}`, async ({ page }) => {
    await fly(page, `?boss=${kind}&cheat=unstoppable`);
    await page.waitForFunction((k) => window.__G().boss?.kind === k, kind, { timeout: 30_000 });
    expect(await game(page, (g) => g.sector)).toBe(i + 1);
    await page.evaluate(() => (window.__inp.kFire = true));
    await pass(page, 30);
    /* (still there, or beaten: never just gone) */
    expect(await game(page, (g) => g.boss?.kind ?? (g.live ? 'beaten' : 'gone'))).not.toBe('gone');
  });

for (const to of ['dunes', 'moon', 'hive', 'home', 'ark'])
  test(`the flight: ${to}`, async ({ page }) => {
    await fly(page, `?pas=${to}&cheat=unstoppable`);
    expect(await game(page, (g) => g.L.pas?.to)).toBe(to);
    const z = await game(page, (g) => g.z);
    await pass(page, 30);
    expect(await game(page, (g) => [g.z, g.L.pas?.to])).not.toEqual([z, to]);
  });
