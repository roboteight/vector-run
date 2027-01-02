/* The in-screen dialog: title, pause, sector clear and game over. Focus is trapped inside it while open. */
import { type Icon, icon, LINE } from './icons';
import { rename } from './tip';
import { hushVoice, speak, voicesAfresh, voicesInit } from '../audio/voice';
import { played } from '../game/clock';
import { arrive, legTo } from '../game/arriveFilm';
import { depart } from '../game/departFilm';
import { goalsNow, goalText, STARS, stars, starsShort } from '../game/goals';
import { tallyShort, tallyText } from '../game/tally';
import { hud } from './hud';
import { hint, byPad } from './hints';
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
import { clearCp, cpName, devParam, enter, flyTo, fromCp, keepTime, loadCp, makeRun, retried, saveCp, sectorCp, sectorStart, uncheated } from '../game/run';
import { best, S, save, setBest, THM } from '../settings';
import { look } from '../game/bossShape';
import { levelList, startLevel } from '../game/levels';
import { hasWon, markReached, markWon } from '../game/reached';
import { endEndless, endlessBest, endlessSector, sectorName, startEndless } from '../game/endless';
import { tourClear, tourLeft, tourSector } from '../game/tour';
import { G, inp, mode, saved, setG, setMode, setSaved } from '../state';
import { resetHud } from './hud';
import { install, installable } from '../install';
import { earned, trophyList, TROPHIES } from '../game/trophies';
import { fsAble, isFs, toggleFs } from './fullscreen';
import { track } from '../analytics';
import { accountsOn, asking, discordOn, finishDiscord, forget, fromDiscord, going, googleButton, googleOn, settle, signedBy, signedIn, signOut, sync, toDiscord } from '../account';
import { endFinale, goFinale, holdFinale, startFinale } from '../game/finale';
import { openNews } from './news';
import { goWide } from './phone';
import { radioOff } from './radio';
import { homeOptions, OPTS, RESET, resetHeard, stepOption, takeOptions, type OptKey } from './options';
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
  rename($('#vr-top'), vrText());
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
/* the ending again, from any menu once you've won (from Chris) */
const credBtn = (): [string, Action][] => (hasWon() ? [['Replay credits', 'credits']] : []);
/* keeping your progress in an account (not in the headset, which can't show Google's sign-in) */
/* installing it, where it can be and isn't yet (not in the headset, which can't show the browser's question) */
const instBtn = (): [string, Action][] => (installable() && !vr.on ? [['Install', 'install']] : []);
const acctBtn = (): [string, Action][] => (accountsOn() && !vr.on ? [[signedIn() ? 'Your account' : 'Log in', 'account']] : []);
/* in the headset, where there's no keyboard to type them on: the VR keyboard for cheat codes */
const codeBtn = (): [string, Action][] => (vr.on ? [['Cheat code', 'code']] : []);

const MT = $('#mt'),
  MP = $('#mp'),
  MB = $('#mb'),
  ML = $('#ml'),
  hudEl = $('#hud');

