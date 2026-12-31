/* Screen-space effects: explosions, sparks, crystal shards, smoke, rings, lightning and floating text. */
import { H, W } from '../config';
import { ctx } from '../dom';
import { hear } from '../audio/voice';
import { G, inp, mode } from '../state';
import { glow, SMOKE } from './canvas';
import { circ } from './shapes';
import { toast } from '../ui/toasts';

/** An explosion at a screen point; big ones add shards, smoke and a shockwave ring. */
/** the glowing part of explosions: how strongly each one is drawn this frame. The more there are the fainter each is, and they
    fade back round your reticle, so what you're shooting at always shows through (the headset uses it too) */
let crowd = 1;
export function countGlow() {
  let n = 0;
  for (const f of G.fx) if (f.t >= 0 && (f.k === 'ball' || f.k === 'flash' || f.k === 'star')) n++;
  crowd = Math.min(1, 3 / Math.max(1, n));
}
export function glowEase(x: number, y: number): number {
  const d = Math.hypot(x - inp.rx, y - inp.ry);
  return crowd * (0.2 + 0.8 * Math.min(1, d / 220));
}

export function boom(x: number, y: number, s: number, col: string, big: boolean) {
  const R = Math.random,
    A = G.fx;
  s = Math.min(60, s);
  A.push({ k: 'flash', x, y, r: s * (big ? 1.9 : 1.3), col, t: 0, life: big ? 0.16 : 0.08 });
  for (let i = 0; i < (big ? 4 : 1); i++) {
    const a = R() * 6.283,
      d = R() * s * 0.6;
    A.push({
      k: 'ball',
      x: x + Math.cos(a) * d,
      y: y + Math.sin(a) * d,
      vx: Math.cos(a) * s * 1.6,
      vy: Math.sin(a) * s * 1.6 - 12,
      drag: 0.92,
      r: s * (0.7 + R() * 0.5),
      col,
      t: -R() * 0.07,
      life: 0.32 + R() * 0.2,
    });
  }
  for (let i = 0; i < (big ? 14 : 5); i++) {
    const a = R() * 6.283,
      v = 150 + R() * (big ? 520 : 280);
    A.push({
      k: 'spark',
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      g: 420,
      drag: 0.955,
      col: R() < 0.5 ? '#ffcf7a' : col,
      w: 1 + R() * 1.8,
      t: 0,
      life: 0.3 + R() * 0.5,
    });
  }
  if (!big) return;
  for (let i = 0; i < 8; i++) {
    const a = R() * 6.283,
      v = 80 + R() * 260;
    A.push({
      k: 'shard',
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      g: 320,
      drag: 0.97,
      a: R() * 6,
      va: (R() - 0.5) * 18,
      l: 3 + R() * s * 0.45,
      col,
      t: 0,
      life: 0.7 + R() * 0.4,
    });
  }
  for (let i = 0; i < 3; i++)
    A.push({
      k: 'smoke',
      x: x + (R() - 0.5) * s,
      y: y + (R() - 0.5) * s,
      vx: (R() - 0.5) * 30,
      vy: -18 - R() * 30,
      drag: 0.98,
      r: s * (0.8 + R() * 0.6),
      t: -0.08,
      life: 1 + R() * 0.6,
    });
  A.push({ k: 'ring', x, y, r: s * 0.6, gr: s * 10, col, t: 0, life: 0.35 });
}

export function popText(x: number, y: number, txt: string, col: string, life = 0.9) {
  if (x === W / 2) hear(txt);
  /* a message across the middle of the screen goes to the stack on the left instead, where it stays long enough
     to read; score pop-ups over what you hit stay where they are */
  if (x === W / 2 && toast(txt, col, life)) return;
  const near = G.fx.filter((f) => f.k === 'txt' && Math.abs(f.x - x) < 170 && Math.abs(f.y - y) < 110);
  /* points scored close together add up in one number, instead of a pile of them over what you're aiming at */
  if (/^\+\d+$/.test(txt)) {
    const was = near.find((f) => /^\+\d+$/.test(f.txt!));
    if (was) {
      was.txt = '+' + (Number(was.txt) + Number(txt));
      was.t = Math.min(was.t, was.life * 0.35);
      return;
    }
  }
  /* the same words again just refresh the ones showing; at most two others share a place, one above the other */
  const same = near.find((f) => f.txt === txt);
  if (same) {
    same.t = 0;
    return;
  }
  const old = near.sort((a, b) => a.t - b.t).slice(1);
  if (old.length) G.fx = G.fx.filter((f) => !old.includes(f));
  if (near[0] && Math.abs(near[0].y - near[0].t * 30 - y) < 20) y = near[0].y - near[0].t * 30 - 20;
  G.fx.push({ k: 'txt', x, y, txt, col, t: 0, life });
}

