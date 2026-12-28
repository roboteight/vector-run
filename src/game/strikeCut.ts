/* A short film in the middle of the Kraken's fight. It has fallen, and the drone it carried is guiding a satellite in: the view goes to the beam on the
   water, climbs it out of the sky, and finds Nightfall in orbit, gathering its strike. The fight waits for you, countdown and all. Skip it with the
   button, Escape, or A in the headset; it shows once for each time through the sector. With Reduce motion on nothing travels: two still views, each
   out of the dark. (Drawn by render/strikeCut.ts.) */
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
}
const clamp = (v: number) => Math.max(0, Math.min(1, v)),
  E = (a: number, b: number, t: number) => ease(clamp((t - a) / (b - a)));

/** where the camera is: its place, and which way it faces */
export function cutCam(c: Cut) {
  const { t } = c,
    still = S.calm,
    k = still ? +(t > SWAP) : E(RISE, THERE, t),
    far = 62 + 440 * k,
    a = c.brg + (still ? 0.35 * k : 0.12 * E(0, RISE, t) + 0.5 * E(RISE, CUT_T + 2, t)),
    y = 11 + (HIGH - 70) * k,
    /* (it looks on up the beam before it goes. In the headset the view stays level, and you look up for yourself) */
    look = still ? (k ? HIGH + 34 : 20) : 10 + (HIGH + 24) * E(RISE - 0.5, THERE - 0.7, t),
    pitch = vr.on ? 0 : Math.max(-0.4, Math.min(1.15, Math.atan2(look - y, far)));
  return { x: c.at[0] + Math.sin(a) * far, y: c.at[1] + y, z: c.at[2] + Math.cos(a) * far, yaw: Math.atan2(-Math.sin(a), -Math.cos(a)), pitch };
}
/** how far out of the sky it is: 0 down among the waves, 1 in orbit */
export const cutSpace = (c: Cut) => clamp((cutCam(c).y - c.at[1] - 170) / 420);
/** its charge, building */
export const cutCharge = (c: Cut) => 0.15 + 0.85 * E(S.calm ? SWAP : THERE - 0.8, CUT_T - 0.5, c.t);
/** the words over it, as the ending's credits are shown */
export function cutWords() {
  const c = G.cut,
    a = S.calm ? SWAP + 0.5 : THERE - 0.1;
  if (!c || c.t < a) return null;
  return { as: 'In orbit above you', who: 'Nightfall', more: 'Charging its strike', k: Math.min(1, (c.t - a) / 0.6, Math.max(0, (CUT_T - c.t) / 0.5)) };
}

let seen = 0;
const key = () => G.seed * 100 + G.sector;
export function startCut(x: number, y: number, z: number) {
  const f = G.af;
  if (mode !== 'play' || !G.live || !f || G.cut || seen === key()) return;
  seen = key();
  G.cut = { t: 0, at: [x, y, z], brg: Math.atan2(f.p[0] - x, f.p[2] - z) };
  G.bul = [];
  G.shake = G.shx = G.shy = 0;
  inp.kFire = inp.pFire = false;
  inp.keys = {};
  G.afk = 1;
  setMode('end');
  $('#hud').hidden = true;
  /* (it isn't focused, so the key you're firing with can't press it) */
  $('#fin-skip').hidden = false;
  announce('The view follows the beam up from the water, out of the sky and into orbit, where a satellite called Nightfall is charging its strike. The fight is waiting. Press Escape to skip.');
  tone(70, 420, 4.4, 'sine', 0.08);
}
export function endCut() {
  if (!G.cut) return;
  G.cut = undefined;
  G.afk = 1;
  back = 0.5;
  $('#fin-skip').hidden = $('#fin-c').hidden = true;
  $('#hud').hidden = false;
  /* (a moment to find your bearings) */
  G.inv = Math.max(G.inv, 1.5);
  setMode('play');
  $('#screen').focus({ preventScroll: true });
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
  c.t += dt;
  const t = c.t,
    dip = S.calm ? 1 - Math.min(1, Math.abs(t - SWAP) / DIP) : 0;
  /* out of the dark, and back into it */
  G.afk = Math.max(1 - clamp(t / DIP), clamp((t - (CUT_T - DIP)) / (DIP - 0.05)), dip);
  if (was < THERE && t >= THERE) tone(110, 880, CUT_T - THERE, 'sawtooth', 0.035);
  const w = cutWords(),
    e = $<HTMLElement>('#fin-c');
  if (w) {
    if (e.hidden) {
      e.hidden = false;
      e.querySelector('.as')!.textContent = w.as;
      e.querySelector('.who')!.textContent = w.who;
      e.querySelector('.more')!.textContent = w.more;
    }
    e.style.opacity = String(w.k);
  }
  if (t >= CUT_T) endCut();
}
$('#fin-skip').addEventListener('click', endCut);
addEventListener('keydown', (e) => {
  if (!G.cut || e.key !== 'Escape') return;
  e.preventDefault();
  e.stopImmediatePropagation();
  endCut();
});
