import { expect, fight, fly, game, pass, test } from './help';

/* Each boss turns up, asks how you want to fight it, and loses health to your guns either way, with no errors. (Nothing here says whether a fight is any good.) */
const BOSSES = ['bastion', 'maw', 'reaper', 'hydra', 'juggernaut', 'vesper', 'gyre', 'ironclad', 'widow', 'stormcrow', 'devourer', 'icebreaker', 'whiteout', 'hivequeen', 'kraken', 'leviathan', 'warmachine', 'nightfall', 'matriarch'];

/* (fought on the rail only: no prompt) */
const ON_RAIL = ['devourer', 'whiteout'];

for (const [i, kind] of BOSSES.entries())
  for (const how of ON_RAIL.includes(kind) ? (['ring'] as const) : (['free', 'ring'] as const))
    test(`boss ${i + 1}: ${kind}, ${ON_RAIL.includes(kind) ? 'on the rail' : how === 'free' ? 'flying free' : 'circling it'}`, async ({ page }) => {
      test.setTimeout(90_000);
      await fly(page, `?boss=${kind}&cheat=unstoppable`);
      await page.waitForFunction((k) => window.__G().boss?.kind === k, kind, { timeout: 30_000 });
      expect(await game(page, (g) => g.sector)).toBe(i + 1);
      const { chose, from, left } = await fight(page, how, 35);
      expect(chose).toBe(ON_RAIL.includes(kind) ? '' : how);
      expect(from).toBeGreaterThan(0);
      expect(left, 'its health, after 35 seconds of shooting at it').toBeLessThan(from);
    });

for (const to of ['dunes', 'moon', 'hive', 'home', 'ark'])
  test(`the flight: ${to}`, async ({ page }) => {
    await fly(page, `?pas=${to}&cheat=unstoppable`);
    expect(await game(page, (g) => g.L.pas?.to)).toBe(to);
    const z = await game(page, (g) => g.z);
    await pass(page, 30);
    expect(await game(page, (g) => [g.z, g.L.pas?.to])).not.toEqual([z, to]);
  });
