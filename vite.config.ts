import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/* each page builds into one self-contained HTML file in dist/: the game (play.html, served at /play) first, which
   empties dist/; then the enemy viewer (`--mode bestiary`), the landing page (`--mode site`, index.html, the
   front page), the soundtrack page (`--mode soundtrack`, served at /soundtrack) and the VR edition of the game (`--mode vr`: play.html built again, written as dist/vr.html, served at
   /vr) next to it. Only the VR edition carries the VR
   renderer and Three.js, so the ordinary game stays small. The 3D cannons the ordinary game draws (`--mode guns3d`,
   render/guns3d.ts with Three.js) build into dist/guns3d.js, a separate file the game fetches only once the first
   frame of play needs them. Pictures stay as separate files from public/. */
/** the VR edition is play.html built again: save it as vr.html, so it sits beside the ordinary game in dist/ */
const asVr = (): Plugin => ({
  name: 'vector-run:as-vr',
  enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['play.html'];
    if (!page || page.type !== 'asset') throw new Error('VR build: play.html missing from the bundle');
    delete bundle['play.html'];
    this.emitFile({ type: 'asset', fileName: 'vr.html', source: page.source });
  },
});

const PAGE: Record<string, string> = {
  production: 'play.html',
  bestiary: 'bestiary.html',
  site: 'index.html',
  soundtrack: 'soundtrack.html',
  vr: 'play.html',
};

export default defineConfig(({ mode }) =>
  mode === 'guns3d'
    ? {
        base: './',
        define: { __VR__: 'false' },
        build: {
          target: 'es2022',
          outDir: 'dist',
          emptyOutDir: false,
          copyPublicDir: false,
          lib: { entry: 'src/render/guns3d.ts', formats: ['es'], fileName: () => 'guns3d.js' },
        },
      }
    : {
        base: './',
        plugins: [viteSingleFile(), ...(mode === 'vr' ? [asVr()] : [])],
        /* the VR renderer is in the VR edition and on the dev server only */
        define: { __VR__: JSON.stringify(mode === 'vr' || mode === 'development') },
        build: {
          target: 'es2022',
          outDir: 'dist',
          emptyOutDir: mode === 'production',
          copyPublicDir: mode === 'production',
          rollupOptions: { input: PAGE[mode] ?? 'play.html' },
        },
      },
);
