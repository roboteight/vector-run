/* Leaving a world (game/departFilm.ts): the ground dropping away, the world falling behind you and the carrier, and the asteroids and far worlds ahead */
import { makeThief } from '../game/carrierShape';
import { AHEAD, BEHIND, FROM, outCarrier, outCraft, outHeight, outTime, view } from '../game/departFilm';
import type { Cut } from '../game/strikeCut';
import { S } from '../settings';
import { G } from '../state';
import type { V3 } from '../types';
import { ground } from './arriveFilm';
import { drawCarrier } from './carrier';
import { drawCraft } from './craft';
import { asteroid, dustRock, earth, farWorlds, hiveRock, iceMoon, WORLDS } from './passage';

const n = (i: number, j: number) => {
  const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5;
  return q - Math.floor(q);
};
/** the asteroids ahead: thick to the sides, clear down the middle */
const ROCKS = Array.from({ length: 26 }, (_, i) => {
  const s = i % 2 ? 1 : -1,
    r = 5 + n(i, 1) ** 2 * 26;
  return { p: [s * (26 + r * 1.6 + n(i, 2) * 150), (n(i, 3) - 0.5) * 130, 110 + i * 26] as V3, r, a: i * 1.7 };
}).reverse();
function carrier(at: V3, toward: boolean, pitch: number) {
  const was = G.cv;
  G.cv = { ...makeThief(at, toward ? Math.PI : 0), tilt: pitch };
  drawCarrier();
  G.cv = was;
}
export function drawDepart(c: Cut) {
  const to = c.out as Exclude<NonNullable<Cut['out']>, 'ark'>,
    [i, k] = view(c),
    t = S.calm ? 0 : outTime(c),
    q = outCraft(c),
    cv = to === 'home' ? null : outCarrier(c);
  if (i === 0) {
    ground(FROM[to], outHeight(c), (S.calm ? 0 : outTime(c) * 190) + 400);
    if (cv) carrier(cv, false, 0.3);
    return drawCraft(q.p, Math.PI, outTime(c), q.roll, q.pitch);
  }
  if (i === 1) {
    ({ launch: earth, dunes: dustRock, moon: iceMoon, hive: hiveRock, home: earth })[FROM[to] as 'launch'](BEHIND);
    const both: [number, () => void][] = [[q.p[2], () => drawCraft(q.p, 0, outTime(c), q.roll, q.pitch)]];
    if (cv) both.push([cv[2], () => carrier(cv, true, 0)]);
    for (const [, f] of both.sort((a, b) => b[0] - a[0])) f();
    return;
  }
  farWorlds(to, [0, 0, 0]);
  WORLDS[to](AHEAD);
  for (const o of ROCKS) if (o.p[2] > 44 * k) asteroid(o.p, o.r, o.a, t * 0.12, o.p[2] > 320);
  if (cv) carrier(cv, false, 0);
  drawCraft(q.p, Math.PI, outTime(c), q.roll, q.pitch);
}