export type Action =
  'account' | 'ac-out' | 'ac-del' | 'ac-del!' | 'ac-add' | 'ac-own' | `up-${UpKind}` | `lv-${number}` | 'levels' | 'rs' | `opt-${OptKey}` | 'opts' | 'new' | 'new!' | 'title' | 'mus' | 'dfm' | 'endless' | 'cont' | 'resume' | 'cp' | 'cpl' | 'next' | 'trophies' | 'more' | 'less' | 'back' | 'fs' | 'vr' | 'link' | 'code' | 'how' | 'news' | 'heard' | 'credits' | 'fin-end' | 'install';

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
const sub = () => [GUIDE, OPTIONS, LEVELS, ACCOUNT, LOGIN, DELETE, 'Trophies'].includes(MT.textContent!);
/** the title screen's buttons in rows (from Chris): a class for each row, its name for screen readers, and its buttons */
type Row = [cls: string, name: string, btns: [string, Action][]];
/** the settings, bottom right: the same ones in the same places on the title screen and the pause menu (from Chris), after any that only one has */
const settings = (more: [string, Action][]): [string, Action][] => [...more, ...vrBtn(), ...optsBtn(), optBtn('rolls'), ...musBtn(), ...fsBtn()];
/** what each mode is, under its name */
const ABOUT: Partial<Record<Action, string>> = {
  new: `All ${END} sectors, in order`,
  levels: 'Any sector you’ve reached',
  endless: 'One life, no last sector',
  dfm: 'Carrier after carrier',
};
/** what's on the menu, to come back to after the credits */
let shownNow: [string, string, [string, Action][], HTMLElement?, Row[]?] = ['', '', []];
export function show(title: string, text: string, btns: [string, Action][], list?: HTMLElement, rows?: Row[]) {
  if (title !== OPTIONS || vr.on) homeOptions();
  shownNow = [title, text, btns, list, rows];
  MT.textContent = title;
  /* the close button, top right, on those screens */
  const mx = $<HTMLButtonElement>('#mx');
  mx.hidden = !sub();
  mx.setAttribute('aria-label', `Close ${title === GUIDE ? 'the instructions' : title === OPTIONS ? 'the options' : title === LEVELS ? 'Level select' : title === LOGIN ? 'the log in screen' : title === ACCOUNT || title === DELETE ? 'your account' : 'the trophies'}`);
  /* the title screen wears the front page's chrome-cyan logo lettering; other menus keep the red headline */
  MT.classList.toggle('logo', title === 'Vector Run');
  document.getElementById('m-load')?.remove();
  MP.textContent = text;
  /* (the results: their first line, the percentage, is big) */
  MP.classList.toggle('brief', !!res && text === res.text && !!tallyShort());
  Object.assign(menuNow, { title, text, btns, v: menuNow.v + 1 });
  ML.replaceChildren(...(list ? [list] : []));
  ML.hidden = !list;
  /* (only the first button of all is filled, the one to press, or all of the upgrades) */
  let first = true;
  const make = ([l, a]: [string, Action], about?: string, fill = false) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `key${fill || first ? ' key--accent' : ''}`;
    first = false;
    b.dataset.a = a;
    b.textContent = l;
    if (about) b.append(Object.assign(document.createElement('small'), { textContent: about }));
    return b;
  };
  MB.replaceChildren(
    ...(rows
      ? rows.filter((r) => r[2].length).flatMap(([cls, name, bs], i, all) => {
          const d = document.createElement('div');
          d.className = `row ${cls}`;
          d.setAttribute('role', 'group');
          d.setAttribute('aria-label', name);
          d.append(...bs.map((b) => {
            /* (an upgrade: its name, with what it does under it) */
            const [n, does] = cls === 'picks' ? b[0].split(': ') : [];
            return does ? make([n, b[1]], does[0].toUpperCase() + does.slice(1), true) : make(b, cls === 'modes' ? ABOUT[b[1]] : undefined);
          }));
          /* (a line over the bottom row, to keep help and settings apart from ways to play) */
          return cls.startsWith('foot') && !all[i - 1]?.[0].startsWith('foot') ? [Object.assign(document.createElement('hr'), { className: 'divider' }), d] : [d];
        })
      : btns.map((b) => make(b))),
  );
  menu.classList.toggle('home', !!rows);
  MB.classList.toggle('levels', title === LEVELS);
  menu.hidden = false;
  cv.classList.remove('play');
  inp.kFire = inp.pFire = false;
  inp.keys = {};
  MB.querySelector('button')!.focus({ preventScroll: true });
}

export function play() {
  homeOptions();
  goWide();
  setMode('play');
  menu.hidden = true;
  hudEl.hidden = false;
  cv.classList.add('play');
  resetHud();
  scr.focus({ preventScroll: true });
  const upright = () => !!document.querySelector('.touch') && innerHeight > innerWidth;
  if (upright()) hint('sideways', 'Turn your phone sideways for a bigger picture', 'Turn your phone sideways for a bigger picture', () => !upright());
  announce(`${sectorName()}, ${THM().name} zone, ${BIOME[G.L.biome]}. Shield ${G.shield} of ${maxShield()}. ${G.bombs} nova.`);
}