export function stepFx(dt: number) {
  for (const f of G.fx) {
    f.t += dt;
    if (f.vx != null && f.vy != null) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      const d = f.drag ? f.drag ** (dt * 60) : 1;
      f.vx *= d;
      f.vy *= d;
      if (f.g) f.vy += f.g * dt;
    }
    if (f.va) f.a = (f.a ?? 0) + f.va * dt;
    /* debris streams outward as you fly through it */
    if (mode === 'play' && f.k !== 'txt') {
      f.x += (f.x - W / 2) * dt * 0.5;
      f.y += (f.y - H / 2) * dt * 0.5;
    }
  }
  /* (a run of explosions leaves only so much debris in the air: the oldest goes first) */
  let bits = 0;
  for (let i = G.fx.length - 1; i >= 0; i--) {
    const f = G.fx[i];
    if ((f.k === 'shard' || f.k === 'spark') && ++bits > 60) f.t = f.life;
  }
  G.fx = G.fx.filter((f) => f.t < f.life);
}

/** a jagged lightning path */
export function jag(x0: number, y0: number, x1: number, y1: number, amp: number) {
  const n = 7,
    dx = x1 - x0,
    dy = y1 - y0,
    L = Math.hypot(dx, dy) || 1,
    nx = -dy / L,
    ny = dx / L;
  ctx.moveTo(x0, y0);
  for (let i = 1; i < n; i++) {
    const o = (Math.random() - 0.5) * 2 * amp;
    ctx.lineTo(x0 + (dx * i) / n + nx * o, y0 + (dy * i) / n + ny * o);
  }
  ctx.lineTo(x1, y1);
}

export function drawFx() {
  for (const f of G.fx)
    if (f.k === 'smoke' && f.t > 0) {
      const k = f.t / f.life,
        r = f.r! * (1 + k * 1.5);
      ctx.globalAlpha = (1 - k) * 0.55;
      ctx.drawImage(SMOKE, f.x - r, f.y - r, r * 2, r * 2);
    }
  ctx.globalCompositeOperation = 'screen';
  countGlow();
  for (const f of G.fx) {
    if (f.t < 0) continue;
    const k = f.t / f.life,
      a = 1 - k,
      col = f.col ?? '#ffffff';
    ctx.globalAlpha = a;
    switch (f.k) {
      case 'flash': {
        const r = f.r! * (0.6 + k * 0.7);
        ctx.globalAlpha = a * 0.7 * glowEase(f.x, f.y);
        ctx.drawImage(glow(col), f.x - r, f.y - r, r * 2, r * 2);
        break;
      }
      case 'ball': {
        const r = f.r! * (0.45 + k * 1.1);
        ctx.globalAlpha = a * 0.7 * glowEase(f.x, f.y);
        ctx.drawImage(glow(k < 0.22 ? '#ffc65c' : k < 0.5 ? '#ff9a2e' : col), f.x - r, f.y - r, r * 2, r * 2);
        break;
      }
      case 'spark':
        ctx.strokeStyle = col;
        ctx.lineWidth = f.w!;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x - f.vx! * 0.035, f.y - f.vy! * 0.035);
        ctx.stroke();
        break;
      case 'shard':
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const t = f.a! + i * 2.1 + (i ? 0.3 : 0),
            l = f.l! * (i === 1 ? 0.6 : 1);
          if (i) ctx.lineTo(f.x + Math.cos(t) * l, f.y + Math.sin(t) * l);
          else ctx.moveTo(f.x + Math.cos(t) * l, f.y + Math.sin(t) * l);
        }
        ctx.closePath();
        ctx.stroke();
        break;
      case 'tracer':
        /* a friendly fighter's shot: a bright streak that fades */
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x2!, f.y2!);
        ctx.stroke();
        break;
      case 'arc':
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        jag(f.x, f.y, f.x2!, f.y2!, 14);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.beginPath();
        jag(f.x, f.y, f.x2!, f.y2!, 20);
        ctx.stroke();
        break;
      case 'star': {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const t = f.a! + i * 0.785,
            l = f.r! * (i % 2 ? 0.45 : 1) * (0.7 + ((i * 37) % 10) / 25);
          ctx.moveTo(f.x, f.y);
          ctx.lineTo(f.x + Math.cos(t) * l, f.y + Math.sin(t) * l);
        }
        ctx.stroke();
        const r = f.r! * 0.8;
        ctx.globalAlpha = a * 0.7 * glowEase(f.x, f.y);
        ctx.drawImage(glow(col), f.x - r, f.y - r, r * 2, r * 2);
        break;
      }
      case 'ring':
        ctx.globalAlpha = a * 0.9;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1 + 3 * a;
        ctx.beginPath();
        circ(f.x, f.y, f.r! + f.gr! * f.t);
        ctx.stroke();
        break;
      case 'txt':
        ctx.fillStyle = col;
        ctx.font = '700 16px "Chakra Petch",sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(f.txt!, f.x, f.y - f.t * 30);
        break;
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
