/* The in-screen dialog: title, pause, sector clear and game over. Focus is trapped inside it while open. */
import { arrive, legTo } from '../game/arriveFilm';
import { depart } from '../game/departFilm';
import { goalsNow, goalText, STARS, stars, starsShort } from '../game/goals';
import { tallyShort, tallyText } from '../game/tally';
import { hud } from './hud';
import { cv, menu, $, announce, scr } from '../dom';
import { tone, au } from '../audio/sfx';
import { muInit } from '../audio/music';
import { songNow } from '../audio/tracks';
import { BIOME, END, GUN, H, W } from '../config';
import { helpNow, noCheats, tester } from '../game/help';
import { popText } from '../render/fx';
import { maxShield, offerUps, takeUp, UPS } from '../game/upgrades';
import type { UpKind } from '../types';
import { startFlee } from '../game/flee';
import { passageTo } from '../level/passage';
import { clearCp, cpName, devParam, enter, flyTo, fromCp, loadCp, makeRun, saveCp, sectorCp, uncheated } from '../game/run';
import { best, S, save, setBest, THM } from '../settings';
import { look } from '../game/bossShape';
import { endEndless, endlessBest, endlessSector, sectorName, startEndless } from '../game/endless';
import { tourClear, tourLeft, tourSector } from '../game/tour';
import { G, inp, mode, saved, setMode, setSaved } from '../state';
import { resetHud } from './hud';
import { earned, trophyList, TROPHIES } from '../game/trophies';
import { fsAble, isFs, toggleFs } from './fullscreen';
import { track } from '../analytics';
import { startFinale } from '../game/finale';
import { openNews } from './news';
import { homeOptions, OPTS, stepOption, takeOptions, type OptKey } from './options';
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
/* in the menus only where it starts or ends VR there and then, since in a headset the page is out of reach; everywhere
   else it's the headset icon at the top right of the page */
const vrBtn = (): [string, Action][] => (vr.on || (vr.ok && __VR__) ? [[vrText(), 'vr']] : []);
/** the headset icon's name, which says what it does now */
export function vrTop() {
  const b = $('#vr-top');
  b.setAttribute('aria-label', vrText());
  b.title = vrText();
}
/* in the headset: each hand fires its own cannon, or both follow one hand */
const linkText = () => (vr.linked ? 'Cannons: linked to one hand' : 'Cannons: one in each hand');
const linkBtn = (): [string, Action][] => (vr.on ? [[linkText(), 'link']] : []);
/* the soundtrack's switch, where you can't miss it */
const musText = () => `Music: ${S.music ? 'on' : 'off'}`;
const musBtn = (): [string, Action][] => [[musText(), 'mus']];
/* every option, inside the game (so they work full screen and in the headset); and one option as its own button */
const optsBtn = (): [string, Action][] => [['Options', 'opts']];
const optBtn = (k: OptKey): [string, Action] => [OPTS[k].label(), `opt-${k}`];
/* the instructions, inside the game (so they work full screen and in the headset) */
const howBtn = (): [string, Action][] => [['How to play', 'how']];
/* this release's notes (not in the headset, which can't show the page's own dialogs) */
const newsBtn = (): [string, Action][] => (vr.on ? [] : [["What's new", 'news']]);
/* in the headset, where there's no keyboard to type them on: the VR keyboard for cheat codes */
const codeBtn = (): [string, Action][] => (vr.on ? [['Cheat code', 'code']] : []);

const MT = $('#mt'),
  MP = $('#mp'),
  MB = $('#mb'),
  ML = $('#ml'),
  hudEl = $('#hud');

export type Action =
  `up-${UpKind}` | `opt-${OptKey}` | 'opts' | 'new' | 'new!' | 'title' | 'mus' | 'dfm' | 'endless' | 'cont' | 'resume' | 'cp' | 'cpl' | 'next' | 'trophies' | 'more' | 'less' | 'back' | 'fs' | 'vr' | 'link' | 'code' | 'how' | 'news';

