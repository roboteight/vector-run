/* Goals (from Chris, 2026-12-30: "i like the level goals idea"). Every sector has a main goal and two extra ones, a star for each. Missing one never
   stops you: beating the boss still opens the next sector. None depends on which way you go at a fork. The game counts what you do (mark below), a
   checkpoint keeps the count, and your stars are kept in this browser by boss, so they survive sectors being added. Runs with cheats, Endless mode and
   Dogfight mode earn none. */
import { tone } from '../audio/sfx';
import { announce } from '../dom';
import { END, H, W } from '../config';
import { popText } from '../render/fx';
import { G, mode } from '../state';
import type { BossKind } from '../types';
import { toast } from '../ui/toasts';
import { BORDER } from './bossShape';
import { friendly } from './tally';

/** what can be counted */
export type Mark =
  | 'worm' | 'dragon' | 'train' | 'gate' | 'convoy' | 'dogfight' | 'secret' | 'roof' | 'crush' | 'escort' | 'lost' | 'block' | 'charge' | 'chased'
  | 'bossHit' | 'midGun' | 'midOver' | 'retry' | 'ring' | 'barge' | 'tread' | 'caveHit' | 'caveOut' | 'spear' | 'creeper' | 'key' | 'brood' | 'door'
  | 'drone' | 'torp' | 'ship' | 'fort' | 'fan' | 'beamHit' | 'docked' | 'jaw' | 'fleeHit' | 'guard4' | 'trench' | 'egg' | 'cvDown' | 'cvHurt' | 'trFoe' | 'cvFoe';
export type Marks = Partial<Record<Mark, number>>;

interface Goal {
  /** what to do, as an instruction */
  say: string;
  /** done? (n: a count so far) */
  ok: (n: (k: Mark) => number) => boolean;
  /** only settled when the sector is over: something to keep up, not something to get done */
  end?: 1;
}
const get = (say: string, k: Mark, need = 1): Goal => ({ say, ok: (n) => n(k) >= need }),
  keep = (say: string, ok: Goal['ok']): Goal => ({ say, ok, end: 1 }),
  shot = (pct: number): Goal => keep(`Shoot down ${pct}% of enemies`, () => (G.tly?.end?.pct ?? -1) >= pct),
  shields = (k: number): Goal => keep(`Finish with ${k} shields or more`, () => G.shield >= k),
  noRetry: Goal = keep('Beat the boss without a retry', (n) => !n('retry')),
  train = get('Destroy the armoured train', 'train'),
  convoy = get('Destroy the whole enemy convoy', 'convoy');

/** the main one first */
export const GOALS: Record<BossKind, [Goal, Goal, Goal]> = {
  bastion: [shot(60), get('Shoot down every segment of a neon worm', 'worm'), shields(3)],
  maw: [train, shot(75), get('Shoot the forcefield open before you reach it', 'gate')],
  reaper: [convoy, get('Bring down the enemy carrier before it escapes', 'cvDown'), get('Find a hidden tunnel', 'secret')],
  hydra: [get('Destroy 8 rooftop guns', 'roof', 8), get('Drop a sky bridge on an enemy', 'crush'), shot(80)],
  juggernaut: [train, get('Get the whole friendly convoy across the bridge', 'escort'), get('Shoot down 3 of the gunship carrier’s fighters', 'cvFoe', 3)],
  vesper: [keep('Lose no more than 5 towers to the Vesper', (n) => n('lost') <= 5), keep('Lose no more than 2 towers', (n) => n('lost') <= 2), get('Drop a tower on the blockade', 'block')],
  gyre: [keep('Get past the Gyre’s charges without losing a shield', (n) => n('chased') > 0 && !n('charge')), convoy, shot(80)],
  ironclad: [get('Shoot down 15 of the armoured train’s escort', 'trFoe', 15), get('Shoot down every segment of a dragon', 'dragon'), get('Cripple the runner carrier before it reaches its portal', 'cvHurt')],
  widow: [shot(80), train, keep('Lose no more than 2 shields to the Widow', (n) => n('bossHit') <= 2)],
  stormcrow: [get('Shoot off 3 of the Storm Crow’s weapons before it breaks away', 'midGun', 3), convoy, noRetry],
  devourer: [get('Break 4 of the worm’s rings before the last fight', 'ring', 4), get('Destroy the desert train', 'train'), get('Destroy a dune barge', 'barge')],
  icebreaker: [shot(75), get('Drop an ice bridge on an enemy', 'crush'), get('Break all 4 of the Icebreaker’s tracks', 'tread', 4)],
  whiteout: [keep('Outrun the cave-in without losing a shield', (n) => n('caveOut') > 0 && !n('caveHit')), get('Drop a stalactite on an enemy', 'spear'), get('Shoot 8 roof creepers', 'creeper', 8)],
  hivequeen: [get('Bring down the carrier yourself', 'key'), get('Shoot 6 brood pods', 'brood', 6), get('Shoot all 3 living doors open', 'door', 3)],
  kraken: [get('Destroy the Kraken’s drone with 3 seconds to spare', 'drone'), train, get('Shoot down 5 of its torpedoes', 'torp', 5)],
  leviathan: [get('Sink 6 enemy ships', 'ship', 6), get('Sink both sea fortresses', 'fort', 2), get('Sink all 4 of the aircraft carrier’s escort ships', 'guard4', 4)],
  warmachine: [train, shot(85), noRetry],
  nightfall: [shot(80), keep('Never be hit while Nightfall’s beam is firing', (n) => !n('beamHit')), shields(4)],
  matriarch: [get('Destroy 6 docked ships before they launch', 'docked', 6), get('Break all 4 of the Matriarch’s jaws', 'jaw', 4), keep('Escape without losing a shield', (n) => !n('fleeHit'))],
};
const kind = () => BORDER[(G.sector - 1) % BORDER.length];
/** this sector's, or none (Endless, Dogfight mode, the title's demo, and the harder rounds past the end) */
const mine = (): Goal[] => (G.endless || G.dfOnly || G.L?.pas || G.sector > END ? [] : GOALS[kind()]);
const count = (k: Mark) => G.gl?.[k] ?? 0;
/** how many of something so far this sector, or this flight */
export const counted = count;

