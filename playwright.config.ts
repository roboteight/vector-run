import { defineConfig } from '@playwright/test';

/* The game and its site in a real browser: `npm run test:browser`. Most of it runs on the dev server, which lets a test reach the running game (see the
   end of src/main.ts). tests/browser/built.spec.ts runs on what gets published, so it needs `npm run build` first. Uses the Chrome you have. */
export default defineConfig({
  testDir: 'tests/browser',
  outputDir: 'test-results',
  timeout: 45_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    channel: 'chrome',
    baseURL: 'http://localhost:5290',
    viewport: { width: 1280, height: 800 },
    launchOptions: { args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] },
    trace: 'retain-on-failure',
  },
  globalTeardown: process.env.COVERAGE ? './tests/coverage-browser.mjs' : undefined,
  webServer: [
    { command: 'npx vite --port 5290 --strictPort', url: 'http://localhost:5290/play', reuseExistingServer: false, env: { VITE_DISCORD_ID: 'test-discord' } },
    { command: 'node tests/serve.mjs 5291', url: 'http://localhost:5291/', reuseExistingServer: false },
  ],
});
