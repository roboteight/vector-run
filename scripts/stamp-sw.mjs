/* Stamp dist/sw.js with the voice clips and songs there are and a mark of what's in each, and with this build's id, so every deploy ships a changed service worker. Browsers then install
   it, and the game sees the switch and offers a reload (see src/pwa.ts). */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const f = 'dist/sw.js',
  sha = process.env.WORKERS_CI_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA || '',
  id = (sha.slice(0, 10) || Date.now().toString(36)) + '-' + Math.random().toString(36).slice(2, 6),
  src = readFileSync(f, 'utf8');
if (!src.includes('__BUILD__')) throw new Error('dist/sw.js has no __BUILD__ marker to stamp.');
for (const k of ['VOICE', 'SONG']) if (!src.includes(`/*${k}*/`)) throw new Error(`dist/sw.js has no ${k} list to fill in.`);
const marks = (dir, ext) =>
    readdirSync(`dist/${dir}`)
      .filter((v) => v.endsWith(ext))
      .sort()
      .map((v) => `"/${dir}/${v}":"${createHash('sha1').update(readFileSync(`dist/${dir}/${v}`)).digest('hex').slice(0, 8)}"`),
  voices = marks('voice', '.m4a'),
  songs = marks('music', '.mp3');
writeFileSync(f, src.replaceAll('__BUILD__', id).replace('/*VOICE*/', voices.join(',')).replace('/*SONG*/', songs.join(',')));
console.log(`Stamped dist/sw.js as build ${id}, with ${voices.length} voice clips and ${songs.length} songs.`);
