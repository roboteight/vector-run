/* An airliner shot down over the city. Enemy fighters have already hit it when you meet it: it comes over your head from behind, one side on fire,
   loses its wings between the towers, and ploughs down the avenue ahead of you through whatever's in the way. Nothing you do can stop it. The fighters
   that did it stay, and go on picking off the traffic until you've cleared them. */
import { crunch, tone } from '../audio/sfx';
import { voiceReady } from '../audio/voice';
import { announce } from '../dom';
import { aheadOf, FALL_T, inRuins, SLIDE } from '../level/crash';
import { BX, LOW, streetsAt, X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { S as PS } from '../settings';
import { G } from '../state';
import { H, W } from '../config';
import { BORDER } from './bossShape';
import type { Enemy, V3 } from '../types';
import { hush, radio, type Who } from '../ui/radio';
import { CRACK_T, TOPPLE_T } from './cityShape';
import { airSize } from './civShape';
import { flierHp } from './tough';
import { T as Trophies } from './trophies';

/** seconds it slides for before it goes up, how long the cloud lasts, and between the cars the fighters hit */
const SLIDE_T = 1.4,
  EVERY = 2.6;
export const CLOUD = 4.5;
/** its tail number (every other aircraft gets one made up for it) */
const DOOMED = 'TVSUX1';
/** (a good deal bigger than the ones that go by in the distance) */
export const BIG = 1.4;
const rnd = (n: number) => (Math.random() - 0.5) * n;

/** a point on it (its own frame: x right, y up, z forward) in the world */
export function planeAt(p: V3): V3 {
  const c = G.crash!,
    k = airSize('airliner') * BIG,
    /* (its wings tear off between the towers, leaving stubs) */
    x = (c.torn ? Math.max(-2.9, Math.min(2.9, p[0])) : p[0]) * k,
    [y, z] = [p[1] * k, p[2] * k],
    [cr, sr, cp, sp, cy, sy] = [Math.cos(c.roll), Math.sin(c.roll), Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(c.yaw), Math.sin(c.yaw)],
    [x1, y1] = [x * cr + y * sr, y * cr - x * sr],
    [y2, z1] = [y1 * cp - z * sp, z * cp + y1 * sp];
  return [c.p[0] + x1 * cy + z1 * sy, c.p[1] + y2, c.p[2] + z1 * cy - x1 * sy];
}
function place() {
  const c = G.crash!,
    u = Math.min(1, c.t / FALL_T),
    s = Math.max(0, Math.min(1, (c.t - FALL_T) / SLIDE_T)),
    out = 1 - (1 - s) ** 2,
    ahead = aheadOf(G.v),
    /* it draws ahead of you as it falls, so you see it go down */
    z = u < 1 ? c.z0 + G.v * FALL_T * u - 40 + (ahead + 40) * (1 - (1 - u) ** 2) : c.zi + SLIDE * out,
    mid = BX(z) + streetsAt(G.L, z)[0],
    low = LOW.city! + 3.6 * BIG;
  c.p = [mid + c.side * 15 * (1 - u) ** 1.5 + (PS.calm ? 0 : Math.sin(c.t * 1.3) * 3 * (1 - u)), Y(z) + 27 + (low - 27) * u ** 1.15, z];
  c.roll = c.side * (u < 1 ? 0.14 + 1.6 * u * u * (1 - u) : 0.14 + 0.1 * out);
  c.pitch = u < 1 ? 0.05 + 0.18 * u : 0.23 * (1 - out) + 0.03;
  /* (it slews round, so you see its number as you come up on it) */
  c.yaw = c.side * 0.8 * out;
}
/** something goes up at a point in the world, if it's on screen */
function bang(p: { sx?: number | null; sy?: number; sr?: number }, big = true, size = 20) {
  if (p.sx != null) boom(p.sx, p.sy!, Math.max(size, p.sr ?? 0), '#ff9a3d', big);
}
function smoke(dt: number) {
  const c = G.crash!;
  for (const w of c.wr) {
    w.t += dt;
    if (w.k === 'spark') w.v[1] -= 30 * dt;
    for (let i = 0; i < 3; i++) w.p[i] += w.v[i] * dt;
  }
  c.wr = c.wr.filter((w) => w.t < w.life && w.p[2] > G.z + 2);
  c.emit -= dt;
  if (c.emit > 0 || c.p[2] < G.z + 5) return;
  c.emit = PS.calm ? 0.16 : 0.07;
  /* from its burning engine on the way down; from all along it once it's a wreck */
  const down = c.t > FALL_T,
    w = planeAt(down ? [rnd(1.4), 0.5, rnd(9)] : [c.side * 2.5, -0.5, -0.4]);
  c.wr.push({ k: 'fire', p: [...w] as V3, v: [rnd(4), 6 + rnd(4), rnd(4)], t: 0, life: 0.6, r: 8 + rnd(3) });
  c.wr.push({ k: 'smoke', p: [w[0], w[1] + 1.5, w[2]], v: [rnd(3), 6 + rnd(3), rnd(3)], t: 0, life: down ? 2.2 : 3, r: 5 + rnd(2) });
  if (Math.random() < (PS.calm ? 0.15 : 0.6)) for (let i = 0; i < 3; i++) c.wr.push({ k: 'spark', p: [...w] as V3, v: [rnd(40), 4 + Math.random() * 16, rnd(40)], t: 0, life: 0.6 + Math.random() * 0.5, r: 1 });
}
/** everything on the road within this far of it is gone */
function flatten(len: number, wide: number) {
  const c = G.crash!;
  for (const a of G.traf?.cars ?? []) {
    if (a.gone || Math.abs(a.z - c.p[2]) > len || Math.abs(BX(a.z) + a.x - c.p[0]) > wide) continue;
    a.gone = 1;
    bang(a, false, 12);
  }
  for (const o of G.L.city?.lights.values() ?? []) if (Math.abs(o.z - c.p[2]) < len) o.fall ??= 0;
}
/** the buildings either side come down, one after another as it goes by them, with whatever's on them */
function topple(dt: number) {
  const c = G.crash!,
    at = G.L.crash!,
    city = G.L.city!,
    s = c.t - FALL_T;
  if (s < 0) return;
  for (const b of city.blocks) {
    if (b.over || !inRuins(G.L, b.z)) continue;
    if (b.fell != null) {
      const was = b.fell;
      b.fell += dt;
      /* dust bursts out of its foot as it gives way */
      if (was < CRACK_T && b.fell >= CRACK_T && !b.back) {
        const x = BX(b.z) + (Math.abs(BX(b.z) + b.x0 - c.p[0]) < Math.abs(BX(b.z) + b.x1 - c.p[0]) ? b.x0 : b.x1);
        for (let i = 0; i < 2; i++) c.wr.push({ k: 'smoke', p: [x, LOW.city! + 2, b.z + b.d * (0.25 + 0.5 * i)], v: [Math.sign(c.p[0] - x) * 7, 2 + rnd(2), rnd(6)], t: 0, life: 2.2, r: 8 });
        crunch(0.12, 0.7, 260);
      }
      if (was < TOPPLE_T && b.fell >= TOPPLE_T) {
        /* down across the avenue, in a cloud of dust, on top of the traffic */
        const x = BX(b.z) + (b.x0 + b.x1) / 2;
        for (let i = 0; i < 3; i++) c.wr.push({ k: 'smoke', p: [x * 0.4 + c.p[0] * 0.6 + rnd(18), LOW.city! + 3, b.z + Math.random() * b.d], v: [rnd(8), 3 + rnd(3), rnd(8)], t: 0, life: 3, r: 12 });
        for (const a of G.traf?.cars ?? []) if (!a.gone && a.z > b.z - 4 && a.z < b.z + b.d + 4 && a.y < -10) (a.gone = 1), bang(a, false, 12);
        if (!b.back) crunch(0.22, 0.9, 420);
      }
      continue;
    }
    /* (the ones behind go a little later, and not all of them) */
    if (b.back && b.seed % 5 < 2) continue;
    const near = Math.abs(b.z + b.d / 2 - at.hit - SLIDE * Math.min(1, s / SLIDE_T));
    if (s > near / 75 + (b.seed % 7) * 0.05 + (b.back ? 0.7 : 0.1)) {
      b.fell = 0;
      for (const o of [...city.guns, ...city.props]) if (!o.gone && o.x > b.x0 - 1 && o.x < b.x1 + 1 && o.z > b.z - 1 && o.z < b.z + b.d + 1) (o.gone = 1), bang(o, true, 16);
    }
  }
}
function fighters() {
  const n = 4 + Math.min(2, Math.floor((G.sector - 1) / BORDER.length));
  return Array.from({ length: n }, (_, i): Enemy => {
    /* (out to either side, so you can see what they've done) */
    const x = (i % 2 ? 1 : -1) * (13 + Math.floor(i / 2) * 6),
      y = 7 + Math.floor(i / 2) * 3,
      hp = flierHp('raider');
    return { type: 'raider', z: G.z - 22 - i * 9, ox: x, oy: y, bx: x, by: y, hold: 46 + i * 6, hp, nv: { hp, at: 0 }, raid: 1, t: Math.random() * 6, ph: i * 1.3, fire: 2 + Math.random() * 2, life: 0, hit: 0 };
  });
}
/** its calls get through, whatever else is being said */
const call = (who: Who, a: string, b: string, now = true) => {
  hush(false);
  radio(who, a, b, now ? 'now' : true);
  hush(true);
};
/** those still in the fight */
const left = () => G.crash!.foes.filter((e) => !e.gone && !e.esc);

export function stepCrash(dt: number, on: boolean) {
  const at = G.L.crash;
  if (!G.crash) {
    /* (its voices are fetched as you come up to it, so they're on the dot) */
    if (at && !at.done && !at.told && on && G.z > at.z - G.v * 6) {
      at.told = 1;
      for (const id of ['air-01', `cop-23-${at.side < 0 ? 'left' : 'right'}`]) voiceReady(id);
    }
    if (!at || at.done || !on || G.boss || G.af || G.cave || G.train || G.z < at.z || G.z > at.z + G.v * 2) return;
    at.done = 1;
    G.crash = { t: 0, z0: G.z, zi: at.hit, side: at.side, reg: DOOMED, p: [0, 0, 0], roll: 0, pitch: 0, yaw: 0, wr: [], emit: 0, foes: [], said: 0, next: 0, zap: null };
    if (G.traf) G.traf.air = undefined;
    place();
  }
  const c = G.crash,
    was = c.t;
  if (G.boss || G.cave || G.af) return void ((G.crash = null), hush(false));
  /* (nobody else on the radio till it's down and you've been told what to do) */
  hush(c.t < FALL_T + 10);
  c.t += dt;
  const at_ = (t: number) => was < t && c.t >= t,
    side = c.side < 0 ? 'left' : 'right';
  place();
  smoke(dt);
  if (c.zap && (c.zap.t -= dt) <= 0) c.zap = null;

  /* the calls: the copilot sees it the moment it's overhead, the captain breaks in on the end of that, and there's nothing more till it's down */
  if (!was) {
    call('copilot', "That airliner's coming down!", `It's on fire on its ${side} side, and headed for the avenue!`);
    tone(880, 440, 0.35, 'square', 0.06);
    /* its engines, screaming down overhead */
    tone(420, 90, FALL_T, 'sawtooth', 0.045);
  }
  if (at_(0.8)) {
    c.foes = fighters();
    G.en.push(...c.foes);
  }
  if (at_(3.4)) call('pilot', 'Mayday! Mayday!', `This is ${c.reg}. We've lost an engine, we're going down!`);
  for (const t of [1.5, 2.6, 3.7, 4.8, 5.9, 7]) if (at_(t)) crunch(0.1 + t * 0.012, 1.2, 300);

  /* its wings go between the towers */
  if (!c.torn && c.p[1] < Y(c.p[2]) - 2) {
    bang(c, true, 34);
    c.torn = 1;
    crunch(0.35, 0.7, 900);
    if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.25);
  }
  if (at_(FALL_T)) {
    bang(c, true, 44);
    crunch(0.5, 1.5, 500);
    if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.6);
    announce('The airliner crashes down the avenue ahead, through the traffic. Buildings collapse on both sides.');
  }
  if (c.t > FALL_T && c.t < FALL_T + SLIDE_T) flatten(34, 18);
  topple(dt);
  if (at_(FALL_T + SLIDE_T)) {
    flatten(40, 40);
    c.blown = 1;
    bang(c, true, 60);
    crunch(0.6, 2.2, 380);
    if (!PS.calm) G.shake = Math.max(G.shake ?? 0, 0.6);
  }
  if (at_(FALL_T + 0.7)) call('guard', 'Plane down! Plane down!', 'They got to it before we did. There was nothing we could do.');
  if (at_(FALL_T + 5.8) && left().length) call('base', 'All callsigns, take down those fighters!', "They're targeting civilian units!");
  if (at_(FALL_T + 13) && left().length) call('base', 'Clear those fighters!', 'Stop them before they hurt anyone else.');

  /* the fighters go on hitting the traffic */
  const up = left();
  if (up.length && c.t > FALL_T + 3 && c.t > c.next) {
    const cars = (G.traf?.cars ?? []).filter((a) => !a.gone && a.sx != null && a.z > G.z + 30 && a.z < G.z + 150),
      by = up.filter((e) => e.z > G.z + 8)[0];
    if (cars.length && by) {
      const a = cars[Math.floor(Math.random() * cars.length)];
      c.next = c.t + EVERY;
      c.zap = { from: [X(by.z) + by.ox, Y(by.z) + by.oy, by.z], to: [BX(a.z) + a.x, Y(a.z) + a.y + 1, a.z], t: 0.22 };
      a.gone = 1;
      bang(a, true, 14);
      crunch(0.14, 0.4, 900);
    }
  }
  /* cleared (or they've gone) */
  if (!c.over && c.t > FALL_T + 4 && c.foes.length && !up.length) {
    c.over = 1;
    if (c.foes.every((e) => e.hp <= 0)) {
      G.score += 1000;
      Trophies.score();
      popText(W / 2, H * 0.26, 'Civilians safe +1000', '#8dff9a', 2.4);
      call('base', 'Roger, skies are clear.', "They won't hurt anyone else. Good work, Guard Vector One.", false);
    } else call('base', 'Be advised, the fighters have broken off.', 'Some got away. Stay sharp.', false);
  }
  if (c.p[2] < G.z - 30 && c.t > FALL_T && (c.over || !up.length)) (G.crash = null), hush(false);
}