/** what the menu shows now, for the VR view's own copy of it; v changes whenever it does */
export const menuNow = { title: '', text: '', btns: [] as [string, Action][], v: 0 };
/** after VR starts or stops: relabel the VR button */
export function vrRelabel() {
  const l = vrText(),
    b = MB.querySelector<HTMLButtonElement>('[data-a="vr"]');
  if (b) b.textContent = l;
  for (const x of menuNow.btns) if (x[1] === 'vr') x[0] = l;
  vrTop();
  menuNow.v++;
  /* (the options look different in the headset) */
  if (menuNow.title === OPTIONS && !menu.hidden) options();
}

/** a screen opened from a menu (the instructions, the options, the trophies): it closes back to that menu */
const sub = () => [GUIDE, OPTIONS, 'Trophies'].includes(MT.textContent!);
function show(title: string, text: string, btns: [string, Action][], list?: HTMLElement) {
  if (title !== OPTIONS || vr.on) homeOptions();
  MT.textContent = title;
  /* the close button, top right, on those screens */
  const mx = $<HTMLButtonElement>('#mx');
  mx.hidden = !sub();
  mx.setAttribute('aria-label', `Close ${title === GUIDE ? 'the instructions' : title === OPTIONS ? 'the options' : 'the trophies'}`);
  /* the title screen wears the front page's chrome-cyan logo lettering; other menus keep the red headline */
  MT.classList.toggle('logo', title === 'Vector Run');
  MP.textContent = text;
  /* (the results: their first line, the percentage, is big) */
  MP.classList.toggle('brief', !!res && text === res.text && !!tallyShort());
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
  homeOptions();
  setMode('play');
  menu.hidden = true;
  hudEl.hidden = false;
  cv.classList.add('play');
  resetHud();
  scr.focus({ preventScroll: true });
  announce(`${sectorName()}, ${THM().name} zone, ${BIOME[G.L.biome]}. Shield ${G.shield} of ${maxShield()}. ${G.bombs} nova.`);
}

/** a new run replaces your saved checkpoint: past the first sector, ask first */
function askNew() {
  const c = loadCp();
  if (!c || !(c.sector > 1) || (import.meta.env.DEV && (devParam('boss') || devParam('flee')))) return newRun();
  show('Start a new run?', `It replaces your saved checkpoint: ${cpName(c)}${c.start ? '' : ` in sector ${c.sector}`}.`, [
    ['Keep my checkpoint', 'back'],
    ['Start a new run', 'new!'],
  ]);
}
function newRun() {
  track('run_start', { sector: 1 });
  clearCp();
  makeRun(Math.floor(Math.random() * 1e6), 1, 0, 5, true);
  play();
  /* dev only: &arrive=1 with a sector link plays the scene that leads into it */
  if (import.meta.env.DEV && devParam('arrive')) arrive(legTo(G.sector));
  if (import.meta.env.DEV && G.L.pas && !devParam('at')) depart(G.L.pas.to);
  /* dev only: ?finale=1 goes straight to the ending */
  if (import.meta.env.DEV && devParam('finale')) won();
  /* dev only: ?flee=1 starts part-way through the escape from the Ark, a few seconds before you're out, then on into the ending */
  if (import.meta.env.DEV && devParam('flee')) {
    makeRun(Math.floor(Math.random() * 1e6), END, 0, 5, true);
    play();
    startFlee();
    G.flee!.t = 13;
    G.z = G.L.len + G.v * 18;
  }
}

/** Dogfight mode (beta): carrier after carrier, each tougher, joined straight away; the rest of the mode is still
    to be designed */
function newDogfight() {
  track('run_start', { sector: 3, mode: 'dogfight' });
  /* (a layout that's open sky all the way, so there's always room for the next carrier) */
  makeRun(Math.floor(Math.random() * 1e6), 3, 0, 5, true, 1, 1, true);
  G.dfOnly = 1;
  play();
  announce('Dogfight mode. Enemy carriers come one after another, each tougher than the last.');
}

/** Endless mode (beta): one life, new sectors for as long as you last */
function newEndless() {
  startEndless();
  track('run_start', { sector: G.sector, mode: 'endless' });
  play();
  announce('Endless mode. You have one life, and the sectors never stop. How far can you get?');
}
const furthest = (b = endlessBest()) => (b ? `${b.d} sector${b.d === 1 ? '' : 's'}, score ${b.s}` : '');

