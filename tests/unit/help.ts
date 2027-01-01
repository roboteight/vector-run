import { makeRun } from '../../src/game/run';
import { G, setMode } from '../../src/state';

/** start a real run at a sector, as Story mode does */
export function story(sector = 1) {
  makeRun(7, sector, 0, 5, true);
  setMode('play');
  return G;
}
