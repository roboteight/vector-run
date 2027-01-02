/* The enemy carrier: what starts a dogfight. From sector 3 on (tougher in later sectors), a flash
   of light opens a portal in the sky far ahead and a huge armoured warship slowly emerges from it, hovering high
   over the track. The game holds still while you choose: join the dogfight, or stay on the rail (it sends a
   squadron after you and leaves). In the dogfight it hovers over the arena, above where you fly, launching
   fighters and Screamers from the tubes along its sides; gatling turrets round its middle and a heat-seeker turret
   underneath fire on you. Destroy every gun and it stops launching, opens a new portal and retreats through it.
   The dogfight ends once it has gone and every fighter it launched is down. One a sector at most, never in a tunnel, and
   never with a boss about (Chris: a dogfight and a boss together goes wrong): a boss arriving sends any carrier away. */
import { telling } from './story';
import { isUnit, pickPlane, planeSpd, unitHp } from './fliers';
import { W, H } from '../config';
import { crunch, howl, tone } from '../audio/sfx';
import { announce } from '../dom';
import { dX, openSky, X, Y } from '../level/track';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { mark } from './goals';
import { carrierRoom } from '../level/rules';
import { G, mode } from '../state';
import type { Carrier, CarrierGun, Enemy, V3 } from '../types';
import { callOver, radio, tooLate } from '../ui/radio';
import { chased } from './hiveCity';
import { airVel, offerAirFight, offerShip, blast } from './airfight';
import { DECK, deckAt, cvWorld, makeCarrier, skinAt, tubesOf } from './carrierShape';
import { escortDown, escortPush, escorts, nextPlane, stepDeck, stepEscorts } from './flotilla';
import { sinkFlat, startFlat, under } from './flattop';
import { spawnWave } from './update';


/* ---------- when they come ---------- */

/** is it open sky from here to d units on, with you out in it (not in a tunnel, hall, secret passage or just coming
    out of one)? No dogfight ever starts without this */
export function openAhead(d: number) {
  if (G.cave || G.enter || G.rise || G.dive) return false;
  for (let z = G.z - 20; z <= G.z + d; z += 20) if (!openSky(z)) return false;
  return true;
}
/** can a carrier come now? Where the layout has room for one (level/rules.ts), with nothing else going on */
function clearSky() {
  if (G.boss || G.af || G.cv || G.cave || mode !== 'play' || !G.live) return false;
  if (G.train && G.train.ph !== 'dead') return false;
  return openAhead(60) && carrierRoom(G.L, G.z, G.v);
}
/** this sector's carriers, where the layout puts them (worked out once for each sector) */
function plan() {
  if (G.cvL === G.L) return;
  G.cvL = G.L;
  G.cvAt = G.dfOnly ? [] : G.L.carriers.filter((z) => z > G.z);
  /* (started again at a checkpoint passed just as one came: it comes again, or a retry would have no carrier. But only when the
     sector's own isn't still ahead, as it is from the sector's start: never two) */
  if (G.cvOwed && !G.dfOnly && !G.cvAt.length) G.cvAt.unshift(G.z + 15);
  G.cvOwed = undefined;
}
/** is there one about, or due, that's still to be dealt with? (for the checkpoint) */
export function carrierOwed() {
  const c = G.cv;
  return c ? !c.thief && ['portal', 'emerge', 'wait'].includes(c.ph) : !!G.cvAt?.length && G.cvAt[0] <= G.z;
}
/** this sector's has been and gone, whichever way it went */
export const carrierOver = () => G.cvL === G.L && !G.cv && !G.cvOwed && !G.cvAt?.length;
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
  if (G.L.flat) startFlat();
  else startCarrier(G.sector);
}
/** a boss is coming: no carrier stays about, nor (at the end of the sector: last) comes after it. One still in its portal never came; one that's out backs away */
export function carrierAway(last = false) {
  if (last) {
    G.cvAt = [];
    G.cvL = G.L;
  }
  const c = G.cv;
  if (!c || c.ph === 'leave' || c.ph === 'gone') return;
  if (c.em < 0.3) G.cv = null;
  else {
    c.ph = 'leave';
    c.t = 0;
  }
}

