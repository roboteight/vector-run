import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/* the build inlines everything into one dist/index.html, so it opens straight from disk and publishes as one page.
   `vite build --mode bestiary` builds the enemy viewer the same way, as dist/bestiary.html, next to it. */
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [viteSingleFile()],
  build: {
    target: 'es2022',
    ...(mode === 'bestiary' ? { emptyOutDir: false, rollupOptions: { input: 'bestiary.html' } } : {}),
  },
}));
