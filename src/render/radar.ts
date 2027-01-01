/* The radar: you in the middle, the way you're facing at the top, and everyone else round you. The carrier is
   the big pulsing dot (steady with Reduce motion). Told apart by shape as well as colour: bandits are solid dots, your
   Guard squadron (and friendly artillery) green ones with a ring round them, heat seekers small diamonds. A tick over a dot means it's well above you, under it, well
   below. Anything past the edge of the radar sits on its rim, to show which way it is. On the rail the track is straightened out (ahead is up) and spread
   sideways, with what's coming on it (forks, crossings into the next street or valley, tunnels, roadblocks, the train and which
   side it's on, but never a hidden path), and a squadron on its way shows as blinking rings before it arrives, with how far off it is. Drawn on the flat view
   (render.ts) and on a panel in the headset (vr/vr.ts). */
import { isPlane } from '../game/fliers';
import { X } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import { inbound } from '../game/inbound';
import type { Biome } from '../types';

/** how far it reaches (in a dogfight, and on the rail), and how far above or below you earns a tick */
const REACH = 460,
  RAIL = 300,
  /** on the rail, how much wider than true everything is spread sideways */
  WIDE = 4,
  LEVEL = 30;
const YOU = '#2ee8ff',
  BANDIT = '#ff5a6e',
  CARRIER = '#ff8ad8',
  SEEKER = '#ffb347',
  PAL = '#5dff8f',
  EDGE = '#ffd23d';

const ROOFED: Biome[] = ['tube', 'hall', 'cave', 'grot', 'bldg', 'under', 'bay', 'coil', 'works'];
/** what's next on the track, in words, when there are no fighters about */
function routeText(): string {
  if (G.boss || G.cave || G.L.len - G.z < 60) return '';
  const L = G.L,
    next: [number, string][] = [
      ...L.forks.map((q): [number, string] => [q.zc, q.v ? 'Fork, up or down,' : 'Fork']),
      ...(L.hops ?? []).map((q): [number, string] => [q.z, q.valley ? 'Next valley' : 'Next street']),
      ...(L.city?.roads ?? []).filter((q) => !q.done).map((q): [number, string] => [q.z, 'Roadblock']),
      ...L.zones.filter((q, i) => ROOFED.includes(q.b) && !(i && ROOFED.includes(L.zones[i - 1].b))).map((q): [number, string] => [q.z0, 'Tunnel']),
    ],
    n = next.filter(([z]) => z > G.z + 5 && z < G.z + RAIL).sort((a, b) => a[0] - b[0])[0];
  return n ? `${n[1]} in ${Math.max(10, Math.round((n[0] - G.z) / 10) * 10)} m` : '';
}

type Dot = { x: number; y: number; far: boolean };

/** the nearest enemy fighters, in words: how far off and which way ('' if none are about) */
export function radarText(): string {
  const f = G.af && G.af.ph !== 'offer' ? G.af : null;
  let d = Infinity,
    way = '';
  const see = (ahead: number, off: number) => {
    if (off < d) {
      d = off;
      way = ahead < 0 ? 'behind' : 'ahead';
    }
  };
  for (const e of G.en) {
    if (e.gone || !isPlane(e.type) || (e.dk && e.dk.t == null)) continue;
    if (f && e.ap) {
      const dx = e.ap.x - f.p[0],
        dz = e.ap.z - f.p[2];
      see(dx * Math.sin(f.yaw) + dz * Math.cos(f.yaw), Math.hypot(dx, dz, e.ap.y - f.p[1]));
    } else if (!f) see(e.z - G.z, Math.hypot(e.z - G.z, e.ox));
  }
  if (!f) for (const q of inbound()) see(q.dz, Math.abs(q.dz));
  return d < Infinity ? `Bandits ${way} ${Math.max(10, Math.round(d / 10) * 10)} m` : f ? '' : routeText();
}

