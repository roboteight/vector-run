/* A short film in the middle of the Kraken's fight. It has fallen, and the drone it carried is guiding a satellite in: the view goes to the beam on the
   water, climbs it out of the sky, and finds Nightfall in orbit, gathering its strike. The fight waits for you, countdown and all. Skip it with the
   button, Escape, or A in the headset; it shows once for each time through the sector. With Reduce motion on nothing travels: two still views, each
   out of the dark. (Drawn by render/strikeCut.ts.)
   The War Machine has a shorter one of its own, the first time it calls: up the beam from its head to the same satellite. */
import { tone } from '../audio/sfx';
import { $, announce } from '../dom';
import { ease } from '../level/track';
import { S } from '../settings';
import { G, inp, mode, setMode } from '../state';
import { vr } from '../vr/flag';

/** how high over the water it hangs, how long the film is, and when it's clear of the sky */
export const HIGH = 1500,
  CUT_T = 8.6;
const RISE = 1.3,
  THERE = 4.9,
  DIP = 0.45,
  /** (Reduce motion) when the one view gives way to the other */
  SWAP = 2.6;
export interface Cut {
  t: number;
  /** the foot of the beam, and which way from it you're looking from */
  at: [number, number, number];
  brg: number;
  /** it's the War Machine calling: from its head, in red, and quicker */
  war?: 1;
  /** one of the story's other films (storyCut.ts), in place of the satellite's */
  film?: Film;
  /** (coming down onto a new world) which one */
  leg?: import('./arriveFilm').Leg;
  /** (leaving one, before a flight) where the flight goes */
  out?: import('../level/passage').PassTo;
}
export interface Film {
  k: 'key' | 'ice' | 'sink' | 'snatch' | 'ark' | 'arrive';
  /** it has a sky of its own, and needs no fight round it: how far it is from the black of space (0) to the sky's own colour (1) */
  back?: (c: Cut) => number;
  /** it opens on just what you were seeing, with no rise out of the dark (but not in the headset, or with Reduce motion on, where the view jumps) */
  smooth?: boolean;
  len: () => number;
  /** when it dips to dark between one view and the next */
  dips: () => number[];
  cam: (c: Cut) => { x: number; y: number; z: number; yaw: number; pitch: number };
  words: (c: Cut) => { as: string; who: string; more: string; k: number } | null;
  step: (c: Cut, was: number) => void;
  /** what comes after it, skipped or not */
  done: () => void;
}
const clamp = (v: number) => Math.max(0, Math.min(1, v)),
  E = (a: number, b: number, t: number) => ease(clamp((t - a) / (b - a)));

/** where the camera is: its place, and which way it faces */
export function cutCam(c: Cut) {
  if (c.film) return c.film.cam(c);
  const { t } = c,
    still = S.calm,
    k = still ? +(t > SWAP) : E(RISE, THERE, t),
    far = (c.war ? 120 : 62) + (c.war ? 382 : 440) * k,
    a = c.brg + (still ? 0.35 * k : 0.12 * E(0, RISE, t) + 0.5 * E(RISE, CUT_T + 2, t)),
    y = 11 + (HIGH - 70) * k,
    /* (it looks on up the beam before it goes. In the headset the view stays level, and you look up for yourself) */
    look = still ? (k ? HIGH + 34 : 20) : 10 + (HIGH + 24) * E(RISE - 0.5, THERE - 0.7, t),
    pitch = vr.on ? 0 : Math.max(-0.4, Math.min(1.15, Math.atan2(look - y, far)));
  return { x: c.at[0] + Math.sin(a) * far, y: c.at[1] + y, z: c.at[2] + Math.cos(a) * far, yaw: Math.atan2(-Math.sin(a), -Math.cos(a)), pitch };
}
/** how far out of the sky it is: 0 down among the waves, 1 in orbit */
export const cutSpace = (c: Cut) => c.film ? 0 : clamp((cutCam(c).y - c.at[1] - 170) / 420);
/** its charge, building */
export const cutCharge = (c: Cut) => 0.15 + 0.85 * E(S.calm ? SWAP : THERE - 0.8, CUT_T - 0.5, c.t);
/** the words over it, as the ending's credits are shown */
export function cutWords() {
  const c = G.cut,
    a = S.calm ? SWAP + 0.5 : THERE - 0.1;
  if (c?.film) return c.film.words(c);
  if (!c || c.t < a) return null;
  return { as: 'In orbit above you', who: 'Nightfall', more: c.war ? 'Answering the War Machine’s call' : 'Charging its strike', k: Math.min(1, (c.t - a) / 0.6, Math.max(0, (CUT_T - c.t) / 0.5)) };
}