const titleText = () =>
  `Nineteen sectors, nineteen bosses, one pilot. Keep the reticle hot.${helpNow() === 'off' ? '' : ' Test help is on, so just enjoy it: you can’t die. Trophies and best scores wait until you turn it off.'}${best ? ` Best score ${best}.` : ''}${endlessBest() ? ` Best endless run: ${furthest()}.` : ''}`;
export function titleMenu() {
  setMode('title');
  hudEl.hidden = true;
  const b: [string, Action][] = [['Start run', 'new']];
  b.push(['Endless mode (beta)', 'endless'], ['Dogfight mode (beta)', 'dfm']);
  /* (dev only: a test link offers just its own fight: Continue would carry on a normal run instead) */
  const sec = import.meta.env.DEV && devParam('sector'),
    linked = import.meta.env.DEV && (devParam('boss') || sec);
  if (tester()) b.push(optBtn('help'));
  if (linked) b[0][0] = sec ? `Play sector ${sec} from the start` : `Fight the ${linked}`;
  if (import.meta.env.DEV && devParam('free')) b[0][0] = `${loadCp()?.sector ? 'Start again' : 'Free play'} from sector ${tourSector(0)}`;
  if (saved.sector && !linked) b.unshift([`Continue sector ${saved.sector}`, 'cont']);
  const c = loadCp();
  if (c && c.sector && !linked)
    b.unshift([
      c.start
        ? `Continue from the start of sector ${c.sector}`
        : `Continue sector ${c.sector} from ${c.boss ? 'the boss' : `checkpoint ${c.n}`}`,
      'cpl',
    ]);
  /* (dev only: Free play carries on from your checkpoint; the button after it starts a sector afresh) */
  if (import.meta.env.DEV && devParam('free') && c?.sector) b[0][0] = `Free play: carry on in sector ${c.sector} from ${c.start ? 'its start' : c.boss ? 'the boss' : `checkpoint ${c.n}`}`;
  b.push(...vrBtn(), [trophyLabel(), 'trophies'], ...optsBtn(), ...howBtn(), ...newsBtn(), ...musBtn(), ...fsBtn());
  show(
    'Vector Run',
    titleText(),
    b,
  );
}

/** the headset controls, on the VR pause menu */
const VR_KEYS =
  ' Each trigger fires its cannon, grip fires the special. Thumbstick flicked left or right rolls, held over steers into forks, up switches special, down raises the deflector, click dodges. A nova, B pause, X satellite, Y airstrike.';
/** the gear on the play screen: straight to the options, and Back carries on with your run */
let fromGear = false;
export function openOptions() {
  if (mode !== 'play') return;
  pause();
  fromGear = true;
  options();
}
export function pause() {
  if (mode !== 'play') return;
  fromGear = false;
  const song = songNow();
  setMode('pause');
  show('Paused', `${sectorName()} · score ${G.score}.${goalsNow() ? `\n${goalsNow()}\n` : ''}${song ? ` Song: ${song}.` : ''}${vr.on ? VR_KEYS : ' Changes to the options apply straight away.'}`, [
    ['Resume', 'resume'],
    [G.dfOnly ? 'Restart dogfight mode' : G.endless ? 'Restart endless mode' : 'Restart run', G.dfOnly ? 'dfm' : G.endless ? 'endless' : 'new'],
    ['Main menu', 'title'],
    ...optsBtn(),
    optBtn('rolls'),
    ...linkBtn(),
    ...codeBtn(),
    ...vrBtn(),
    ...howBtn(),
    ...musBtn(),
    [trophyLabel(), 'trophies'],
    ...fsBtn(),
  ]);
  announce('Paused');
}

/** the sector after this one (dev only: Free play passes over the ones already ticked) */
const nextSector = () => (import.meta.env.DEV && devParam('free') ? tourSector(G.sector) : G.sector + 1);
/** the results after a sector: only the percentage and the stars (Chris: less text between levels), with everything else, what got past you
    included, behind a button */
