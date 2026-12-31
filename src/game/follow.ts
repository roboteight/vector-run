/* Following, when you're flying yourself. Nothing is ever followed for you: put your reticle on an enemy plane (or a boss that
   flies as you do) and it says Locking on; hold it there a moment and it offers to follow. Press the button while it's still in your sights and your craft flies
   along behind it, on its own path, until you press again, steer, boost, or it's destroyed. */
import { planeName } from './fliers';
import { tone } from '../audio/sfx';
import { F, H, W } from '../config';
import { $, announce } from '../dom';
import { cs } from '../render/camera';
import { popText } from '../render/fx';
import { S } from '../settings';
import { G, inp, mode } from '../state';
import type { AirFight, Boss, Enemy, Decoy, V3 } from '../types';
import { byPad, byTouch } from '../ui/hints';
import { vr } from '../vr/flag';
import { bWorld, look } from './bossShape';
import { target } from './combat';
import { flies, keyStick, keysFly } from './fly';

type Lead = Enemy | Boss;
/** (or a flare, taken for one) */
type Seen = Lead | Decoy;
const isBait = (o: Seen): o is Decoy => 'bait' in o;
/** how long to hold it in your reticle. The offer stands only while it's there (with a blink's grace for a shaky hand);
    longer only when you have to reach for the message itself, by touch or with letter shortcuts off */
const LOCK_T = 0.7,
  KEEP_T = 0.3,
  REACH_T = 2.6;
const keep = () => (!vr.on && (byTouch() || !S.letters) ? REACH_T : KEEP_T);
export const isBoss = (o: Seen): o is Boss => 'segs' in o;
const up = (o: Seen) => (isBait(o) ? !o.gone && !o.hit && o.t < o.life : isBoss(o) ? o === G.boss && o.phase === 'fight' : !o.gone && !!o.ap);
/** where it is in the world */
export const leadAt = (o: Seen): V3 => (isBait(o) ? o.p : isBoss(o) ? bWorld(0, 0, 0, 0) : [o.ap!.x, o.ap!.y, o.ap!.z]);
const named = (o: Lead) => (isBoss(o) ? look.name : planeName(o.type));

/** the plane under your reticle */
function under(f: AirFight): Seen | null {
  const t = target() as (Partial<Enemy> & { seg?: unknown; core?: unknown }) | null;
  if (t && isBait(t as Seen)) return (t as unknown as Decoy).known ? null : (t as unknown as Decoy);
  if (t?.ap && !t.gone) return t as Enemy;
  const b = G.boss;
  if (f.bs !== 'free' || b?.kind !== 'stormcrow' || b.phase !== 'fight' || b.man === 'dash') return null;
  if (t && (t.seg || t.core)) return b;
  if (vr.on) return null;
  const c = cs(...leadAt(b));
  return c[2] > 8 && Math.hypot(W / 2 + (c[0] / c[2]) * F - inp.rx, H / 2 - (c[1] / c[2]) * F - inp.ry) < Math.max(40, (20 * F) / c[2]) ? b : null;
}
const can = (f: AirFight | null | undefined): f is AirFight => !!f && mode === 'play' && f.ph === 'fight' && flies(f) && !G.nk;

