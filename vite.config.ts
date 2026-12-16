import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/* each page builds into one self-contained HTML file in dist/: the game (play.html, served at /play) first, which
   empties dist/; then the enemy viewer (`--mode bestiary`), the landing page (`--mode site`, index.html, the
   front page) and the VR edition of the game (`--mode vr`: play.html built again into dist/.vr, which
   scripts/move-vr.mjs moves to dist/vr.html, served at /vr) next to it. Only the VR edition carries the VR
   renderer and Three.js, so the ordinary game stays small. Pictures stay as separate files from public/. */
const PAGE: Record<string, string> = { production: 'play.html', bestiary: 'bestiary.html', site: 'index.html', vr: 'play.html' };

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [viteSingleFile()],
  /* the VR renderer is in the VR edition and on the dev server only */
  define: { __VR__: JSON.stringify(mode === 'vr' || mode === 'development') },
  build: {
    target: 'es2022',
    outDir: mode === 'vr' ? 'dist/.vr' : 'dist',
    emptyOutDir: mode === 'production' || mode === 'vr',
    copyPublicDir: mode === 'production',
    rollupOptions: { input: PAGE[mode] ?? 'play.html' },
  },
}));
