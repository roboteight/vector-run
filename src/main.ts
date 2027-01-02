/* Vector Run entry point: wire up the page, then run the frame loop. */
import { tips } from './ui/tip';
import { spawnWave } from './game/update';
import { initAirOffer } from './game/airfight';
import './theme.scss';
import './style.css';
import { makeRun } from './game/run';
import { initInput } from './input';
import { step } from './loop';
import { stepPad } from './gamepad';
import { END } from './config';
import { G, inp, mode, setSaved } from './state';
import type { Saved } from './types';
import { $ } from './dom';
import { accountNews, act, backFromDiscord, installNews, menuNow, pause, progressNews, preloadVR, titleMenu, vrPress, vrTop } from './ui/menu';
import { detectVR, vr } from './vr/flag';
import { drawMe, initMe } from './ui/me';
import { initTop } from './ui/top';
import { initNews } from './ui/news';
import { initOptions } from './ui/options';
import { initInstall } from './install';
import { initPwa } from './pwa';
import { initFullscreen } from './ui/fullscreen';
import { stayAwake } from './ui/phone';
import { pace } from './render/pace';
import { initAnalytics } from './analytics';
import { accountsOn, catchDiscord, fromDiscord, initAccount, onAccount } from './account';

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

/* while the game is in VR the headset runs the steps (vr/vr.ts); this loop keeps ticking over, ready for when it ends */
let busy = 0;
function frame(now: number) {
  stayAwake();
  stepPad(now);
  if (!vr.on) {
    pace(now, busy);
    const t = performance.now();
    step(now);
    busy = performance.now() - t;
  }
  requestAnimationFrame(frame);
}

function start(d?: Saved) {
  setSaved(d && d.sector && d.sector <= END ? d : {});
  /* a non-live run plays behind the title menu */
  makeRun(Math.floor(Math.random() * 1e6), 1, 0, 5, false);
  titleMenu();
  /* (Log in, or your picture, on the site's pages leads here) */
  if (location.hash === '#account' && accountsOn()) {
    history.replaceState(null, '', location.pathname + location.search);
    act('account');
  }
  if (fromDiscord()) void backFromDiscord();
  requestAnimationFrame(frame);
}

/* (you came to log in, or you've just been to Discord to do it: What's new can wait) */
const login = accountsOn() && (location.hash === '#account' || /[?&]state=/.test(location.search));
/* (before the visit is counted: the address may have a one-time code in it) */
catchDiscord();
initOptions();
initAirOffer();
initInput();
initPwa();
initFullscreen(pause);
initAnalytics();
/* (after analytics, which counts it) */
initInstall(installNews);
onAccount(() => (accountNews(), drawMe()), progressNews);
initAccount();
initMe();
initTop();
tips();
/* offer VR when there's a headset: once the answer comes, refresh the title menu if it's showing */
$('#o-vr').addEventListener('click', () => vrPress());
detectVR(() => {
  preloadVR();
  vrTop();
  if (mode === 'title' && menuNow.title === 'Vector Run') titleMenu();
});
const hot = window.claude?.hot;
hot?.snapshot?.(() =>
  G && G.live
    ? { seed: G.seed, sector: G.sector, score: G.score, shield: G.shield, bombs: G.bombs, tier: G.tier, ammo: G.ammo, up: G.up, time: G.time }
    : {},
);
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
initNews(login);

/* dev server only (stripped from builds): lets automated browser tests reach the running game */
if (import.meta.env.DEV) Object.assign(window, { __G: () => G, __inp: inp, __wave: spawnWave });