/** a new run replaces your saved checkpoint: past the first sector, ask first */
function askNew() {
  const c = loadCp();
  if (!c || !(c.sector > 1) || (import.meta.env.DEV && (devParam('boss') || devParam('pas') || devParam('flee')))) return newRun();
  show('Start a new run?', `Story mode starts again from sector 1, and it replaces your saved checkpoint: ${cpName(c)}${c.start ? '' : ` in sector ${c.sector}`}.`, [
    ['Keep my checkpoint', 'back'],
    ['Start a new run', 'new!'],
  ]);
}
function newRun() {
  track('run_start', { sector: 1 });
  clearCp();
  voicesAfresh();
  makeRun(Math.floor(Math.random() * 1e6), 1, 0, 5, true);
  if (G.tr) G.tr.whole = G.sector === 1;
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
  voicesAfresh();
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
  /* (nobody from the run you've left is heard over this) */
  radioOff();
  hushVoice();
  hudEl.hidden = true;
  /* (dev only: a test link offers just its own fight: Continue would carry on a normal run instead) */
  const sec = import.meta.env.DEV && devParam('sector'),
    linked = import.meta.env.DEV && (devParam('boss') || sec || devParam('pas')),
    free = import.meta.env.DEV && devParam('free'),
    c = loadCp(),
    top: [string, Action][] = [];
  if (linked) top.push([sec ? `Play sector ${sec} from the start` : devParam('pas') ? (linked === 'ark' ? 'Fly the trench' : `Fly to ${linked}`) : `Fight the ${linked}`, 'new']);
  else if (c?.sector) {
    top.push([
      /* (dev only: Free play carries on from your checkpoint; the button after it starts a sector afresh) */
      `${free ? 'Free play: carry on in' : 'Continue'} sector ${c.sector} from ${c.start ? 'its start' : c.pas ? (c.pas === 'ark' ? 'the mothership’s trench' : 'the asteroid belt') : c.boss ? 'the boss' : `checkpoint ${c.n}`}`,
      'cpl',
    ]);
    if (free) top.push([`Start again from sector ${tourSector(0)}`, 'new']);
    else if (!c.start) top.push([`Sector ${c.sector}: new run`, 'rs']);
  } else if (free) top.push([`Free play from sector ${tourSector(0)}`, 'new']);
  else if (saved.sector) top.push([`Continue sector ${saved.sector}`, 'cont']);
  const rows: Row[] = [
    ['main', 'Your run', top],
    ['modes', 'Game modes', [...(linked || free ? [] : /* (with a run to go on with, it says what it does: in the headset there's nothing else to explain it) */
      [[c?.sector || saved.sector ? 'New story run' : 'Story mode', 'new'] as [string, Action]]), ['Level select', 'levels'], ['Endless mode (beta)', 'endless'], ['Dogfight mode (beta)', 'dfm']]],
    ['quiet', 'Trophies and news', [[trophyLabel(), 'trophies'], ...newsBtn(), ...acctBtn(), ...instBtn(), ...credBtn()]],
    ['foot-l', 'Help', howBtn()],
    ['foot-r', 'Settings', settings(tester() ? [optBtn('help')] : [])],
  ];
  show('Vector Run', titleText(), rows.flatMap((r) => r[2]), undefined, rows);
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
/** the ending, paused */
function pauseFinale() {
  holdFinale();
  const rows: Row[] = [
    ['main', 'The ending', [['Resume', 'resume'], ['Replay credits', 'credits']]],
    ['leave', 'Leave the ending', [[replay ? 'Back to the menu' : 'Skip to your results', 'fin-end']]],
    ['foot-l', 'Help', howBtn()],
    ['foot-r', 'Settings', settings([])],
  ];
  show('Paused', 'You’re flying home with your squadron.', rows.flatMap((r) => r[2]), undefined, rows);
  announce('Paused');
}
/** whether it's being played again from a menu, and not because you've just won */
let replay = false;
/** the credits again. In the ending itself, from the top; from any other menu, your run is put away first, and it's all as you left it afterwards */
function replayCredits() {
  homeOptions();
  if (G.fin && mode === 'pause') {
    menu.hidden = true;
    cv.classList.add('play');
    return startFinale(G.fin.done);
  }
  const run = G,
    was = mode,
    back = shownNow,
    hudWas = hudEl.hidden,
    trWas = trTop.hidden;
  makeRun(Math.floor(Math.random() * 1e6), END, 0, 5, false);
  replay = true;
  menu.hidden = true;
  trTop.hidden = true;
  cv.classList.add('play');
  startFinale(() => {
    replay = false;
    setG(run);
    setMode(was);
    hudEl.hidden = hudWas;
    trTop.hidden = trWas;
    resetHud();
    show(...back);
    MB.querySelector<HTMLElement>('[data-a="credits"]')?.focus({ preventScroll: true });
    announce(`${back[0]}.`);
  });
}
export function pause() {
  /* (you may be about to close the page) */
  keepTime();
  if (mode === 'end' && G.fin) return pauseFinale();
  if (mode !== 'play') return;
  fromGear = false;
  const song = songNow();
  setMode('pause');
  hushVoice();
  /* (in rows, like the title screen: going on or starting again, then the main menu and trophies, and help and settings in the bottom corners) */
  const c = G.cp,
    rows: Row[] = [
      [
        'main',
        'This run',
        [
          ['Resume', 'resume'],
          ...(G.solo
            ? ([['Restart sector', `lv-${G.sector}`]] as [string, Action][])
            : c && !G.endless && !G.dfOnly && c.sector === G.sector && !c.start && loadCp()?.sector === G.sector
              ? ([['Restart sector', 'rs']] as [string, Action][])
              : []),
          ...(G.solo ? [] : ([[G.dfOnly ? 'Restart dogfight mode' : G.endless ? 'Restart endless mode' : 'Restart story mode', G.dfOnly ? 'dfm' : G.endless ? 'endless' : 'new']] as [string, Action][])),
        ],
      ],
      [
        'leave',
        'Main menu and trophies',
        [
          ...(G.solo ? ([['Level select', 'levels']] as [string, Action][]) : []),
          ['Main menu', 'title'],
          [trophyLabel(), 'trophies'],
          ...credBtn(),
        ],
      ],
      ['foot-l', 'Help', howBtn()],
      ['foot-r', 'Settings', settings([...linkBtn(), ...codeBtn()])],
    ];
  show('Paused', `${sectorName()} · score ${G.score} · ${played()} played.${goalsNow() ? `\n${goalsNow()}\n` : ''}${song ? ` Song: ${song}.` : ''}${vr.on ? VR_KEYS : ''}`, rows.flatMap((r) => r[2]), undefined, rows);
  announce('Paused');
}

/** the sector after this one (dev only: Free play passes over the ones already ticked) */
const nextSector = () => (import.meta.env.DEV && devParam('free') ? tourSector(G.sector) : G.sector + 1);
/** the results after a sector: only the percentage and the stars (Chris: less text between levels), with everything else, what got past you
    included, behind a button */
let res: { title: string; text: string; full: string; rows: Row[] } | null = null;
const brief = () => `${tallyShort()}${starsShort()}`;
/** in rows, like the pause menu (from Chris): what comes next (or the upgrades to pick from) on one line, and everything else under it */
function showResults(title: string, more: string, full: string, next: Row, rest: [string, Action][] = []) {
  res = { title, text: `${brief()}${more}`, full, rows: [next, ['leave', 'More', [...rest, ...credBtn(), ['See details', 'more']]]] };
  showRows(title, res.text, res.rows);
}
const showRows = (title: string, text: string, rows: Row[]) => show(title, text, rows.flatMap((r) => r[2]), undefined, rows);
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
  if (!G.endless) markReached(G.sector + 1);
  speak('ann-60', 1);
  if (G.solo) return soloClear();
  const to = nextSector();
  G.shield = Math.min(maxShield(), G.shield + 1);
  if (!G.endless) sectorCp();
  /* pick one of three upgrades and go on (or just go on, once you have them all) */
  const ups = offerUps();
  showResults(
    `${sectorName()} clear`,
    `${ups.length ? `${import.meta.env.DEV && devParam('boss') && !devParam('on') ? 'Test link: pick an upgrade to fight this boss again.' : 'Pick an upgrade. It lasts the whole run.'}` : G.endless ? 'On to the next one.' : `Sector ${to} is faster, longer and meaner.`}`,
    `${G.siege && G.siege.all > 1 ? `Roadblocks cleared: ${G.siege.got} of ${G.siege.all}.\n` : ''}${tallyText()}${goalText()}Score ${G.score}. Shield ${G.shield} of ${maxShield()}. Play time ${played()}.`,
    ups.length
      ? ['picks', 'Upgrades', ups.map((k): [string, Action] => [`${UPS[k].name}: ${UPS[k].does}`, `up-${k}`])]
      : ['main', 'What next', [[`Enter ${G.endless ? `Endless ${G.endless + 1}` : `sector ${to}`}`, 'next']]],
  );
  announce(`${sectorName()} clear. ${brief()}${ups.length ? ' Pick one of three upgrades to go on.' : ''}`);
  track('sector_clear', { sector: G.sector, score: G.score, ...(G.endless ? { mode: 'endless', depth: G.endless } : {}) });
  tone(440, 880, 0.4, 'triangle', 0.12);
}

