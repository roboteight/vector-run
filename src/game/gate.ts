/* Forcefield gates: a pane of hexagonal force across the whole track, held up by two generator pylons. Shots
   crack it like glass where they land, spreading spider-web cracks, and enough damage shatters it. The pylons are
   its weak points: one down sends a great crack across the pane, both down bring the whole thing down. Fly into
   it whole and you crash through, losing shield. (Shape: level/gate.ts. Drawing: render/gate.ts.) */
import { mark } from './goals';
import { F, H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { announce } from '../dom';
import { inside, RING_SEE } from '../level/gate';
import { X, Y } from '../level/track';
import { cs, fromScr, wsOf } from '../render/camera';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { G, mode } from '../state';
import type { Gate, GatePylon, Shard, V2 } from '../types';
import { callOver, radio } from '../ui/radio';
import { hurt } from './combat';

/** the forcefield's colour (a cold violet: enemy technology, not yours) and its pylons' */
export const GATE_COL = '#b48cff',
  PYL_COL = '#ff9a3d';
/** how far ahead the radio warns of a gate: always this many seconds, however fast you fly, as the call takes six or seven to say and you need to
    have heard it before you get there. (With a boss about, not until it's in sight) */
export const WARN_T = 10;
const WARN = 220,
  /** the calls about one */
  CALL = /door.s shut|a ring in our way|field across the trench|Forcefield across/;

/** where on the gate a point on the screen falls, across and up from its centre line */
function local(g: Gate, sx: number, sy: number): V2 {
  const [x, y] = fromScr(sx, sy),
    cz = cs(X(g.z), Y(g.z) + (g.bot + g.top) / 2, g.z)[2],
    w = wsOf([((x - W / 2) / F) * cz, (-(y - H / 2) / F) * cz, cz]);
  return [w[0] - X(g.z), w[1] - Y(g.z)];
}

/** a burst of cracks from a point: jagged lines radiating out, and short arcs round the point joining them, like
    glass struck by a stone. size is how far they run, in world units */
function crackAt(g: Gate, p: V2, size: number, n: number) {
  if (!inside(p, g.out)) return;
  const rays: V2[][] = [];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2 + Math.random() * 0.5,
      len = size * (0.5 + Math.random() * 0.7),
      line: V2[] = [p];
    let a = a0,
      q = p;
    for (let d = 0; d < len; ) {
      const st = Math.min(len - d, 0.5 + Math.random() * 1.2);
      a += (Math.random() - 0.5) * 0.7;
      const nq: V2 = [q[0] + Math.cos(a) * st, q[1] + Math.sin(a) * st];
      if (!inside(nq, g.out)) break;
      line.push(nq);
      q = nq;
      d += st;
    }
    if (line.length > 1) rays.push(line);
  }
  g.cracks.push(...rays);
  /* the rings: one or two, each joining neighbouring rays where they pass its radius */
  for (const r of [size * 0.18, size * 0.38].slice(0, size > 4 ? 2 : 1))
    for (let i = 0; i < rays.length; i++) {
      const pt = (l: V2[]) => l[Math.min(l.length - 1, Math.max(1, Math.round((r / size) * l.length * 1.4)))];
      const a = pt(rays[i]),
        b = pt(rays[(i + 1) % rays.length]);
      if (rays.length > 2 && Math.random() < 0.8) g.cracks.push([a, [(a[0] + b[0]) / 2 + (Math.random() - 0.5) * 0.4, (a[1] + b[1]) / 2 + (Math.random() - 0.5) * 0.4], b]);
    }
  /* (it keeps the most recent cracks once it's thick with them) */
  if (g.cracks.length > 220) g.cracks.splice(0, g.cracks.length - 220);
}

