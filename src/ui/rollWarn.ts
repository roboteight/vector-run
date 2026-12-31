/* The roll warning: now and then, just before enemy fire that's on course to hit you arrives, a toast in the
   middle of the screen says which way to barrel roll and the key for it, timed so a roll started then carries
   you clear. It's hard to judge how far off a shot is, so this gives you the moment. Screen readers hear it too,
   through the game's live region (the toast itself is hidden from them, so nothing is read twice), and a quick
   two-note blip sounds with it. Not shown while you can't be hurt or can't roll. */
import { bWorld, look } from '../game/bossShape';
import { cvWorld } from '../game/carrierShape';
import { tone } from '../audio/sfx';
import { airVel, isGun } from '../game/airfight';
import { ramIn } from '../game/gunship';
import { $, announce } from '../dom';
import { barrelRoll } from '../game/combat';
import { X, Y } from '../level/track';
import { G, mode } from '../state';
import { S } from '../settings';
import { vr } from '../vr/flag';
import { cs } from '../render/camera';
import type { AirFight, V3 } from '../types';

/** warn this many seconds before it lands: a roll started a moment after is swooping out to the side as it arrives */
const LEAD_MIN = 0.6,
  LEAD_MAX = 0.95;
/** a shot this close to where you are when it lands would hit (as update.ts tests it, a little wider) */
const HIT_R = 3.6;
let next = 4,
  shown = 0,
  hideT = 0;

/** where a shot will be, relative to you, when it reaches you, and how long until then (null: it won't reach you) */
function landing(b: (typeof G.bul)[number]) {
  const close = G.v - b.vz;
  if (close <= 0) return null;
  const t = (b.z - G.z - 0.6) / close;
  if (t <= 0) return null;
  const z = G.z + G.v * t,
    x = b.x + b.vx * t - X(z) - (G.off || 0),
    y = b.y + b.vy * t + 0.5 * (b.dec ? 0 : (b.ay ?? 0)) * t * t - Y(z) - (G.lift || 0);
  return { t, x, y };
}

/** the shot about to hit you, if any, and which way to roll to get clear of it */
function threat() {
  for (const b of G.bul) {
    if (b.gone || b.dec) continue;
    const l = landing(b);
    if (!l || l.t < LEAD_MIN || l.t > LEAD_MAX || Math.hypot(l.x, l.y) > HIT_R + (b.fan || b.big ? 2.3 : 0)) continue;
    return { b, dir: l.x > 0.4 ? -1 : l.x < -0.4 ? 1 : 0 };
  }
  return null;
}
/** the shot that will hit you soonest within t seconds, how long until it does, and which side it comes in on
    (-1 left, 1 right, 0 straight at you) */
function soonest(t: number) {
  let best: { t: number; side: number } | null = null;
  for (const b of G.bul) {
    if (b.gone || b.dec) continue;
    const l = landing(b);
    if (!l || l.t > t || (best && l.t >= best.t) || Math.hypot(l.x, l.y) > HIT_R + (b.fan || b.big ? 2.3 : 0)) continue;
    best = { t: l.t, side: l.x < -0.4 ? -1 : l.x > 0.4 ? 1 : 0 };
  }
  return best;
}
/** with the option on: the edge of the screen a shot will hit glows, yellow from GLOW_T seconds out, turning
    orange then red as it gets close */
const GLOW_T = 1.6;
let glowL = 0,
  glowR = 0;
function stepGlow(dt: number, can: boolean) {
  const s = S.edgeGlow && can ? soonest(GLOW_T) : null,
    k = s ? 1 - s.t / GLOW_T : 0,
    fall = Math.exp(-dt * 8),
    wantL = s && s.side <= 0 ? 0.12 + 0.28 * k : 0,
    wantR = s && s.side >= 0 ? 0.12 + 0.28 * k : 0;
  glowL = Math.max(wantL, glowL * fall);
  glowR = Math.max(wantR, glowR * fall);
  const col = `hsl(${Math.round(52 * (1 - k))} 100% 55%)`;
  for (const [id, v] of [['#h-edge-l', glowL], ['#h-edge-r', glowR]] as const) {
    const el = $(id);
    el.style.opacity = v < 0.02 ? '0' : v.toFixed(2);
    if (s) el.style.setProperty('--c', col);
  }
}
/** with auto-roll on: seconds until it rolls for you, and which way. It leaves you a moment to see the warning, and still carries you clear of what's coming */
const AUTO = 0.18;
let autoT = 0,
  autoDir = 1;
function autoRoll(dir: number, wait = AUTO) {
  if (!S.autoRoll) return;
  autoT = wait;
  autoDir = dir;
}
function stepAuto(dt: number) {
  if (autoT <= 0 || mode !== 'play') return;
  if ((autoT -= dt) <= 0) barrelRoll(autoDir);
}
let flashT = 0,
  flashDir = 0;
