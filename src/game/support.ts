/* Support from base: friendly squadrons that fly in to help now and then, the boss airstrike you earn by
   destroying enemies, and the satellite strike you can call once a sector. */
import { byFriend, downed } from './tally';
import { isHive } from '../level/moon';
import { overSpan, spanNear } from './span';
import { ALLY, H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { popText } from '../render/fx';
import { S } from '../settings';
import { G, mode } from '../state';
import type { Ally, DogShip, Enemy, Target } from '../types';
import { biomeAt, canFree, openSky } from '../level/track';
import { covered, roofAt } from '../level/city';
import { inArkSector, isOrbit } from '../level/orbit';
import { isArk } from './ark';
import { radio } from '../ui/radio';
import { coreOpen } from './boss';
import { warded } from './bossShape';
import { callOpenStrike, inOpen } from './open';
import { kill, live } from './combat';
import { trainTargets } from './train';
import { glance, orbMark } from './orb';
import { cityTargets } from './city';

/** kills that earn a boss airstrike, and how many you can hold */
export const AIR_KILLS = 40,
  AIR_MAX = 2;
/** satellite strike: seconds of targeting before the beam lands, then how long it sweeps and how far */
export const SAT_LOCK = 1.1,
  SAT_SWEEP = 2,
  SAT_REACH = 320;
/* ---------- squadrons ---------- */

/** the Guard squadron: three fighters, and never more than that on the scene */
export const SQUAD = 3;
/** in a shallow V above the track */
const FORM: [number, number][] = [
  [-10, 7],
  [0, 10],
  [10, 7],
];
function squadron(mode: 'assist' | 'strike') {
  const ships: Ally[] = FORM.map(([fx, fy], i) => ({ fx, fy, x: fx * 1.6, y: fy + 6, dz: -12 - i * 4, cool: 1.2 + i * 0.25 }));
  G.wing = { t: 0, mode, ships };
}

/** how many enemies they come for, how long (in seconds) they'll wait for that many, and how long they stay with nothing left to shoot at */
const CROWD = 5,
  WAIT = 16,
  IDLE = 1.6;
/** the enemies ahead of you that they could take on: in the air, on the ground and (in a city) on the roofs and at the roadblocks */
const busy = () => G.en.filter((e) => live(e) && e.type !== 'pu' && e.z > G.z).length + cityTargets().filter((t) => t.foe).length;
/** is a squadron due here? called every frame along the main track */
export function alliesDue() {
  /* (never more than three of them: one already in a dogfight here is all of them, and the visit waits) */
  if (G.wing || G.dog || G.boss || G.cave || (G.crash && !G.crash.over) || mode !== 'play') return;
  /* fighters can't fly in a tunnel or a hall: they wait until you're out in the open, with open ground ahead */
  /* (nor on the suspension bridge: there's no room between its ropes for a squadron) */
  if (!openAt(G.z) || roofAhead(CLEAR + 60) != null || spanNear(G.z, 700)) return;
  const L = G.L;
  /* (nor across a boss's entrance, for as long as they'd be here) */
  if (G.wid || (L.hush && G.z > L.len - L.hush - G.v * 10)) return;
  /* (nor across your view of the Kraken) */
  if (G.kr || L.kraks?.some((q) => !q.done && q.z > G.z - 20 && q.z < G.z + G.v * 13)) return;
  if (!L.allies.length || L.allies[0] > G.z) return;
  /* (only for a real fight: they hold off till there's a crowd of enemies ahead of you, and don't come at all if there never is) */
  if (busy() < CROWD) {
    if (G.z > L.allies[0] + G.v * WAIT) L.allies.shift();
    return;
  }
  /* (after a secret tunnel more than one may have gone by: they come as one squadron) */
  while (L.allies.length && L.allies[0] <= G.z) L.allies.shift();
  squadron('assist');
  radio('guard', 'Guard Vector One, moving in to assist.', 'Heavy traffic ahead. We’ll fly this stretch with you.');
  tone(520, 780, 0.25, 'triangle', 0.05);
}

/** the Gyre is coming in, close: the squadron goes for it (whoever's here already joins in) */
export function scramble() {
  if (G.dog || G.boss || G.cave || mode !== 'play' || !openAt(G.z) || roofAhead(CLEAR) != null) return;
  if (G.wing?.out) return;
  if (!G.wing) {
    squadron('assist');
    /* (and off again soon after it's gone) */
    G.wing!.ext = 2 - STAY.assist;
  }
  radio('guard', 'Roger, Guard squadron is on it!', 'It’s sealed up tight, but we’ll keep it busy.');
  tone(520, 780, 0.25, 'triangle', 0.05);
}

/** how far ahead the track must be open for fighters to fly with you: further than they hold, so they've
    climbed away before the walls close in */
const CLEAR = 200;
/** the next tunnel, hall or other roof within d units of you: where its mouth is, or null */
export function roofAhead(d: number) {
  for (let z = G.z; z <= G.z + d; z += 10)
    if (!openAt(z)) {
      /* (back to the mouth itself) */
      while (z > G.z && !openAt(z - 1)) z--;
      return z;
    }
  return null;
}
/** high enough to pass over a tunnel's mouth */
const OVER = 36;
/** break off upward: nose up and climbing hard, hardly pulling ahead until it's high enough to pass over a tunnel's
    mouth (and never reaching the mouth before that), then away over the top. u: seconds since it broke off */
export function climbOut(s: { y: number; dz: number; pit?: number }, u: number, dt: number) {
  s.pit = Math.min(0.75, u * 1.3);
  s.y += dt * (7 + u * 20);
  if (s.y < OVER) {
    const m = roofAhead(CLEAR),
      was = s.dz;
    s.dz += dt * 22;
    if (m != null) s.dz = Math.min(s.dz, Math.max(m - G.z - 16, was - G.v * dt));
  } else s.dz += dt * (25 + u * 30);
}
/** how long each kind of visit lasts: arriving, on station, breaking off */
const ARRIVE = 1.5,
  STAY = { assist: 11, strike: 5.5 },
  /** (helping out: they stay on while there's plenty to shoot at, up to this much longer) */
  MORE = 9,
  LEAVE = 4;

export function stepWing(dt: number) {
  const w = G.wing;
  if (!w) return;
  w.t += dt;
  /* (the Gyre rolling by: they stay on its tail till it's gone) */
  const prey = w.mode === 'assist' ? orbMark() : null;
  if (prey && !w.out && w.t > ARRIVE) w.ext = (w.ext ?? 0) + dt;
  /* (and once they've broken off they're gone: they never swing back in front of you) */
  if (w.mode === 'assist' && !w.out && !prey && w.t > ARRIVE + 6 && w.t < ARRIVE + STAY.assist + MORE && G.en.filter((e) => live(e) && e.type !== 'pu' && e.z > G.z).length >= 4) w.ext = Math.max(w.ext ?? 0, w.t - ARRIVE - STAY.assist + 2);
  const stay = STAY[w.mode] + (w.ext ?? 0);
  /* nothing left to do: they don't just fly along with you */
  if (w.mode === 'assist' && !w.out && !prey && w.t > ARRIVE + 2) {
    w.idle = busy() ? 0 : (w.idle ?? 0) + dt;
    if (w.idle > IDLE) {
      w.t = ARRIVE + stay + dt;
      if (mode === 'play') radio('guard', 'Splash the last of them. Breaking off.', 'Call if it gets heavy again.');
    }
  }
  /* a tunnel or a hall ahead: a squadron helping out breaks off early rather than follow you in */
  if (w.mode === 'assist' && !w.out && w.t < ARRIVE + stay && roofAhead(CLEAR) != null) {
    w.t = ARRIVE + stay + dt;
    if (mode === 'play') radio('guard', "Negative, we can't follow you in there.", 'Climbing over the top. See you in the open.');
  }
  const strike = w.mode === 'strike',
    /* on an airstrike they fly in close to the boss; otherwise they hold a little way ahead of you */
    hold = strike && G.boss ? Math.max(18, G.boss.d - 10) : prey ? Math.max(26, Math.min(70, G.orb!.d - 60)) : 26;
  w.ships.forEach((s, i) => {
    if (w.t < ARRIVE) {
      const u = w.t / ARRIVE,
        e = 1 - (1 - u) ** 3;
      s.dz = -12 - i * 4 + (hold + 12 + i * 4) * e;
      s.x = s.fx * (1.6 - 0.6 * e);
      s.y = s.fy + 6 * (1 - e);
    } else if (w.t < ARRIVE + stay) {
      const p = w.t * 0.9 + i * 2;
      s.dz += (hold + Math.sin(p) * 3 - s.dz) * Math.min(1, dt * 2);
      s.x = s.fx + Math.sin(p * 0.8) * 1.8;
      s.y = s.fy + Math.cos(p) * 1;
      s.cool -= dt;
      if (s.cool <= 0) fireAlly(s, strike);
    } else {
      /* break off: climb and pull away */
      const u = w.t - ARRIVE - stay;
      climbOut(s, u, dt);
      s.x += dt * s.fx * 0.8;
    }
  });
  if (w.t >= ARRIVE + stay && !w.out) {
    w.out = 1;
    if (strike) radio('guard', 'Strike complete, off target.', 'Finish it, Guard Vector One.');
    else announce('Guard squadron breaking off. Good hunting.');
  }
  if (w.t > ARRIVE + stay + LEAVE) G.wing = null;
}

/** one shot from a friendly fighter: at the nearest enemy, or on an airstrike at the boss's armour and open core */
function fireAlly(s: Ally, strike: boolean) {
  if (s.sx == null) return;
  const ball = strike ? null : orbMark();
  if (ball) {
    /* (it glances off: it's shut) */
    s.cool = 0.22 + Math.random() * 0.2;
    const [x, y] = glance(7, '#ffd84d');
    G.fx.push({ k: 'tracer', x: s.sx, y: s.sy!, x2: x, y2: y, col: ALLY, t: 0, life: 0.14 });
    tone(1700, 900, 0.05, 'square', 0.012);
    return;
  }
  let t: Target | null = null;
  const b = G.boss;
  if (b && b.phase === 'fight') {
    const blocks = b.segs.filter((g) => live(g) && !warded(g));
    t = blocks.length ? blocks[Math.floor(Math.random() * blocks.length)] : coreOpen() && live(b.core) ? b.core : null;
  }
  if (!t && !strike) {
    let best = Infinity;
    for (const e of G.en)
      if (live(e) && e.type !== 'pu' && !e.sub && !e.dk && e.z - G.z > 8 && e.z - G.z < best) {
        best = e.z - G.z;
        t = e;
      }
    /* (or whatever's firing at you from the roofs and roadblocks) */
    if (!t || Math.random() < 0.3) t = cityTargets().find((q) => q.foe && q.z - G.z > 8) ?? t;
  }
  s.cool = strike ? 0.32 + Math.random() * 0.15 : 0.42 + Math.random() * 0.3;
  if (!t || t.sx == null) return;
  G.fx.push({ k: 'tracer', x: s.sx, y: s.sy!, x2: t.sx, y2: t.sy!, col: ALLY, t: 0, life: 0.14 });
  tone(1700, 900, 0.05, 'square', 0.015);
  const dmg = strike ? 2 : 1;
  if (t.core && !coreOpen()) return;
  t.hp -= dmg;
  t.hit = 0.12;
  if (t.hp <= 0) byFriend(() => kill(t));
}

/* ---------- dogfights ---------- */

/** open ground, where raiders circle you instead of strafing down a tunnel */
export const openAt = (z: number) => {
  return openSky(z);
};
/** how fast raiders circle (radians a second) */
const ORBIT = 0.42;
/** the height, from y up, that clears a crevasse's walls this far out from the middle */
export function clearY(x: number, y: number) {
  while (y < 62 && Math.abs(x) > canFree(y) - 4) y += 1;
  return y;
}
/** where a circling raider is on its loop round you (a step `lag` behind, for the friendly chasing it): a big
    oval round the whole play area, swinging far out to the sides, far ahead and round behind you, rising and
    dipping as it turns. Each raider's loop is its own size, and about half go round the other way, so they never
    hold a line or fly in formation with your squadron. They pass you wide, never at your side. Off open ground the
    loop tightens so it stays inside the walls. */
export function dogPos(e: Enemy, lag = 0) {
  const k = openAt(G.z) ? 1 : 0.3,
    h = (e.ph * 0.618) % 1,
    v = 0.8 + 0.4 * h,
    dir = h < 0.5 ? 1 : -1,
    th = dir * (e.t * ORBIT * (1.1 - h * 0.2)) + e.ph - dir * lag;
  const dz = 50 * k + Math.cos(th) * 85 * v * k,
    /* (between mountains the loop narrows, and climbs over the walls wherever it swings out past them; looking a
       little way ahead round the loop, so it's up in time) */
    can = [0, 40].some((d) => biomeAt(G.z + dz + d) === 'canyon'),
    /* (and between buildings it stays over the avenue, high enough for any roof it swings out over) */
    town = [0, 40].some((d) => biomeAt(G.z + dz + d) === 'city'),
    w = 56 * v * k * (town ? 0.3 : can ? 0.6 : 1),
    x = Math.sin(th) * w;
  let y = e.by + 5 * k + Math.sin(th * 2) * 5 * k;
  if (town) y = Math.max(y, Math.min(40, 6 + Math.max(roofAt(G.L, x, G.z + dz), roofAt(G.L, x, G.z + dz + 25))));
  if (can) y = Math.max(clearY(x, y), clearY(Math.sin(th + dir * 0.2) * w, y));
  return {
    x,
    y,
    dz,
    /* banking into the turn */
    ang: Math.cos(th) * 0.6 * dir,
  };
}

/** raiders have come in over open ground: a friendly squadron tangles with them */
export function startDogfight(n: number) {
  /* (nobody followed you to the hive's worlds) */
  if (G.dog || isHive(G.sector)) return;
  /* (the three already flying with you break off to fight: there are never any more of them) */
  const up = G.wing?.ships ?? [];
  G.wing = null;
  const ships: DogShip[] = Array.from({ length: up.length || Math.min(SQUAD, n) }, (_, i) => ({
    x: (i - 1) * 12,
    y: 14,
    dz: -30 - i * 8,
    ...(up[i] ? { x: up[i].x, y: up[i].y, dz: up[i].dz } : {}),
    ang: 0,
    cool: 1.5 + i * 0.4,
    seed: i * 2.3 + 1,
    tgt: null,
  }));
  G.dog = { t: 0, ships, snap: 3 + Math.random() * 2 };
  radio('copilot', 'Bandits circling us!', 'Guard squadron is engaging. Help them shoot the raiders down.');
  tone(880, 440, 0.35, 'square', 0.06);
}

export function stepDog(dt: number) {
  const d = G.dog;
  if (!d) return;
  d.t += dt;
  /* (raiders swinging round behind you are off screen but still in the fight) */
  const foes = G.en.filter((e) => e.dog && !e.gone);
  if (!foes.length && d.over == null) {
    d.over = d.t;
    if (mode === 'play' && !G.cave) radio('guard', 'All bandits down.', 'Nice flying, Guard Vector One.');
  } else if (d.over == null && roofAhead(CLEAR) != null) {
    /* a tunnel or a hall ahead: the friendlies climb away and leave any raiders still up to you */
    d.over = d.t;
    if (mode === 'play' && !G.cave) radio('guard', "Negative, we can't follow you in there.", 'The raiders are yours.');
  }
  for (const s of d.ships) {
    if (s.down != null) {
      /* hit: it pulls out for repairs, climbing away trailing smoke */
      s.down += dt;
      climbOut(s, s.down, dt);
      s.ang = Math.sin(s.down * 3) * 0.4;
      if (s.sx != null && Math.random() < dt * 30)
        G.fx.push({ k: 'flash', x: s.sx, y: s.sy!, r: 10 + Math.random() * 8, col: Math.random() < 0.5 ? '#ff9a3d' : '#5a5a5a', t: 0, life: 0.5 });
      continue;
    }
    if (d.over != null) {
      /* climb away */
      climbOut(s, d.t - d.over, dt);
      s.ang *= 1 - Math.min(1, dt * 4);
      continue;
    }
    /* chase the raider fewest friendlies are on */
    if (!s.tgt || s.tgt.gone) {
      let best: Enemy | null = null,
        n = Infinity;
      for (const e of foes) {
        const c = d.ships.filter((o) => o.tgt === e && o.down == null).length;
        if (c < n) {
          n = c;
          best = e;
        }
      }
      s.tgt = best;
    }
    if (!s.tgt) continue;
    const p = dogPos(s.tgt, 0.45 + s.seed * 0.05),
      f = Math.min(1, dt * 2.2);
    s.x += (p.x - s.x) * f;
    s.y += (p.y + 1.5 - s.y) * f;
    /* (they stay a little way ahead, so they never fill the view swinging past overhead) */
    s.dz += (Math.max(14, p.dz) - s.dz) * f;
    s.y = Math.max(s.y, overSpan(s.x, G.z + s.dz));
    s.ang = p.ang;
    s.cool -= dt;
    if (s.cool <= 0) {
      s.cool = 0.8 + Math.random() * 0.5;
      const t = s.tgt;
      if (s.sx != null && t.sx != null && t.z - G.z > 4) {
        G.fx.push({ k: 'tracer', x: s.sx, y: s.sy!, x2: t.sx, y2: t.sy!, col: ALLY, t: 0, life: 0.14 });
        tone(1700, 900, 0.05, 'square', 0.012);
        /* they don't always hit: shoot the raiders yourself */
        if (Math.random() < 0.3) {
          t.hp -= 1;
          t.hit = 0.12;
          if (t.hp <= 0) byFriend(() => kill(t));
        }
      }
    }
  }
  /* now and then a raider snaps a shot at a friendly; one may have to pull out for repairs */
  if (d.over == null && (d.snap -= dt) <= 0) {
    d.snap = 3 + Math.random() * 3;
    const e = foes[Math.floor(Math.random() * foes.length)],
      up = d.ships.filter((s) => s.down == null && s.sx != null);
    const s = up[Math.floor(Math.random() * up.length)];
    if (e && s && e.sx != null) {
      G.fx.push({ k: 'tracer', x: e.sx, y: e.sy!, x2: s.sx!, y2: s.sy!, col: '#ff3d6e', t: 0, life: 0.16 });
      if (!d.lost && d.t > 6 && Math.random() < 0.3) {
        d.lost = 1;
        s.down = 0;
        crunch(0.3, 0.6, 700);
        announce('A friendly fighter is hit and pulling out for repairs.');
        radio('guard', 'Guard Two is hit!', 'Pulling out for repairs. You can finish them.');
      }
    }
  }
  d.ships = d.ships.filter((s) => (s.down == null || s.down < 3.5) && s.dz < 400);
  if (d.over != null && d.t - d.over > 3) G.dog = null;
}

/* ---------- where they can reach you ---------- */

/** whether there's sky over a place for help to come down through (from Chris): open land or water, here or on another world. Not in a tunnel, cave,
    building or ship, and not out in space */
const skyAt = (z: number) => openSky(z) && biomeAt(z) !== 'space' && !covered(G.L, z);
const inSpace = () => !!G.L.pas || isOrbit(G.sector) || inArkSector();
/** whether the satellite strike can reach the track here */
export const satReach = () => !inSpace() && skyAt(G.z) && skyAt(G.z + 40);
/** whether the squadron can reach the boss you're fighting */
export const airReach = () => !inSpace() && !isArk(G.boss) && skyAt(G.z);

/* ---------- boss airstrike ---------- */

/** a kill toward the next boss airstrike */
export function airKill() {
  /* (none are earned aboard the last two, where there's no calling one in) */
  if (G.air >= AIR_MAX || (inSpace() && !G.L.pas)) return;
  if (++G.airK < AIR_KILLS) return;
  G.airK = 0;
  G.air++;
  popText(W / 2, H * 0.34, 'Airstrike earned', ALLY, 1.6);
  announce(`Airstrike earned: call it in on the boss with C. ${G.air} ready.`);
  tone(660, 990, 0.2, 'triangle', 0.06);
}

/** call in the squadron on the boss: only in a boss fight, and only once earned */
export function callAirstrike() {
  if (mode !== 'play') return;
  if (!G.boss || G.boss.phase !== 'fight') {
    announce(G.air ? 'Airstrikes are for the boss. Save it.' : 'No airstrike yet: destroy more enemies to earn one.');
    return;
  }
  if (!G.air) {
    announce(`No airstrike yet: ${AIR_KILLS - G.airK} more kills to earn one.`);
    return;
  }
  if (!airReach()) {
    popText(W / 2, H * 0.34, 'Airstrike: needs open sky', ALLY, 1.4);
    announce('The squadron can’t reach you here. Airstrikes need open sky.');
    return;
  }
  if (G.wing) {
    announce('Guard squadron is already with you.');
    return;
  }
  G.air--;
  if (inOpen()) callOpenStrike();
  else {
    /* (any still finishing a dogfight are the ones who fly it) */
    G.dog = null;
    squadron('strike');
  }
  radio('guard', 'Guard squadron, cleared hot on the boss.', 'Airstrike inbound. Keep firing.');
  tone(300, 900, 0.4, 'sawtooth', 0.06);
}

/* ---------- satellite strike ---------- */

export function callSatellite() {
  if (mode !== 'play') return;
  if (G.sat) return;
  /* (nor while you're choosing whether to join one) */
  if (G.af) {
    /* (it sweeps the track, so it's no use out here: kept for the rail) */
    popText(W / 2, H * 0.34, 'Satellite: on the rail only', ALLY, 1.4);
    announce('The satellite strike only works on the rail. Save it.');
    return;
  }
  if (!G.sats) {
    announce('No satellite strike left this sector.');
    return;
  }
  if (!satReach()) {
    popText(W / 2, H * 0.34, 'Satellite: needs open sky', ALLY, 1.4);
    announce('The satellite can’t reach you here. It needs open sky over land or water.');
    return;
  }
  G.sats--;
  /* (it sweeps as far as the next roof, and no further) */
  let end = G.z + 40;
  while (end < G.z + SAT_REACH * 1.8 && skyAt(end + 5)) end += 5;
  G.sat = { t: 0, fx: 0, end };
  radio('base', 'Base to Guard Vector One, satellite strike inbound.', 'Everything in your path is going down.');
  tone(1800, 1800, 0.08, 'square', 0.04);
  tone(1800, 1800, 0.08, 'square', 0.04, 0.25);
  tone(1800, 1800, 0.08, 'square', 0.04, 0.5);
  tone(2400, 2400, 0.3, 'square', 0.04, 0.75);
}

/** how far down the track the beam has swept, or null before it lands */
export function satFront(): number | null {
  const s = G.sat;
  if (!s || s.t < SAT_LOCK) return null;
  return Math.min(s.end, G.z + 12 + Math.min(1, (s.t - SAT_LOCK) / SAT_SWEEP) * SAT_REACH);
}

export function stepSat(dt: number) {
  const s = G.sat;
  if (!s) return;
  s.t += dt;
  const front = satFront();
  if (front == null) return;
  if (!s.hit) {
    s.hit = 1;
    G.fx.push({ k: 'flash', x: W / 2, y: H / 2, r: 520, col: '#ffffff', t: 0, life: 0.45 });
    G.shake = S.calm ? 0 : 0.5;
    crunch(0.5, 1.4, 500);
    tone(70, 30, 1.4, 'sawtooth', 0.2);
    /* (every gun on the armoured train too) */
    for (const p of trainTargets()) {
      p.hp -= 12;
      p.hit = 0.3;
      if (p.hp <= 0) kill(p);
    }
    /* the beam tears through a boss: heavy damage to every armour block, and the core if it is open */
    const b = G.boss;
    if (b && b.phase === 'fight') {
      b.fireT = Math.max(b.fireT, 2.5);
      for (const g of b.segs)
        if (!g.gone) {
          g.hp -= 12;
          g.hit = 0.3;
          if (g.hp <= 0) {
            if (g.sx != null) kill(g);
            else g.hp = 1;
          }
        }
      if (coreOpen() && live(b.core)) {
        b.core.hp -= 15;
        b.core.hit = 0.3;
        if (b.core.hp <= 0) kill(b.core);
      }
    }
  }
  /* everything between you and the beam is gone: enemies (on screen or not yet), their shots */
  for (const o of G.en as Enemy[])
    if (!o.gone && o.type !== 'pu' && o.z < front + 4) {
      if (live(o)) kill(o);
      else downed(o), (o.gone = 1);
    }
  for (const b of G.bul) if (b.z < front + 4) b.gone = 1;
  /* and whatever stands in your way: towers, forcefields, low bridges and the city's guns */
  for (const t of G.L.towers) if (t.tall && !t.gone && t.z > G.z && t.z < front) kill(t);
  for (const g of G.L.gates) if (!g.gone && g.z > G.z && g.z < front) kill(g);
  for (const o of cityTargets()) if (o.z > G.z && o.z < front && (o.foe || o.kind === 'bar' || o.kind === 'span' || o.kind === 'light')) kill(o);
  if (s.t > SAT_LOCK + SAT_SWEEP + 0.5) G.sat = null;
}