/** a sector from Level select is done: nothing carries on from it */
function soloClear() {
  const n = G.sector;
  showResults(`Sector ${n} clear`, `Score ${G.score}.`, `${tallyText()}${goalText()}Score ${G.score}. Shield ${G.shield} of ${maxShield()}. Play time ${played()}.`, [
    'main',
    'What next',
    [
      [`Play sector ${n + 1}`, `lv-${n + 1}`],
      ['Play it again', `lv-${n}`],
    ],
  ], [
    ['Level select', 'levels'],
    ['Main menu', 'title'],
  ]);
  announce(`Sector ${n} clear. ${brief()}`);
  track('sector_clear', { sector: n, score: G.score, mode: 'level' });
  tone(440, 880, 0.4, 'triangle', 0.12);
}
/** Level select: every sector you've reached in the story */
export const LEVELS = 'Level select';
function levels() {
  const L = levelList(),
    left = END - L.length;
  show(LEVELS, `Play any sector you've reached, with cannons and upgrades to suit. Your story is kept as it is, and trophies are only for Story mode.${left ? ` ${left} more ${left > 1 ? 'open' : 'opens'} as you get further in Story mode.` : ''}`, [
    ...L.map((l): [string, Action] => [l.name, `lv-${l.n}`]),
    ['Back', 'back'],
  ]);
}
function playLevel(n: number) {
  startLevel(n);
  track('run_start', { sector: n, mode: 'level' });
  play();
  arrive(legTo(n));
}