/** with the option on: the roll button to press flashes for every shot about to hit you */
function stepFlash(dt: number, can: boolean) {
  flashT -= dt;
  const t = S.rollFlash && can ? threat() : null;
  if (t) {
    flashDir = t.dir || flashDir || 1;
    flashT = 0.6;
  }
  const on = flashT > 0;
  $('#roll-l').classList.toggle('flash', on && flashDir < 0);
  $('#roll-r').classList.toggle('flash', on && flashDir > 0);
}

/* ---------- dogfight guidance ---------- */
let evadeT = 0,
  evadeDir = 1,
  saidT = 0;
/** in a dogfight: an arrow at the side of the view to turn toward the nearest bandit (it hides once the bandit is
    near the middle of your view); and when a shot or heat seeker is about to hit you, an orange "Evade" arrow and
    the roll button on that side lit up instead (with the flash option on), and a spoken warning now and then */
function airGuide(f: AirFight | null, dt: number) {
  const L = $('#h-turn-l'),
    R = $('#h-turn-r');
  evadeT -= dt;
  saidT -= dt;
  if (!f) {
    L.hidden = R.hidden = true;
    if (!G.af) return;
    $('#roll-l').classList.remove('flash');
    $('#roll-r').classList.remove('flash');
    return;
  }
  /* a shot about to hit you: closest approach within about 1.4 seconds, close enough to hurt */
  const u = airVel(f);
  if (!G.brl)
    for (const b of G.bul) {
      if (b.gone || b.dec) continue;
      const r = [b.x - f.p[0], b.y - f.p[1], b.z - f.p[2]],
        v = [b.vx - u[0], b.vy - u[1], b.vz - u[2]],
        vv = v[0] * v[0] + v[1] * v[1] + v[2] * v[2] || 1,
        t = -(r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) / vv;
      if (t < 0.15 || t > 1.4) continue;
      const miss = Math.hypot(r[0] + v[0] * t, r[1] + v[1] * t, r[2] + v[2] * t);
      if (miss > 7) continue;
      /* roll away from the side it's coming in on */
      const c = cs(b.x, b.y, b.z);
      evadeDir = c[0] > 0.5 ? -1 : c[0] < -0.5 ? 1 : evadeDir;
      evadeT = 0.5;
      if (saidT <= 0) {
        saidT = 4;
        announce(`${b.fan ? 'Turbine' : b.big ? 'Big missile' : b.hm ? 'Heat seeker' : 'Incoming fire'}. Roll ${evadeDir < 0 ? 'left' : 'right'}.`);
      }
      break;
    }
  /* (the Maw charging you: either way will do) */
  const ram = ramIn();
  if (ram != null && ram < 1 && !G.brl) evadeT = Math.max(evadeT, 0.2);
  const evade = evadeT > 0;
  $('#roll-l').classList.toggle('flash', evade && S.rollFlash && evadeDir < 0);
  $('#roll-r').classList.toggle('flash', evade && S.rollFlash && evadeDir > 0);
  if (evade) {
    show2(evadeDir < 0 ? L : R, evadeDir < 0 ? R : L, 'Evade', true);
    return;
  }
  /* else turn toward the nearest bandit, unless it's near the middle of your view already */
  let best: V3 | null = null,
    bd = Infinity,
    what = 'Bandit';
  /* (locked on, that's what you want; flying free with no bandit up, the carrier) */
  const o = f.lock ?? (vr.on ? null : f.tgt);
  if (o) {
    best = isGun(o) ? cs(...cvWorld(G.cv!, o.l)) : cs(o.ap!.x, o.ap!.y, o.ap!.z);
    what = isGun(o) ? 'Gun' : 'Bandit';
  } else if (f.bs === 'free' && G.boss?.kind === 'stormcrow' && G.boss.phase === 'fight') {
    /* (it flies off, so you're shown which way to turn for it) */
    best = cs(...bWorld(0, 0, 0, 0));
    what = look.name;
  } else if ((G.cv?.ph === 'fight' || G.cv?.ph === 'pull') && !G.en.some((e) => e.ap && !e.gone)) {
    best = cs(...G.cv.p);
    what = 'Carrier';
  } else
  for (const e of G.en)
    if (e.ap && !e.gone) {
      const d = Math.hypot(e.ap.x - f.p[0], e.ap.y - f.p[1], e.ap.z - f.p[2]);
      if (d < bd) {
        bd = d;
        best = cs(e.ap.x, e.ap.y, e.ap.z);
      }
    }
  if (!best || (best[2] > 0 && Math.abs(best[0] / best[2]) < 0.4 && Math.abs(best[1] / best[2]) < 0.35)) {
    L.hidden = R.hidden = true;
    return;
  }
  const right = best[0] >= 0;
  show2(right ? R : L, right ? L : R, best[2] < 0 ? `${what} behind` : what, false);
}
function show2(on: HTMLElement, off: HTMLElement, text: string, evade: boolean) {
  off.hidden = true;
  on.hidden = false;
  on.classList.toggle('evade', evade);
  const s = on.querySelector('span')!;
  if (s.textContent !== text) s.textContent = text;
}

