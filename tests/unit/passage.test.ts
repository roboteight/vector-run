import { describe, expect, it } from 'vitest';
import { update } from '../../src/game/update';
import { fromCp } from '../../src/game/run';
import { passSector, type PassTo } from '../../src/level/passage';
import { X, Y } from '../../src/level/track';
import { setCam } from '../../src/render/camera';
import { G, setMode } from '../../src/state';
import type { Checkpoint } from '../../src/types';
import { story } from './help';

/** start at the way into the sector this flight leads to, as the game does once the boss before it is beaten (landed: past the flight) */
function start(to: PassTo, landed = false) {
  /* (a checkpoint is loaded over a run) */
  if (!G) story();
  fromCp({ seed: 7, sector: passSector(to), score: 0, tier: 1, z: 0, n: 0, of: 0, boss: false, start: true, landed } as Checkpoint);
  setMode('play');
  G.unstop = true;
}
/** let the game go by, from the seat: where enemies are on the screen counts, and nothing is drawn here */
function go(dt: number) {
  setCam({ x: X(G.z), y: Y(G.z), z: G.z, cy: 1, sy: 0, cp: 1, sp: 0, yaw: 0, pitch: 0 });
  update(dt, dt);
}

describe('flights between worlds', () => {
  /* (the flight counts as the sector it leads to, so that sector's boss could turn up in open space: the Kraken did, on the way home) */
  it.each(['dunes', 'moon', 'hive', 'home', 'ark'] as const)('on the way to %s, the next boss waits for its own sector', (to) => {
    start(to);
    expect(G.L.pas?.to).toBe(to);
    const seen = new Set<string>();
    /* (the last stretch, where a boss would make its entrance) */
    G.z = G.L.len - G.v * 24;
    for (let i = 0; i < 40 * 20 && G.L.pas; i++) {
      go(1 / 20);
      if (!G.L.pas) break;
      for (const [k, there] of Object.entries({ kraken: G.kr, onTheHorizon: G.wid, gyre: G.orb, worm: G.wrm, boss: G.boss })) if (there) seen.add(k);
    }
    expect([...seen]).toEqual([]);
    expect(G.L.pas, 'the flight ended').toBeUndefined();
  });
});

describe('the Kraken’s own sector', () => {
  it('still has the Kraken calling its satellite at the end', () => {
    start('home', true);
    expect(G.L.pas).toBeUndefined();
    G.z = G.L.len - G.v * 4;
    go(1 / 20);
    expect(G.kr?.kind).toBe('arrive');
  });
});