/** a shot lands on the pane at a point on the screen */
export function hitGate(g: Gate, sx: number, sy: number, dmg: number) {
  if (g.gone) return;
  g.hp -= dmg;
  g.hit = 0.08;
  const p = local(g, sx, sy),
    k = 1 - g.hp / g.max;
  crackAt(g, p, 1.6 + k * 4 + dmg, 3 + Math.floor(Math.random() * 3));
  G.fx.push({ k: 'star', x: sx, y: sy, r: 14, a: Math.random(), col: '#ffffff', t: 0, life: 0.08 });
  /* a glassy tick, lower as it weakens */
  tone(2600 - k * 1200, 1800 - k * 900, 0.05, 'triangle', 0.035);
  if (!g.told && g.hp < g.max / 2) {
    g.told = 1;
    announce(g.iris ? 'The door is giving way.' : 'The forcefield is cracking.');
  }
  if (g.hp <= 0) shatter(g, false);
}

/** a generator pylon destroyed: a great crack runs across the pane from its side */
export function pylonDown(y: GatePylon) {
  const g = y.gate;
  y.down = 0;
  boom(y.sx!, y.sy!, 30, PYL_COL, true);
  crunch(0.5, 0.7, 700);
  tone(200, 60, 0.4, 'sawtooth', 0.12);
  G.score += 100;
  popText(y.sx!, y.sy! - 30, '+100', '#fff3e6');
  if (g.gone) return;
  const left = g.pyl.filter((p) => !p.gone).length;
  if (g.ring) {
    crackAt(g, [y.u * 0.85, y.v * 0.85], g.hw * 1.2, 7);
    g.hp = Math.min(g.hp, g.max * (0.25 + left * 0.25));
    if (!left) return shatter(g, false);
    return announce(`Generator destroyed. ${left === 2 ? 'Two more hold' : 'One more holds'} the forcefield.`);
  }
  const edge: V2 = [y.side * g.hw * 0.92, y.v];
  crackAt(g, edge, g.hw * 1.3, 7);
  crackAt(g, [y.side * g.hw * 0.5, y.v + (g.top - g.bot) * 0.2], g.hw * 0.7, 5);
  g.hp = Math.min(g.hp, g.max * 0.6);
  if (!left) shatter(g, false);
  else announce(g.iris ? `${y.side < 0 ? 'Left' : 'Right'} knot destroyed. One more holds the door shut.` : `${y.side < 0 ? 'Left' : 'Right'} generator down. One more holds the forcefield.`);
}

