/* Laying out a city: streets and blocks either side of your rail, which runs high over the main avenue; buildings of
   every size in one of three districts (downtown, homes, works), each city in one state, from gleaming
   to ruined; air bridges between them, some at your height; power lines; rooftop guns; and enemy roadblocks in the
   street. Also where an expressway's lanes run. Everything here is worked out once the sector's layout is settled, from
   its own random stream. Behaviour is in game/city.ts, drawing in render/city.ts. Positions are across from the rail's
   centre line, heights from the rail. */
import { inCrash, inRuins } from './crash';
import type { Block, City, CityBit, District, Hop, Level, RoadBlock, Span, Wave } from '../types';
import { onConvoy } from './convoy';
import { BORDER } from '../game/bossShape';
import { hsh, rng } from './rng';
import { HOP, HOP_RUN, hopAt, hopOff, LOW, streetsAt, zoneAt } from './track';

/** half the width of the avenue, to the buildings' fronts; and how far back they stand where a boss needs the room */
export const FRONT = 15,
  PLAZA = 38;
const h01 = (a: number, b: number) => hsh(a, b) + 0.5;
/** how a building has gone to ruin: how far its roof leans out sideways (away from the avenue if positive), and how high its
    corners still stand: the near one on the avenue, the near one behind, and the far one on the avenue. One with something
    on its roof (b.prop) is still sound */
export function ruin(b: Block) {
  const h = b.top - (LOW.city! - 0.5),
    worn = b.dk > 0.45 && b.st !== 4 && !b.prop,
    cr = (i: number) => b.top - (worn ? Math.max(0, h01(b.seed, i) - (1.15 - b.dk)) * h * 0.55 : 0);
  return { h, worn, lean: b.dk > 0.6 && !b.over && !b.mid && !b.prop && b.seed % 4 === 0 ? -(1 + (b.seed % 3)) * Math.min(1, h / 30) : 0, tI: cr(1), tO: cr(2), tB: cr(3) };
}
/** the broken line of a roof between two corners: how far along, and how high */
export const jagged = (b: Block, y0: number, y1: number, s: number) =>
  ruin(b).worn ? [0.3, 0.55, 0.78].map((k, i) => [k, y0 + (y1 - y0) * k - h01(b.seed + s, i) * b.dk * Math.min(6, (b.top - LOW.city! + 0.5) * 0.2)] as const) : [];
/** how high the roof still stands along the avenue, u of the way down the building */
function edgeAt(b: Block, u: number) {
  const { tI, tB } = ruin(b),
    pts = [[0, tB] as const, ...jagged(b, tB, tI, 9), [1, tI] as const],
    k = 1 - u,
    i = Math.max(1, pts.findIndex((p) => p[0] >= k)),
    [a, c] = [pts[i - 1], pts[i]];
  return a[1] + ((c[1] - a[1]) * (k - a[0])) / (c[0] - a[0]);
}
/** how wide a side street is */
export const STREET = 18;
/** the sectors (of each round of bosses) that are city nearly all the way, and how run down each is. A city is in one state all
    through: pristine, worn or in ruins, never a mix (Chris) */
const CITY: Record<number, number> = { 4: 0, 6: 0.42, 10: 0.95 };
/** the other sectors sure to have a small city somewhere along the way (more of them may) */
export const smallCity = (n: number) => [2, 3, 5, 7, 8, 16].includes(((n - 1) % BORDER.length) + 1);
/** the besieged city: more roadblocks than anywhere, two tunnels and two hidden paths */
export const besieged = (n: number) => ((n - 1) % BORDER.length) + 1 === 4;
/** how many roadblocks it has at least */
export const SIEGE = 3;
export const isCity = (n: number) => ((n - 1) % BORDER.length) + 1 in CITY;