/** the last boss is down: you've won */
function won() {
  setMode('over');
  G.live = false;
  /* (nothing left to carry on from) */
  G.cp = undefined;
  if (!G.solo) {
    clearCp();
    setSaved({});
  }
  const nb = G.score > best && !G.tr?.cheat && !G.solo;
  if (nb) setBest(G.score);
  overNb = nb;
  overWon = true;
  /* dev only: a link that starts at some sector or boss has done its job, so Play again is a new run from sector 1, as it is for everyone */
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search.replace(/\?/g, '&').slice(1)),
      keep = ['cheat', 'opts', 'test', 'free'].flatMap((k) => (q.has(k) ? [[k, q.get(k)!]] : []));
    history.replaceState(null, '', location.pathname + (keep.length ? '?' + new URLSearchParams(keep) : ''));
  }
  markWon();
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
  announce(`You win! ${look.name} was the last of them. ${brief()}Score ${G.score}. Play time ${played()}.`);
  [523, 659, 784, 1047].forEach((q, i) => tone(q, q, i === 3 ? 0.9 : 0.22, 'triangle', 0.12, i * 0.18));
}
/** the run ends; why: what lost it, if it wasn't your shields */
export function over(why = '') {
  overWon = false;
  overWhy = why;
  setMode('over');
  hushVoice();
  if (!why) speak('ann-21', 4);
  /* (the display's last word: no shields) */
  hud();
  G.live = false;
  /* (a run with cheats earns no best score, as it earns no trophies; Endless mode keeps its own) */
  const nb = G.endless ? endEndless() : G.score > best && !G.tr?.cheat && !G.solo;
  if (nb && !G.endless) setBest(G.score);
  overNb = nb;
  retried();
  overMenu();
  announce(`${why ? `Mission failed. ${why}` : 'Run over.'} Score ${G.score}. Play time ${played()}.`);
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
      `Score ${G.score}${nb ? ', a new best' : ''}. Play time ${played()}.`,
      `All ${END} bosses are down, and ${look.name} was the last of them.\n${tallyText()}${goalText()}Score ${G.score}${nb ? ', a new best' : ` · best ${best}`}. Play time ${played()}.${note} Harder rounds are on the way.`,
      ['main', 'What next', [['Play again', G.solo ? `lv-${G.sector}` : 'new'], ...(G.solo ? [['Level select', 'levels'] as [string, Action]] : [])]],
      [['Main menu', 'title'], [trophyLabel(), 'trophies'], ...vrBtn()],
    );
  showRows(
    overWhy ? 'Mission failed' : 'Run over',
    (overWhy ? `${overWhy}\n` : '') + (G.endless
      ? `You reached ${sectorName()}, with ${G.endless - 1} sector${G.endless === 2 ? '' : 's'} cleared.\nScore ${G.score}${nb ? ', your best endless run yet' : endlessBest() ? ` · best run: ${furthest()}` : ''}. Play time ${played()}.${note}`
      : G.solo ? `You were playing sector ${G.sector} from Level select. Score ${G.score}. Play time ${played()}.${note}`
      : G.dfOnly ? `Score ${G.score}${nb ? ', a new best' : ` · best ${best}`}. You reached carrier ${G.dfOnly}. Play time ${played()}.${note}` : `Score ${G.score}${nb ? ', a new best' : ` · best ${best}`}. You reached sector ${G.sector}. Play time ${played()}.${note}${cp ? ` Retry from ${cpName(cp)} with your score and cannons as they were there, and 3 shields.` : ''}`),
    [
      ['main', 'Try again', [...(cp ? [['Retry from checkpoint', 'cp'] as [string, Action]] : []), [G.solo ? 'Restart sector' : 'Run it again', G.dfOnly ? 'dfm' : G.endless ? 'endless' : G.solo ? `lv-${G.sector}` : 'new']]],
      ['leave', 'More', [...(G.solo ? [['Level select', 'levels'] as [string, Action]] : []), ['Main menu', 'title'], ...credBtn(), ...vrBtn()]],
    ],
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

export const trophyLabel = () => `Trophies ${earned()}/${TROPHIES.length}`;

/** the trophy room: every trophy, earned or not, with how to get the locked ones */
/** the trophies, from your icon's menu: over whatever you were doing, which closing them goes back to */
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
  box.className = 'panel troom';
  box.tabIndex = 0;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Trophy list');
  box.append(trophyList());
  show(
    'Trophies',
    `You've earned ${n} of ${TROPHIES.length}. Locked trophies show how to earn them. You win them in Story mode, and they're kept in this browser. Goal stars: ${stars()} of ${STARS}.`,
    [['Back', 'back']],
    box,
  );
}

/** the game can be installed now, or can't any more: the title screen's button comes or goes */
export function installNews() {
  if (menu.hidden || MT.textContent !== 'Vector Run' || installable() === !!MB.querySelector('[data-a="install"]')) return;
  const was = (document.activeElement as HTMLElement | null)?.dataset?.a;
  titleMenu();
  if (was) MB.querySelector<HTMLElement>(`[data-a="${was}"]`)?.focus({ preventScroll: true });
}