export function stepRollWarn(dt: number) {
  stepAuto(dt);
  next -= dt;
  shown -= dt;
  /* in a dogfight shots come from every side, so there's no roll warning: the screen's edges glow instead when
     you near the edge of the combat area (both sides, yellow turning red; on whatever the glow option says) */
  const af = G.af && G.af.ph !== 'offer' ? G.af : null;
  airGuide(af && af.ph === 'fight' && !G.nk ? af : null, dt);
  if (af) {
    const k = Math.min(1, af.warn),
      v = k > 0.01 ? 0.12 + 0.33 * k : 0,
      col = `hsl(${Math.round(52 * (1 - k))} 100% 55%)`;
    glowL = Math.max(v, glowL * Math.exp(-dt * 8));
    glowR = glowL;
    for (const id of ['#h-edge-l', '#h-edge-r']) {
      const el = $(id);
      el.style.opacity = glowL < 0.02 ? '0' : glowL.toFixed(2);
      if (v) el.style.setProperty('--c', col);
    }
    return;
  }
  /* (nothing to warn about while you can't be hurt, are already rolling or the roll isn't ready again yet) */
  const can = mode === 'play' && !(G.pw.inv > 0 || G.unstop || G.df || G.brl || (G.brlCool ?? 0) > 0 || G.inv > 0);
  /* (the flash still shows while you can't be hurt, so you can practise with it: just not mid-roll) */
  stepFlash(dt, mode === 'play' && !G.brl && !((G.brlCool ?? 0) > 0));
  stepGlow(dt, mode === 'play' && !G.brl);
  if (!can || next > 0) return;
  for (const b of G.bul) {
    if (b.gone || b.dec) continue;
    const l = landing(b);
    if (!l || l.t < LEAD_MIN || l.t > LEAD_MAX || Math.hypot(l.x, l.y) > HIT_R + (b.fan || b.big ? 2.3 : 0)) continue;
    /* roll away from the side it's coming in on (straight at you: either way, so pick one) */
    const dir = l.x > 0.4 ? -1 : l.x < -0.4 ? 1 : Math.random() < 0.5 ? -1 : 1;
    show(dir, b.fan ? 'Turbine incoming' : b.ice ? (b.ice === 1 ? 'Boulder incoming' : 'Ice shards incoming') : b.big ? 'Big missile incoming' : b.trp ? 'Torpedo incoming' : b.rkt ? 'Missile incoming' : b.rl ? 'Rail slug incoming' : 'Incoming fire');
    /* (only now and then: not every shot, or it would be all you saw) */
    next = 7 + Math.random() * 5;
    return;
  }
}

/** say so at once, for something that isn't a shot (a jumper) */
export function rollNow(dir: number, what: string) {
  /* (just rolled? auto-roll goes again the moment it can, if that's still in time) */
  if (!G.brl && (G.brlCool ?? 0) > 0 && G.brlCool! < 0.45 && !(G.pw.inv > 0)) autoRoll(dir, G.brlCool! + 0.02);
  if (G.brl || (G.brlCool ?? 0) > 0 || G.pw.inv > 0) return;
  flashDir = dir;
  flashT = 0.6;
  show(dir, what);
}
function show(dir: number, what: string) {
  autoRoll(dir);
  const el = $('#h-roll'),
    side = dir < 0 ? 'left' : 'right',
    key = vr.on ? `flick ${side}` : dir < 0 ? 'Z' : 'X';
  el.innerHTML = `<small></small><b></b><kbd></kbd>`;
  el.querySelector('small')!.textContent = what;
  el.querySelector('b')!.textContent = `${dir < 0 ? '⟲' : ''} ${S.autoRoll ? 'Rolling' : 'Roll'} ${side} ${dir < 0 ? '' : '⟳'}`.trim();
  el.querySelector('kbd')!.textContent = key;
  el.querySelector('kbd')!.hidden = S.autoRoll || (!vr.on && !S.letters);
  el.hidden = false;
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
  shown = 1;
  clearTimeout(hideT);
  /* (and the round roll button on that side glows) */
  const btn = $(dir < 0 ? '#roll-l' : '#roll-r');
  btn.classList.add('warn');
  hideT = window.setTimeout(() => {
    el.hidden = true;
    btn.classList.remove('warn');
  }, 1100);
  announce(`${what}. ${S.autoRoll ? 'Rolling' : 'Roll'} ${side}.`);
  tone(1500, 1500, 0.07, 'square', 0.05);
  setTimeout(() => tone(1900, 1900, 0.09, 'square', 0.05), 90);
}

/** hide it at once (you rolled, or the run ended) */
export function rollWarnOff() {
  autoT = 0;
  $('#roll-l').classList.remove('flash');
  $('#roll-r').classList.remove('flash');
  flashT = 0;
  if (shown <= 0) return;
  shown = 0;
  clearTimeout(hideT);
  $('#h-roll').hidden = true;
  $('#roll-l').classList.remove('warn', 'flash');
  $('#roll-r').classList.remove('warn', 'flash');
  flashT = 0;
}