/** which sort comes in each sector, so no two in a row are fought the same way (the others are the ordinary one), and what the Guard says of it */
const KINDS: Record<number, Carrier['kind']> = { 4: 'swarm', 5: 'guns', 6: 'run', 7: 'swarm', 8: 'run', 9: 'guns', 10: 'swarm', 15: 'guns', 17: 'run' };
export const CV_NAME = { swarm: 'Swarm carrier', guns: 'Gunship carrier', run: 'Runner carrier' } as const;
const SAID: Partial<Record<NonNullable<Carrier['kind']>, readonly [string, string]>> = {
  swarm: ['That’s a swarm carrier!', 'Not many guns, but it’s packed with Screamers. Keep moving!'],
  /* (nothing for a gunship: "Look at the guns on that one!" came with one carrier after another, and belongs to the key thief alone. Chris) */
  run: ['That one’s built to run!', 'Once its guns are gone, hit the hull fast, or we’ll lose it!'],
};
/** a carrier comes: a portal opens far ahead, high over the track */
export function startCarrier(sector: number) {
  const zc = G.z + 560;
  G.cv = { ...makeCarrier([X(zc), Y(zc) + 112, zc], Math.atan(dX(zc)) + Math.PI, Math.max(0, Math.min(8, sector - 3)), G.dfOnly ? undefined : KINDS[sector]) };
  const kind = G.cv.kind;
  tone(90, 900, 1.2, 'sawtooth', 0.06);
  crunch(0.25, 1, 500);
  radio('guard', 'Contact, dead ahead! Large ship coming through!', 'Enemy carrier. It launches fighters. Take out its guns.');
  if (telling(3)) radio('guard', 'It hasn’t launched a thing yet. It’s scanning the ground.', 'What’s it after?', 'story');
  const said = kind && SAID[kind];
  if (said) radio('guard', said[0], said[1], true);
  announce('Warning: a large enemy ship is approaching through a portal ahead.');
  popText(W / 2, H * 0.2, 'Large ship approaching!', '#ff5a8a', 2.6);
}
/* ---------- each frame ---------- */

/** its guns, for the reticle to lock on to (only once it's out and fighting) */
export const carrierTargets = (): CarrierGun[] => {
  const c = G.cv;
  if (!c) return [];
  if (c.ph === 'wait') return c.guns;
  return c.ph === 'fight' ? [...c.guns, ...escorts(c)] : c.ph === 'pull' && c.hull ? [c.hull, ...escorts(c)] : [];
};

/** the enemy fighters it launches are tougher than the rail's: hard to shoot down, so the Guard can't take them
    all before you get a shot in */
export function foeHp(type: Enemy['type'], lvl: number) {
  if (isUnit(type)) return unitHp(type, lvl);
  return type === 'drone' ? 4 + Math.floor(lvl / 2) : 5 + Math.floor(lvl / 2);
}

