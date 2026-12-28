/* Test help, while the game is in beta: for chosen testers only, who don't play games and are being asked whether it's fun, not whether it's
   hard. Off for everyone until they open the link they were sent (/play?test=1), which turns it on in that browser and remembers it (see
   settings.ts); only then does the game show its button and option. In full you can't die, and have every weapon and wider aim. It's the
   cheats underneath, so those runs earn no trophies or best score. Taking the beta label off (BETA in config.ts) takes all of this away. */
import { BETA } from '../config';
import { S } from '../settings';
import { G, mode } from '../state';
import { maxShield } from './upgrades';

/** a link that names its own cheats (?cheat=..., or ?cheat=none) has its way instead */
const linked = new URLSearchParams(location.search.replace(/\?/g, '&')).has('cheat');
/** a link that says no cheats at all */
export const noCheats = () => new URLSearchParams(location.search.replace(/\?/g, '&')).get('cheat')?.toLowerCase() === 'none';
export const helpNow = () => (BETA && !linked && S.help !== 'none' ? S.help : 'off');
/** whether this browser belongs to one of those testers */
export const tester = () => BETA && !linked && S.help !== 'none';
/** the run it was last set for, and how */
let on: object | null = null,
  was = '';
export function stepHelp() {
  if (mode !== 'play' || !G.live) return;
  const want = helpNow();
  if (on === G && was === want) return;
  on = G;
  was = want;
  if (want === 'off') {
    /* (only what it gave: a code you typed stays) */
    if (G.helped) G.unstop = G.loaded = G.helped = false;
    return;
  }
  if (want === 'full') G.loaded = true;
  else if (G.helped) G.loaded = false;
  G.unstop = G.helped = true;
  G.shield = maxShield();
  if (G.tr) G.tr.cheat = true;
}
