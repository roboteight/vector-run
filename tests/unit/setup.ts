/* The game's modules look up their places on the page as they load, so give them the real one (play.html), without its scripts. */
import { readFileSync } from 'node:fs';
import { beforeEach } from 'vitest';

/* (the accounts server's tests run without a page) */
if (typeof document !== 'undefined') {
  const page = readFileSync('play.html', 'utf8');
  document.body.innerHTML = page.slice(page.indexOf('<body'), page.indexOf('</body>')).replace(/^<body[^>]*>/, '').replace(/<script[\s\S]*?<\/script>/g, '');
  /* (nothing here looks at the picture: every drawing call is accepted and does nothing) */
  const pen: unknown = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : pen), set: () => true, apply: () => pen });
  HTMLCanvasElement.prototype.getContext = (() => pen) as never;

  beforeEach(() => localStorage.clear());
}
