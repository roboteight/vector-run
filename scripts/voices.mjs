/* Brings the recorded voice lines into the game: node scripts/voices.mjs "<folder>"
   Takes every ann-01.wav, cop-20-left.wav and so on (in any subfolder), trims the silence, evens out the loudness and saves
   each as a small file in public/voice, then writes the list the game reads (src/audio/clips.ts). The radio sound isn't baked
   in: the game adds that as it plays (src/audio/voice.ts). Needs a Mac (afconvert). */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const from = process.argv[2],
  to = 'public/voice',
  LOUD = 0.13,
  /* (which recording each clip was made from) */
  LIST = 'scripts/voices.json',
  made = fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : {};
if (!from) throw new Error('Which folder are the recordings in?');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voices-'));
fs.mkdirSync(to, { recursive: true });
/* (cop-144 isn't said any more) */
const all = fs.readdirSync(from, { recursive: true }).map(String).filter((f) => /(^|\/)(ann|cop|base|guard|two|air)-\d+(-(left|right))?\.(wav|mp3|m4a)$/i.test(f) && !/cop-144/.test(f));
for (const f of all) {
  const id = path.basename(f).replace(/\.\w+$/, '').toLowerCase(),
    wav = path.join(tmp, id + '.wav');
  /* (only what's new or changed, going by what's in the recording: the Mac touches the files' times on its own) */
  const sum0 = createHash('sha1').update(fs.readFileSync(path.join(from, f))).digest('hex').slice(0, 12);
  if (made[id] === sum0 && fs.existsSync(path.join(to, id + '.m4a'))) continue;
  made[id] = sum0;
  execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@44100', '-c', '1', path.join(from, f), wav]);
  const b = fs.readFileSync(wav);
  let p = 12;
  while (b.toString('latin1', p, p + 4) !== 'data') p += 8 + b.readUInt32LE(p + 4);
  const n = Math.min(b.readUInt32LE(p + 4), b.length - p - 8) >> 1,
    x = Float32Array.from({ length: n }, (_, i) => b.readInt16LE(p + 8 + i * 2) / 32768);
  let pk = 0;
  for (const v of x) pk = Math.max(pk, Math.abs(v));
  const on = (v) => Math.abs(v) > pk * 0.03,
    a = Math.max(0, x.findIndex(on) - 1100),
    z = Math.min(n, x.findLastIndex(on) + 3500),
    cut = x.subarray(a, z);
  let sum = 0,
    m = 0;
  for (const v of cut) if (Math.abs(v) > pk * 0.03) ((sum += v * v), m++);
  const k = LOUD / Math.sqrt(sum / m),
    out = Buffer.alloc(44 + cut.length * 2);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + cut.length * 2, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(44100, 24);
  out.writeUInt32LE(88200, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(cut.length * 2, 40);
  /* (the loudest moments are rounded off, not clipped) */
  cut.forEach((v, i) => {
    const s = v * k,
      q = Math.abs(s) > 0.7 ? Math.sign(s) * (0.7 + 0.28 * Math.tanh((Math.abs(s) - 0.7) / 0.28)) : s;
    out.writeInt16LE(Math.round(q * 32767), 44 + i * 2);
  });
  fs.writeFileSync(wav, out);
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac@24000', '-b', '32000', wav, path.join(to, id + '.m4a')]);
}
fs.rmSync(tmp, { recursive: true });
fs.writeFileSync(LIST, JSON.stringify(made, null, 1) + '\n');
const ids = fs.readdirSync(to).filter((f) => f.endsWith('.m4a')).map((f) => f.slice(0, -4)).sort();
fs.writeFileSync('src/audio/clips.ts', `/* Written by scripts/voices.mjs: every voice line there's a recording of, in public/voice. */\nexport const CLIPS: ReadonlySet<string> = new Set(${JSON.stringify(ids).replace(/"/g, "'").replace(/,/g, ', ')});\n`);
console.log(all.length, 'recordings in;', ids.length, 'in the game');