/* ---------- your account ---------- */
const ACCOUNT = 'Your account',
  LOGIN = 'Log in',
  DELETE = 'Delete your account?';
const GOING = {
  saving: 'Saving your progress…',
  saved: 'Your progress is saved to your account.',
  offline: 'Can’t reach your account just now. Your progress is safe in this browser, and is copied over once you’re back online.',
  out: '',
};
let acFails = '';
function accountRoom() {
  if (asking())
    return show(ACCOUNT, 'The progress in this browser belongs to a different account. Add it to the one you’ve just signed in to?', [
      ['Use only my account’s progress', 'ac-own'],
      ['Add this browser’s progress', 'ac-add'],
    ]);
  if (signedIn())
    return show(ACCOUNT, `You’re signed in with ${signedBy()}. ${GOING[going]}\nSign in on another device to carry on there. Settings stay with each device.`, [
      ['Back', 'back'],
      ['Log out', 'ac-out'],
      ['Delete my account', 'ac-del'],
    ]);
  if (fromDiscord()) return show(LOGIN, 'Signing you in with Discord…', [['Back', 'back']]);
  const either = [googleOn() && 'Google', discordOn() && 'Discord'].filter(Boolean).join(' or '),
    box = document.createElement('div'),
    holder = document.createElement('div'),
    note = document.createElement('p');
  box.className = 'acct';
  holder.className = 'gsi';
  note.setAttribute('role', 'status');
  note.textContent = acFails;
  acFails = '';
  if (googleOn()) box.append(holder);
  if (discordOn()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'discord';
    /* (laid out like Google's own button, which can't be restyled: its logo on a white square, then the words) */
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${DISCORD_MARK}"/></svg><span>Sign in with Discord</span>`;
    b.addEventListener('click', () => {
      toDiscord().catch(() => (note.textContent = 'Discord’s sign-in didn’t open. Please try again.'));
    });
    box.append(b);
  }
  box.append(note);
  show(
    LOGIN,
    `Your progress is already saved in this browser. Sign in with ${either} to keep it in an account too, and carry on from any device. It’s optional. We keep only an ID number from ${either} and your progress, never your name or email address.`,
    [['Back', 'back']],
    box,
  );
  if (!googleOn()) return;
  void googleButton(holder, (why) => {
    const t = why === 'google' ? 'Google’s sign-in didn’t load. Check your connection, or any ad blocker, then open this screen again.' : 'Signing in didn’t work. Please try again.';
    /* (the screen may have been drawn again since) */
    const at = ML.querySelector('.acct p');
    if (!at) acFails = t;
    /* (Google's button not loading never covers what happened when you signed in) */
    else if (why === 'signin' || !at.textContent) at.textContent = t;
  });
}
/** Discord's own mark */
const DISCORD_MARK =
  'M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z';
/** you've come back from Discord: finish there and then, on the account screen */
export async function backFromDiscord() {
  accountRoom();
  const wrong = await finishDiscord();
  if (!wrong) return;
  acFails = wrong === 'no' ? 'You didn’t finish signing in with Discord, so nothing has changed.' : 'Signing in didn’t work. Please try again.';
  accountNews();
  announce(acFails || ML.querySelector('.acct p')?.textContent || '');
}
/** something about the account has changed: the screen says so, if it's open */
export function accountNews() {
  if (menu.hidden) return;
  if (MT.textContent === ACCOUNT || MT.textContent === LOGIN) {
    const was = (document.activeElement as HTMLElement | null)?.dataset?.a;
    accountRoom();
    if (was) MB.querySelector<HTMLElement>(`[data-a="${was}"]`)?.focus({ preventScroll: true });
    announce(MP.textContent!);
  } else progressNews();
}
/** progress has come in from another device: the title screen offers the right sector, trophies and so on */
export function progressNews() {
  if (menu.hidden || mode !== 'title' || MT.textContent !== 'Vector Run') return;
  const was = (document.activeElement as HTMLElement | null)?.dataset?.a;
  titleMenu();
  if (was) MB.querySelector<HTMLElement>(`[data-a="${was}"]`)?.focus({ preventScroll: true });
}

export const OPTIONS = 'Options';
/** the options, in the game's own screen: the page's form, or in the headset a button for each */
function options() {
  if (vr.on)
    return show(OPTIONS, 'Pick one to change it. It applies straight away.', [
      ...(Object.keys(OPTS) as OptKey[]).filter((k) => !['fly', 'pic', 'wide', 'pad', 'buzz', 'musSave'].includes(k) && (tester() || k !== 'help')).flatMap((k): [string, Action][] => (k === 'voices' ? [optBtn(k), [RESET, 'heard']] : [optBtn(k)])),
      ['Back', 'back'],
    ]);
  const box = document.createElement('div');
  box.className = 'panel troom guide optbox';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', OPTIONS);
  box.append(...takeOptions());
  show(OPTIONS, 'Scroll for more. ✕, Back, Escape or a click outside returns.', [['Back', 'back'], ...fsBtn()], box);
  [...box.querySelectorAll<HTMLElement>('.picker__button')].find((b) => b.getClientRects().length)?.focus({ preventScroll: true });
}

