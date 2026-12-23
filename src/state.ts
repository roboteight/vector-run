/* Mutable state shared between modules. ES module bindings are read-only outside their module,
   so the run and the mode change through setters, and input lives on one object. */
import { H, W } from './config';
import type { Game, Mode, Saved } from './types';

export let G: Game = null!;
export const setG = (g: Game) => (G = g);

export let mode: Mode = 'title';
export const setMode = (m: Mode) => (mode = m);

/** reticle position, held keys, fire buttons and the cannon cooldown */
export const inp = {
  rx: W / 2,
  ry: H / 2,
  keys: {} as Record<string, boolean>,
  kFire: false,
  pFire: false,
  cool: 0,
  /** in VR with a controller in each hand: each cannon has its own aim point, trigger and cooldown,
      index 0 the left cannon and 1 the right */
  dual: false,
  /** the mouse is on one of the buttons over the view: your aim stays put, but doesn't steer */
  over: false,
  ax: [W / 2, W / 2],
  ay: [H / 2, H / 2],
  gFire: [false, false],
  gCool: [0, 0],
};
/** where your aim counts as being for anything it steers (a fork, a climb, a turn): the middle, while the mouse is on a button */
export const aimX = () => (inp.over ? W / 2 : inp.rx);
export const aimY = () => (inp.over ? H / 2 : inp.ry);

/** a run handed over by the artifact host after a reload */
export let saved: Saved = {};
export const setSaved = (s: Saved) => (saved = s);