/** an expressway runs beside the rail, on one side for the whole stretch: the middle of its lanes, from the rail */
export const roadSide = (L: Level, z: number): -1 | 1 => {
  let z0 = 0;
  for (const q of L.zones) {
    if (q.z0 > z) break;
    z0 = q.z0;
  }
  return Math.abs(Math.round(z0)) % 2 ? 1 : -1;
};
export const ROAD_X = 25;
/** the zone z is in, start and end */
function span(L: Level, z: number): [number, number] {
  let a = -60,
    b = 1e9;
  for (const q of L.zones) {
    if (q.z0 > z) {
      b = q.z0;
      break;
    }
    a = q.z0;
  }
  return [a, b];
}
/** the expressway's middle, across from the rail: it wanders, swinging out and back in long uneven bends, never close
    enough to run under you, and settles to its usual distance at each end of the stretch */
export function roadX(L: Level, z: number) {
  const [a] = span(L, z),
    { z0, z1 } = ends(L, z),
    k = Math.max(0, Math.min(1, (z - z0) / 70, (z1 - z) / 70)),
    p = a * 0.37;
  return roadSide(L, z) * (ROAD_X + k * (9 + 8 * Math.sin(z / 47 + p) + 4 * Math.sin(z / 21 + p * 2)));
}
/* No road just stops, and no traffic vanishes (Chris saw a highway full of it go into the side of a mountain). Before the land changes, an
   expressway turns sharply away from you and runs off out of sight; a city's avenue meets one last street, and everyone turns right, on to it or off it. */
/** how tight the expressway's turn is, in the middle, and how far short of the next landscape its straight ends */
const BEND = 30,
  SHORT = 72;
/** a city's last street, from the edge of the city; its two lanes, from its middle; and the turn from the avenue's outside lane */
export const LAST = 40;
const OUT_Z = 6.5,
  TURN = 7,
  OUTER = 8;
/** how far off to the side a road goes on for */
export const AWAY = 260;
/** where the straight part of the road or avenue here starts and ends (not at all, where you start the sector on it) */
export function ends(L: Level, z: number): { z0: number; z1: number } {
  const b = zoneAt(L, z),
    /* (a city can be in several pieces) */
    i = L.zones.findIndex((q) => q.z0 > z);
  let p = Math.max(0, (i < 0 ? L.zones.length : i) - 1),
    n = p + 1;
  while (L.zones[p - 1]?.b === b) p--;
  while (L.zones[n]?.b === b) n++;
  const back = b === 'road' ? SHORT : LAST + OUT_Z + TURN,
    from = p ? L.zones[p].z0 + back : -Infinity,
    to = L.zones[n] ? L.zones[n].z0 - back : Infinity;
  return to - from < 20 ? { z0: -Infinity, z1: Infinity } : { z0: from, z1: to };
}
/** how tight a lane's own turn is: an expressway's turns as one, away from you; a street's lanes each turn to their own side */
const tight = (L: Level, z: number, ln: number) => (zoneAt(L, z) === 'road' ? BEND - roadSide(L, z) * ln : TURN + OUTER - Math.abs(ln));
/** how far along a lane goes, from end to end, off to the side and all */
export function laneRun(L: Level, z: number, ln: number): [number, number] {
  const { z0, z1 } = ends(L, z),
    more = (tight(L, z, ln) * Math.PI) / 2 + AWAY;
  return [z0 - more, z1 + more];
}
/** a place along a lane (or the middle of the road, 0) of the road that z is on, s being z itself on the straight: across from the rail, how far
    along the track, and which way it runs. cx is the middle of a city's street */
