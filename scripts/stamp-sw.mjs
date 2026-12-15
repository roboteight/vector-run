/* Stamp dist/sw.js with this build's id, so every deploy ships a changed service worker. Browsers then install
   it, and the game sees the switch and offers a reload (see src/pwa.ts). */
import { readFileSync, writeFileSync } from 'node:fs';

const f = 'dist/sw.js',
  sha = process.env.WORKERS_CI_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA || '',
  id = (sha.slice(0, 10) || Date.now().toString(36)) + '-' + Math.random().toString(36).slice(2, 6),
  src = readFileSync(f, 'utf8');
if (!src.includes('__BUILD__')) throw new Error('dist/sw.js has no __BUILD__ marker to stamp.');
writeFileSync(f, src.replaceAll('__BUILD__', id));
console.log(`Stamped dist/sw.js as build ${id}.`);
