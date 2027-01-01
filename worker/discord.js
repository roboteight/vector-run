/* Finishes a sign-in from Discord: swaps the one-time code for a look at who it is. There's no secret: the code only works together with the
   long random number made by the browser that asked for it (PKCE). https://docs.discord.com/developers/topics/oauth2 */
const API = 'https://discord.com/api';
const text = (v, most) => typeof v === 'string' && v.length > 0 && v.length <= most;

/** Discord's ID number for the player, and where their picture is, or null. Nothing else in the reply is read, and Discord's key is dropped */
export async function discord({ code, verifier, back }, env) {
  if (!env.DISCORD_ID || !text(code, 512) || !text(back, 512) || typeof verifier !== 'string' || !/^[\w.~-]{43,128}$/.test(verifier)) return null;
  const r = await fetch(`${API}/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', client_id: env.DISCORD_ID, code, redirect_uri: back, code_verifier: verifier }).toString(),
  });
  if (r.status >= 500) throw new Error(`Discord's keys: ${r.status}`);
  if (!r.ok) return null;
  const { access_token: key } = await r.json();
  if (!text(key, 4096)) return null;
  const me = await fetch(`${API}/v10/users/@me`, { headers: { authorization: `Bearer ${key}` } });
  if (!me.ok) throw new Error(`Discord's player: ${me.status}`);
  const { id, avatar } = await me.json();
  if (typeof id !== 'string' || !/^\d{5,25}$/.test(id)) return null;
  const face = typeof avatar === 'string' && /^\w{1,64}$/.test(avatar) ? `https://cdn.discordapp.com/avatars/${id}/${avatar}.png?size=128` : undefined;
  return { sub: `discord:${id}`, face };
}
