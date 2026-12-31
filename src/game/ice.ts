/* The Icebreaker's fight: it drives round the snowfield on four tracks you can shoot off, turning wide as it loses them. With its last gun gone it
   tears itself open, its heart bare and its jaws wide, and comes straight for you, spitting ice. */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import type { Boss, BossSeg } from '../types';
import { radio } from '../ui/radio';
import { look } from './bossShape';
import { levAim } from './bossShape';
import { GUN_AT, iceAt, ICE_POS, isIceTrack } from './iceShape';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function iceAim(b: Boss, dt: number) {
  const bare = b.segs.every((g) => g.gone || isIceTrack(g.i));
  if (bare && !b.xf) {
    popText(W / 2, H * 0.22, 'It’s tearing itself open!', look.core, 2.4);
    announce(`${look.name} has no guns left. It tears its own shell open and comes straight for you, spitting ice. Its heart is bare: shoot it.`);
    radio('copilot', 'It’s ripping itself apart!', 'It’s coming straight at us. Its heart’s right there. Shoot it!');
    crunch(0.8, 1.4, 500);
    tone(60, 220, 1.6, 'sawtooth', 0.1);
    b.goal = undefined;
    b.fireT = 1.8;
  }
  if (bare) b.xf = Math.min(1, (b.xf ?? 0) + dt / 1.6);
  for (const g of b.segs) {
    if (g.gone || isIceTrack(g.i)) continue;
    /* (the deck gun follows you all the time, faster as it charges) */
    const at = g.i === 4 ? iceAt(...GUN_AT) : ICE_POS[g.i],
      want = levAim(b, at),
      sp = ((g.lock ?? 0) > b.t ? 2.6 : 0.9) * dt,
      y = g.yw ?? 0;
    g.yw = wrap(y + Math.max(-sp, Math.min(sp, wrap(want - y))));
  }
}

export function iceFire(b: Boss, alive: BossSeg[], bare: boolean) {
  const rip = (b.rip ??= []),
    has = (i: number) => alive.some((g) => g.i === i);
  if (bare) {
    /* a fan of ice out of its jaws, then a volley thrown up out of its back */
    if (b.emit++ % 2) for (let k = 0; k < 9; k++) rip.push({ at: b.t + 0.3 + k * 0.1, i: -1, k, sp: (k - 4) * 2.7 });
    else for (let k = 0; k < 7; k++) rip.push({ at: b.t + 0.2 + k * 0.16, i: -2, k, sp: (Math.random() - 0.5) * 18 });
    b.fireT *= 0.75;
    return;
  }
  const sets = [[5, 6], [7, 8], [4], [9, 10]].map((s) => s.filter(has));
  let n = b.emit++ % 4;
  for (let j = 0; j < 4 && !sets[n].length; j++) n = (n + 1) % 4;
  const dir = Math.random() < 0.5 ? -1 : 1;
  sets[n].forEach((i, j) => {
    const g = b.segs[i];
    if (n === 0) {
      /* the watchtowers sweep across you from opposite sides */
      g.lock = b.t + 2;
      for (let k = 0; k < 9; k++) rip.push({ at: b.t + 0.3 + k * 0.11, i, k, sp: (j ? -dir : dir) * (k - 4) * 2.3 });
    } else if (n === 1) for (let k = 0; k < 5; k++) rip.push({ at: b.t + 0.4 + j * 0.35 + k * 0.2, i, k, sp: (Math.random() - 0.5) * 20 });
    else if (n === 2) {
      /* the deck gun charges, its muzzle brightening, and fires two slugs dead straight */
      g.lock = b.t + 2;
      b.chg = 1.2;
      tone(90, 760, 1.2, 'sawtooth', 0.05);
      for (let k = 0; k < 2; k++) rip.push({ at: b.t + 1.2 + k * 0.5, i, k, sp: k ? dir * 5 : 0 });
    } else for (let k = 0; k < 4; k++) rip.push({ at: b.t + 0.5 + j * 0.5 + k * 0.13, i, k, sp: (k - 1.5) * 4 });
  });
  b.fireT *= 0.8;
}
