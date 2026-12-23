/* The War Machine's charge. Every half minute or so in its fight it drops its head, its siege cannons glowing, and
   charges straight at you. A live prompt (the game doesn't stop) gives you a few seconds to choose:
     Flee: your craft throws itself backwards down the track, the view still on the War Machine, as its blast falls
       short where you were. Then you're back in the fight.
     Fight: you break off the rail and circle the War Machine in the open, shooting at its flanks and back while its
       guns track you round. After a while a prompt offers the way back to the rail (and takes you back anyway if
       you leave it).
     (With Pause for big choices on, the game holds still here until you choose.)
     No answer: you fly straight into its attack and the run ends (only the UNSTOPPABLE cheat lives through it).
   Choose with the buttons, or by aim: down and hold to flee, up and hold to fight. In VR: point at a button,
   or push a thumbstick up to fight or down to flee. */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { $, announce } from '../dom';
import { boom, popText } from '../render/fx';
import { aimY, G, mode } from '../state';
import { S } from '../settings';
import type { Boss } from '../types';
import { over } from '../ui/menu';
import { radio } from '../ui/radio';
import { vr } from '../vr/flag';
import { airVel, circleBoss, circleBack } from './airfight';
import { bWorld, warPos } from './bossShape';

/** how long you have to choose; how long fleeing takes; and how far back you go */
const ASK_T = 4.5,
  /* (in VR there's a panel to point at: a little longer, and you're thrown back more gently) */
  ASK_VR = 6.5,
  FLEE_VR = 35,
  FLEE_T = 3,
  FLEE_V = 70,
  HOLD = 0.45;