let res: { title: string; text: string; full: string; btns: [string, Action][] } | null = null;
const brief = () => `${tallyShort()}${starsShort()}`;
function showResults(title: string, more: string, full: string, btns: [string, Action][]) {
  res = { title, text: `${brief()}${more}`, full, btns: [...btns, ['See details', 'more']] };
  show(title, res.text, res.btns);
}
export const DETAILS = 'Details';
/** the boss is down: bank a shield and offer the next sector */
export function clear() {
  setMode('clear');
  /* (dev only: tick it off on the play-anything page) */
  if (import.meta.env.DEV) {
    tourClear(!!G.tr?.cp);
    if (G.tly?.end) localStorage.setItem('played-shot-down', '1');
  }
  if (G.endless) G.shield = maxShield();
  if (!G.endless && G.sector >= END && !(import.meta.env.DEV && devParam('free') && tourLeft())) return won();
  const to = nextSector();
  G.shield = Math.min(maxShield(), G.shield + 1);
  if (!G.endless) sectorCp();
  /* pick one of three upgrades and go on (or just go on, once you have them all) */
  const ups = offerUps();
  showResults(
    `${sectorName()} clear`,
    `${ups.length ? `${import.meta.env.DEV && devParam('boss') && !devParam('on') ? 'Test link: pick an upgrade to fight this boss again.' : 'Pick an upgrade. It lasts the whole run.'}` : G.endless ? 'On to the next one.' : `Sector ${to} is faster, longer and meaner.`}`,
    `${G.siege && G.siege.all > 1 ? `Roadblocks cleared: ${G.siege.got} of ${G.siege.all}.\n` : ''}${tallyText()}${goalText()}Score ${G.score}. Shield ${G.shield} of ${maxShield()}.`,
    [...(ups.length ? ups.map((k): [string, Action] => [`${UPS[k].name}: ${UPS[k].does}`, `up-${k}`]) : [[`Enter ${G.endless ? `Endless ${G.endless + 1}` : `sector ${to}`}`, 'next'] as [string, Action]])],
  );
  announce(`${sectorName()} clear. ${brief()}${ups.length ? ' Pick one of three upgrades to go on.' : ''}`);
  track('sector_clear', { sector: G.sector, score: G.score, ...(G.endless ? { mode: 'endless', depth: G.endless } : {}) });
  tone(440, 880, 0.4, 'triangle', 0.12);
}

/** the last boss is down: you've won */
function won() {
  setMode('over');
  G.live = false;
  /* (nothing left to carry on from) */
  G.cp = undefined;
  clearCp();
  setSaved({});
  const nb = G.score > best && !G.tr?.cheat;
  if (nb) setBest(G.score);
  overNb = nb;
  overWon = true;
  /* dev only: a link that starts at some sector or boss has done its job, so Play again is a new run from sector 1, as it is for everyone */
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search.replace(/\?/g, '&').slice(1)),
      keep = ['cheat', 'opts', 'test', 'free'].flatMap((k) => (q.has(k) ? [[k, q.get(k)!]] : []));
    history.replaceState(null, '', location.pathname + (keep.length ? '?' + new URLSearchParams(keep) : ''));
  }
  track('run_won', { sector: G.sector, score: G.score });
  /* you fly home first, seen from outside; then the results */
  if (import.meta.env.DEV) localStorage.setItem('played-finale', '1');
  trTop.hidden = true;
  startFinale(results);
}
function results() {
  trTop.hidden = false;
  setMode('over');
  overMenu();
  announce(`You win! ${look.name} was the last of them. ${brief()}Score ${G.score}.`);
  [523, 659, 784, 1047].forEach((q, i) => tone(q, q, i === 3 ? 0.9 : 0.22, 'triangle', 0.12, i * 0.18));
}
/** the run ends; why: what lost it, if it wasn't your shields */
export function over(why = '') {
  overWon = false;
  overWhy = why;
  setMode('over');
  /* (the display's last word: no shields) */
  hud();
  G.live = false;
  /* (a run with cheats earns no best score, as it earns no trophies; Endless mode keeps its own) */
  const nb = G.endless ? endEndless() : G.score > best && !G.tr?.cheat;
  if (nb && !G.endless) setBest(G.score);
  overNb = nb;
  overMenu();
  announce(`${why ? `Mission failed. ${why}` : 'Run over.'} Score ${G.score}.`);
  track('run_over', { sector: G.sector, score: G.score });
  setSaved({});
}
let overNb = false,
  overWon = false,
  overWhy = '';