let seen = 0;
const key = () => G.seed * 100 + G.sector;
export function startCut(x: number, y: number, z: number, war?: 1) {
  const f = G.af;
  if (mode !== 'play' || !G.live || !f || G.cut || G.endless || seen === key()) return;
  seen = key();
  begin({ t: 0, at: [x, y, z], brg: Math.atan2(f.p[0] - x, f.p[2] - z), war }, war ? 'The view follows the beam from the War Machine’s head, out of the sky and into orbit, where the satellite Nightfall is opening and taking aim. The fight is waiting for you. Press Escape to skip.' : 'The view follows the beam up from the water, out of the sky and into orbit, where a satellite called Nightfall is charging its strike. The fight is waiting. Press Escape to skip.');
  tone(70, 420, 4.4, 'sine', 0.08);
}
/** one of the story's films, about the place at; false if it can't be shown now */
export function roll(film: Film, at: [number, number, number], said: string) {
  const f = G.af;
  if (mode !== 'play' || !G.live || (!f && !film.back) || G.cut) return false;
  begin({ t: 0, at, brg: f ? Math.atan2(f.p[0] - at[0], f.p[2] - at[2]) : 0, film }, said);
  film.step(G.cut!, 0);
  return true;
}
const opens = (c: Cut) => !!c.film?.smooth && !S.calm && !vr.on;
function begin(c: Cut, said: string) {
  G.cut = c;
  /* (nothing left hanging in the air from the fight) */
  G.fx = [];
  G.bo = [];
  G.bul = [];
  G.shake = G.shx = G.shy = 0;
  inp.kFire = inp.pFire = false;
  inp.keys = {};
  G.afk = opens(c) ? 0 : 1;
  setMode('end');
  $('#hud').hidden = true;
  /* (it isn't focused, so the key you're firing with can't press it) */
  $('#fin-skip').hidden = false;
  announce(said);
}
export function endCut() {
  if (!G.cut) return;
  const film = G.cut.film;
  G.cut = undefined;
  G.afk = 1;
  back = 0.5;
  $('#fin-skip').hidden = $('#fin-c').hidden = true;
  $('#hud').hidden = false;
  /* (a moment to find your bearings) */
  G.inv = Math.max(G.inv, 1.5);
  setMode('play');
  $('#screen').focus({ preventScroll: true });
  film?.done();
}
/** the fade back up into the fight, once it's over */
let back = 0;
export function stepBack(dt: number) {
  if (back <= 0) return;
  back = Math.max(0, back - dt);
  G.afk = back / 0.5;
}
export function stepCut(dt: number) {
  const c = G.cut!,
    was = c.t;
  c.t += dt * (c.war ? (vr.on ? 1.3 : 1.7) : 1);
  const t = c.t,
    len = c.film ? c.film.len() : CUT_T,
    dip = Math.max(0, ...(c.film ? c.film.dips() : S.calm ? [SWAP] : []).map((d) => 1 - Math.abs(t - d) / DIP));
  c.film?.step(c, was);
  /* out of the dark, and back into it */
  G.afk = Math.max(opens(c) ? 0 : 1 - clamp(t / DIP), clamp((t - (len - DIP)) / (DIP - 0.05)), dip);
  if (!c.film && was < THERE && t >= THERE) tone(110, 880, CUT_T - THERE, 'sawtooth', 0.035);
  const w = cutWords(),
    e = $<HTMLElement>('#fin-c');
  if (w) {
    if (e.hidden || e.querySelector('.who')!.textContent !== w.who) {
      e.hidden = false;
      e.querySelector('.as')!.textContent = w.as;
      e.querySelector('.who')!.textContent = w.who;
      e.querySelector('.more')!.textContent = w.more;
    }
    e.style.opacity = String(w.k);
  }
  if (!w) e.hidden = true;
  if (t >= len) endCut();
}
/* (the model viewer draws the same scenes, and its page has no such button) */
document.querySelector('#fin-skip')?.addEventListener('click', endCut);
addEventListener('keydown', (e) => {
  if (!G.cut || e.key !== 'Escape') return;
  e.preventDefault();
  e.stopImmediatePropagation();
  endCut();
});
