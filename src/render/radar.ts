/* The radar: you in the middle, the way you're facing at the top, and everyone else round you. The carrier is
   the big pulsing dot (steady with Reduce motion). Told apart by shape as well as colour: bandits are solid dots, your
   Guard squadron hollow ones, heat seekers small diamonds. A tick over a dot means it's well above you, under it, well
   below. Anything past the edge of the radar sits on its rim, to show which way it is. On the rail the track is straightened out (ahead is up) and spread
   sideways, and a squadron on its way shows as blinking rings before it arrives, with how far off it is. Drawn on the flat view
   (render.ts) and on a panel in the headset (vr/vr.ts). */
import { X } from '../level/track';
import { S } from '../settings';
import { G } from '../state';
import { inbound } from '../game/inbound';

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
  PAL = '#dff6ff',
  EDGE = '#ffd23d';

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
    if (e.gone || (e.type !== 'raider' && e.type !== 'drone')) continue;
    if (f && e.ap) {
      const dx = e.ap.x - f.p[0],
        dz = e.ap.z - f.p[2];
      see(dx * Math.sin(f.yaw) + dz * Math.cos(f.yaw), Math.hypot(dx, dz, e.ap.y - f.p[1]));
    } else if (!f) see(e.z - G.z, Math.hypot(e.z - G.z, e.ox));
  }
  if (!f) for (const q of inbound()) see(q.dz, Math.abs(q.dz));
  return d < Infinity ? `Bandits ${way} ${Math.max(10, Math.round(d / 10) * 10)} m` : '';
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
  }
  x.globalAlpha = 1;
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
    cv = G.cv;
  if (cv && cv.ph !== 'gone' && cv.em > 0.2) {
    if (f) huge(at(cv.p[0], cv.p[2], 8 * u), cv.p[1] - f.p[1], !!f.lock && 'cg' in f.lock, CARRIER);
    else huge(on(0, cv.p[2] - G.z, 8 * u), 99, false, CARRIER);
  }
  if (!f && G.boss && G.boss.phase !== 'die') huge(on(G.boss.ox, G.boss.z - G.z, 8 * u), 0, false, CARRIER);
  if (f) for (const a of f.allies) if (a.down == null) hollow(at(a.a.x, a.a.z, 3 * u), PAL, 2.3 * u);
  if (!f) {
    for (const a of G.dog?.ships ?? []) if (a.down == null) hollow(on(a.x, a.dz, 3 * u), PAL, 2.3 * u);
    /* a squadron on its way */
    x.globalAlpha = S.calm ? 1 : 0.35 + 0.65 * beat;
    for (const q of inbound()) for (let i = 0; i < q.n; i++) hollow(on((i - (q.n - 1) / 2) * 11, q.dz, 5 * u), BANDIT, 2.8 * u);
    x.globalAlpha = 1;
  }
  for (const e of G.en) {
    if (e.gone || e.type === 'pu' || (f ? !e.ap : e.z - G.z < -90)) continue;
    const p = f ? at(e.ap!.x, e.ap!.z, 4 * u) : on(e.ox, e.z - G.z, 4 * u),
      /* (on the rail, fighters stand out from everything else) */
      small = !f && e.type !== 'raider' && e.type !== 'drone' && !e.big;
    if (small && p.far) continue;
    x.fillStyle = BANDIT;
    x.globalAlpha = p.far ? 0.65 : 1;
    x.beginPath();
    x.arc(p.x, p.y, (small ? 1.7 : e.big ? 4.5 : 3) * u, 0, 7);
    x.fill();
    if (f) tick(p, e.ap!.y - f.p[1], 3 * u);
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
  for (const b of f ? G.bul : []) {
    if (!b.hm || b.gone || b.dec) continue;
    const p = at(b.x, b.z, 3 * u),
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
