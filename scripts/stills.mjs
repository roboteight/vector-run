/* Render the enemy viewer's still pictures into public/enemies/ (run with `npm run stills`).
   Starts a Vite dev server, loads bestiary.html?stills in headless Chrome, and saves the pictures the page
   draws with the game's own renderer, in both looks: the lines (name.webp) and Three.js (name-3d.webp, drawn
   with Chrome's software WebGL). Run it again whenever an enemy or boss changes. */
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createServer } from 'vite';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const server = await createServer({ server: { host: '127.0.0.1', port: 5181, strictPort: true }, logLevel: 'error' });
await server.listen();
/* a throwaway profile, so headless Chrome never touches the Chrome you have open */
const profile = mkdtempSync(join(tmpdir(), 'vector-run-stills-'));
try {
  /* async, so this process's dev server can answer Chrome while it waits */
  const { stdout: dom } = await promisify(execFile)(
    CHROME,
    [
      '--headless=new',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      /* software WebGL, so the Three.js pictures render without a GPU */
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--virtual-time-budget=10000',
      '--dump-dom',
      'http://127.0.0.1:5181/bestiary.html?stills',
    ],
    { maxBuffer: 256 * 1024 * 1024, encoding: 'utf8', timeout: 120000 },
  );
  const m = dom.match(/<pre id="stills-out">([^<]*)<\/pre>/);
  if (!m) throw new Error('The page did not produce any stills.');
  const stills = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  if (stills.error) throw new Error(`The page could not draw the Three.js pictures: ${stills.error}.`);
  mkdirSync('public/enemies', { recursive: true });
  for (const [name, url] of Object.entries(stills)) {
    if (!url.startsWith('data:image/webp;base64,')) throw new Error(`${name} is not a WebP picture.`);
    writeFileSync(`public/enemies/${name}.webp`, Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(`Saved ${Object.keys(stills).length} pictures to public/enemies/.`);
} finally {
  await server.close();
  rmSync(profile, { recursive: true, force: true });
}
