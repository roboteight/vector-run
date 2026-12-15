/* Cut the cannon sprites out of the promo art into public/guns/ (run with `npm run guns`).
   Loads scripts/guns-cut.html in headless Chrome through a Vite dev server and saves the pictures it prints.
   The cut settings live in src/render/gunArt.ts, which the game uses too. */
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createServer } from 'vite';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const server = await createServer({ server: { host: '127.0.0.1', port: 5182, strictPort: true }, logLevel: 'error' });
await server.listen();
const profile = mkdtempSync(join(tmpdir(), 'vector-run-guns-'));
try {
  const { stdout: dom } = await promisify(execFile)(
    CHROME,
    ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--virtual-time-budget=20000', '--dump-dom', 'http://127.0.0.1:5182/scripts/guns-cut.html'],
    { maxBuffer: 256 * 1024 * 1024, encoding: 'utf8', timeout: 120000 },
  );
  const m = dom.match(/<pre id="guns-out">([^<]*)<\/pre>/);
  if (!m || !m[1]) throw new Error('The page did not produce any cannon pictures.');
  const guns = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  mkdirSync('public/guns', { recursive: true });
  for (const [name, url] of Object.entries(guns)) {
    if (!url.startsWith('data:image/webp;base64,')) throw new Error(`${name} is not a WebP picture.`);
    writeFileSync(`public/guns/${name}.webp`, Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log(`Saved ${Object.keys(guns).length} cannon pictures to public/guns/.`);
} finally {
  await server.close();
  rmSync(profile, { recursive: true, force: true });
}
