/* Serves dist/ at the addresses the live site uses (/play, /bestiary…), for tests/browser/built.spec.ts: node tests/serve.mjs <port> */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)),
    file = join('dist', path === '/' ? 'index.html' : extname(path) ? path : `${path}.html`);
  if (!existsSync(file) || !statSync(file).isFile()) return res.writeHead(path === '/' ? 200 : 404).end();
  res.writeHead(200, { 'content-type': TYPE[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
}).listen(Number(process.argv[2]));
