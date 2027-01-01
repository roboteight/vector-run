/* The way out. With the Matriarch dead the reactor goes, and you race the blast back through the Ark Citadel: faster than you've ever flown the
   rail, wreckage coming down ahead, until you burst out among the stars. It can't kill you: your last shield holds. */
import { H, W } from '../config';
import { crunch, tone } from '../audio/sfx';
import { $, announce } from '../dom';
import { boom, popText } from '../render/fx';
import { S } from '../settings';
import { G } from '../state';
import { radio } from '../ui/radio';
import { telling } from './story';
import { startArkFilm } from './arkFilm';

export const FLEE_T = 26,
  /** how much faster than usual */
  RUSH = 1.55,
  /** once you're out: the seconds it takes to slow, watch the light of it die away, and fade into the flight home */
  AFTER = 7.5,
  /** and how long the fade is, at the end of that */
  FADE = 2.4;
/** how far past the end of the level it takes you */
export const fleeLen = (v: number) => FLEE_T * v * RUSH;
export const fleeing = () => !!G.flee;
/** your speed on the way out: it builds, and holds */
export const rush = () => {
  if (!G.flee) return 1;
  const out = Math.max(0, Math.min(1, (G.flee.t - FLEE_T + 1) / 4)),
    k = out * out * (3 - 2 * out);
  return 1 + (RUSH - 1) * Math.min(1, G.flee.t / 2.5) - (RUSH - 0.8) * k;
};
/** clear of it, and drifting: seconds since (0 before) */
export const adrift = () => (G.flee ? Math.max(0, G.flee.t - FLEE_T) : 0);
/** the light of the Ark going up behind you: it swells and dies away over four seconds, once */
export const blaze = () => {
  if (G.cut) return 0;
  const u = adrift() - 0.5;
  return u <= 0 || u >= 4.2 ? 0 : u < 0.9 ? u / 0.9 : (1 - (u - 0.9) / 3.3) ** 2;
};

export function startFlee() {
  G.flee = { t: 0, n: 0.6 };
  G.z = Math.max(G.z, G.L.len);
  G.en = [];
  G.bul = [];
  G.wi = G.L.waves.length;
  popText(W / 2, H * 0.24, 'Get out of there!', '#ffd23d', 3);
  announce('The reactor is going. Your craft turns and runs for the bow doors, flying itself: shoot whatever falls in your way.');
  radio('base', 'The core’s going up! Get out of there!', 'Straight back the way you came. Don’t stop for anything.');
  tone(50, 34, 4, 'sawtooth', 0.12);
}
/** each frame; true once you're clear */
export function stepFlee(dt: number): boolean {
  const e = G.flee!,
    was = e.t;
  e.t += dt;
  const past = (t: number) => was < t && e.t >= t;
  if (past(5) && !telling()) radio('copilot', 'It’s right behind us!', 'I can feel it through the hull. Keep going!');
  /* (past an empty Guard ship) */
  if (past(5.6)) e.ship = G.z + 4.6 * G.v * rush();
  /* (said the moment it's in sight, well before you're past it) */
  if (past(6.2) && telling()) {
    radio('copilot', 'That’s Iggy’s ship.', 'So where’s Iggy?', 'now');
    radio('base', 'No names!', '', 'story');
    radio('copilot', 'I think this is mission complete.', 'The Matriarch has fallen and the Ark is going down!', 'story');
  }
  if (past(18.5)) radio('guard', 'I see the doors! They’re still open!', 'Come on, Vector One, come on!');
  if (past(22.5)) popText(W / 2, H * 0.24, 'You’re out!', '#7fffd4', 2);
  /* blasts tearing through the walls either side (never more than two a second) */
  if ((e.n -= dt) <= 0 && e.t < 22) {
    e.n = (S.calm ? 1.4 : 0.55) + Math.random() * 0.5;
    const s = Math.random() < 0.5 ? -1 : 1;
    boom(W / 2 + s * W * (0.24 + Math.random() * 0.2), H * (0.2 + Math.random() * 0.5), 34, '#ff9a2e', true);
    crunch(0.28, 0.8, 500);
    if (!S.calm) G.shake = Math.max(G.shake, 0.16);
  }
  /* behind you, the Ark goes; then quiet */
  if (past(FLEE_T + 0.5)) {
    G.en = [];
    G.bul = [];
    /* (seen from outside: game/arkFilm.ts) */
    if (startArkFilm()) return false;
    crunch(0.4, 3.2, 260);
    tone(64, 26, 3.4, 'sine', 0.22);
    if (!S.calm) G.shake = Math.max(G.shake, 0.3);
    announce('Behind you, the Ark Citadel blows apart. Ahead, the way home.');
  }
  if (past(FLEE_T + 1.9)) radio('guard', 'There she goes!', 'You did it, Vector One. Come on home.');
  const fade = Math.max(0, Math.min(1, (e.t - (FLEE_T + AFTER - FADE)) / (FADE - 0.15)));
  if (fade) {
    G.afk = fade * fade * (3 - 2 * fade);
    $('#hud').style.opacity = String(1 - fade);
  }
  return e.t >= FLEE_T + AFTER;
}
