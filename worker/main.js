/* What runs on Cloudflare (see wrangler.jsonc): accounts at /api/*, and the songs and videos. Everything else is a plain file. */
import { account } from './account.js';
import media from './music.js';

export default {
  fetch: (req, env) => (new URL(req.url).pathname.startsWith('/api/') ? account(req, env) : media.fetch(req, env)),
};