/** each frame; what you're following, if anything */
export function stepFollow(rdt: number): Lead | null {
  const f = G.af;
  if (!can(f)) {
    if (G.af) G.af.fol = G.af.seek = null;
    show(null);
    return null;
  }
  if (f.fol) {
    const st = vr.on ? vr.steer : keysFly() ? keyStick() : [0, 0];
    f.folT = /* (up and down slides you above or below a boss, so only sideways lets go of one) */ (isBoss(f.fol) ? Math.abs(st[0]) > 0.5 && Math.abs(st[0]) > Math.abs(st[1]) : Math.max(Math.abs(st[0]), Math.abs(st[1])) > 0.5) ? (f.folT ?? 0) + rdt : 0;
    if (!up(f.fol)) {
      f.fol = null;
      f.lv = undefined;
    } else if (f.shook) stop(f, 'Lock broken: it outran you', `${named(f.fol)} has shaken you off. Put it in your reticle to lock on again.`);
    else if ((f.astray ?? 0) >= 3) stop(f, 'Lock broken: you fired at something else', `Lock broken: you fired at something else.`);
    else if (f.folT > 0.25 || f.boost || f.held != null) stop(f);
    f.astray = Math.max(0, (f.astray ?? 0) - rdt * 2);
  } else {
    const o = under(f),
      s = f.seek;
    if (s && !up(s.o)) f.seek = null;
    else if (s && (!o || o === s.o)) {
      s.off = o ? 0 : s.off + rdt;
      if (o) s.t += rdt;
      if (s.off > (s.t >= LOCK_T ? keep() : KEEP_T)) f.seek = null;
      else if (s.t >= LOCK_T && isBait(s.o)) {
        /* (fooled: it was only a flare) */
        s.o.known = 1;
        f.seek = null;
        popText(W / 2, H * 0.3, 'Just a flare!', '#ffb36b', 1.2);
        tone(500, 220, 0.14, 'square', 0.04);
        if (f.t - (f.toldAt ?? -99) > 8) {
          f.toldAt = f.t;
          announce('That was only a flare.');
        }
      } else if (s.t >= LOCK_T && !isBait(s.o) && !s.said) {
        s.said = 1;
        tone(880, 1320, 0.09, 'square', 0.04);
        /* (read out now and then, not for every plane that goes by) */
        if (f.t - (f.toldAt ?? -99) > 8) {
          f.toldAt = f.t;
          announce(`${prompt()} ${named(s.o)}.`);
        }
      }
    } else if (o) {
      f.seek = { o, t: 0, off: 0 };
      tone(660, 700, 0.05, 'square', 0.02);
    }
  }
  show(f);
  return f.fol ?? null;
}
function stop(f: AirFight, say = 'Free flight', aloud = 'Free flight. You have the controls.') {
  f.shook = undefined;
  f.astray = 0;
  f.fol = f.seek = null;
  f.lv = undefined;
  f.folT = 0;
  popText(W / 2, H * 0.3, say, '#2ee8ff', 1.6);
  announce(aloud);
}
/** the follow button: starts or stops it. False if there's nothing to follow */
export function pressFollow(): boolean {
  const f = G.af;
  if (!can(f)) return false;
  if (f.fol) {
    stop(f);
    return true;
  }
  const s = f.seek;
  if (!s || s.t < LOCK_T || isBait(s.o) || !up(s.o)) return false;
  f.fol = s.o;
  f.folAt = f.t;
  f.rise = 0;
  f.astray = 0;
  f.shook = undefined;
  f.seek = null;
  f.lv = undefined;
  f.folT = 0;
  if (isBoss(s.o)) {
    const how = vr.on ? 'Left stick up or down' : keysFly() ? 'W and S' : 'Aim high or low';
    popText(W / 2, H * 0.36, `${how}: get above or below it`, '#2ee8ff', 3);
    announce(`Following ${named(s.o)}. ${how} to get above or below it. Steer left or right, or press again, to stop.`);
  } else announce(`Following ${named(s.o)}. Steer, or press again, to stop.`);
  tone(660, 1320, 0.16, 'square', 0.05);
  return true;
}
/** how to press it, on what you're playing with */
const prompt = () => (vr.on || byPad() ? 'Press X to follow' : byTouch() ? 'Tap to follow' : S.letters ? 'Press H to follow' : 'Click to follow');
/** what the toast says: also drawn in the headset */
export function followText(): string {
  const f = G.af;
  if (!can(f)) return '';
  /* (in the headset it would sit over what you're following, so only for a moment) */
  if (f.fol && vr.on && f.t - (f.folAt ?? 0) > 4) return '';
  if (f.fol) return prompt().replace('to follow', 'to stop following');
  return !f.seek ? '' : f.seek.t < LOCK_T ? 'Locking on…' : prompt();
}
let shown = '';
function show(f: AirFight | null) {
  const text = f ? followText() : '';
  if (text === shown) return;
  shown = text;
  const el = $('#h-fol'),
    ready = !!text && !text.startsWith('Locking');
  el.hidden = !text;
  $('#fol-s').hidden = ready;
  $('#fol-b').hidden = !ready;
  $(ready ? '#fol-b' : '#fol-s').textContent = text;
}
$('#fol-b').addEventListener('click', () => pressFollow());

/** the place on a boss's own path a set way behind it, and which way it was heading there */
export function trailSlot(b: Boss, back: number): { at: V3; dir: V3 } {
  const pts = b.path ?? [];
  let p = leadAt(b),
    left = back,
    dir: V3 = [-Math.sin(b.yaw ?? 0), 0, -Math.cos(b.yaw ?? 0)];
  for (let i = pts.length - 1; i >= 0; i--) {
    const q = pts[i],
      d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    if (d < 0.01) continue;
    dir = [(p[0] - q[0]) / d, (p[1] - q[1]) / d, (p[2] - q[2]) / d];
    if (d >= left) return { at: [p[0] - dir[0] * left, p[1] - dir[1] * left, p[2] - dir[2] * left], dir };
    left -= d;
    p = q;
  }
  return { at: [p[0] - dir[0] * left, p[1] - dir[1] * left, p[2] - dir[2] * left], dir };
}
