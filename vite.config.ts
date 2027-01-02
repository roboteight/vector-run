import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { DISCORD_ID } from './src/discordId';
import { GOOGLE_ID } from './src/googleId';

/* each page builds into one self-contained HTML file in dist/: the game (play.html, served at /play) first, which
   empties dist/; then the enemy viewer (`--mode bestiary`), the landing page (`--mode site`, index.html, the
   front page), the soundtrack page (`--mode soundtrack`, served at /soundtrack), the Game play page (`--mode gameplay`, served at /gameplay), the instruction booklet (`--mode instructions`, served at /instructions) and the VR edition of the game (`--mode vr`: play.html built again, written as dist/vr.html, served at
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

/** simar-ui's tooltips live in its core, which also starts a buzz on every button, its icons and more. This takes only the tooltips from it, as
    'virtual:simar-tooltips', and stops the build if a new version of simar-ui has moved them */
export const tooltips = (): Plugin => ({
  name: 'vector-run:simar-tooltips',
  resolveId: (id) => (id === 'virtual:simar-tooltips' ? '\0simar-tooltips' : null),
  load(id) {
    if (id !== '\0simar-tooltips') return null;
    const read = (file: string) => readFileSync(new URL('./node_modules/simar-ui/src/' + file, import.meta.url), 'utf8'),
      shared = read('shared.js'),
      core = read('core.js'),
      cut = (from: string, to: string, src = core) => {
        const a = src.indexOf(from),
          b = src.indexOf(to, a);
        if (a < 0 || b < 0) throw new Error(`simar-ui's core has changed: "${from}" isn't where it was (vite.config.ts)`);
        return src.slice(a, b);
      };
    return `${cut('const el = ', 'const num = ', shared)}
const report = (at, what) => console.warn('[simar-ui]', what, at);
${cut('const tipped = ', '// Haptics use')}
export { enhanceTooltips, listenForTooltips };`;
  },
});

/** on the dev server the pages answer at the same addresses as on the live site (/play, /instructions and so on) */
const names = (): Plugin => ({
  name: 'vector-run:names',
  configureServer(s) {
    s.middlewares.use((req, res, next) => {
      const q = req as { url?: string; headers: Record<string, string | string[] | undefined> };
      /* (and opening one with .html on the end goes to the name without it, as the live site does) */
      const m = q.headers['sec-fetch-dest'] === 'document' && q.url?.match(/^\/(play|bestiary|soundtrack|gameplay|instructions)\.html(\?.*)?$/);
      if (m) {
        res.writeHead(307, { Location: `/${m[1]}${m[2] ?? ''}` });
        return res.end();
      }
      q.url = q.url?.replace(/^\/(play|bestiary|soundtrack|gameplay|instructions)(?=$|[?#])/, '/$1.html');
      next();
    });
  },
});

/** (tests bring their own) */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env,
  DISCORD = env?.VITE_DISCORD_ID || DISCORD_ID,
  ID = env?.VITE_GOOGLE_ID || GOOGLE_ID || DISCORD;
/** what the pages say about accounts: <!--acct-->with them<!--no-acct-->without<!--/acct-->, and what's only there with Discord: <!--discord-->this<!--/discord--> */
const accounts = (): Plugin => ({
  name: 'vector-run:accounts',
  transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/<!--discord-->([\s\S]*?)<!--\/discord-->/g, DISCORD ? '$1' : '').replace(/<!--acct-->([\s\S]*?)<!--no-acct-->([\s\S]*?)<!--\/acct-->/g, ID ? '$1' : '$2') },
});

/** <!--about-->: the header's About, which holds most of its links on a smaller screen (site/nav.css). The parts of the front page and the other pages are
    listed apart, so it's clear which links move you down a page and which open another */
/* (the first heading shows as just an ellipsis, from Chris: screen readers still get its words) */
const IN_ABOUT = {
  'On the home page': { '/#story': 'Story', '/#ride': 'The run', '/#arsenal': 'Arsenal', '/#enemies': 'Enemies', '/#bosses': 'Bosses' },
  'More pages': { '/bestiary': 'Bestiary', '/instructions': 'How to play' },
};
const about = (): Plugin => ({
  name: 'vector-run:about',
  transformIndexHtml: {
    order: 'pre',
    handler: (html, { path }) => {
      const here = path.replace(/^.*\/|\.html$/g, ''),
        link = ([to, name]: [string, string]) =>
          `<li><a class="key" href="${here === 'index' ? to.replace('/#', '#') : to}"${to === `/${here}` ? ' aria-current="page"' : ''}>${name}</a></li>`,
        groups = Object.entries(IN_ABOUT).map(([head, links], i) => `<p id="about-${i}">${i ? head : `<span aria-hidden="true">…</span><span class="vh">${head}</span>`}</p><ul aria-labelledby="about-${i}">${Object.entries(links).map(link).join('')}</ul>`);
      return html.replace('<!--about-->', `<li class="about"><details><summary class="key">About</summary><div>${groups.join('')}</div></details></li>`);
    },
  },
});

const PAGE: Record<string, string> = {
  production: 'play.html',
  bestiary: 'bestiary.html',
  site: 'index.html',
  soundtrack: 'soundtrack.html',
  gameplay: 'gameplay.html',
  instructions: 'instructions.html',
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
        /* (accounts, in development: `npx wrangler dev` answers for them) */
        server: { proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: true, headers: { origin: 'http://localhost:8787' } } } },
        plugins: [names(), accounts(), about(), tooltips(), viteSingleFile(), ...(mode === 'vr' ? [asVr()] : [])],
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
