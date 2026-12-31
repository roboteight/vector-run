/* The film of Nightfall charging (game/strikeCut.ts): the whole height of the beam, and the satellite at the top of it */
import { drawArrive } from './arriveFilm';
import { NK } from '../game/arkShape';
import { BDEF } from '../game/bossShape';
import { cutCam, cutCharge, cutSpace, HIGH } from '../game/strikeCut';
import { S } from '../settings';
import { G } from '../state';
import type { V3 } from '../types';
import { drawArkFilm } from './arkFilm';
import { setCam } from './camera';
import { drawNightfall, NIGHT_COL } from './nightfall';
import { Solid } from './solid';
import { drawStory } from './storyCut';

/** the film's camera, in place of yours */
export function filmCam() {
  const { x, y, z, yaw, pitch } = cutCam(G.cut!);
  setCam({ x, y, z, cy: Math.cos(yaw), sy: Math.sin(yaw), cp: Math.cos(pitch), sp: Math.sin(pitch), yaw, pitch });
}
export function drawFilm() {
  if (G.cut!.film?.k === 'ark') return drawArkFilm(G.cut!);
  if (G.cut!.film?.k === 'arrive') return drawArrive(G.cut!);
  if (G.cut!.film) return drawStory(G.cut!);
  const c = G.cut!,
    ch = cutCharge(c),
    sp = cutSpace(c),
    t = S.calm ? 0 : c.t,
    K = c.war ? NIGHT_COL : BDEF.kraken.core,
    LENS = HIGH - 15.4 * NK,
    beam = new Solid((p) => [c.at[0] + p[0], c.at[1] + p[1], c.at[2] + p[2]]),
    N = 8,
    ring = (y: number, r: number): V3[] => Array.from({ length: N + 1 }, (_, i) => [Math.cos((i / N) * 6.2832) * r, y, Math.sin((i / N) * 6.2832) * r]),
    /* (in short lengths, so what's behind you drops out cleanly) */
    up = (x: number, z: number): V3[][] => Array.from({ length: 40 }, (_, i) => [[x, (i / 40) * LENS, z], [x, ((i + 1) / 40) * LENS, z]]),
    r = 4 + ch * 4;
  /* (the satellite first: you're always under its canopy, so the beam is in front of it, and runs right up to the lens at its middle. It's there
       before the sky has gone, so the beam never ends in nothing) */
    const seen = Math.max(0, Math.min(1, (cutCam(c).y - c.at[1] - 14) / 40));
  if (seen > 0) {
    const m = new Solid((p) => [c.at[0] + p[0] * NK, c.at[1] + HIGH + p[1] * NK, c.at[2] + p[2] * NK], false, seen);
    m.size = NK;
    drawNightfall(m, t, { open: S.calm ? 1 : Math.min(1, 0.55 + ch * 0.6), charge: ch, fine: 1 });
    m.paint();
  }
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.2832;
    beam.lines(up(Math.cos(a) * r, Math.sin(a) * r), K, 1.4 + ch, 0.45 + ch * 0.3);
  }
  for (const [w, a] of [[16, 0.12], [7, 0.24]]) beam.lines(up(0, 0), K, w * (0.8 + ch * 0.8), a);
  /* pulses climbing it, as the call goes up */
  for (let i = 0; i < 26; i++) beam.lines([ring(((i / 26 + t * 0.1) % 1) * LENS, r * 1.25)], K, 1.6, 0.7);
  beam.glow([0, 3, 0], 11, K, 0.5 * (1 - sp));
  beam.paint();
}
