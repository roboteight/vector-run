/* Checks a sign-in from Google: that Google signed it, for this game, and that it's still in date.
   https://developers.google.com/identity/gsi/web/guides/verify-google-id-token */
const CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
/** Google's public keys, until they say to ask again */
let keys = [],
  until = 0;
async function keyFor(kid, env) {
  const find = () => keys.find((k) => k.kid === kid);
  if (Date.now() < until && find()) return find();
  const r = await fetch(env.GOOGLE_CERTS ?? CERTS);
  if (!r.ok) throw new Error(`Google's keys: ${r.status}`);
  keys = (await r.json()).keys ?? [];
  until = Date.now() + Number(/max-age=(\d+)/.exec(r.headers.get('cache-control') ?? '')?.[1] ?? 300) * 1000;
  return find();
}
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const part = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));

/** Google's ID number for the player, or null */
export async function verify(token, env) {
  if (typeof token !== 'string' || token.length > 8192) return null;
  const [h, p, s, more] = token.split('.');
  if (!h || !p || !s || more != null) return null;
  let head, body, sig;
  try {
    head = part(h);
    body = part(p);
    sig = bytes(s);
  } catch {
    return null;
  }
  if (head?.alg !== 'RS256') return null;
  const jwk = await keyFor(head.kid, env);
  if (!jwk) return null;
  const how = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, how, false, ['verify']);
  if (!(await crypto.subtle.verify(how, key, sig, new TextEncoder().encode(`${h}.${p}`)))) return null;
  const now = Date.now() / 1000,
    /* (clocks may differ a little) */
    slack = 60;
  if (body.iss !== 'https://accounts.google.com' && body.iss !== 'accounts.google.com') return null;
  if (body.aud !== env.GOOGLE_ID || !(body.exp > now - slack) || body.nbf > now + slack) return null;
  return typeof body.sub === 'string' && body.sub && body.sub.length < 256 ? body.sub : null;
}
