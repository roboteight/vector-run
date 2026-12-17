/* The in-screen dialog: title, pause, sector clear and game over. Focus is trapped inside it while open. */
import { cv, menu, $, announce, scr } from '../dom';
import { tone, au } from '../audio/sfx';
import { muInit } from '../audio/music';
import { BIOME } from '../config';
import { clearCp, cpName, enter, fromCp, loadCp, makeRun, sectorCp } from '../game/run';
import { best, S, setBest, THM } from '../settings';
import { G, inp, mode, saved, setMode, setSaved } from '../state';
import { resetHud } from './hud';
import { earned, trophyList, TROPHIES } from '../game/trophies';
import { fsAble, isFs, toggleFs } from './fullscreen';
import { track } from '../analytics';
import { setLinked, vr } from '../vr/flag';

/* the VR renderer, loaded as soon as the browser says it can do VR, so that pressing Enter VR can start the
   session straight away (browsers only allow that in direct response to the press) */
let vrMod: Promise<typeof import('../vr/vr')> | null = null;
export function preloadVR() {
  if (__VR__ && !vrMod) vrMod = import('../vr/vr');
}

const fsBtn = (): [string, Action][] =>
  fsAble() && !vr.on ? [[isFs() ? 'Exit full screen' : 'Full screen', 'fs']] : [];
/* in the VR edition the button starts or ends VR; in the ordinary game it opens the VR edition */
const vrText = () => (vr.on ? 'Leave VR' : vr.ok && __VR__ ? 'Enter VR' : 'VR headset');
/* always offered: without a headset it explains how to play in one */
const vrBtn = (): [string, Action][] => [[vrText(), 'vr']];
/* in the headset: each hand fires its own cannon, or both follow one hand */
const linkText = () => (vr.linked ? 'Cannons: linked to one hand' : 'Cannons: one in each hand');
const linkBtn = (): [string, Action][] => (vr.on ? [[linkText(), 'link']] : []);
/* in the headset, where there's no keyboard to type them on: the VR keyboard for cheat codes */
const codeBtn = (): [string, Action][] => (vr.on ? [['Cheat code', 'code']] : []);

const MT = $('#mt'),
  MP = $('#mp'),
  MB = $('#mb'),
  ML = $('#ml'),
  hudEl = $('#hud');

export type Action = 'new' | 'cont' | 'resume' | 'cp' | 'cpl' | 'next' | 'trophies' | 'back' | 'fs' | 'vr' | 'link' | 'code';

/** what the menu shows now, for the VR view's own copy of it; v changes whenever it does */
export const menuNow = { title: '', text: '', btns: [] as [string, Action][], v: 0 };
/** after VR starts or stops: relabel the VR button */
export function vrRelabel() {
  const l = vrText(),
    b = MB.querySelector<HTMLButtonElement>('[data-a="vr"]');
  if (b) b.textContent = l;
  for (const x of menuNow.btns) if (x[1] === 'vr') x[0] = l;
  menuNow.v++;
}

function show(title: string, text: string, btns: [string, Action][], list?: HTMLElement) {
  MT.textContent = title;
  /* the title screen wears the front page's chrome-cyan logo lettering; other menus keep the red headline */
  MT.classList.toggle('logo', title === 'Vector Run');
  MP.textContent = text;
  Object.assign(menuNow, { title, text, btns, v: menuNow.v + 1 });
  ML.replaceChildren(...(list ? [list] : []));
  ML.hidden = !list;
  MB.replaceChildren(
    ...btns.map(([l, a]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.a = a;
      b.textContent = l;
      return b;
    }),
  );
  menu.hidden = false;
  cv.classList.remove('play');
  inp.kFire = inp.pFire = false;
  inp.keys = {};
  MB.querySelector('button')!.focus({ preventScroll: true });
}

export function play() {
  setMode('play');
  menu.hidden = true;
  hudEl.hidden = false;
  cv.classList.add('play');
  resetHud();
  scr.focus({ preventScroll: true });
  announce(`Sector ${G.sector}, ${THM().name} zone, ${BIOME[G.L.biome]}. Shield ${G.shield} of 5. ${G.bombs} nova.`);
}

function newRun() {
  track('run_start', { sector: 1 });
  clearCp();
  makeRun(Math.floor(Math.random() * 1e6), 1, 0, 3, true);
  play();
}

export function titleMenu() {
  setMode('title');
  hudEl.hidden = true;
  const b: [string, Action][] = [['Start run', 'new']];
  if (saved.sector) b.unshift([`Continue sector ${saved.sector}`, 'cont']);
  const c = loadCp();
  if (c && c.sector)
    b.unshift([c.start ? `Continue from the start of sector ${c.sector}` : `Continue sector ${c.sector} from ${c.boss ? 'the boss' : `checkpoint ${c.n}`}`, 'cpl']);
  b.push(...vrBtn(), [trophyLabel(), 'trophies'], ...fsBtn());
  show(
    'Vector Run',
    `Ride the rail, keep the reticle hot and blow every neon pest apart before it reaches you.${best ? ` Best score ${best}.` : ''}`,
    b,
  );
}

/** the headset controls, on the VR pause menu */
const VR_KEYS =
  ' Each trigger fires its cannon, grip fires the special. Thumbstick up switches special, down raises the deflector, sideways leans, click side-steps. A nova, B pause, X satellite, Y airstrike.';
export function pause() {
  if (mode !== 'play') return;
  setMode('pause');
  show('Paused', `Sector ${G.sector} · score ${G.score}.${vr.on ? VR_KEYS : ' Options below apply straight away.'}`, [
    ['Resume', 'resume'],
    ['Restart run', 'new'],
    ...linkBtn(),
    ...codeBtn(),
    ...vrBtn(),
    [trophyLabel(), 'trophies'],
    ...fsBtn(),
  ]);
  announce('Paused');
}