/** heat seekers steer after you: the carrier's, and those from planes (a boss's have their own way) */
function steerSeekers(dt: number, cv: boolean) {
  if (!G.af) return;
    for (const b of G.bul) {
      if (!b.hm || b.gone || b.dec || (!cv && !b.sk)) continue;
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
export function stepCarrier(dt: number, on: boolean, air: boolean) {
  const c = G.cv;
  if (air) steerSeekers(dt, !!c);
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
  if (c.hull) c.hull.hit = Math.max(0, c.hull.hit - dt);
  if (air) stepEscorts(c, dt, on);
  stepDeck(c, dt);
  if (air) stepDoom(c, dt);
  else if (c.flat && (c.ph === 'crash' || c.ph === 'down')) {
    drift(c, dt);
    sinkFlat(c, dt, false);
    if (under(c) || c.p[2] < G.z - 130) c.ph = 'gone';
  }
  if (c.flat && c.ph === 'emerge') {
    /* it's there on the water: you've a moment to take it in */
    if (c.t > 2.6) {
      c.ph = 'wait';
      c.t = 0;
    }
  } else if (c.ph === 'portal') {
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
    /* it hangs there: the dogfight is offered  */
    if (G.boss) carrierAway();
    else if (!c.flat && !G.af && !openAhead(60)) {
      /* (you're under a roof, or about to be, so it leaves; and tries again once you're out) */
      c.ph = 'leave';
      c.t = 0;
      if (!G.dfOnly) (G.cvAt ??= []).unshift(G.cave ? G.cave.s.to + 40 : G.z + G.v * 6);
    } else if (!G.dfOnly) {
      /* (every carrier is fought like a boss: there's no going past it. Chris) */
      offerShip();
    } else if (!G.af) {
      offerAirFight();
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
      faces = c.flat
        ? /* (the ones along its sides: not across its own deck) */ g.kind === 'can' || f.p[1] - w[1] > 14 || ((f.p[0] - ctr[0]) * Math.cos(c.yaw) - (f.p[2] - ctr[2]) * Math.sin(c.yaw)) * g.l[0] > 0
        : out[0] * dx + out[1] * dy + out[2] * dz > 0;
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
        G.bul.push({ x: w[0] + s * 2, y: w[1] + (c.flat ? 6 : -2), z: w[2], vx: (dx / d) * 40 + s * 12, vy: c.flat ? 22 : -10, vz: (dz / d) * 40, t: 0, hp: 2, hit: 0, hm: 1, rkt: 1 });
      tone(180, 90, 0.4, 'sawtooth', 0.05);
      announce('Heat seekers coming after you.');
    } else if (g.kind === 'can' && d < 420) {
      /* a great cannon: its muzzles have been glowing for most of a second (render/flattop.ts), then two heavy shells at where you'll be */
      g.fire = Math.max(3.4, 5.6 - c.lvl * 0.2) * (0.85 + Math.random() * 0.3);
      g.mf = 0.2;
      const v = airVel(f),
        T = d / 190;
      for (const s of [-1, 1]) {
        const q = s * 3;
        G.bul.push({ x: w[0], y: w[1] + 4.5, z: w[2], vx: (f.p[0] + v[0] * T + q - w[0]) / T, vy: (f.p[1] + v[1] * T - w[1] - 4.5) / T, vz: (f.p[2] + v[2] * T + q - w[2]) / T, t: s > 0 ? -0.12 : 0, hp: 2, hit: 0, rl: 1 });
      }
      crunch(0.35, 0.5, 500);
      tone(120, 45, 0.4, 'sine', 0.16);
    }
  }
}

/** it launches fighters and Screamers from its tubes, in turn, while it still has guns */
function stepLaunch(c: Carrier, dt: number) {
  const f = G.af!,
    up = G.en.filter((e) => e.ap && !e.gone).length;
  c.launchT -= dt;
  /* (round the aircraft carrier, no more at once than round a boss) */
  if (c.launchT > 0 || up >= (c.flat ? 6 : c.kind === 'guns' ? 3 : c.kind === 'swarm' ? 8 : f.ship ? 6 : 5 + c.lvl)) return;
  c.launchT = (c.kind === 'swarm' ? 1.9 : c.kind === 'guns' ? 7 : Math.max(2.2, 5.5 - c.lvl * 0.35)) * (0.8 + Math.random() * 0.4);
  const all = tubesOf(c),
    i = c.tube++ % all.length,
    tb = all[i],
    m = cvWorld(c, tb.mouth),
    r = cvWorld(c, tb.root),
    yaw = Math.atan2(m[0] - r[0], m[2] - r[2]),
    type = c.flat ? nextPlane(c) : c.kind === 'swarm' ? (Math.random() < 0.85 ? 'drone' : 'raider') : pickPlane(Math.random() < 0.4 ? 'drone' : 'raider');
  if (!type) return;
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
      pitch: c.flat ? 0.3 : -0.15,
      bank: 0,
      spd: planeSpd(type) ?? 54 + Math.random() * 8,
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

/** its guns gone, how long before it's away through a new portal; how much its hull takes; and how much of that one of its
    fighters shot down takes off, and each Guard fighter raking it (a second) */
const PULL_T = 25,
  /** (the aircraft carrier: how long its hull burns before it blows up without you) */
  BURN_T = 50,
  hullHp = (lvl: number) => 60 + lvl * 12,
  FOE_WORTH = 0.12,
  GUARD_RAKE = 0.5;
/** (the one built to run is away sooner) */
const pullT = (c: Carrier) => (c.kind === 'run' ? 16 : PULL_T);
/** how much of the carrier is left, guns and hull, and how much it had: for its health bar */
export function shipHealth(): [number, number] | null {
  const c = G.cv,
    f = G.af;
  if (!c || !f?.ship || f.ph !== 'fight' || (c.ph !== 'fight' && c.ph !== 'pull')) return null;
  const hull = hullHp(c.lvl);
  return [c.guns.reduce((n, g) => n + (g.gone ? 0 : Math.max(0, g.hp)), c.hull ? Math.max(0, c.hull.hp) : hull), c.guns.reduce((n, g) => n + g.max, hull)];
}
/** seconds until it gets away */
export const escapeIn = () => (G.cv?.ph === 'pull' && !G.cv.flat ? Math.max(0, Math.ceil(pullT(G.cv) - G.cv.t)) : 0);
const foesUp = () => G.en.filter((e) => e.ap && !e.gone).length;
/** what's left to do once the carrier is out of it */
function mopUp() {
  const n = foesUp();
  if (!n) return;
  popText(W / 2, H * 0.36, `Finish the fighters: ${n} left`, '#ffd23d', 2.6);
  announce(`${n} fighter${n === 1 ? '' : 's'} left. Shoot them all down to clear the area.`);
}
/** its last gun gone: it stops launching and gets ready to leave, its hull open to attack */
function gunsDown(c: Carrier) {
  const hp = hullHp(c.lvl);
  c.ph = 'pull';
  c.t = 0;
  c.hull = { cg: 1, kind: 'hull', l: c.flat ? [0, 12, 0] : [skinAt(c, 0)[0], 3, 0], hp, max: hp, fire: 0, yw: 0, hit: 0, sx: null };
  G.score += 1500;
  popText(W / 2, H * 0.22, 'Guns down! +1500', '#ff5a8a', 2.6);
  popText(W / 2, H * 0.3, c.flat ? 'Hit the hull to sink it' : 'Hit the hull before it escapes', '#ffd23d', 2.6);
  announce(c.flat ? 'Every gun destroyed. Its hangars are burning. Shoot its hull to sink it.' : 'Every carrier gun destroyed. It is retreating. Shoot its hull to bring it down before it escapes.');
  if (c.flat) radio('guard', 'That’s the last of its guns!', 'Its hangars are on fire. Hit the hull and put it on the bottom!');
  else radio('guard', 'Its guns are down, it is pulling out!', 'Hit its hull before it escapes, then finish its fighters.');
  tone(330, 990, 0.5, 'square', 0.07);
  tone(495, 1480, 0.5, 'square', 0.05, 0.2);
}
/** sector 8's always gets away, however hard you hit it: Iggy goes after it through its portal (game/story.ts) */
const slips = (c: Carrier) => c.kind === 'run' && telling(8);
/** off through a new portal behind it */
function away(c: Carrier, words: string) {
  c.ph = 'leave';
  c.t = 0;
  if (c.hull) c.hull.sx = null;
  c.pp = cvWorld(c, [0, 0, -40]);
  announce(words);
  mopUp();
}
/** it's had enough: it blows up from end to end and slowly comes down */
export function shotDown(c: Carrier) {
  if (slips(c)) {
    mark('cvHurt');
    G.score += 1500;
    popText(W / 2, H * 0.22, 'Carrier crippled! +1500', '#ff9a3d', 3);
    return away(c, 'The carrier is crippled, but it’s running for its portal.');
  }
  c.ph = 'crash';
  if (!c.flat && !c.thief) mark('cvDown');
  c.t = 0;
  c.vy = 0;
  if (c.hull) c.hull.gone = 1;
  G.score += 3000;
  popText(W / 2, H * 0.22, 'Carrier going down! +3000', '#ff9a3d', 3);
  announce('The carrier is going down.');
  /* (shot down before anyone had a gap to point it out: nobody tells you to shoot it now) */
  if (c.thief) callOver(/stole our key/);
  tooLate(/Large ship coming through|Portal opening|guns are down|Last gun|aircraft carrier, dead ahead/);
  if (c.flat) radio('guard', 'It’s going down by the bow!', 'Its fighters have nowhere left to land.');
  else if (chased()) radio('copilot', 'Splash one carrier! It’s going down!', 'Keep your distance from that thing.');
  else radio('guard', 'The carrier is going down!', 'Stay clear of it, and finish off its fighters.');
  crunch(0.7, 1.6, 400);
  tone(110, 28, 2.2, 'sawtooth', 0.14);
}
/** one of its fighters shot down: with its guns gone, that hurts it too */
export function carrierFoeDown() {
  const c = G.cv;
  if (c && !c.flat && !c.thief) mark('cvFoe');
  if (c?.ph !== 'pull' || !c.hull) return;
  c.hull.hp -= c.hull.max * FOE_WORTH;
  if (c.hull.hp <= 0) shotDown(c);
}
/** a gun shot off, or its hull giving way */
export function carrierGunDown(g: CarrierGun) {
  const c = G.cv;
  if (g.kind === 'hull') {
    if (c?.ph === 'pull') shotDown(c);
    return;
  }
  if (g.kind === 'ship') return escortDown(g);
  g.gone = 1;
  G.score += 300;
  if (g.sx != null) {
    boom(g.sx, g.sy!, 30, '#ff9a3d', true);
    popText(g.sx, g.sy! - 20, '+300', '#fff3e6');
  }
  crunch(0.4, 0.7, 900);
  tone(140, 40, 0.4, 'sine', 0.2);
  if (!c || c.ph !== 'fight') return;
  const left = c.guns.filter((q) => !q.gone).length;
  if (left) announce(`Carrier gun destroyed. ${left} left.`);
  else gunsDown(c);
}

/** a puff of smoke (or, hot, of fire) off a place on it, in its own frame */
export function puff(c: Carrier, l: V3, r: number, life: number, hot = false) {
  const q = (c.puffs ??= []);
  if (q.length > 90) q.shift();
  q.push({ p: cvWorld(c, l), v: [(Math.random() - 0.5) * 5, 9 + Math.random() * 8, (Math.random() - 0.5) * 5], r, t: 0, life, ...(hot ? { hot: 1 as const } : {}) });
}
/** somewhere on its skin */
export function onSkin(slim = 1): V3 {
  const c = G.cv ?? G.wrk?.c,
    z = (-50 + Math.random() * 100) * (c?.flat ? 1.7 : 1),
    a = Math.random() * 6.283,
    [hw, hh, yc] = c ? skinAt(c, z) : [20, 16, 0];
  return [Math.cos(a) * hw * slim, yc + Math.sin(a) * hh * slim, z];
}
/** its smoke rises and spreads */
function drift(c: Carrier, dt: number) {
  for (const p of c.puffs ?? []) {
    p.t += dt;
    for (let i = 0; i < 3; i++) p.p[i] += p.v[i] * dt;
    p.r += dt * (p.hot ? 3 : 4);
  }
  if (c.puffs) c.puffs = c.puffs.filter((p) => p.t < p.life);
}
/** guns gone, falling, or wrecked: smoke, explosions and the long way down */
function stepDoom(c: Carrier, dt: number) {
  const f = G.af;
  drift(c, dt);
  if (!f) return;
  const often = (per: number) => Math.random() < dt * per;
  if (c.ph === 'pull' && c.hull) {
    /* (the Guard rake it too, but never land the last blow) */
    const up = f.allies.filter((s) => s.down == null).length;
    c.hull.hp = Math.max(1, c.hull.hp - up * GUARD_RAKE * dt);
    const hurt = 1 - c.hull.hp / c.hull.max;
    /* smoke from where its guns were, thicker the worse it's hurt */
    if (often(3 + hurt * 9)) puff(c, c.guns[Math.floor(Math.random() * c.guns.length)].l, 4 + hurt * 5, 2.6);
    if (hurt > 0.4 && often(hurt * 2.5)) puff(c, onSkin(), 5, 0.8, true);
    if (c.flat) {
      /* (it isn't going anywhere. Its magazines go up in the end, if you leave it to burn) */
      if (c.t > BURN_T) shotDown(c);
    } else if (c.t > pullT(c)) {
      popText(W / 2, H * 0.22, 'The carrier got away', '#ff5a8a', 2.4);
      away(c, 'The carrier got away.');
    }
  } else if (c.flat && (c.ph === 'crash' || c.ph === 'down')) {
    sinkFlat(c, dt, true);
    if (c.ph === 'down' && under(c)) c.ph = 'gone';
  } else if (c.ph === 'crash') {
    /* slowly at first, then faster, tipping and leaning as it goes */
    c.vy = Math.min(17, (c.vy ?? 0) + 2.6 * dt);
    c.p[1] -= c.vy * dt;
    c.p[0] += Math.sin(c.yaw) * 5 * dt;
    c.p[2] += Math.cos(c.yaw) * 5 * dt;
    c.tilt = Math.min(0.26, (c.tilt ?? 0) + 0.035 * dt);
    c.list = Math.min(0.22, (c.list ?? 0) + 0.03 * dt);
    if (often(9)) puff(c, onSkin(), 5 + Math.random() * 4, 3.2);
    if (often(6)) puff(c, onSkin(), 5 + Math.random() * 3, 0.9, true);
    if (often(2.2)) blast(...cvWorld(c, onSkin()));
    if (cvWorld(c, [0, -14, 40])[1] <= f.ground) {
      c.ph = 'down';
      c.t = 0;
      for (let i = 0; i < 6; i++) blast(...cvWorld(c, onSkin()));
      /* (dust and smoke thrown out along the ground all round it, not a ball of it that hides everything) */
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * 6.283,
          s = 13 + Math.random() * 14;
        puff(c, onSkin(), 6 + Math.random() * 5, 2.6 + Math.random() * 1.6, i % 6 === 0);
        const q = c.puffs![c.puffs!.length - 1];
        q.p[1] = f.ground + 3;
        q.v = [Math.cos(a) * s, 2 + Math.random() * 4, Math.sin(a) * s];
      }
      crunch(0.9, 2.2, 260);
      tone(70, 22, 2.4, 'sine', 0.3);
      G.shake = S.calm ? 0 : 0.35;
      popText(W / 2, H * 0.22, 'Carrier destroyed!', '#ff9a3d', 2.6);
      announce('The carrier has crashed.');
      mopUp();
    }
  } else if (c.ph === 'down') {
    /* the wreck burns on, a column of smoke marking where it fell */
    if (often(3.5)) puff(c, onSkin(), 5 + Math.random() * 4, 4.5);
    if (often(2.5)) puff(c, onSkin(), 5, 1.1, true);
  }
}

/** you stayed on the rail: it sends a squadron down at you and leaves */
export function carrierStay() {
  const c = G.cv;
  if (!c) return;
  c.stay = 1;
  c.ph = 'leave';
  c.t = 0;
  /* (and more after them, from ahead: stepStay in update.ts) */
  G.stay = { t: 0, n: 0, of: 3 + Math.min(2, Math.floor(c.lvl / 3)) };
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
  if (c.flat) {
    if (escortPush(c, p)) return true;
    /* a ship: its hull up to the deck, and the two towers on it */
    if (Math.abs(lz) > 110 || c.ph === 'down') return false;
    const box = (x0: number, x1: number, top: number) => {
      if (lx < x0 || lx > x1 || ly > top) return false;
      const nx = lx - x0 < x1 - lx ? x0 : x1,
        rise = top - ly < Math.abs(nx - lx);
      if (rise) p[1] = c.p[1] + top;
      else {
        p[0] = c.p[0] + nx * co + lz * si;
        p[2] = c.p[2] - nx * si + lz * co;
      }
      return true;
    };
    const w = deckAt(lz);
    return (lz > -44 && lz < 36 && box(5, 29, 42)) || box(-w - 9, w + 7, DECK + 7);
  }
  if (Math.abs(lz) > 64) return false;
  const [hw, hh, yc] = skinAt(c, lz),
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
