/* The enemy carrier: what starts a dogfight. From sector 3 on (more often, and tougher, in later sectors), a flash
   of light opens a portal in the sky far ahead and a huge, bulbous airship slowly emerges from it, hovering high
   over the track. The game holds still while you choose: join the dogfight, or stay on the rail (it sends a
   squadron after you and leaves). In the dogfight it hovers over the arena, above where you fly, launching
   fighters and Screamers from the tubes along its sides; gatling turrets round its middle and a heat-seeker turret
   underneath fire on you. Destroy every gun and it stops launching, opens a new portal and retreats through it.
   The dogfight ends once it has gone and every fighter it launched is down. Never at a boss or in a tunnel, and
   in VR too. A mid-sector boss breaks off when a carrier arrives. */
import { W, H } from '../config';
import { crunch, howl, tone } from '../audio/sfx';
import { announce } from '../dom';
import { dX, openSky, X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { carrierRoom } from '../level/rules';
import { G, mode } from '../state';
import type { Carrier, CarrierGun, Enemy, V3 } from '../types';
import { radio } from '../ui/radio';
import { airVel, joinOffer, offerAirFight } from './airfight';
import { spawnWave } from './update';

/** its hull, as rings along its length: [z (toward its nose), half width, half height, middle height] */
export const CV_RINGS: [number, number, number, number][] = [
  [-64, 5, 4.5, 3],
  [-57, 14, 11, 2],
  [-46, 22, 16, 0],
  [-32, 25, 19, -1],
  [-19, 21, 17, 0],
  [-5, 27, 21, 1],
  [12, 30, 23, 1],
  [28, 26, 20, 0],
  [42, 20, 16, 1],
  [53, 13, 11, 2],
  [61, 5, 5, 2.5],
];
/** its half width and half height at z (for putting things on its skin) */
export function cvAt(z: number): [number, number, number] {
  for (let i = 0; i < CV_RINGS.length - 1; i++) {
    const a = CV_RINGS[i],
      c = CV_RINGS[i + 1];
    if (z >= a[0] && z <= c[0]) {
      const u = (z - a[0]) / (c[0] - a[0]);
      return [a[1] + (c[1] - a[1]) * u, a[2] + (c[2] - a[2]) * u, a[3] + (c[3] - a[3]) * u];
    }
  }
  return [4, 4, 2];
}
/** its launch tubes: along each flank, angled out and a little down, wide enough for a fighter: where each is
    rooted on the hull, and its mouth */
export const CV_TUBES: { root: V3; mouth: V3; r: number }[] = [-14, 4, 22].flatMap((z) =>
  [-1, 1].map((s) => {
    const [hw, , yc] = cvAt(z);
    return { root: [s * (hw - 3), yc - 5, z] as V3, mouth: [s * (hw + 15), yc - 11, z + 4] as V3, r: 5.5 };
  }),
);
/** where its guns go, in the order they're added as it gets tougher: gatling turrets round its middle and on
    top, and the heat-seeker turret underneath */
const GAT_AT: V3[] = [
  [-1, 0, -32],
  [1, 0, -32],
  [-1, 0, 28],
  [1, 0, 28],
  [0, 1, 12],
  [-1, 0, -5],
  [1, 0, -5],
  [0, 1, -32],
];
function gunPlace(s: V3): V3 {
  const [hw, hh, yc] = cvAt(s[2]);
  return s[1] ? [0, yc + hh + 1.5, s[2]] : [s[0] * (hw + 1.2), yc + 3, s[2]];
}

/** a carrier's world point from its own frame (x across, y up, z toward its nose) */
export function cvWorld(c: Carrier, p: V3): V3 {
  const k = 0.12 + 0.88 * c.em,
    cy = Math.cos(c.yaw),
    sy = Math.sin(c.yaw),
    x = p[0] * k,
    y = p[1] * k,
    z = p[2] * k;
  return [c.p[0] + x * cy + z * sy, c.p[1] + y, c.p[2] - x * sy + z * cy];
}

/* ---------- when they come ---------- */

/** is it open sky from here to d units on, with you out in it (not in a tunnel, hall, secret passage or just coming
    out of one)? No dogfight ever starts without this */
export function openAhead(d: number) {
  if (G.cave || G.enter || G.rise) return false;
  for (let z = G.z - 20; z <= G.z + d; z += 20) if (!openSky(z)) return false;
  return true;
}
/** can a carrier come now? Where the layout has room for one (level/rules.ts), with nothing else going on */
function clearSky() {
  if (!S.dogfight || G.boss || G.af || G.cv || G.cave || mode !== 'play' || !G.live) return false;
  if (G.train && G.train.ph !== 'dead') return false;
  return openAhead(60) && carrierRoom(G.L, G.z, G.v);
}
/** this sector's carriers, where the layout puts them (worked out once for each sector) */
function plan() {
  if (G.cvL === G.L) return;
  G.cvL = G.L;
  G.cvAt = G.dfOnly ? [] : G.L.carriers.filter((z) => z > G.z);
}
/** called each frame on the rail: bring the next carrier in when its place comes and the sky is clear (if it
    isn't, a little later) */
export function carrierDue() {
  plan();
  if (G.dfOnly) {
    /* Dogfight mode: the next carrier as soon as the sky ahead is open (each one tougher) */
    if (!G.cv && !G.af && !G.boss && mode === 'play' && G.live && openAhead(700))
      startCarrier(Math.min(11, 2 + G.dfOnly));
    return;
  }
  const at = G.cvAt?.[0];
  /* (a hidden path is laid out far past the end of the sector: the carrier waits until you're back on the track) */
  if (at == null || G.cave || G.z < at) return;
  if (!clearSky()) {
    G.cvAt![0] = G.z + 40;
    return;
  }
  G.cvAt!.shift();
  startCarrier(G.sector);
}
/** a mid-sector boss part-way through its fight: a carrier comes and the boss breaks off (from sector 3) */
export function carrierAtBoss() {
  /* (far enough in the open for it to come through and the boss to clear off before the offer) */
  if (!S.dogfight || G.cv || G.af || G.sector < 3 || !openAhead(G.v * 10)) return false;
  startCarrier(G.sector, true);
  return true;
}

/** a carrier comes: a portal opens far ahead, high over the track */
export function startCarrier(sector: number, boss = false) {
  const zc = G.z + 560,
    yaw = Math.atan(dX(zc)) + Math.PI,
    lvl = Math.max(0, Math.min(8, sector - 3)),
    pp: V3 = [X(zc), Y(zc) + 112, zc],
    nGat = Math.min(GAT_AT.length, 4 + Math.floor(lvl / 2)),
    hp = 16 + lvl * 4;
  const guns: CarrierGun[] = [
    ...GAT_AT.slice(0, nGat).map(
      (s): CarrierGun => ({ cg: 1, kind: 'gat', l: gunPlace(s), hp, max: hp, fire: 2 + Math.random() * 2, yw: 0, hit: 0, sx: null }),
    ),
    { cg: 1, kind: 'msl', l: [0, -cvAt(8)[1] + 0.5, 8], hp: hp * 1.6, max: hp * 1.6, fire: 5, yw: 0, hit: 0, sx: null },
  ];
  G.cv = { ph: 'portal', t: 0, p: [...pp], pp, yaw, lvl, guns, em: 0, portal: 0, launchT: 3, tube: 0, tf: CV_TUBES.map(() => 0), ...(boss ? { boss: 1 as const } : {}) };
  tone(90, 900, 1.2, 'sawtooth', 0.06);
  crunch(0.25, 1, 500);
  radio('Guard Vector One: a large ship is coming through, dead ahead!', 'Enemy carrier. It launches fighters. Take out its guns.');
  announce('Warning: a large enemy ship is approaching through a portal ahead.');
  popText(W / 2, H * 0.2, 'Large ship approaching!', '#ff5a8a', 2.6);
}

/* ---------- each frame ---------- */

/** its guns, for the reticle to lock on to (only once it's out and fighting) */
export const carrierTargets = (): CarrierGun[] => (G.cv && (G.cv.ph === 'fight' || G.cv.ph === 'wait') ? G.cv.guns : []);

/** the enemy fighters it launches are tougher than the rail's: hard to shoot down, so the Guard can't take them
    all before you get a shot in */
export function foeHp(type: Enemy['type'], lvl: number) {
  return type === 'drone' ? 4 + Math.floor(lvl / 2) : 5 + Math.floor(lvl / 2);
}

export function stepCarrier(dt: number, on: boolean, air: boolean) {
  const c = G.cv;
  if (!c) return;
  /* (gone, and you stayed on the rail: forget it, so the sector's next one can come) */
  if (c.ph === 'gone' && !G.af) {
    G.cv = null;
    return;
  }
  c.t += dt;
  for (let i = 0; i < c.tf.length; i++) c.tf[i] = Math.max(0, c.tf[i] - dt);
  for (const g of c.guns) {
    g.hit = Math.max(0, g.hit - dt);
    if (g.mf) g.mf = Math.max(0, g.mf - dt);
  }
  if (c.ph === 'portal') {
    /* the portal flashes open */
    c.portal = Math.min(1, c.t / 1.2);
    if (c.t > 1.4) {
      c.ph = 'emerge';
      c.t = 0;
    }
  } else if (c.ph === 'emerge') {
    /* the carrier slowly comes out of it, growing from the light */
    c.em = Math.min(1, c.t / 4.5);
    c.portal = c.t < 3.5 ? 1 : Math.max(0, 1 - (c.t - 3.5) / 1.5);
    if (c.t > 5) {
      c.ph = 'wait';
      c.t = 0;
      c.portal = 0;
    }
  } else if (c.ph === 'wait') {
    /* it hangs there: the dogfight is offered (once a boss that broke off has gone) */
    if (!G.af && !openAhead(60)) {
      /* (you're under a roof, or about to be: no dogfight from in there, so it leaves) */
      c.ph = 'leave';
      c.t = 0;
      /* (you took a hidden path as it came: it tries again once you're out) */
      if (G.cave) (G.cvAt ??= []).unshift(G.cave.s.to + 40);
    } else if (!G.boss && !G.af) {
      offerAirFight();
      /* (Dogfight mode: straight in, no question) */
      if (G.dfOnly) joinOffer();
    }
  } else if (c.ph === 'fight') {
    if (!air) return;
    stepGuns(c, dt, on);
    stepLaunch(c, dt);
  } else if (c.ph === 'leave') {
    /* a portal opens behind it and it backs into the light, shrinking away */
    c.portal = Math.min(1, c.t / 1);
    if (c.t > 1.2) c.em = Math.max(0, 1 - (c.t - 1.2) / 3);
    if (c.t > 4.4) {
      c.portal = Math.max(0, 1 - (c.t - 4.4) / 0.8);
      if (c.t > 5.2) c.ph = 'gone';
    }
  }
  /* heat seekers steer after you */
  if (air && G.af)
    for (const b of G.bul) {
      if (!b.hm || b.gone || b.dec) continue;
      const f = G.af,
        dx = f.p[0] - b.x,
        dy = f.p[1] - b.y,
        dz = f.p[2] - b.z,
        d = Math.hypot(dx, dy, dz) || 1,
        sp = Math.hypot(b.vx, b.vy, b.vz) || 1,
        k = Math.min(1, dt * 1.5),
        want = 66;
      b.vx = ((b.vx / sp) * (1 - k) + (dx / d) * k) * want;
      b.vy = ((b.vy / sp) * (1 - k) + (dy / d) * k) * want;
      b.vz = ((b.vz / sp) * (1 - k) + (dz / d) * k) * want;
      if (b.t > 9) b.gone = 1;
    }
}

/** its guns fire on you when you're in range and on their side of it */
function stepGuns(c: Carrier, dt: number, on: boolean) {
  const f = G.af!,
    ctr = cvWorld(c, [0, 0, 0]);
  for (const g of c.guns) {
    if (g.gone) continue;
    const w = cvWorld(c, g.l),
      dx = f.p[0] - w[0],
      dy = f.p[1] - w[1],
      dz = f.p[2] - w[2],
      d = Math.hypot(dx, dy, dz),
      /* (only toward the side of the hull it's on) */
      out = [w[0] - ctr[0], w[1] - ctr[1], w[2] - ctr[2]],
      faces = out[0] * dx + out[1] * dy + out[2] * dz > 0;
    g.yw = Math.atan2(dx, dz) - c.yaw;
    g.fire -= dt;
    if (!on || !faces || g.fire > 0) continue;
    if (g.kind === 'gat' && d < 260) {
      /* a burst of tracers at where you'll be */
      g.fire = Math.max(1.3, 2.8 - c.lvl * 0.15) * (0.8 + Math.random() * 0.4);
      g.mf = 0.15;
      const v = airVel(f),
        T = d / 150,
        j = 36 - c.lvl * 2;
      for (let k = 0; k < 4; k++) {
        const lead: V3 = [f.p[0] + v[0] * T + (Math.random() - 0.5) * j, f.p[1] + v[1] * T + (Math.random() - 0.5) * j * 0.7, f.p[2] + v[2] * T + (Math.random() - 0.5) * j];
        const s = 1 + k * 0.05;
        G.bul.push({ x: w[0], y: w[1], z: w[2], vx: ((lead[0] - w[0]) / T) * s, vy: ((lead[1] - w[1]) / T) * s, vz: ((lead[2] - w[2]) / T) * s, t: -k * 0.06, hp: 1, hit: 0 });
      }
      tone(260, 420, 0.1, 'square', 0.03);
    } else if (g.kind === 'msl' && d < 320) {
      /* a pair of heat seekers drop out and come after you (shoot them down, or roll) */
      g.fire = Math.max(3.2, 7 - c.lvl * 0.4);
      g.mf = 0.3;
      for (const s of [-1, 1])
        G.bul.push({ x: w[0] + s * 2, y: w[1] - 2, z: w[2], vx: (dx / d) * 40 + s * 12, vy: -10, vz: (dz / d) * 40, t: 0, hp: 2, hit: 0, hm: 1, rkt: 1 });
      tone(180, 90, 0.4, 'sawtooth', 0.05);
      announce('Heat seekers coming after you.');
    }
  }
}

/** it launches fighters and Screamers from its tubes, in turn, while it still has guns */
function stepLaunch(c: Carrier, dt: number) {
  const f = G.af!,
    up = G.en.filter((e) => e.ap && !e.gone).length;
  c.launchT -= dt;
  if (c.launchT > 0 || up >= 5 + c.lvl) return;
  c.launchT = Math.max(2.2, 5.5 - c.lvl * 0.35) * (0.8 + Math.random() * 0.4);
  const i = c.tube++ % CV_TUBES.length,
    tb = CV_TUBES[i],
    m = cvWorld(c, tb.mouth),
    r = cvWorld(c, tb.root),
    yaw = Math.atan2(m[0] - r[0], m[2] - r[2]),
    type: Enemy['type'] = Math.random() < 0.4 ? 'drone' : 'raider';
  c.tf[i] = 0.6;
  const e: Enemy = {
    type,
    z: m[2],
    ox: m[0] - X(m[2]),
    oy: m[1] - Y(m[2]),
    fx: 0,
    fy: 0,
    bx: 0,
    by: 0,
    hold: 0,
    hp: foeHp(type, c.lvl),
    t: 0,
    ph: Math.random() * 6,
    fire: 2 + Math.random() * 2,
    life: 1,
    hit: 0,
    dog: 1,
    ap: {
      x: m[0],
      y: m[1],
      z: m[2],
      yaw,
      pitch: -0.15,
      bank: 0,
      spd: 54 + Math.random() * 8,
      mode: 'break',
      mt: 1.6,
      cx: f.c[0] + (Math.random() - 0.5) * 200,
      cy: f.floor + 40 + Math.random() * 60,
      cz: f.c[2] + (Math.random() - 0.5) * 200,
      lr: 60 + Math.random() * 50,
      dir: Math.random() < 0.5 ? 1 : -1,
    },
  };
  G.en.push(e);
  if (type === 'drone') howl();
  else tone(200, 600, 0.3, 'sawtooth', 0.04);
}

/** a gun shot off: and with the last one gone it stops launching and retreats through a new portal */
export function carrierGunDown(g: CarrierGun) {
  const c = G.cv;
  g.gone = 1;
  G.score += 300;
  if (g.sx != null) {
    boom(g.sx, g.sy!, 30, '#ff9a3d', true);
    popText(g.sx, g.sy! - 20, '+300', '#fff3e6');
  }
  crunch(0.4, 0.7, 900);
  tone(140, 40, 0.4, 'sine', 0.2);
  if (!c) return;
  const left = c.guns.filter((q) => !q.gone).length;
  announce(left ? `Carrier gun destroyed. ${left} left.` : 'Every carrier gun destroyed. It is retreating.');
  if (!left) {
    c.ph = 'leave';
    c.t = 0;
    c.pp = cvWorld(c, [0, 0, -40]);
    G.score += 1500;
    popText(W / 2, H * 0.22, 'Carrier retreating! +1500', '#ff5a8a', 2.4);
    radio('Guard squadron: its guns are down, it is pulling out!', 'Finish off its fighters, Guard Vector One.');
  }
}

/** you stayed on the rail: it sends a squadron down at you and leaves */
export function carrierStay() {
  const c = G.cv;
  if (!c) return;
  c.stay = 1;
  c.ph = 'leave';
  c.t = 0;
  const n = 3 + Math.min(3, Math.floor(c.lvl / 2));
  spawnWave({ z: G.z, type: 'raider', offs: Array.from({ length: n }, (_, i): [number, number] => [(i - (n - 1) / 2) * 7, 3 + (i % 2) * 1.5]) });
}

/** keep your craft out of its hull: inside it, you're pushed out through the nearest side. True if you were */
export function carrierPush(p: V3): boolean {
  const c = G.cv;
  if (!c || c.em < 0.5 || c.ph === 'gone') return false;
  const co = Math.cos(c.yaw),
    si = Math.sin(c.yaw),
    dx = p[0] - c.p[0],
    dz = p[2] - c.p[2],
    lx = dx * co - dz * si,
    lz = dx * si + dz * co,
    ly = p[1] - c.p[1];
  if (Math.abs(lz) > 64) return false;
  const [hw, hh, yc] = cvAt(lz),
    ex = lx / (hw + 6),
    ey = (ly - yc) / (hh + 6),
    k = Math.hypot(ex, ey);
  if (k >= 1) return false;
  const s = 1 / Math.max(0.15, k),
    nx = lx * s;
  p[0] = c.p[0] + nx * co + lz * si;
  p[1] = c.p[1] + yc + (ly - yc) * s;
  p[2] = c.p[2] - nx * si + lz * co;
  return true;
}
