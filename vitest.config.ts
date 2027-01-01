import { defineConfig } from 'vitest/config';
import { tooltips } from './vite.config';

/* The rules of the game, tested without a browser: `npm run test:unit`. (The game itself, in a real one: tests/browser.) */
export default defineConfig({
  plugins: [tooltips()],
  define: { __VR__: 'false' },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'happy-dom',
    setupFiles: ['tests/unit/setup.ts'],
    restoreMocks: true,
    testTimeout: 30_000,
    coverage: { provider: 'v8', include: ['src/**/*.ts', 'worker/**/*.js'], exclude: ['**/*.d.ts', 'src/render/concepts.ts', 'src/bestiary/concepts.ts'], reporter: ['text-summary', 'lcovonly'], reportsDirectory: 'coverage/unit' },
  },
});