/** the live prompt, and its countdown bar */
function prompt(on: boolean, back = false) {
  const el = $('#h-wm');
  if (!on && el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  el.hidden = !on;
  if (!on) return;
  el.classList.toggle('back', back);
  $('#h-wm-t').textContent = back ? 'Back to the rail?' : 'War Machine charging!';
}
export function initWarPrompt() {
  $('#wm-flee').addEventListener('click', () => choose('flee'));
  $('#wm-fight').addEventListener('click', () => choose('fight'));
  $('#wm-back').addEventListener('click', () => circleBack());
}

/** each frame of the War Machine's fight (on the rail; while you circle it the dogfight runs things) */
export function stepCharge(b: Boss, dt: number) {
  if (b.kind !== 'warmachine' || mode !== 'play') return;
  const c = b.wc;
  if (!c) {
    if (b.phase !== 'fight' || G.af) return;
    b.wcT = (b.wcT ?? 16) - dt;
    if (b.wcT > 0) return;
    /* it charges */
    b.wc = { ph: 'ask', t: 0, up: 0, dn: 0 };
    b.chg = 1;
    prompt(true);
    radio('copilot', 'The War Machine is charging!', 'Flee or fight. Decide now!');
    announce(`The War Machine is charging! Flee or fight. ${S.wait ? (vr.on ? 'The game is waiting: push a thumbstick down to flee, up to fight.' : 'The game is waiting for you: choose a button, or hold your aim down to flee or up to fight.') : vr.on ? 'Choose within six seconds: push a thumbstick down to flee, up to fight.' : 'Choose within four seconds: aim down to flee, aim up to fight.'}`);
    tone(160, 80, 0.6, 'sawtooth', 0.12);
    crunch(0.4, 0.6, 300);
    return;
  }
  c.t += dt;
  if (c.ph === 'ask') {
    /* the countdown, and choosing by aim (hold it down or up) */
    const ask = vr.on ? ASK_VR : ASK_T;
    $('#h-wm').style.setProperty('--k', (S.wait ? 0 : Math.max(0, 1 - c.t / ask)).toFixed(3));
    c.dn = !vr.on && aimY() > H * 0.78 ? c.dn + dt : Math.max(0, c.dn - dt * 2);
    c.up = !vr.on && aimY() < H * 0.22 ? c.up + dt : Math.max(0, c.up - dt * 2);
    if (c.dn > HOLD) return choose('flee');
    if (c.up > HOLD) return choose('fight');
    if (c.t > ask && !S.wait) {
      /* no answer: straight into its attack */
      c.ph = 'crash';
      c.t = 0;
      prompt(false);
      boom(W / 2, H / 2, 160, '#ffffff', true);
      crunch(1, 0.5, 200);
      if (G.unstop) {
        popText(W / 2, H * 0.3, 'Unstoppable! You rode it out', '#ffd23d', 2);
        announce('You flew into its attack, but the Unstoppable cheat kept you alive.');
      } else {
        announce('You flew straight into the War Machine’s attack.');
        G.shield = 0;
        over();
      }
    }
  } else if (c.ph === 'flee') {
    /* thrown backwards down the track, the War Machine staying where it is as you pull away */
    const k = c.t / FLEE_T,
      e = Math.sin(Math.PI * Math.min(1, k)),
      back = (G.v + (vr.on ? FLEE_VR : FLEE_V)) * e * dt;
    /* (it's the same in its mid-sector attack as at the end of the sector: back from wherever you are) */
    G.z -= back;
    b.d += back;
    if (c.t > FLEE_T) end(b);
  } else if (c.ph === 'crash') {
    if (c.t > 1.2) end(b);
  }
}
/** the War Machine's guns while you circle it: bursts of tracers at you from whichever still work */
export function circleGuns(b: Boss, dt: number) {
  const f = G.af;
  if (!f || f.ph !== 'fight' || b.phase !== 'fight') return;
  b.wcG = (b.wcG ?? 1.5) - dt;
  if (b.wcG > 0) return;
  b.wcG = 1 + Math.random() * 0.8;
  const up = b.segs.filter((g) => !g.gone && [0, 1, 6, 7, 8].includes(g.i));
  if (!up.length) return;
  const g = up[Math.floor(Math.random() * up.length)],
    l = warPos(g.i, b),
    w = bWorld(l[0], l[1], l[2], b.yaw ?? 0),
    v = airVel(f),
    d = Math.hypot(f.p[0] - w[0], f.p[1] - w[1], f.p[2] - w[2]),
    T = d / 140;
  for (let k = 0; k < 5; k++) {
    const aim = [f.p[0] + v[0] * T + (Math.random() - 0.5) * 32, f.p[1] + v[1] * T + (Math.random() - 0.5) * 24, f.p[2] + v[2] * T + (Math.random() - 0.5) * 32];
    G.bul.push({ x: w[0], y: w[1], z: w[2], vx: (aim[0] - w[0]) / T, vy: (aim[1] - w[1]) / T, vz: (aim[2] - w[2]) / T, t: -k * 0.07, hp: 1, hit: 0 });
  }
  tone(240, 380, 0.12, 'square', 0.03);
}

function choose(how: 'flee' | 'fight') {
  const b = G.boss,
    c = b?.wc;
  if (!b || !c || c.ph !== 'ask') return;
  prompt(false);
  if (how === 'flee') {
    c.ph = 'flee';
    c.t = 0;
    popText(W / 2, H * 0.3, 'Flee!', '#2ee8ff', 1.4);
    announce('Fleeing backwards from the charge.');
    tone(700, 300, 0.4, 'sawtooth', 0.05);
  } else {
    popText(W / 2, H * 0.3, 'Fight! Circle it', '#ffd23d', 1.4);
    announce('Breaking off the rail to circle the War Machine. Shoot its flanks and back.');
    end(b);
    circleBoss();
  }
}
/** the charge is over (or broken off with the boss) */
export function end(b: Boss) {
  b.wc = null;
  b.chg = 0;
  b.wcT = 26 + Math.random() * 8;
  prompt(false);
}
/** while circling: offer the way back to the rail */
export function backPrompt(on: boolean) {
  prompt(on, true);
  if (on) announce(`Back to the rail? ${vr.on ? 'Push a thumbstick up' : 'Choose Back to the rail, or aim up and hold'}. You will go back anyway soon.`);
}
/** the prompt goes once nothing needs it (the boss gone mid-charge, a run ending) */
export function promptTidy() {
  const el = $('#h-wm');
  if (!el.hidden && !(G.boss?.wc?.ph === 'ask') && !G.af?.bk) prompt(false);
}
