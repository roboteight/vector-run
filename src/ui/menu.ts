/* The in-screen dialog: title, pause, sector clear and game over. Focus is trapped inside it while open. */
import { cv, menu, $, announce, scr } from '../dom';
import { tone, au } from '../audio/sfx';
import { muInit } from '../audio/music';
import { BIOME } from '../config';
import { clearCp, enter, fromCp, loadCp, makeRun } from '../game/run';
import { best, S, setBest, THM } from '../settings';
import { G, inp, mode, saved, setMode, setSaved } from '../state';
import { resetHud } from './hud';
import { earned, trophyList, TROPHIES } from '../game/trophies';
import { fsAble, isFs, toggleFs } from './fullscreen';
import { track } from '../analytics';

const fsBtn = (): [string, Action][] => (fsAble() ? [[isFs() ? 'Exit full screen' : 'Full screen', 'fs']] : []);

const MT = $('#mt'),
  MP = $('#mp'),
  MB = $('#mb'),
  ML = $('#ml'),
  hudEl = $('#hud');

type Action = 'new' | 'cont' | 'resume' | 'cp' | 'cpl' | 'next' | 'trophies' | 'back' | 'fs';

function show(title: string, text: string, btns: [string, Action][], list?: HTMLElement) {
  MT.textContent = title;
  MP.textContent = text;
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
    b.unshift([`Continue sector ${c.sector} from ${c.boss ? 'the boss' : `checkpoint ${c.n}`}`, 'cpl']);
  b.push([trophyLabel(), 'trophies'], ...fsBtn());
  show(
    'Vector Run',
    `Ride the rail, keep the reticle hot and blow every neon pest apart before it reaches you.${best ? ` Best score ${best}.` : ''}`,
    b,
  );
}

export function pause() {
  if (mode !== 'play') return;
  setMode('pause');
  show('Paused', `Sector ${G.sector} · score ${G.score}. Options below apply straight away.`, [
    ['Resume', 'resume'],
    ['Restart run', 'new'],
    [trophyLabel(), 'trophies'],
    ...fsBtn(),
  ]);
  announce('Paused');
}

/** the boss is down: bank a shield and offer the next sector */
export function clear() {
  setMode('clear');
  G.shield = Math.min(5, G.shield + 1);
  show(
    `Sector ${G.sector} clear`,
    `Score ${G.score}. Shield restored to ${G.shield}. The next sector is faster, longer and meaner.`,
    [[`Enter sector ${G.sector + 1}`, 'next']],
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
    `Score ${G.score}${nb ? ', a new best' : ` · best ${best}`}. You reached sector ${G.sector}.${cp ? ` Retry from ${cp.boss ? 'the checkpoint before the boss' : `checkpoint ${cp.n}`} with your score and cannons as they were there, and 3 shields.` : ''}`,
    cp
      ? [
          ['Retry from checkpoint', 'cp'],
          ['Run it again', 'new'],
        ]
      : [['Run it again', 'new']],
  );
  announce(`Run over. Score ${G.score}.`);
  track('run_over', { sector: G.sector, score: G.score });
  setSaved({});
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

function act(a: Action) {
  /* a click is the user gesture browsers need before audio can start */
  au();
  if (S.music) muInit();
  if (a === 'fs') return toggleFs();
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