export const GUIDE = 'How to play';
/** the controls in the headset, as the instructions' text there (the headset menu can't scroll a long list) */
export const VR_GUIDE =
  'Trigger: fire. Grip: special weapon. Thumbstick: flick left or right to barrel roll, up to change special, down for the deflector, click to dodge. Right hand: A nova, B pause. Left hand: X Guard satellite strike, Y airstrike. In a dogfight the left thumbstick flies: click it to boost, hold the click to brake.';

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
    'Meta Quest Touch Plus controllers, left and right, labelled: on each, the thumbstick and the grip (special weapon); on the left, X Guard satellite strike and Y airstrike; on the right, A nova and B pause.',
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
function section(title: string, rows: [string, string, ...Icon[]][]) {
  const h = document.createElement('h3'),
    dl = document.createElement('dl');
  h.textContent = title;
  for (const [k, v, ...ics] of rows) {
    row(dl, k, v);
    /* (a phone's buttons are icons: each is shown beside its name) */
    if (ics.length) dl.querySelector('dt:last-of-type')!.prepend(...ics.map((i) => icon(LINE[i])));
  }
  return [h, dl];
}
/** the instructions: every control on keyboard and mouse, touch and the VR controllers, then how each part of a
    run works (the page's own How to play list, so the two always agree) */
/* a headset's own browser, where the controllers are what you have in your hands */
const inHeadset = /OculusBrowser|Quest|PicoBrowser|Pico /i.test(navigator.userAgent);
/** what the buttons do, and nothing else, for what you're playing on (from Chris): keys and mouse, touch, or a headset's
    controllers. How the game itself works is in the booklet (/instructions) */
function guide() {
  const box = document.createElement('div');
  box.className = 'panel troom guide';
  box.tabIndex = 0;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Controls');
  if (inHeadset) {
    box.append(controllerPic());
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
      ['X and Y (left hand)', 'X Guard satellite strike, Y airstrike'],
      ['Climb', 'Point a controller up as a building comes up'],
      ['Menus', 'Point at a button and pull the trigger, or flick a thumbstick and press A; B or Y goes back'],
    ]);
    const note = document.createElement('p');
    note.className = 'credit';
    note.textContent = 'Controller picture: Meta Quest Touch Plus line art from Meta, used to show the controls.';
    box.append(vdl, note);
  } else if (byPad())
    box.append(
      ...section('Game controller', [
        ['Sticks', 'Aim. In a dogfight, let go to level out'],
        ['Right trigger', 'Fire; hold to keep firing'],
        ['Left trigger', 'Fire your special weapon'],
        ['Bumpers', 'Barrel roll left or right'],
        ['D-pad left or right', 'Dodge that way'],
        ['D-pad up', 'Change special weapon'],
        ['D-pad down', 'Deflector shield on and off'],
        ['A', 'Nova bomb: clears the screen'],
        ['X', 'Guard satellite strike; in a dogfight, follow the plane you’ve locked on to'],
        ['Y', 'Airstrike on a boss'],
        ['Click the left stick', 'In a dogfight: tap to boost, hold to brake'],
        ['B or Menu', 'Pause'],
        ['In the menus', 'D-pad or stick to move, A to pick, B to go back'],
      ]),
    );
  else if (matchMedia('(hover: none) and (pointer: coarse)').matches)
    box.append(
      ...section('Touch', [
        ['Round pad', `${S.pad === 'stick' ? 'A joystick: hold your thumb toward where you want to aim, and nearer the rim to go faster' : 'Slide your thumb to aim, like a trackpad'}. Tap an arrow to nudge, or the middle to centre your aim. Change it in Options`],
        ['Chat button', 'On a phone: read the last few messages'],
        ['Fire', 'Hold to keep firing'],
        ['Tap the picture', 'Aim and fire right there'],
        ['Climb', 'Aim high'],
        ['Sideways', 'Turn your phone on its side for a wider view'],
        ['Dodge', 'Slide out of the way', 'dodge'],
        ['Roll', 'The two buttons by Fire: a bigger swing that way'],
        ['Deflector', 'Shield on and off', 'defl'],
        ['Satellite', 'Clears the track ahead', 'sat'],
        ['Airstrike', 'Hits a boss', 'air'],
        ['Swap, Special', 'Change special weapon, and fire it', 'spsw', 'spec'],
        ['Nova', 'Clears the screen', 'bomb'],
        ['Boost', 'In a dogfight: tap to boost, hold to brake', 'boost'],
      ]),
    );
  else {
    box.classList.add('keys');
    box.append(
      ...section('Keyboard and mouse', [
        ['Mouse or arrow keys', 'Aim (W A S D too)'],
        ['Click or Space', 'Fire; hold to keep firing'],
        ['Left or right Shift', 'Dodge that way; hold to stay over'],
        ['Z or X', 'Barrel roll left or right'],
        ['E', 'Deflector shield on and off'],
        ['F', 'Fire your special weapon'],
        ['Q', 'Change special weapon'],
        ['B', 'Nova bomb: clears the screen'],
        ['V', 'Guard satellite strike down the track'],
        ['C', 'Airstrike on a boss'],
        ['T', 'In a dogfight: tap to boost, hold to brake'],
        ['H', 'In a dogfight: follow the plane you’ve locked on to'],
        ['Escape or P', 'Pause'],
        ['M', 'Music on and off'],
        ['G', 'Full screen on and off'],
      ]),
    );
  }
  show(GUIDE, vr.on ? VR_GUIDE : 'What the buttons do.', [['Back', 'back']], box);
}