export function laneAt(L: Level, z: number, ln: number, s: number, cx = 0): [number, number, number] {
  const { z0, z1 } = ends(L, z),
    hwy = zoneAt(L, z) === 'road',
    mid = (q: number) => (hwy ? roadX(L, q) : cx) + ln;
  if (s >= z0 && s <= z1) return [mid(s), s, hwy ? Math.atan((roadX(L, Math.min(z1, s + 4)) - roadX(L, Math.max(z0, s - 4))) / 8) : 0];
  const on = s > z1,
    d = on ? s - z1 : z0 - s,
    r = tight(L, z, ln),
    q = (r * Math.PI) / 2,
    side = hwy ? roadSide(L, z) : Math.sign(ln),
    a = Math.min(d, q) / r,
    x = mid(on ? z1 : z0) + side * (r * (1 - Math.cos(a)) + Math.max(0, d - q)),
    dz = r * Math.sin(a);
  return on ? [x, z1 + dz, side * a] : [x, z0 - dz, -side * a];
}
/** the dirt road a convoy takes over open country, from the rail: it winds */
export function trailX(L: Level, z: number) {
  const c = L.convoy;
  if (!c) return 0;
  const k = Math.max(0, Math.min(1, (z - c.z + 60) / 60)),
    p = c.z * 0.37;
  return k * (6 * Math.sin(z / 41 + p) + 2.5 * Math.sin(z / 19 + p * 2));
}
/** lanes in a city avenue and on an expressway: across from the middle of the road; the right-hand ones go your way */
export const LANES = { city: [-8, -3, 3, 8], road: [-11.5, -7, -2.8, 2.8, 7, 11.5] };

/** give each stretch of city its district and its state of decay, splitting long ones so it changes as you go */
export function districts(L: Level, seed: number, n: number) {
  const r = rng(seed + n * 7919 + 2121),
    k = ((n - 1) % BORDER.length) + 1,
    loop = Math.floor((n - 1) / BORDER.length),
    all = CITY[k],
    out: Level['zones'] = [];
  let last: District | null = null,
    dk = 0;
  L.zones.forEach((q, i) => {
    if (q.b !== 'city') return void out.push(q);
    /* (small cities: mostly one extreme or the other; second time round the sectors, the big ones swap) */
    if (L.zones[i - 1]?.b !== 'city') dk = all == null ? [0, 0, 0.95, 0.95, 0.42][Math.floor(r() * 5)] : [0, 0.42, 0.95][([0, 0.42, 0.95].indexOf(all) + loop * 2) % 3];
    const end = Math.min(L.zones[i + 1]?.z0 ?? Infinity, L.len + 12000);
    for (let z = q.z0; z < end; ) {
      const left = end - z,
        len = left < 900 ? left : 420 + r() * 260,
        pick: District[] = (['core', 'core', 'homes', 'works'] as District[]).filter((d) => d !== last),
        /* (downtown where you come in, and where the boss is) */
        dt: District = z > L.len - 900 && z < L.len ? 'core' : !out.some((o) => o.dt) ? 'core' : pick[Math.floor(r() * pick.length)];
      out.push({ z0: Math.round(z), b: 'city', dt, dk });
      last = dt;
      z += len;
    }
  });
  L.zones = out;
}

/** the highest roof near a point (so fighters swinging out wide clear the buildings), or -Infinity */
export function roofAt(L: Level, x: number, z: number, pad = 6) {
  let top = -Infinity;
  x += hopOff(L, z);
  for (const b of L.city?.blocks ?? []) {
    if (b.z > z + pad + 10) break;
    if (b.z + b.d < z - pad - 10 || x < b.x0 - pad || x > b.x1 + pad) continue;
    top = Math.max(top, b.top);
  }
  return top;
}