function overMenu() {
  const nb = overNb,
    note = G.tr?.cheat ? ' Cheats were used, so it doesn\'t count as a best score.' : '',
    cp = G.cp;
  if (overWon)
    return showResults(
      'You win!',
      `Score ${G.score}${nb ? ', a new best' : ''}.`,
      `All ${END} bosses are down, and ${look.name} was the last of them.\n${tallyText()}${goalText()}Score ${G.score}${nb ? ', a new best' : ` · best ${best}`}.${note} Harder rounds are on the way.`,
      [['Play again', 'new'], ['Main menu', 'title'], [trophyLabel(), 'trophies'], ...vrBtn()],
    );
  show(
    overWhy ? 'Mission failed' : 'Run over',
    (overWhy ? `${overWhy}\n` : '') + (G.endless
      ? `You reached ${sectorName()}, with ${G.endless - 1} sector${G.endless === 2 ? '' : 's'} cleared.\nScore ${G.score}${nb ? ', your best endless run yet' : endlessBest() ? ` · best run: ${furthest()}` : ''}.${note}`
      : G.dfOnly ? `Score ${G.score}${nb ? ', a new best' : ` · best ${best}`}. You reached carrier ${G.dfOnly}.${note}` : `Score ${G.score}${nb ? ', a new best' : ` · best ${best}`}. You reached sector ${G.sector}.${note}${cp ? ` Retry from ${cpName(cp)} with your score and cannons as they were there, and 3 shields.` : ''}`),
    [...(cp ? [['Retry from checkpoint', 'cp'] as [string, Action]] : []), ['Run it again', G.dfOnly ? 'dfm' : G.endless ? 'endless' : 'new'], ['Main menu', 'title'], ...vrBtn()],
  );
}

/** the VR headset buttons (the icon at the top of the page, and the one in Options): start or end VR, or explain how to
    play in a headset when this browser has none */
const NO_VR =
  'No VR headset found here. Open <a href="vr">vectorrun.net/vr</a> in your headset\'s browser, such as the Meta Quest Browser, and choose Enter VR.';
export function vrPress(top = false) {
  if (vr.ok) return toggleVR();
  /* say it where the button was pressed: under the icon, or under the Options buttons (both live regions) */
  $(top ? '#vr-note' : '#o-disp').innerHTML = NO_VR;
}
$('#vr-top').addEventListener('click', () => {
  /* (nothing should hit you while you're up here) */
  pause();
  vrPress(true);
});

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
/** the Trophies button at the top of the page: over whatever you were doing, which closing them goes back to */
const trTop = $<HTMLButtonElement>('#tr-top');
let trBack: (() => void) | null = null;
trTop.hidden = false;
trTop.addEventListener('click', () => {
  if (MT.textContent === 'Trophies' && !menu.hidden) return act('back');
  if (mode === 'play') {
    pause();
    trBack = () => act('resume');
  } else {
    const m = { ...menuNow };
    /* (from the instructions or the options, back to the menu those came from) */
    trBack = sub() || mode === 'title' || mode === 'pause' || mode === 'over' ? null : () => show(m.title, m.text, m.btns);
  }
  trophyRoom();
});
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
    `You've earned ${n} of ${TROPHIES.length}. Locked trophies show how to earn them. They're kept in this browser. Goal stars: ${stars()} of ${STARS}.`,
    [['Back', 'back']],
    box,
  );
}

export const OPTIONS = 'Options';
/** the options, in the game's own screen: the page's form, or in the headset a button for each */
function options() {
  if (vr.on)
    return show(OPTIONS, 'Pick one to change it. It applies straight away.', [
      ...(Object.keys(OPTS) as OptKey[]).filter((k) => k !== 'fly' && (tester() || k !== 'help')).map(optBtn),
      ['Back', 'back'],
    ]);
  const box = document.createElement('div');
  box.className = 'troom guide optbox';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', OPTIONS);
  box.append(...takeOptions());
  show(OPTIONS, 'Scroll for more. ✕, Back, Escape or a click outside returns.', [['Back', 'back']], box);
  box.querySelector<HTMLElement>('select')!.focus({ preventScroll: true });
}