export function act(a: Action) {
  /* a click is the user gesture browsers need before audio can start */
  au();
  voicesInit();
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
  if (a === 'heard') {
    const l = resetHeard(),
      b = MB.querySelector<HTMLButtonElement>('[data-a="heard"]');
    if (b) b.textContent = l;
    for (const x of menuNow.btns) if (x[1] === 'heard') x[0] = l;
    menuNow.v++;
    return;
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
  if (a === 'account') {
    void sync();
    return accountRoom();
  }
  if (a === 'ac-out') return void signOut().then(() => announce('You’re logged out. Your progress is still in this browser.'));
  if (a === 'ac-del')
    return show(DELETE, 'This deletes your account and the progress saved in it, for good. The progress in this browser stays.', [
      ['Keep my account', 'account'],
      ['Delete my account', 'ac-del!'],
    ]);
  if (a === 'ac-del!')
    return void forget().then((ok) => {
      if (ok) titleMenu();
      else MP.textContent = menuNow.text = 'That didn’t work, so your account hasn’t been deleted. Check your connection and try again.';
      announce(ok ? 'Your account is deleted.' : MP.textContent!);
    });
  if (a === 'ac-add' || a === 'ac-own') return void settle(a === 'ac-add');
  if (a === 'more' && res) {
    show(DETAILS, res.full, [['Back', 'less']]);
    return announce(res.full);
  }
  if (a === 'less' && res) {
    showRows(res.title, res.text, res.rows);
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
    if (mode === 'pause') (setMode(G.fin ? 'end' : 'play'), pause());
    else if (mode === 'over') overMenu();
    else titleMenu();
    /* (back on the button that opened it) */
    if (from === OPTIONS || from === ACCOUNT || from === LOGIN || from === DELETE) MB.querySelector<HTMLElement>(`[data-a="${from === OPTIONS ? 'opts' : 'account'}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (a === 'title') {
    /* (your last checkpoint is kept, so the title screen offers to carry on from it) */
    makeRun(Math.floor(Math.random() * 1e6), 1, 0, 5, false);
    return titleMenu();
  }
  if (a === 'levels') {
    /* (from the results: that sector is over) */
    if (mode !== 'title') act('title');
    return levels();
  }
  if (a.startsWith('lv-')) return playLevel(Number(a.slice(3)));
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
    G.time = saved.time ?? { s: 0, part: 1 };
    setSaved({});
    play();
  } else if (a === 'credits') replayCredits();
  else if (a === 'install') void install();
  else if (a === 'fin-end') {
    menu.hidden = true;
    setMode('end');
    endFinale();
  } else if (a === 'resume' && G.fin) {
    homeOptions();
    menu.hidden = true;
    cv.classList.add('play');
    goFinale();
  } else if (a === 'resume') play();
  else if (a === 'cp' && G.cp) {
    retried();
    fromCp(G.cp);
    play();
  } else if (a === 'cpl' || a === 'rs') {
    let c = loadCp();
    if (c && a === 'rs') c = { ...sectorStart(c), whole: false };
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
$('#fin-pause').addEventListener('click', pause);
/* (Escape or P pauses the ending, as it does the game) */
addEventListener('keydown', (e) => {
  if (mode !== 'end' || !G.fin || G.cut || (e.key !== 'Escape' && e.key.toLowerCase() !== 'p')) return;
  e.preventDefault();
  pause();
});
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
  const bs = [...menu.querySelectorAll<HTMLElement>('#ml [tabindex="0"], #ml button, #ml input:not([type="radio"]:not(:checked)), #ml iframe, #mb button')].filter((b) => b.getClientRects().length),
    i = bs.indexOf(document.activeElement as HTMLElement);
  e.preventDefault();
  bs[(i + (e.shiftKey ? -1 : 1) + bs.length) % bs.length].focus();
});
