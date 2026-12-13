import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/* the build inlines everything into one dist/index.html, so it opens straight from disk and publishes as one page */
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2022' },
});