export const GUIDE = 'How to play';
/** the controls in the headset, as the instructions' text there (the headset menu can't scroll a long list) */
export const VR_GUIDE =
  "Trigger fires that hand's cannon; grip fires the special where it points. Thumbstick: flick left or right to barrel roll (True or Simulated: pause menu), hold it over to steer into a fork or hidden path, up to switch special, down for the deflector, click to dodge. Right hand: A nova, B pause. Left hand: X satellite strike, Y airstrike. Point up to climb over buildings. In a dogfight the left thumbstick flies your craft (click it to boost, hold the click to brake) and your hands only aim; Options in the pause menu can have it follow enemies for you instead.";

/* the controller picture (Meta's art: see public/controls/NOTICE.txt) with each button labelled: [label, x, y of
   the button, x, y of the label] in the picture's own pixels; the trigger is on the front, out of sight */
export const CALLOUTS: [string, number, number, number, number][] = [
  ['Stick', 172, 45, -24, 36],
  ['Y airstrike', 215, 75, 190, -14],
  ['X satellite', 150, 100, -24, 122],
  ['Grip: special', 150, 255, -24, 290],
  ['Stick', 540, 42, 735, 36],
  ['B pause', 495, 72, 520, -14],
  ['A nova', 555, 98, 735, 122],
  ['Grip: special', 555, 255, 735, 290],
];
function controllerPic() {
  const NS = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(NS, 'svg'),
    el = (n: string, at: Record<string, string | number>) => {
      const e = document.createElementNS(NS, n);
      for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v));
      return e;
    };
  svg.setAttribute('viewBox', '-200 -50 1111 400');
  svg.setAttribute('class', 'ctrl');
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    'Meta Quest Touch Plus controllers, left and right, labelled: on each, the thumbstick and the grip (special weapon); on the left, X satellite strike and Y airstrike; on the right, A nova and B pause.',
  );
  svg.append(
    el('image', { href: '/controls/quest-touch-plus.png', x: 0, y: 0, width: 711, height: 448, class: 'pic' }),
  );
  for (const [t, bx, by, lx, ly] of CALLOUTS) {
    const end = lx < bx - 40 ? 'end' : lx > bx + 40 ? 'start' : 'middle';
    svg.append(el('line', { x1: bx, y1: by, x2: lx, y2: ly + 6 }), el('circle', { cx: bx, cy: by, r: 7 }));
    const tx = el('text', { x: lx + (end === 'end' ? -6 : end === 'start' ? 6 : 0), y: ly, 'text-anchor': end });
    tx.textContent = t;
    svg.append(tx);
  }
  return svg;
}
const row = (dl: HTMLElement, k: string, v: string) => {
  const dt = document.createElement('dt'),
    dd = document.createElement('dd');
  dt.textContent = k;
  dd.textContent = v;
  dl.append(dt, dd);
};
function section(title: string, rows: [string, string][]) {
  const h = document.createElement('h3'),
    dl = document.createElement('dl');
  h.textContent = title;
  for (const [k, v] of rows) row(dl, k, v);
  return [h, dl];
}
/** the instructions: every control on keyboard and mouse, touch and the VR controllers, then how each part of a
    run works (the page's own How to play list, so the two always agree) */
