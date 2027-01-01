/* What's said as you reach each of the worlds you follow the stolen key to, and home again after them. (The Dune sea's own is in worm.ts.) */
import { announce } from '../dom';
import { isCaves } from '../level/caves';
import { isHive, isMoon } from '../level/moon';
import { G } from '../state';
import { radio } from '../ui/radio';

export function stepArrivals(on: boolean) {
  const L = G.L;
  if (!on || L.pas || L.said || G.endless || G.z < G.v * 1.5 || G.z > G.v * 7) return;
  if (isMoon(G.sector)) {
    L.said = 1;
    radio('copilot', 'Ice! Everything’s ice!', 'That carrier’s still running with our key. Where it goes, we go.');
    announce('You’ve come down on a frozen moon, under a huge ringed planet. The enemy carrier is still ahead of you.');
  } else if (isCaves(G.sector)) {
    L.said = 1;
    radio('copilot', 'Well, that’s one way down.', 'I can see engine light down here. That carrier came this way. Follow it.');
    announce('You have fallen through the ice into caves under the moon. The carrier’s trail leads deeper in.');
  } else if (G.L.hive) {
    L.said = 1;
    radio('copilot', 'It’s a city. They grew it.', 'That carrier has to be here somewhere. Keep your guns up.');
    announce('You’ve come down on the infested planet, over the Hive city: towers and bridges of living bone. The carrier with the firing key is somewhere ahead.');
  } else if (G.sector > 1 && !isHive(G.sector) && isHive(G.sector - 1)) {
    L.said = 1;
    radio('base', 'Say again? Guard Vector One! You’re back! We’d written you off!', 'That carrier beat you home, and the key’s armed. The Kraken has it. Get to the coast!');
    announce('You’re home. The firing key got here first, armed, and the satellite has started to charge. Head for the coast.');
  }
}