/** lay out every city in a sector whose shape is settled */
export function buildCity(L: Level, seed: number, n: number): City | null {
  if (!L.zones.some((q) => q.b === 'city' || q.b === 'road' || q.b === 'bridge')) return null;
  const r = rng(seed + n * 7919 + 2222),
    C: City = { blocks: [], spans: [], guns: [], props: [], roads: [], stops: [], lights: new Map(), wires: [] },
    base = LOW.city!,
    v = 30 * Math.min(2.2, 1 + (n - 1) * 0.1),
    near = (z: number, a: number[], d: number) => a.some((q) => Math.abs(q - z) < d),
    boss = (z: number) => z > L.len - 260 || (!!L.mid && z > L.mid.z - 200 && z < L.mid.open),
    /* a stretch with nothing else in your way */
    free = (z: number, a: number, b: number) =>
      !boss(z) &&
      z > v * 9 &&
      !inCrash(L, z) &&
      !L.towers.some((t) => z > t.z - a && z < t.z + t.d + b) &&
      !L.flags.some((f) => Math.abs(f.z - z) < 60) &&
      !L.secrets.some((q) => Math.abs(q.z - z) < 90 || (z > q.to - 40 && z < q.to + 170)) &&
      !L.gates.some((g) => Math.abs(g.z - z) < a) &&
      !L.forks.some((f) => z > f.zc - 260 && z < f.zc + 260) &&
      !(L.test && z > L.test.z - 30 && z < L.test.end + 20);
  /* where you can cross a row of buildings into the next street, to either side: every so often, wherever nothing else is
     going on (a building standing in the avenue there makes way). At some, a tower comes down across your own street, so
     you have to. Everything past a crossing is laid out as if you'll stay, and moves over with you if you don't
     (takeStreet) */
  const hlen = Math.round(Math.max(215, v * 4.6));
  /* (a supply convoy has its stretch of avenue to itself) */
  const busy = (p: number, q: number) => onConvoy(L, p, q) || inCrash(L, p, q);
  const vales = L.hops ?? [];
  L.hops = [];
  for (let z = v * 10 + r() * v * 3; z < L.len - 270 - hlen; z += 5) {
    const a = z - HOP_RUN,
      b = z + hlen + HOP_RUN,
      over = (p: number, q: number) => q > z - 25 && p < z + hlen + 25;
    let ok = !busy(a, b) && !boss(z) && !boss(z + hlen) && !(L.mid && b > L.mid.z - 200 && a < L.mid.open);
    for (let q = a; ok && q <= b; q += 10) ok = zoneAt(L, q) === 'city';
    if (
      !ok ||
      L.flags.some((f) => over(f.z, f.z)) ||
      L.gates.some((g) => over(g.z - 60, g.z + 20)) ||
      L.carriers.some((c) => over(c - 20, c + v * 4)) ||
      L.forks.some((f) => over(f.zc - 60, f.zc + 240)) ||
      L.secrets.some((q) => (q.z > a - 80 && q.z < b + 60) || (q.to > z - 170 && q.to < z + hlen + 40)) ||
      L.waves.some((w) => ['jeep', 'apc', 'tank', 'heavy', 'hound'].includes(w.type) && over(w.z - 10, w.z + v * 2.5))
    )
      continue;
    const k = L.hops.length,
      falls = n >= 4 && (k % 2 === 1 || (k === 0 && r() < 0.35));
    L.hops.push({ z: Math.round(z), len: hlen, s: 0, on: 0, ...(falls ? { fall: { s: r() < 0.5 ? (-1 as const) : (1 as const), seed: Math.floor(r() * 1e6) } } : {}) });
    /* (nothing on the rail's own line while it may swing either way) */
    L.deco = L.deco.filter((d) => d.z < z || d.z > z + 235);
    L.towers = L.towers.filter((t) => t.z + t.d < z - 70 || t.z > z + hlen + 70);
    z += hlen + 2 * HOP_RUN + v * (3 + r() * 3);
  }
  /* (with the valleys' crossings, level/valley.ts: they're counted in order along the track) */
  L.hops = [...L.hops, ...vales].sort((a, b) => a.z - b.z);
  /* the blockades on a suspension bridge: gun posts in both lanes (a third between them later on) behind a row of barriers */
  for (const z of L.convoy?.br?.stops ?? []) {
    const hp = 5 + Math.round(n * 0.6),
      y = LOW.bridge!,
      post = (x: number): CityBit => ({ ct: 1, foe: 1, kind: 'post', x, y, z, hp, max: hp, hit: 0, t: 0.8 + Math.abs(x) * 0.1 }),
      bar = (x: number): CityBit => ({ ct: 1, kind: 'bar', x, y, z: z - 4, hp: 3, max: 3, hit: 0, t: 0 });
    C.roads.push({ br: 1, z, posts: (n >= 12 ? [-8, 0, 8] : [-6.5, 6.5]).map(post), bars: [-10.4, -6.2, -2.1, 2.1, 6.2, 10.4].map(bar) });
  }
  let lastSpan = 0,
    lastLow = 0,
    lastGun = 0,
    lastRoad = 0,
    lastOver = 0;
  L.zones.forEach((q, i) => {
    if (q.b !== 'city') return;
    const nx = L.zones[i + 1],
      more = nx?.b === 'city',
      end = Math.min(nx?.z0 ?? Infinity, L.len + 12000) - (more ? 0 : 45),
      dt = q.dt ?? 'core',
      dk = q.dk ?? 0;
    let z = q.z0 + (L.zones[i - 1]?.b === 'city' ? 0 : 45);
    while (z < end - 40) {
      const len = Math.min(end - z - STREET, dt === 'homes' ? 52 + r() * 22 : 62 + r() * 34),
        wide = boss(z) || boss(z + len),
        f0 = wide ? PLAZA : FRONT,
        /* the street you're over, and the one next to it round a crossing */
        sts = streetsAt(L, z + len / 2),
        two = sts.length > 1,
        c0 = sts[0],
        by = two || streetsAt(L, z - 60).length > 1 || streetsAt(L, z + len + 60).length > 1,
        here: Block[] = [],
        from = [C.blocks, C.guns, C.props, C.roads].map((a) => a.length);
      if (len < 24) break;
      if (two) {
        /* the rows between the streets: low where you cross them, standing tall either side of that */
        const h = hopAt(L, z + len / 2)!;
        for (const sd of [-1, 1])
        for (let a = z; a < z + len - 13; ) {
          const d = Math.min(z + len - a, 15 + r() * 13),
            low = a + d > h.z + h.len * 0.16 && a < h.z + h.len * 0.84,
            top = low ? -10 + r() * 6 : dt === 'core' ? 4 + r() * 22 : -9 + r() * 8;
          C.blocks.push({ z: a, d: d - 1.5, x0: c0 + (sd > 0 ? FRONT : FRONT - HOP) + r() * 1.5, x1: c0 + (sd > 0 ? HOP - FRONT : -FRONT) - r() * 1.5, top, st: dt === 'works' || (low && dt === 'homes') ? 5 : Math.floor(r() * 4), dk, seed: Math.floor(r() * 1e6), mid: 1 });
          a += d;
        }
      }
      for (const s of [-1, 1]) {
        /* (the middle of the street on this side) */
        const c = two ? (s > 0 ? Math.max(...sts) : Math.min(...sts)) : c0;
        const add = (x: number, w: number, za: number, d: number, top: number, st: number, back = false) => {
          const b: Block = { z: za, d, x0: c + (s > 0 ? x : -x - w), x1: c + (s > 0 ? x + w : -x), top, st, dk, seed: Math.floor(r() * 1e6), ...(back ? { back: 1 as const } : {}) };
          /* (room left for a building that hides a cracked wall) */
          if (L.secrets.some((c) => c.surf === 'city' && c.side === s && za < c.z + 50 && za + d > c.z - 28)) return;
          C.blocks.push(b);
          if (!back) here.push(b);
        };
        if (dt === 'homes' && !inRuins(L, z) && !inRuins(L, z + len)) {
          /* rows of houses on a grid of lanes */
          for (let x = f0, row = 0; row < (wide ? 2 : 3); row++, x += 17)
            for (let a = z + 1; a + 11 < z + len; a += 15 + r() * 4) add(x + r() * 2, 9 + r() * 2.5, a, 10 + r() * 2.5, base + 5 + r() * 4.5, 4, row > 0);
        } else {
          for (let a = z; a < z + len - 13; ) {
            const left = z + len - a,
              d = Math.min(left, dt === 'works' ? 26 + r() * 16 : 16 + r() * 18),
              w = dt === 'works' ? 18 + r() * 10 : 12 + r() * 10,
              u = r(),
              top = dt === 'works' ? base + 8 + r() * 9 : u < 0.3 ? base + 9 + r() * 8 : u < 0.72 ? -6 + r() * 22 : 18 + r() * 34;
            /* (tall ones where the airliner hits, for it to bring down) */
            add(f0 + r() * 2.5, w, a, d - 1.5, inRuins(L, a) ? 10 + r() * 28 : top, dt === 'works' ? 5 : Math.floor(r() * 4));
            a += d + (r() < 0.25 ? 4 : 0);
          }
          /* a taller one behind, for the skyline */
          for (const k of [0, 1]) if (r() < 0.8 && !by) add(f0 + 31 + k * 22 + r() * 8, 16 + r() * 8, z + r() * len * 0.4, 18 + r() * 16, (dt === 'works' ? -2 : 12) + r() * 48, Math.floor(r() * 4), true);
        }
      }
      const mid = z + len / 2;
      /* now and then the avenue runs underneath a whole row of buildings, and you fly over their roofs */
      if (!wide && !by && len >= 56 && mid - lastOver > 700 && r() < 0.45 && free(mid, 120, 100) && free(z, 60, 60)) {
        lastOver = mid;
        /* (always three deep or more, side by side like the rest of the block: never one on its own) */
        const rows = Math.max(3, Math.floor((len - 2) / 24)),
          deep = (len - 2) / rows;
        for (let a = z + 1, k = 0; k < rows; k++, a += deep) C.blocks.push({ z: a, d: deep - 1.5, x0: c0 - FRONT + 1 + r() * 3, x1: c0 + FRONT - 1 - r() * 3, top: -8.5 + r() * 2.5, st: dt === 'homes' ? 5 : 0, dk, seed: Math.floor(r() * 1e6), over: 1 });
      } else if (!wide && !two && dt !== 'homes' && !inCrash(L, z, z + len)) {
        /* an air bridge from one side to the other: most are high enough to pass under; a low one is in your way,
           so go over it or duck under */
        const a = z + len * (0.3 + r() * 0.4),
          low = n >= 4 && a - lastLow > v * 6 && r() < 0.65 && free(a, v * 2.7, v * 1.3);
        /* (overhead ones only have to keep clear of anything you'd be climbing over) */
        if (a - lastSpan > 60 && r() < 0.9 && (low || (!boss(a) && !L.towers.some((t) => a > t.z - 75 && a < t.z + t.d + 45)))) {
          const y = low ? -0.5 + r() * 1.5 : 10.5 + r() * 7,
            th = low ? 1.7 : 1.5 + r() * 0.8,
            s: Span = { ct: 1, kind: 'span', x: 0, y, z: a, th, d: 5 + r() * 2, low, dk, seed: Math.floor(r() * 1e6), hp: (low ? 10 : 8) + n, max: (low ? 10 : 8) + n, hit: 0 };
          C.spans.push(s);
          lastSpan = a;
          if (low) lastLow = a;
          /* it joins a building on each side: the ones there are made tall enough */
          for (const sd of [-1, 1]) {
            let b = here.find((h) => Math.sign(h.x0 + h.x1 - 2 * c0) === sd && h.z <= a && h.z + h.d >= a + s.d);
            if (!b) {
              b = here.find((h) => Math.sign(h.x0 + h.x1 - 2 * c0) === sd && h.z < a + s.d && h.z + h.d > a);
              if (b) {
                const e = Math.max(b.z + b.d, a + s.d + 1);
                b.z = Math.min(b.z, a - 1);
                b.d = e - b.z;
              }
            }
            if (b) {
              b.top = Math.max(b.top, y + th + 4 + r() * 10);
              b.prop = 1;
            }
          }
        }
      }
      /* what's on the roofs: dishes, water tanks, and the guns */
      for (const b of here) {
        const cx = (b.x0 + b.x1) / 2,
          cz = b.z + b.d / 2,
          /* (its side of the street) */
          sd = Math.sign(cx - c0),
          front = sd > 0 ? b.x0 : b.x1;
        if (
          n >= 4 && b.st !== 4 && b.top > -14 && b.top < 9 && cz - lastGun > Math.max(70, 190 - n * 6) && cz < L.len - 260 && cz > v * 11 && !boss(cz) && r() < 0.8 &&
          !near(cz, L.flags.map((f) => f.z), 70)
        ) {
          const kind = (['msl', 'flak', 'art'] as const)[Math.floor(r() * (n > 5 ? 3 : 2))],
            hp = { msl: 7, flak: 5, art: 11 }[kind] + Math.floor(n / 2);
          C.guns.push({ ct: 1, foe: 1, kind, x: (cx + front) / 2, y: b.top, z: cz, hp, max: hp, hit: 0, t: 1 + r() * 1.5 });
          b.prop = 1;
          lastGun = cz;
        } else if (b.st !== 4 && b.top < 12 && r() < 0.5) {
          b.prop = 1;
          C.props.push({ ct: 1, kind: r() < 0.6 ? 'dish' : 'tank', x: cx, y: b.top, z: cz, hp: 2, max: 2, hit: 0, t: r() * 6 });
        }
      }
      /* power lines strung across between masts on two roofs: well over your head, or down below you */
      if (!wide && !two && r() < (dt === 'works' ? 0.7 : 0.45) && !inRuins(L, z) && !inRuins(L, z + len)) {
        const u = r(),
          mast = 2 + r() * 3,
          k = 2 + Math.floor(r() * 3),
          /* the building at the front of each side there */
          end = (sd: number, a: number) => {
            const b = here.find((h) => Math.sign(h.x0 + h.x1 - 2 * c0) === sd && h.z + 1 < a && h.z + h.d > a + k);
            if (!b) return null;
            /* (standing on what's left of the roof's edge, however it leans) */
            const roof = edgeAt(b, (a - b.z) / b.d),
              { h, lean } = ruin(b);
            return { x: (sd > 0 ? b.x0 : b.x1) - c0 + sd * (0.3 + lean * ((roof - b.top + h) / h)), roof, y: roof + mast };
          };
        for (let t = 0; t < 8; t++) {
          const a = z + len * ((u + t / 8) % 1),
            lo = end(-1, a),
            hi = end(1, a);
          if (!lo || !hi || Math.abs(lo.y - hi.y) > 14) continue;
          const at = (lo.y + hi.y) / 2;
          if (at - 3.8 < 9 && at + k > -7) continue;
          C.wires.push({ z: a, n: k, dk, ends: [lo, hi] });
          break;
        }
      }
      /* a roadblock across the avenue: two gun posts and the barriers between them */
      if (!wide && !two && n >= 4 && mid - lastRoad > (besieged(n) ? Math.max(330, L.len / 8) : 560) && C.roads.filter((q) => !q.br).length < 6 && !busy(mid, mid) && lastOver !== mid && (r() < 0.6 || besieged(n)) && free(mid, 60, 60)) {
        lastRoad = mid;
        const hp = 6 + n,
          post = (x: number): CityBit => ({ ct: 1, foe: 1, kind: 'post', x: c0 + x, y: base, z: mid, hp, max: hp, hit: 0, t: 0.6 + Math.abs(x) * 0.1 }),
          bar = (x: number): CityBit => ({ ct: 1, kind: 'bar', x: c0 + x, y: base, z: mid - 4, hp: 3, max: 3, hit: 0, t: 0 }),
          rb: RoadBlock = { z: mid, posts: [post(-6.5), post(6.5)], bars: [bar(-9), bar(-3), bar(3), bar(9)] };
        C.roads.push(rb);
      }
      /* (how many crossings come before it, for takeStreet) */
      const k = L.hops!.filter((h) => z + len / 2 >= h.z + h.len + HOP_RUN).length;
      if (k) [C.blocks, C.guns, C.props, C.roads].forEach((a, i) => a.slice(from[i]).forEach((o) => (o.k = k)));
      z += len;
      if (z < end - 40) C.stops.push(z + STREET / 2);
      z += STREET;
    }
  });
  C.blocks.sort((a, b) => a.z - b.z);
  C.guns.sort((a, b) => a.z - b.z);
  /* nothing waits in your way just before a low bridge */
  const lows = C.spans.filter((s) => s.low);
  L.waves = L.waves.filter((w) => w.type === 'pu' || !lows.some((s) => w.z > s.z - 45 && w.z < s.z + 12));
  L.deco = L.deco.filter((d) => !lows.some((s) => d.z > s.z - 3 && d.z < s.z + s.d + 3));
  /* jumpers: they wait on a roof about your height, then throw themselves at you */
  if (n >= 4) {
    let last = v * 14;
    const jump: Wave[] = [];
    for (const b of C.blocks) {
      if (b.back || b.over || b.mid || b.prop || b.st === 4 || b.top < -13 || b.top > 11 || b.z - last < Math.max(150, 330 - n * 12) || b.z > L.len - 260 || !free(b.z, 60, 40) || r() < 0.4) continue;
      /* (never round a crossing between streets) */
      if (streetsAt(L, b.z - v * 3).length > 1 || streetsAt(L, b.z).length > 1 || streetsAt(L, b.z + 60).length > 1) continue;
      const c = hopOff(L, b.z),
        sd = Math.sign(b.x0 + b.x1 - 2 * c);
      if (lows.some((s) => Math.abs(s.z - b.z) < v * 2.5)) continue;
      jump.push({ z: b.z + Math.min(6, b.d / 2), type: 'kami', offs: [[(sd > 0 ? b.x0 + 2 : b.x1 - 2) - c, b.top]] });
      b.prop = 1;
      last = b.z;
    }
    L.waves = L.waves.concat(jump).sort((a, b) => a.z - b.z);
  }
  /* (nothing else comes at you while the airliner's coming down: the fighters after it are enough) */
  if (L.crash) {
    const { z, end } = L.crash;
    /* (nor stands in your way, or between you and it) */
    C.blocks = C.blocks.filter((b) => !b.over || !inCrash(L, b.z, b.z + b.d));
    L.towers = L.towers.filter((t) => t.z > end || t.z + t.d < z);
    L.allies = L.allies.filter((a) => !inCrash(L, a));
    L.waves = L.waves.filter((w) => w.type === 'pu' || !inCrash(L, w.z));
    L.drops = L.drops.filter((d) => !inCrash(L, d - 60, d + 60));
  }
  C.roads.sort((a, b) => a.z - b.z);
  return C;
}
/** you've chosen a street at a crossing (0: you're staying in this one): the city past it moves over to match */
export function takeStreet(L: Level, h: Hop, s: -1 | 0 | 1) {
  h.s = s;
  h.set = 1;
  const c = L.city,
    dx = s * HOP,
    i = L.hops!.indexOf(h),
    past = (o: { k?: number }) => (o.k ?? 0) > i;
  if (!c || !s) return;
  for (const b of c.blocks.filter(past)) {
    b.x0 += dx;
    b.x1 += dx;
  }
  for (const o of [...c.guns.filter(past), ...c.props.filter(past), ...c.roads.filter(past).flatMap((r) => [...r.posts, ...r.bars])]) o.x += dx;
}
/** is this spot on the avenue underneath a row of buildings? */
export const covered = (L: Level, z: number) => !!L.city?.blocks.some((b) => b.over && z > b.z - 5 && z < b.z + b.d + 5);