function guide() {
  const box = document.createElement('div');
  box.className = 'troom guide';
  box.tabIndex = 0;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Instructions');
  box.append(
    ...section('Keyboard and mouse', [
      ['Aim', 'Move the mouse, or the arrow keys (or W A S D, on the rail)'],
      ['Fire', 'Click, or Space or J; hold for rapid fire'],
      ['Dodge', 'Left or right Shift (hold to stay over), or K the way you steer'],
      ['Barrel roll', 'Z left, X right, R the way you steer'],
      ['Climb', 'Aim into the top third of the view as a building comes up'],
      ['Steer into a fork or hidden path', 'Steer or aim toward it as it comes up'],
      ['Deflector', 'E, on and off'],
      ['Special weapon', 'F fires it; Q switches, or click one on the wheel'],
      ['Nova bomb', 'B'],
      ['Satellite strike', 'V'],
      ['Boss airstrike', 'C'],
      ['Fly in a dogfight', 'W A S D; let go and you follow the closest fighter'],
      ['Boost or brake in a dogfight', 'T: tap to boost, hold to brake'],
      ['Pause', 'Escape or P'],
      ['Options', 'The gear, top right of the view'],
      ['Music', 'M'],
      ['Full screen', 'G'],
    ]),
    ...section('Touch', [
      ['Aim and fire', 'Tap where you want to hit; hold to keep firing'],
      ['Climb', 'Tap high on the screen'],
      [
        'Everything else',
        'The buttons along the bottom: Dodge, the two Rolls, Deflector, Satellite, Airstrike, Swap, Special and Nova',
      ],
    ]),
  );
  const vh = document.createElement('h3');
  vh.textContent = 'VR controllers';
  box.append(vh, controllerPic());
  const [, vdl] = section('', [
    [
      'Trigger (on the front)',
      "Fires that hand's cannon where it points; with one controller, or cannons linked, both",
    ],
    ['Grip', 'Fires the special weapon where that hand points'],
    [
      'Thumbstick',
      'Flick left or right: barrel roll that way. Hold it over: steer into a fork or hidden path. Up: switch special. Down: deflector. Click: dodge',
    ],
    ['A and B (right hand)', 'A nova bomb, B pause'],
    ['X and Y (left hand)', 'X satellite strike, Y airstrike'],
    ['Climb', 'Point a controller up as a building comes up'],
    ['Menus', 'Point at a button and pull the trigger, or flick a thumbstick and press A; B or Y goes back'],
  ]);
  box.append(vdl);
  const th = document.createElement('h3');
  th.textContent = 'How a run works';
  box.append(th);
  const tips = document.querySelector<HTMLTemplateElement>('#how')?.content.querySelector('dl');
  if (tips) {
    const c = tips.cloneNode(true) as HTMLElement;
    c.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    box.append(c);
  }
  const note = document.createElement('p');
  note.className = 'credit';
  note.textContent = 'Controller picture: Meta Quest Touch Plus line art from Meta, used to show the controls.';
  box.append(note);
  show(
    GUIDE,
    vr.on ? VR_GUIDE : 'Every control, then how each part of a run works. Scroll the list; ✕, Back, Escape or a click outside returns.',
    [['Back', 'back']],
    box,
  );
}

