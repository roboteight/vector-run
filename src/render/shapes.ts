/* 2D path helpers for the canvas. */
import { ctx } from '../dom';
import type { PowerKind } from '../types';

/** add a polyline from a flat [x0,y0,x1,y1,…] list, closed if c */
export const poly = (a: number[], c?: boolean | number) => {
  ctx.moveTo(a[0], a[1]);
  for (let i = 2; i < a.length; i += 2) ctx.lineTo(a[i], a[i + 1]);
  if (c) ctx.closePath();
};
export const circ = (x: number, y: number, r: number) => {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, 6.283);
};
/** power-up icons, drawn in a unit box */
export const ICON: Record<PowerKind, () => void> = {
  spread() {
    poly([0, 0.7, -0.8, -0.6]);
    poly([0, 0.7, 0, -0.8]);
    poly([0, 0.7, 0.8, -0.6]);
  },
  rapid() {
    poly([-0.7, -0.05, 0, -0.6, 0.7, -0.05]);
    poly([-0.7, 0.55, 0, 0, 0.7, 0.55]);
  },
  shield() {
    poly([0, -0.85, 0.7, 0, 0, 0.85, -0.7, 0], 1);
    poly([-0.35, 0, 0.35, 0]);
    poly([0, -0.35, 0, 0.35]);
  },
  nova() {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        r = i % 2 ? 0.55 : 0.85;
      poly([Math.cos(a) * 0.22, Math.sin(a) * 0.22, Math.cos(a) * r, Math.sin(a) * r]);
    }
  },
  seek() {
    poly([0, -0.85, 0.22, -0.4, 0.22, 0.55, -0.22, 0.55, -0.22, -0.4], 1);
    poly([-0.22, 0.25, -0.55, 0.7]);
    poly([0.22, 0.25, 0.55, 0.7]);
  },
  swarm() {
    for (const [x, y] of [
      [-0.5, 0.25],
      [0, -0.25],
      [0.5, 0.25],
    ])
      poly([x - 0.18, y + 0.3, x, y - 0.25, x + 0.18, y + 0.3]);
  },
  laser() {
    poly([-0.85, 0, 0.85, 0]);
    poly([-0.55, -0.35, 0.55, -0.35]);
    poly([-0.55, 0.35, 0.55, 0.35]);
  },
  /* the Furnace: a flame */
  flame() {
    poly([0, -0.85, 0.3, -0.35, 0.55, 0.1, 0.45, 0.6, 0, 0.82, -0.45, 0.6, -0.55, 0.1, -0.25, -0.2], 1);
    poly([0, 0, 0.2, 0.35, 0, 0.65, -0.2, 0.35], 1);
  },
  /* the Cryo lance: a snowflake */
  cryo() {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3 + Math.PI / 2,
        c = Math.cos(a),
        s = Math.sin(a);
      poly([-c * 0.85, -s * 0.85, c * 0.85, s * 0.85]);
      for (const k of [-1, 1]) poly([k * (c * 0.5 - s * 0.22) , k * (s * 0.5 + c * 0.22), k * c * 0.3, k * s * 0.3, k * (c * 0.5 + s * 0.22), k * (s * 0.5 - c * 0.22)]);
    }
  },
  /* invincibility: a five-pointed star */
  inv() {
    const p: number[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2,
        r = i % 2 ? 0.36 : 0.88;
      p.push(Math.cos(a) * r, Math.sin(a) * r);
    }
    poly(p, 1);
  },
  /* magnet: a horseshoe with its pole tips marked */
  mag() {
    const p: number[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI;
      p.push(Math.cos(a) * 0.6, Math.sin(a) * 0.5 + 0.05);
    }
    poly([-0.6, -0.7, ...p.reverse(), 0.6, -0.7]);
    poly([-0.6, -0.42, -0.25, -0.42]);
    poly([0.6, -0.42, 0.25, -0.42]);
  },
  nuke() {
    circ(0, 0, 0.16);
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3 - Math.PI / 2,
        p = (r: number, d: number) => [Math.cos(a + d) * r, Math.sin(a + d) * r];
      poly([...p(0.3, -0.5), ...p(0.85, -0.5), ...p(0.85, 0.5), ...p(0.3, 0.5)], 1);
    }
  },
};
