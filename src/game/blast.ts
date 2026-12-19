/* An explosion at a place in the world: a fireball as big as its distance makes it, with the sound to match. */
import { F, H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { cs, toScr } from '../render/camera';
import { boom } from '../render/fx';

export function blastAt(x: number, y: number, z: number, size = 9) {
  const c = cs(x, y, z),
    d = Math.max(1, c[2]);
  crunch(Math.max(0.12, Math.min(0.6, 40 / (d + 40))), 0.9, 700);
  tone(120, 35, 0.5, 'sine', 0.12);
  if (c[2] < 2 || c[2] > 320) return;
  const [sx, sy] = toScr(W / 2 + (c[0] / c[2]) * F, H / 2 - (c[1] / c[2]) * F),
    s = Math.max(16, Math.min(70, (size * F) / c[2]));
  boom(sx, sy, s, '#ff9a3d', true);
  boom(sx, sy, s * 0.6, '#ffe14d', true);
}