/** draw it at (cx, cy), r across from the middle */
export function drawRadar(x: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const f = G.af && G.af.ph !== 'offer' ? G.af : null,
    s = f ? Math.sin(f.yaw) : 0,
    c = f ? Math.cos(f.yaw) : 1,
    k = r / (f ? REACH : RAIL),
    u = r / 56;
  /** somewhere across and ahead of you, pulled in to the rim if it's further off than the radar reaches */
  const put = (across: number, ahead: number, m: number): Dot => {
    const px = across * k,
      py = -ahead * k,
      d = Math.hypot(px, py),
      q = d > r - m ? (r - m) / d : 1;
    return { x: cx + px * q, y: cy + py * q, far: q < 1 };
  };
  /** a world point in the arena; and a place along the rail */
  const at = (wx: number, wz: number, m: number) => {
      const dx = wx - f!.p[0],
        dz = wz - f!.p[2];
      return put(dx * c - dz * s, dx * s + dz * c, m);
    },
    on = (ox: number, dz: number, m: number) => put(Math.max(-RAIL * 0.8, Math.min(RAIL * 0.8, (ox - (G.off || 0)) * WIDE)), dz, m);
  /** what's coming on the track ahead. Each has its own shape: a fork splits the line, a crossing steps it aside, a tunnel is walled
      both sides, a roadblock is a bar across it, and the train runs alongside as a row of blocks */
  const route = () => {
    const X0 = (across: number) => cx + across * k,
      Y0 = (z: number) => cy - (z - G.z) * k,
      near = (z0: number, z1: number) => z1 > G.z - RAIL && z0 < G.z + RAIL,
      path = (...p: [number, number][]) => {
        x.beginPath();
        p.forEach(([a, z], i) => (i ? x.lineTo(X0(a), Y0(z)) : x.moveTo(X0(a), Y0(z))));
        x.stroke();
      };
    x.globalAlpha = 0.95;
    x.lineWidth = 1.6 * u;
    x.strokeStyle = YOU;
    G.L.zones.forEach((q, i) => {
      const z1 = G.L.zones[i + 1]?.z0 ?? G.L.len;
      if (ROOFED.includes(q.b) && near(q.z0, z1)) for (const s of [-1, 1]) path([s * 34, q.z0], [s * 34, z1]);
    });
    for (const q of G.L.forks) {
      if (!near(q.zc - 30, q.zc + 90)) continue;
      x.strokeStyle = EDGE;
      for (const s of [-1, 1]) path([0, q.zc - 30], [s * 45, q.zc], [s * 45, q.zc + 70]);
      if (q.v) {
        /* (one goes up and one down: an arrow on each) */
        for (const s of [-1, 1]) path([s * 45 - 14, q.zc + 78 - s * 10], [s * 45, q.zc + 78 + s * 10], [s * 45 + 14, q.zc + 78 - s * 10]);
      }
    }
    x.strokeStyle = EDGE;
    for (const q of G.L.hops ?? []) if (near(q.z, q.z + q.len)) for (const s of [-1, 1]) path([0, q.z], [s * 62, q.z + q.len], [s * 62, q.z + q.len + 40]);
    x.strokeStyle = SEEKER;
    x.lineWidth = 3 * u;
    for (const q of G.L.city?.roads ?? []) if (!q.done && near(q.z, q.z)) path([-30, q.z], [30, q.z]);
    const t = G.train;
    if (t && t.ph !== 'dead') {
      x.fillStyle = BANDIT;
      for (const c of t.cars) if (near(c.z, c.z)) x.fillRect(X0(t.side * 58) - 2.6 * u, Y0(c.z) - (c.half ? 5.4 : 3.4) * u, 5.2 * u, (c.half ? 10.8 : 6.8) * u);
    }
    x.globalAlpha = 1;
  };
  x.save();
  x.lineWidth = 1.4 * u;
  x.fillStyle = '#00121add';
  x.strokeStyle = YOU;
  x.beginPath();
  x.arc(cx, cy, r, 0, 7);
  x.fill();
  x.globalAlpha = 0.9;
  x.stroke();
  x.clip();
  /* what's in view ahead, and a ring half-way out */
  x.globalAlpha = 0.14;
  x.fillStyle = YOU;
  x.beginPath();
  x.moveTo(cx, cy);
  x.arc(cx, cy, r, -Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62);
  x.fill();
  x.globalAlpha = 0.35;
  x.lineWidth = u;
  x.beginPath();
  x.arc(cx, cy, r / 2, 0, 7);
  x.stroke();
  if (f) {
    /* the edge of the arena */
    const ex = f.c[0] - f.p[0],
      ez = f.c[2] - f.p[2];
    x.globalAlpha = 0.9;
    x.strokeStyle = EDGE;
    x.lineWidth = 1.6 * u;
    x.beginPath();
    x.arc(cx + (ex * c - ez * s) * k, cy - (ex * s + ez * c) * k, f.R * k, 0, 7);
    x.stroke();
  } else {
    /* the rail, up the middle */
    x.beginPath();
    x.moveTo(cx, cy - r);
    x.lineTo(cx, cy + r);
    x.stroke();
    if (!G.boss && !G.cave) route();
  }
  x.globalAlpha = 1;
  /* (the towers of the Vesper's fight: small grey squares) */
  if (f?.towers) {
    x.strokeStyle = '#a9b4cc';
    x.lineWidth = 1.2 * u;
    for (const t of f.towers) {
      const ex = t.x - f.p[0],
        ez = t.z - f.p[2];
      if (Math.hypot(ex, ez) * k > r - 4 * u) continue;
      x.strokeRect(cx + (ex * c - ez * s) * k - 3 * u, cy - (ex * s + ez * c) * k - 3 * u, 6 * u, 6 * u);
    }
  }
  const tick = (p: { x: number; y: number }, dy: number, m: number) => {
    if (Math.abs(dy) < LEVEL) return;
    const o = dy > 0 ? -1 : 1;
    x.fillRect(p.x - 2.6 * u, p.y + o * (m + 2.4 * u) - 0.7 * u, 5.2 * u, 1.4 * u);
  };
  const ringed = (p: { x: number; y: number }, m: number) => {
    x.strokeStyle = '#ffffff';
    x.lineWidth = 1.5 * u;
    x.beginPath();
    x.arc(p.x, p.y, m + 2.6 * u, 0, 7);
    x.stroke();
  };
  const beat = S.calm ? 0.5 : 0.5 + 0.5 * Math.sin(performance.now() / 260),
    /* the carrier, or a boss */
    huge = (p: Dot, dy: number, locked: boolean, col: string) => {
      x.fillStyle = col;
      x.globalAlpha = 0.25 + 0.2 * beat;
      x.beginPath();
      x.arc(p.x, p.y, (8 + 3 * beat) * u, 0, 7);
      x.fill();
      x.globalAlpha = 1;
      x.beginPath();
      x.arc(p.x, p.y, (5.2 + 1.4 * beat) * u, 0, 7);
      x.fill();
      tick(p, dy, 8 * u);
      if (locked) ringed(p, 8 * u);
    },
    hollow = (p: Dot, col: string, m: number) => {
      x.strokeStyle = col;
      x.lineWidth = 1.3 * u;
      x.beginPath();
      x.arc(p.x, p.y, m, 0, 7);
      x.stroke();
    },
    /* a friend: a green dot with a ring round it (so it isn't told from an enemy by colour alone) */
    pal = (p: Dot) => {
      x.fillStyle = PAL;
      x.beginPath();
      x.arc(p.x, p.y, 2.1 * u, 0, 7);
      x.fill();
      hollow(p, PAL, 4.2 * u);
    },
    cv = G.cv;
  if (!f && G.orb?.b.z) huge(on(G.orb.b.ox, G.orb.d, 8 * u), 0, false, CARRIER);
  if (!f && G.wid?.b.z) huge(on(G.wid.b.ox, G.wid.b.d, 8 * u), 0, false, CARRIER);
  if (!f && G.wrm) huge(on(G.wrm.rx, G.wrm.d, 8 * u), 0, false, CARRIER);
  if (!f && G.kr?.b.z) huge(on(G.kr.b.ox, G.kr.d, 8 * u), 0, false, CARRIER);
  if (cv && cv.ph !== 'gone' && cv.em > 0.2) {
    if (f) huge(at(cv.p[0], cv.p[2], 8 * u), cv.p[1] - f.p[1], !!f.lock && 'cg' in f.lock, CARRIER);
    else huge(on(cv.flat ? cv.p[0] - X(cv.p[2]) : 0, cv.p[2] - G.z, 8 * u), cv.flat ? 0 : 99, false, CARRIER);
  }
  if (f?.bs && G.boss?.at && G.boss.phase !== 'die') huge(at(G.boss.at[0], G.boss.at[1], 8 * u), 0, false, CARRIER);
  if (!f && G.boss && G.boss.phase !== 'die') huge(on(G.boss.ox, G.boss.z - G.z, 8 * u), 0, false, CARRIER);
  if (f) for (const a of f.allies) if (a.down == null) pal(at(a.a.x, a.a.z, 5 * u));
  if (!f) {
    for (const a of G.dog?.ships ?? []) if (a.down == null) pal(on(a.x, a.dz, 5 * u));
    for (const q of G.art?.guns ?? []) pal(on((G.off || 0) + q.s * 14, q.z - G.z, 5 * u));
    /* a squadron on its way */
    x.globalAlpha = S.calm ? 1 : 0.35 + 0.65 * beat;
    for (const q of inbound()) for (let i = 0; i < q.n; i++) hollow(on((i - (q.n - 1) / 2) * 11, q.dz, 5 * u), BANDIT, 2.8 * u);
    x.globalAlpha = 1;
  }
  for (const e of G.en) {
    if (e.gone || e.type === 'pu' || (e.dk && e.dk.t == null) || (f ? !e.ap : e.z - G.z < -90)) continue;
    const p = f ? at(e.ap!.x, e.ap!.z, 4 * u) : on(e.ox, e.z - G.z, 4 * u),
      /* (on the rail, fighters stand out from everything else) */
      small = !f && !isPlane(e.type);
    if (small && p.far) continue;
    x.fillStyle = BANDIT;
    x.globalAlpha = p.far ? 0.65 : 1;
    x.beginPath();
    x.arc(p.x, p.y, (small ? 1.7 : e.type === 'lifter' ? 4.5 : 3) * u, 0, 7);
    x.fill();
    if (f) tick(p, e.ap!.y - f.p[1], 3 * u);
    else if (!small) tick(p, e.oy, 3 * u);
    if (f?.lock === e) ringed(p, 3 * u);
  }
  /* vehicles on the ground under a dogfight: small squares */
  if (f)
    for (const e of G.en) {
      if (e.gone || e.gw == null) continue;
      const p = at(X(e.z) + e.ox, e.z, 4 * u);
      if (p.far) continue;
      x.fillStyle = BANDIT;
      x.globalAlpha = 0.85;
      x.fillRect(p.x - 1.8 * u, p.y - 1.8 * u, 3.6 * u, 3.6 * u);
    }
  x.globalAlpha = 1;
  x.fillStyle = SEEKER;
  for (const b of G.bul) {
    /* (on the rail, every rocket and heat seeker still ahead of you) */
    if (!(b.hm || (!f && b.rkt)) || b.gone || b.dec || (!f && b.z < G.z)) continue;
    const p = f ? at(b.x, b.z, 3 * u) : on(b.x - X(b.z), b.z - G.z, 3 * u),
      m = 2.6 * u;
    x.beginPath();
    x.moveTo(p.x, p.y - m);
    x.lineTo(p.x + m, p.y);
    x.lineTo(p.x, p.y + m);
    x.lineTo(p.x - m, p.y);
    x.fill();
  }
  /* you */
  x.fillStyle = YOU;
  x.beginPath();
  x.moveTo(cx, cy - 5 * u);
  x.lineTo(cx + 3.6 * u, cy + 4 * u);
  x.lineTo(cx, cy + 2 * u);
  x.lineTo(cx - 3.6 * u, cy + 4 * u);
  x.fill();
  x.restore();
}