/** the boss is down: bank a shield and offer the next sector */
export function clear() {
  setMode('clear');
  G.shield = Math.min(5, G.shield + 1);
  sectorCp();
  show(
    `Sector ${G.sector} clear`,
    `Score ${G.score}. Shield restored to ${G.shield}. The next sector is faster, longer and meaner.`,
    [[`Enter sector ${G.sector + 1}`, 'next'], ...vrBtn()],
  );
  announce(`Sector ${G.sector} clear. Score ${G.score}.`);
  track('sector_clear', { sector: G.sector, score: G.score });
  tone(440, 880, 0.4, 'triangle', 0.12);
}

export function over() {
  setMode('over');
  G.live = false;
  const nb = G.score > best;
  if (nb) setBest(G.score);
  const cp = G.cp;
  show(
    'Run over',
    `Score ${G.score}${nb ? ', a new best' : ` · best ${best}`}. You reached sector ${G.sector}.${cp ? ` Retry from ${cpName(cp)} with your score and cannons as they were there, and 3 shields.` : ''}`,
    cp ? [['Retry from checkpoint', 'cp'], ['Run it again', 'new'], ...vrBtn()] : [['Run it again', 'new'], ...vrBtn()],
  );
  announce(`Run over. Score ${G.score}.`);
  track('run_over', { sector: G.sector, score: G.score });
  setSaved({});
}

/** the VR headset buttons (Options, and the header's when there's a headset): start or end VR, or explain how
    to play in a headset when this browser has none */
const NO_VR = "No VR headset found here. Open vectorrun.net/vr in your headset's browser, such as the Meta Quest Browser, and choose Enter VR.";
export function vrPress() {
  if (vr.ok) return toggleVR();
  /* say it where the button was pressed: in the open menu, or under the Options buttons (a live region) */
  if (!menu.hidden && menu.contains(document.activeElement)) {
    MP.textContent = NO_VR;
    menuNow.text = NO_VR;
    menuNow.v++;
    announce(NO_VR);
    return;
  }
  $('#o-disp').innerHTML =
    'No VR headset found here. Open <a href="vr">vectorrun.net/vr</a> in your headset\'s browser, such as the Meta Quest Browser, and choose Enter VR.';
  /* from the header button the note is further down the page: bring it into view */
  $('#o-disp').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

/** start or end VR; in the ordinary game, go to the VR edition, which has the VR renderer */
function toggleVR() {
  if (!__VR__) {
    location.href = 'vr';
    return;
  }
  preloadVR();
  vrMod!
    .then((m) => (vr.on ? m.exitVR() : m.enterVR()))
    .catch(() => announce("Couldn't start VR. Check the headset is on and try again."));
}

const trophyLabel = () => `Trophies ${earned()}/${TROPHIES.length}`;

/** the trophy room: every trophy, earned or not, with how to get the locked ones */
function trophyRoom() {
  const n = earned(),
    box = document.createElement('div');
  box.className = 'troom';
  box.tabIndex = 0;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Trophy list');
  box.append(trophyList());
  show(
    'Trophies',
    `You've earned ${n} of ${TROPHIES.length}. Locked trophies show how to earn them. They're kept in this browser.`,
    [['Back', 'back']],
    box,
  );
}

export function act(a: Action) {
  /* a click is the user gesture browsers need before audio can start */
  au();
  if (S.music) muInit();
  if (a === 'fs') return toggleFs();
  if (a === 'vr') return vrPress();
  /* (the VR view opens its own keyboard for this) */
  if (a === 'code') return;
  if (a === 'link') {
    setLinked(!vr.linked);
    const l = linkText(),
      b = MB.querySelector<HTMLButtonElement>('[data-a="link"]');
    if (b) b.textContent = l;
    for (const x of menuNow.btns) if (x[1] === 'link') x[0] = l;
    return announce(l);
  }
  if (a === 'trophies') return trophyRoom();
  if (a === 'back') return mode === 'pause' ? (setMode('play'), pause()) : titleMenu();
  if (a === 'new') newRun();
  else if (a === 'cont') {
    makeRun(
      saved.seed || 1,
      saved.sector!,
      saved.score || 0,
      saved.shield || 3,
      true,
      saved.bombs ?? 1,
      saved.tier || 1,
    );
    setSaved({});
    play();
  } else if (a === 'resume') play();
  else if (a === 'cp' && G.cp) {
    fromCp(G.cp);
    play();
  } else if (a === 'cpl') {
    const c = loadCp();
    if (c) {
      fromCp(c);
      play();
    } else newRun();
  } else if (a === 'next') {
    G.sector++;
    enter();
    play();
  }
}

MB.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('button');
  if (b) act(b.dataset.a as Action);
});
menu.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && MT.textContent === 'Trophies') {
    /* Escape leaves the trophy room first */
    e.preventDefault();
    e.stopPropagation();
    act('back');
    return;
  }
  if (e.key === 'Escape' && mode === 'pause') {
    /* stop here, or the same keypress reaches the game's Escape handler and pauses again */
    e.preventDefault();
    e.stopPropagation();
    act('resume');
    return;
  }
  if (e.key !== 'Tab') return;
  /* the trap cycles the buttons and, in the trophy room, the scrollable list */
  const bs = [...menu.querySelectorAll<HTMLElement>('#ml [tabindex="0"], #mb button')],
    i = bs.indexOf(document.activeElement as HTMLElement);
  e.preventDefault();
  bs[(i + (e.shiftKey ? -1 : 1) + bs.length) % bs.length].focus();
});
