/* One step of the game: move everything on, draw it and refresh the HUD. The page's frame loop runs it, or the
   headset's while the game is in VR. */
import { stepClock } from './game/clock';
import { stepFinale } from './game/finale';
import { stepBack, stepCut } from './game/strikeCut';
import { stepBlood } from './game/gore';
import { update } from './game/update';
import { keepPace } from './game/trophies';
import { render } from './render/render';
import { stepFx } from './render/fx';
import { S } from './settings';
import { G, mode } from './state';
import { hud } from './ui/hud';

let last = 0;
const on = () => mode === 'play';
export function step(now: number) {
  const rdt = last ? Math.max(0, Math.min(0.05, (now - last) / 1000)) : 0,
    sp = +S.speed || 1,
    dt = rdt * sp;
  /* (the whole of a slow step, which the game itself only takes part of) */
  if (last) stepClock((now - last) / 1000);
  last = now;
  stepBack(rdt);
  if (G.cut) stepCut(rdt);
  else if (mode === 'end') stepFinale(rdt);
  else if (mode === 'play' || mode === 'title') {
    /* slower than normal, your own steering, rolls and guns keep their usual pace. Faster, everything speeds up together, so nothing in your way
       comes round quicker than a roll does; and a long step is taken in two, so that no shot jumps past what it should hit */
    const n = dt > 0.05 ? 2 : 1,
      real = mode === 'play' && sp > 1 ? dt : rdt,
      game = mode === 'title' ? Math.min(dt, rdt) : dt,
      was = G;
    if (on()) keepPace();
    for (let i = 0; i < n && G === was && (i === 0 || on()) && !G.cut; i++) {
      update(game / n, real / n);
      if (G === was) stepBlood(game / n);
    }
  }
  else {
    G.bo = [];
    stepFx(rdt);
    G.hurt = Math.max(0, G.hurt - rdt);
    G.shake = 0;
    G.shx = G.shy = 0;
  }
  render();
  if (G.live && !G.cut) hud();
}