/** something a goal may be counting has happened. (Nothing a friend did counts) */
export function mark(k: Mark, by = 1) {
  if (!G.gl || friendly() || mode !== 'play') return;
  const was = mine().map((g) => !g.end && g.ok(count));
  G.gl[k] = count(k) + by;
  mine().forEach((g, i) => {
    if (g.end || was[i] || !g.ok(count)) return;
    popText(W / 2, H * 0.32, `Goal done: ${g.say}`, '#ffd23d', 2.6);
    announce(`Goal done: ${g.say}.`);
    tone(784, 1175, 0.25, 'triangle', 0.08);
    tone(1175, 1568, 0.3, 'triangle', 0.07, 0.14);
  });
}
/** you've lost a shield: what to */
export function markHit() {
  const b = G.boss;
  if (G.orb?.kind === 'chase') mark('charge');
  if (G.L.cav?.say === 1) mark('caveHit');
  if (G.flee) mark('fleeHit');
  else if (b) mark(b.kind === 'nightfall' && b.lz === 'fire' ? 'beamHit' : 'bossHit');
}

/** what a checkpoint keeps, and putting it back (one saved without a count can't earn any of the "never" goals) */
export const keepGoals = () => ({ ...G.gl });
export function backGoals(c?: Marks, boss?: boolean) {
  G.gl = c ? { ...c } : { charge: 1, caveHit: 1, fleeHit: 1, beamHit: 1, bossHit: 9, lost: 9, retry: 1 };
  if (boss) G.gl.retry = 1;
}

let told: unknown,
  wait = 0;
/** a moment into a sector (or back from a checkpoint): what they are */
export function sayGoals(dt: number, on: boolean) {
  if (told === G.L || !on || G.boss || G.wid) return;
  if ((wait += dt) < 1.6) return;
  wait = 0;
  told = G.L;
  const L = mine();
  if (!L.length) return;
  L.forEach((g, i) => toast(`${i ? 'Extra' : 'Main goal'}: ${g.say}`, i ? '#ffe9a8' : '#ffd23d', 5 - i * 0.4));
  announce(`Main goal: ${L[0].say}. Extra: ${L[1].say}. Extra: ${L[2].say}.`);
}
/** for the pause menu: how each one stands */
export const goalsNow = () =>
  mine()
    .map((g, i) => `${i ? 'Extra' : 'Main goal'}: ${g.say}${g.end ? '' : g.ok(count) ? ' (done)' : ''}.`)
    .join('\n');

/* ---------- stars ---------- */
const KEY = 'vector-run-stars',
  /** (won in Level select: shown there, but the trophies for stars are for the story's) */
  SOLO = 'vector-run-stars-solo';
/** a bit for each goal, by boss */
const saved = (key = KEY): Partial<Record<string, number>> => {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};
const ALL = BORDER.slice(0, END),
  bits = (n: number) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1);
export const starsOf = (k: string) => bits((saved()[k] ?? 0) | (saved(SOLO)[k] ?? 0));
export const STARS = ALL.length * 3;
export const stars = () => ALL.reduce((a, k) => a + bits(saved()[k] ?? 0), 0);

let last: { got: boolean[]; fresh: number; kept: boolean } | null = null;
/** the sector is over (after its percentage is worked out, and before you're given a shield back). True for every main goal, and for every star */
export function endGoals(): { mains: boolean; all: boolean } {
  const L = mine();
  last = null;
  if (!L.length || !G.gl) return { mains: false, all: false };
  const got = L.map((g) => g.ok(count)),
    key = G.solo ? SOLO : KEY,
    b = saved(key),
    k = kind(),
    was = b[k] ?? 0,
    now = got.reduce((a, x, i) => a | (x ? 1 << i : 0), was),
    kept = !G.tr?.cheat;
  last = { got, fresh: kept ? bits(now) - bits(was) : 0, kept };
  if (!kept) return { mains: false, all: false };
  b[k] = now;
  try {
    localStorage.setItem(key, JSON.stringify(b));
  } catch {
    /* storage blocked */
  }
  return { mains: ALL.every((q) => (b[q] ?? 0) & 1), all: ALL.every((q) => b[q] === 7) };
}
/** the lines for the sector clear screen */
export function goalText(): string {
  const L = mine();
  if (!last || !L.length) return '';
  const l = last;
  return `${L.map((g, i) => `${l.got[i] ? '★ Done' : '☆ Missed'}: ${g.say}.`).join('\n')}\n${
    l.kept && G.solo ? 'These stars show in Level select. The trophies for stars are for the ones you win in Story mode.' : l.kept ? `Stars: ${stars()} of ${STARS}${l.fresh ? `, ${l.fresh} new` : ''}.` : 'Cheats were used, so no stars this time.'
  }\n`;
}

/** only how many of the sector's stars you won, for the results screen */
export const starsShort = (): string => (last && last.kept && last.got.length ? `Goals: ${last.got.filter(Boolean).length} of ${last.got.length}\n` : '');