/** the pane breaks into flying glass: crashed is true when you flew into it whole (ball: the Gyre rolled through it, so it's none of your doing) */
export function shatter(g: Gate, crashed: boolean, ball = false) {
  if (g.gone) return;
  g.gone = 1;
  g.broke = 0;
  /* (nobody tells you how to open one that's open, unless it's the next one they're on about) */
  if (!G.L.gates.some((q) => q.warned && !q.gone)) callOver(CALL);
  if (!crashed && !ball) mark(g.iris ? 'door' : 'gate');
  /* both pylons die with it */
  for (const y of g.pyl) if (!y.gone) {
    y.gone = 1;
    y.down = 0;
  }
  if (g.iris) {
    /* (a living door: it draws back into its rim) */
    G.score += crashed ? 0 : 250;
    if (g.sx != null && !crashed) popText(g.sx, g.sy! - 40, 'Door open +250', '#fff3e6', 1.6);
    if (crashed && !S.calm) G.shake = Math.max(G.shake, 0.4);
    crunch(0.7, 0.9, crashed ? 700 : 420);
    tone(260, 70, 0.8, 'sawtooth', 0.1);
    announce(crashed ? 'You tore through the door.' : 'The door has opened.');
    return;
  }
  /* pieces: a jittered grid of triangles over the pane, each flying out from where it was */
  const shards: Shard[] = [],
    nx = g.open ? 9 : 6,
    ny = g.open ? 6 : 6,
    cw = (g.hw * 2) / nx,
    ch = (g.top - g.bot) / ny,
    pt = (i: number, j: number): V2 => {
      const edge = i === 0 || j === 0 || i === nx || j === ny;
      const h = Math.sin(i * 12.9898 + j * 78.233 + g.z) * 43758.5453;
      const r = h - Math.floor(h);
      return [-g.hw + i * cw + (edge ? 0 : (r - 0.5) * cw * 0.6), g.bot + j * ch + (edge ? 0 : (((r * 7) % 1) - 0.5) * ch * 0.6)];
    },
    calm = S.calm ? 0.35 : 1;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const a = pt(i, j),
        b = pt(i + 1, j),
        c = pt(i + 1, j + 1),
        d = pt(i, j + 1);
      for (const tri of [
        [a, b, c],
        [a, c, d],
      ] as V2[][]) {
        const cu = (tri[0][0] + tri[1][0] + tri[2][0]) / 3,
          cv = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        if (!inside([cu, cv], g.out)) continue;
        const out = Math.hypot(cu, cv - (g.bot + g.top) / 2) || 1;
        shards.push({
          p: tri.map(([u, v]) => [u - cu, v - cv] as V2),
          u: cu,
          v: cv,
          dz: 0,
          vu: ((cu / out) * (6 + Math.random() * 10) + (Math.random() - 0.5) * 6) * calm,
          vv: ((cv / out) * 4 + 4 + Math.random() * 8) * calm,
          /* toward you, so you fly through the falling glass */
          vz: (crashed ? 14 : -4 - Math.random() * 10) * calm,
          a: 0,
          sa: (Math.random() - 0.5) * 8 * calm,
          tb: 0,
          st: (Math.random() - 0.5) * 9 * calm,
        });
      }
    }
  g.shards = shards;
  G.score += crashed || ball ? 0 : 250;
  if (g.sx != null && !crashed && !ball) popText(g.sx, g.sy! - 40, 'Forcefield down +250', '#fff3e6', 1.6);
  if (!ball) G.fx.push({ k: 'flash', x: W / 2, y: H / 2, r: 600, col: '#e8dcff', t: 0, life: 0.3 });
  if (!S.calm) G.shake = Math.max(G.shake, 0.3);
  crunch(0.9, 1.2, 3000);
  for (let i = 0; i < 6; i++) tone(3200 + Math.random() * 2400, 1800 + Math.random() * 1500, 0.25 + Math.random() * 0.3, 'triangle', 0.025, i * 0.04);
  announce(crashed ? 'You crashed through the forcefield.' : ball ? 'The giant ball smashed straight through the forcefield. The way is clear.' : 'Forcefield shattered.');
}

/** every frame: warnings, flashes fading, flying glass, and crashing into a pane you didn't break */
export function stepGates(dt: number) {
  for (const g of G.L.gates) {
    g.hit = Math.max(0, g.hit - dt);
    for (const y of g.pyl) {
      y.hit = Math.max(0, y.hit - dt);
      if (y.down != null) y.down += dt;
    }
    if (g.broke != null) {
      g.broke += dt;
      for (const s of g.shards ?? []) {
        s.u += s.vu * dt;
        s.v += s.vv * dt;
        /* (nothing falls in space) */
        if (!g.ring) s.vv -= 22 * dt;
        s.dz += s.vz * dt;
        s.a += s.sa * dt;
        s.tb += s.st * dt;
      }
      if (g.broke > 2.4) g.shards = [];
      continue;
    }
    const d = g.z - G.z;
    if (mode === 'play' && !g.warned && d < Math.max(g.ring ? RING_SEE - 20 : WARN, G.boss ? 0 : G.v * WARN_T) && d > 0) {
      g.warned = 1;
      if (g.iris) radio('copilot', 'A wall, right across! And that door’s shut!', 'Shoot the two glowing knots beside it, or the door itself.');
      else if (g.ring) radio('copilot', 'They’ve left a ring in our way! Its field’s up!', 'Shoot out the three generators round its rim, or crack the field until it breaks.');
      else if (G.L.pas) radio('copilot', 'They’ve thrown a field across the trench!', 'Take out the generator on each wall, or crack it wide open.');
      else radio('copilot', 'Forcefield across the track ahead!', 'Shoot out its two generator pylons, or crack the glass until it breaks.');
      tone(300, 200, 0.3, 'square', 0.05);
    }
    if (mode === 'play' && d < 1.5 && !g.gone) {
      shatter(g, true);
      hurt();
    }
  }
}
