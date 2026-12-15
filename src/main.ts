/* Vector Run entry point: wire up the page, then run the frame loop. */
import './style.css';
import { update } from './game/update';
import { makeRun } from './game/run';
import { initInput } from './input';
import { render } from './render/render';
import { stepFx } from './render/fx';
import { S } from './settings';
import { G, inp, mode, setSaved } from './state';
import type { Saved } from './types';
import { hud } from './ui/hud';
import { pause, titleMenu } from './ui/menu';
import { initOptions } from './ui/options';
import { initPwa } from './pwa';
import { initFullscreen } from './ui/fullscreen';
import { initAnalytics } from './analytics';

/** optional hooks from the Claude artifact host, which keeps a run alive across a page update */
interface HotHost {
  snapshot?: (fn: () => Saved) => void;
  ready?: (fn: (d: Saved) => void) => void;
  data?: Saved;
}
declare global {
  interface Window {
    claude?: { hot?: HotHost };
  }
}

let last = performance.now();
function frame(now: number) {
  const rdt = Math.min(0.05, (now - last) / 1000),
    dt = rdt * (+S.speed || 1);
  last = now;
  if (mode === 'play' || mode === 'title') update(dt, rdt);
  else {
    G.bo = [];
    stepFx(rdt);
    G.hurt = Math.max(0, G.hurt - rdt);
    G.shake = 0;
    G.shx = G.shy = 0;
  }
  render();
  if (G.live) hud();
  requestAnimationFrame(frame);
}

function start(d?: Saved) {
  setSaved(d && d.sector ? d : {});
  /* a non-live run plays behind the title menu */
  makeRun(Math.floor(Math.random() * 1e6), 1, 0, 3, false);
  titleMenu();
  requestAnimationFrame((t) => {
    last = t;
    frame(t);
  });
}

initOptions();
initInput();
initPwa();
initFullscreen(pause);
initAnalytics();
const hot = window.claude?.hot;
hot?.snapshot?.(() =>
  G && G.live
    ? { seed: G.seed, sector: G.sector, score: G.score, shield: G.shield, bombs: G.bombs, tier: G.tier, ammo: G.ammo }
    : {},
);
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});

/* dev server only (stripped from builds): lets automated browser tests reach the running game */
if (import.meta.env.DEV) Object.assign(window, { __G: () => G, __inp: inp });
