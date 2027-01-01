/* The escort over the suspension bridge: a Guard convoy drives the deck ahead of you, and enemy blockades stand in its way. It stops at each until both
   gun posts are down, then drives on. Fly past one still standing and the convoy rams its own way through, which costs it a vehicle.
   The bridge and its blockades are laid out in level/convoy.ts and level/city.ts; the blockades' guns are the city roadblocks' (city.ts). */
import { telling } from './story';
import { mark } from './goals';
import { ECOL, H, W } from '../config';
import { tone } from '../audio/sfx';
import { announce } from '../dom';
import { BX, Y } from '../level/track';
import { popText } from '../render/fx';
import { G } from '../state';
import type { GroundType } from '../types';
import { radio } from '../ui/radio';
import { blastAt } from './blast';
import { floor } from './groundShape';
import { T } from './trophies';

/** how far ahead of you the last of them drives, and between one and the next */
const NEAR = 44,
  GAP = 13;
const COLUMN: GroundType[] = ['jeep', 'tank', 'truck', 'apc', 'truck'];

export function stepEscort(dt: number, on: boolean) {
  const c = G.L.convoy,
    b = c?.br;
  if (!c || !b) return;
  const stops = (G.L.city?.roads ?? []).filter((r) => r.br);
  if (!G.esc) {
    if (!on || c.done || G.z < c.z || G.z > c.end - G.v * 6 || G.boss || G.af || G.cave) return;
    c.done = 1;
    G.esc = { t: 0, units: COLUMN.map((type, i) => ({ type, x: i % 2 ? 4.4 : -4.4, z: G.z - 20 - i * GAP, t: i })) };
    radio('base', 'Base to Guard Vector One, our convoy has to cross this bridge.', 'Enemy blockades ahead. Shoot out the gun posts to let it through.');
    if (telling(5)) radio('base', 'One of those trucks is carrying a sealed crate.', 'Get it across, and don’t ask me what’s in it.', 'story');
    announce(`Friendly convoy on the bridge. ${stops.length} blockades to clear.`);
    return;
  }
  const e = G.esc,
    live = e.units.filter((u) => !u.gone);
  e.t += dt;
  live.forEach((u, i) => {
    /* its place in the column, unless a blockade is in the way */
    const stop = stops.find((r) => !r.done && r.z > u.z),
      want = e.out ? G.z + 500 : G.z + NEAR + (live.length - 1 - i) * GAP,
      v = Math.max(0, Math.min(G.v * 1.9, G.v + (want - u.z) * 1.2)),
      z = u.z + v * dt,
      to = stop ? Math.max(u.z, Math.min(z, stop.z - 13 - i * GAP)) : z;
    u.t += (to - u.z) / 14;
    u.z = to;
    /* (off the far end of the bridge, and away) */
    if (u.z > b.z1 - 8) u.gone = 1;
  });
  if (!e.out && G.z > c.end) {
    const through = live.length,
      all = through === COLUMN.length,
      pts = all ? 3000 : through * 400;
    e.out = 1;
    G.score += pts;
    T.score();
    popText(W / 2, H * 0.26, through ? `${all ? 'Whole convoy' : `${through} of ${COLUMN.length} vehicles`} across +${pts}` : 'The convoy is cut off', through ? ECOL.pu : '#ff9a4a', 2.4);
    if (through) radio('base', all ? 'The whole convoy is across. Outstanding, Guard Vector One!' : `${through} of ${COLUMN.length} vehicles made it across.`, all ? 'They owe you one.' : 'Good work out there.');
    else radio('base', 'Be advised, the convoy is cut off. They’re turning back.', 'We’ll find them another way.');
    announce(through ? `${through} of ${COLUMN.length} vehicles made it across the bridge. ${pts} bonus points.` : 'A blockade is still standing. The convoy is turning back.');
    if (all) mark('escort');
    if (all) tone(523, 1046, 0.5, 'triangle', 0.09);
  }
  if (G.boss || G.cave || !live.length || G.z > b.z1 + 60) G.esc = null;
}
/** a blockade came down: how that reads */
export function blockadeDown() {
  const all = (G.L.city?.roads ?? []).filter((r) => r.br),
    got = all.filter((r) => r.done === 2).length;
  G.score += 500;
  popText(W / 2, H * 0.28, `Blockade ${got} of ${all.length} cleared +500`, '#9ff3ff', 1.8);
  announce(`Blockade ${got} of ${all.length} cleared. The convoy is moving. 500 points.`);
  tone(660, 990, 0.2, 'triangle', 0.07);
}
/** you flew past one still standing: its guns take the leading vehicle waiting there (never the last one) */
export function blockadeMissed() {
  const wait = (G.esc?.units ?? []).filter((u) => !u.gone);
  if (wait.length < 2) return;
  const u = wait[0];
  u.gone = 1;
  blastAt(BX(u.z) + u.x, Y(u.z) + floor(u.z) + 2, u.z, 6);
  radio('base', 'Be advised, the convoy’s ramming through! They’ve lost a vehicle.', 'Clear the next one for them.');
  announce('You left a blockade standing. The convoy rammed through it and lost a vehicle.');
}