export function act(a: Action) {
  /* a click is the user gesture browsers need before audio can start */
  au();
  if (S.music) muInit();
  if (a === 'fs') return toggleFs();
  if (a === 'how') return guide();
  if (a === 'opts') return options();
  if (a === 'news') return openNews();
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
  if (a.startsWith('opt-')) {
    const k = a.slice(4) as OptKey;
    stepOption(k);
    const l = OPTS[k].label(),
      b = MB.querySelector<HTMLButtonElement>(`[data-a="${a}"]`);
    if (b) b.textContent = l;
    for (const x of menuNow.btns) if (x[1] === a) x[0] = l;
    if (k === 'help' && MT.textContent === 'Vector Run') MP.textContent = menuNow.text = titleText();
    menuNow.v++;
    return announce(l);
  }
  if (a === 'mus') {
    S.music = !S.music;
    save();
    if (S.music) muInit();
    $<HTMLInputElement>('#o-music').checked = S.music;
    const l = musText(),
      b = MB.querySelector<HTMLButtonElement>('[data-a="mus"]');
    if (b) b.textContent = l;
    for (const x of menuNow.btns) if (x[1] === 'mus') x[0] = l;
    return announce(l);
  }
  if (a === 'trophies') return trophyRoom();
  if (a === 'more' && res) {
    show(DETAILS, res.full, [['Back', 'less']]);
    return announce(res.full);
  }
  if (a === 'less' && res) {
    show(res.title, res.text, res.btns);
    /* (back on the button that opened it) */
    return MB.querySelector<HTMLElement>('[data-a="more"]')?.focus({ preventScroll: true });
  }
  if (a === 'back') {
    const from = menuNow.title,
      go = from === 'Trophies' ? trBack : null;
    trBack = null;
    if (go) return go();
    if (from === OPTIONS && fromGear && mode === 'pause') {
      fromGear = false;
      homeOptions();
      return act('resume');
    }
    if (mode === 'pause') (setMode('play'), pause());
    else if (mode === 'over') overMenu();
    else titleMenu();
    /* (back on the button that opened it) */
    if (from === OPTIONS) MB.querySelector<HTMLElement>('[data-a="opts"]')?.focus({ preventScroll: true });
    return;
  }
  if (a === 'title') {
    /* (your last checkpoint is kept, so the title screen offers to carry on from it) */
    makeRun(Math.floor(Math.random() * 1e6), 1, 0, 5, false);
    return titleMenu();
  }
  if (a === 'new') askNew();
  else if (a === 'new!') newRun();
  else if (a === 'dfm') newDogfight();
  else if (a === 'endless') newEndless();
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
    G.ammo = saved.ammo ?? G.ammo;
    G.up = { ...saved.up };
    setSaved({});
    play();
  } else if (a === 'resume') play();
  else if (a === 'cp' && G.cp) {
    fromCp(G.cp);
    play();
  } else if (a === 'cpl') {
    const c = loadCp();
    if (c) {
      /* (?cheat=none means none: a checkpoint saved with cheats on leaves them behind, and what they gave you) */
      fromCp(noCheats() ? uncheated(c) : c);
      play();
    } else newRun();
  } else if (a === 'next' || a.startsWith('up-')) {
    if (a !== 'next') {
      const k = a.slice(3) as UpKind;
      takeUp(k);
      if (!G.endless) sectorCp();
      popText(W / 2, H * 0.3, `${UPS[k].name} fitted`, GUN, 2);
    }
    /* (dev only: a ?boss= link stays on its boss, so testing one never runs on into the next; unless it says &on=1) */
    const again = import.meta.env.DEV && devParam('boss') && !devParam('on') && G.sector < 27;
    if (G.endless) G.sector = endlessSector(G.seed, ++G.endless);
    else if (!again) G.sector = nextSector();
    /* (some are a flight away) */
    if (!again && !G.endless && !(import.meta.env.DEV && devParam('free'))) flyTo(passageTo(G.sector));
    if (import.meta.env.DEV && devParam('free')) {
      /* (the checkpoint at the start of the sector has to match) */
      if (G.cp) saveCp((G.cp = { ...G.cp, sector: G.sector }));
    }
    enter();
    if (again) {
      G.z = G.L.len - G.v * 4;
      G.wi = G.L.waves.length;
    }
    play();
    /* (into another world: you see yourself leave this one, fly there, and come down to it at the far end of the flight) */
    if (!again && !G.endless) G.L.pas ? depart(G.L.pas.to) : arrive(legTo(G.sector));
  }
}

$('#mx').addEventListener('click', () => act('back'));
/* a click outside the panel closes the instructions or trophies, back to the menu they came from */
$('#menu').addEventListener('click', (e) => {
  if (e.target === e.currentTarget && sub()) act('back');
});
MB.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('button');
  if (b) act(b.dataset.a as Action);
});
menu.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && MT.textContent === DETAILS) {
    e.preventDefault();
    e.stopPropagation();
    return act('less');
  }
  if (e.key === 'Escape' && sub()) {
    /* Escape leaves the trophy room or the instructions first */
    e.preventDefault();
    e.stopPropagation();
    act('back');
    return;
  }
  if (e.key === 'Escape' && MB.querySelector('[data-a="new!"]')) {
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
  /* the trap cycles the buttons, the scrollable list and the options (a set of radio buttons is one stop) */
  const bs = [...menu.querySelectorAll<HTMLElement>('#ml [tabindex="0"], #ml select, #ml input:not([type="radio"]:not(:checked)), #mb button')],
    i = bs.indexOf(document.activeElement as HTMLElement);
  e.preventDefault();
  bs[(i + (e.shiftKey ? -1 : 1) + bs.length) % bs.length].focus();
});
