import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/* each page builds into one self-contained HTML file in dist/: the game (play.html, served at /play) first, which
   empties dist/; then the enemy viewer (`--mode bestiary`) and the landing page (`--mode site`, index.html, the
   front page) next to it. Pictures stay as separate files from public/. */
const PAGE: Record<string, string> = { production: 'play.html', bestiary: 'bestiary.html', site: 'index.html' };
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [viteSingleFile()],
  build: {
    target: 'es2022',
    emptyOutDir: mode === 'production',
    rollupOptions: { input: PAGE[mode] ?? 'play.html' },
  },
}));
