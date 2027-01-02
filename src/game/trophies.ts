/* Trophies: accomplishments in bronze, silver, gold and platinum, kept in this browser.
   Only real runs count: not the demo behind the title screen, and not a run where the skip-to-boss cheat was used.
   Unlocking pops a card at the top of the screen (visual) and speaks it through the live region. */
import { vr } from '../vr/flag';
import { counted, endGoals, STARS } from './goals';
import { endTally } from './tally';
import { tone } from '../audio/sfx';
import { END } from '../config';
import { BORDER } from './bossShape';
import { $, announceTrophy } from '../dom';
import { S as SET } from '../settings';
import { G, mode } from '../state';
import type { BossKind, Enemy, RunTrack, SpecialKind } from '../types';

export type Tier = 'bronze' | 'silver' | 'gold' | 'platinum';
export const TIER_NAME: Record<Tier, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  platinum: 'Platinum',
};

/** lifetime counters some trophies count toward */
type Stat = 'kills' | 'crystals' | 'poles' | 'soaks';
interface Def {
  id: string;
  name: string;
  /** how to earn it, shown even while it's locked */
  goal: string;
  tier: Tier;
  /** counting trophies: which lifetime counter, and the target */
  stat?: Stat;
  need?: number;
  /** not named until it's earned, and not needed for the platinum */
  secret?: 1;
  /** for playing fast, and not needed for the platinum either */
  fast?: 1;
  /** a line about it, once it's earned */
  note?: string;
}

/** (the ones for bosses past the end of the game wait until there's a way to earn them) */
export const TROPHIES: Def[] = ([
  { id: 'first', name: 'First contact', goal: 'Destroy your first enemy.', tier: 'bronze' },
  { id: 'crystals', name: 'Crystal clear', goal: 'Shoot 50 red crystals.', tier: 'bronze', stat: 'crystals', need: 50 },
  { id: 'worm', name: 'Worm turner', goal: 'Shoot down every segment of a neon worm.', tier: 'bronze' },
  { id: 'dragon', name: 'Dragon slayer', goal: 'Shoot down every segment of a dragon.', tier: 'silver' },
  { id: 'eel', name: 'Big catch', goal: 'Shoot down every segment of a giant eel before it sinks.', tier: 'silver' },
  { id: 'mk2', name: 'Spin up', goal: 'Charge your cannons to Mk II.', tier: 'bronze' },
  { id: 'nova', name: 'Supernova', goal: 'Set off a Nova bomb.', tier: 'bronze' },
  { id: 'special', name: 'Special delivery', goal: 'Fire a special weapon.', tier: 'bronze' },
  { id: 'poles', name: 'Timber!', goal: 'Topple 10 telephone poles.', tier: 'bronze', stat: 'poles', need: 10 },
  { id: 'bonus', name: 'Fortune favours', goal: 'Take the gold bonus path at a fork.', tier: 'bronze' },
  { id: 'secret', name: 'Off the map', goal: 'Smash through a cracked crevasse wall into a secret tunnel.', tier: 'bronze' },
  { id: 'squad', name: 'Squad down', goal: 'Destroy every dart ship in a squad.', tier: 'bronze' },
  { id: 'combo', name: 'Chain reaction', goal: 'Chain kills up to a ×4 combo.', tier: 'bronze' },
  { id: 'bastion', name: 'Fortress fallen', goal: 'Destroy the Bastion.', tier: 'silver' },
  { id: 'maw', name: 'Grounded', goal: 'Destroy the Maw.', tier: 'silver' },
  { id: 'widow', name: 'Off its legs', goal: 'Destroy the Widow.', tier: 'silver' },
  { id: 'reaper', name: 'Harvest over', goal: 'Destroy the Reaper.', tier: 'silver' },
  { id: 'hydra', name: 'No more heads', goal: 'Destroy the Hydra.', tier: 'silver' },
  { id: 'icebreaker', name: 'Cracked it', goal: 'Destroy the Icebreaker.', tier: 'silver' },
  { id: 'whiteout', name: 'Snow joke', goal: 'Destroy the Whiteout.', tier: 'silver' },
  { id: 'hivequeen', name: 'Off with her crown', goal: 'Destroy the Hive Queen.', tier: 'silver' },
  { id: 'devourer', name: 'Hard to swallow', goal: 'Destroy the Devourer.', tier: 'silver' },
  { id: 'kraken', name: 'Release the Kraken', goal: 'Destroy the Kraken.', tier: 'silver' },
  { id: 'vesper', name: 'Lights out', goal: 'Destroy the Vesper.', tier: 'silver' },
  { id: 'gyre', name: 'Wrecking Ball', goal: 'Destroy the Gyre.', tier: 'silver' },
  { id: 'ironclad', name: 'Scrap metal', goal: 'Destroy the Ironclad.', tier: 'silver' },
  { id: 'stormcrow', name: 'Wings clipped', goal: 'Destroy the Storm Crow.', tier: 'silver' },
  { id: 'juggernaut', name: 'Stopped in its tracks', goal: 'Destroy the Juggernaut.', tier: 'silver' },
  { id: 'leviathan', name: 'Sunk for good', goal: 'Destroy the Leviathan.', tier: 'gold' },
  { id: 'warmachine', name: 'Disarmed', goal: 'Destroy the War Machine.', tier: 'gold' },
  { id: 'nightfall', name: 'Lights out up there', goal: 'Destroy Nightfall.', tier: 'gold' },
  { id: 'matriarch', name: 'Out of the ark', goal: 'Destroy the Matriarch.', tier: 'gold' },
  { id: 'train', name: 'End of the line', goal: 'Destroy an armoured train before it gets away.', tier: 'silver' },
  { id: 'mk4', name: 'Storm gatling', goal: 'Charge your cannons all the way to Mk IV.', tier: 'silver' },
  { id: 'clean', name: 'Untouchable', goal: 'Clear a sector without losing a shield.', tier: 'silver' },
  { id: 'sweep', name: 'Clean sweep', goal: 'Shoot down every enemy in a sector.', tier: 'gold' },
  { id: 'mains', name: 'Mission accomplished', goal: 'Reach the main goal of every sector.', tier: 'gold' },
  { id: 'stars', name: 'Written in the stars', goal: `Earn all ${STARS} goal stars.`, tier: 'gold' },
  { id: 'kills', name: 'Pest control', goal: 'Destroy 500 enemies.', tier: 'silver', stat: 'kills', need: 500 },
  {
    id: 'soaks',
    name: 'Bulletproof',
    goal: 'Soak 25 hits with the Deflector.',
    tier: 'silver',
    stat: 'soaks',
    need: 25,
  },
  { id: 'arsenal', name: 'Full arsenal', goal: 'Fire four different special weapons in one run.', tier: 'silver' },
  { id: 'prime', name: 'Prime suspect', goal: 'Destroy a Prime boss, the second time round.', tier: 'gold' },
  { id: 'omega', name: 'End of the alphabet', goal: 'Destroy an Omega boss (sector 39 onward).', tier: 'gold' },
  { id: 'score', name: 'Six figures', goal: 'Score 100,000 points in one run.', tier: 'gold' },
  {
    id: 'iron',
    name: 'Iron run',
    goal: 'Clear the first four sectors without retrying from a checkpoint.',
    tier: 'gold',
  },
  { id: 'flight', name: 'Threading the needle', goal: 'Fly from one world to the next through the asteroids without losing a shield.', tier: 'silver' },
  { id: 'rock', name: 'Rock breaker', goal: 'Destroy one of the great asteroids that come straight at you.', tier: 'silver' },
  { id: 'rings', name: 'Gate crasher', goal: 'Shoot open every ring gate on the flight home.', tier: 'silver' },
  { id: 'trench', name: 'Trench warfare', goal: 'Destroy every gun in the mothership’s trench.', tier: 'gold' },
  { id: 'eggs', name: 'Scrambled eggs', goal: 'Destroy 50 of the Matriarch’s eggs as you escape.', tier: 'silver' },
  { id: 'signal', name: 'Signal lost', goal: 'Cut off the War Machine’s call to Nightfall with 5 seconds to spare.', tier: 'silver' },
  { id: 'whole', name: 'No second chances', goal: 'Finish the whole story without a retry. You can stop and carry on later.', tier: 'gold' },
  { id: 'fast125', name: 'Pedal down', goal: 'Clear a sector with Game speed at 125% or faster.', tier: 'bronze', fast: 1 },
  { id: 'fast150', name: 'Time and a half', goal: 'Clear a sector with Game speed at 150% or faster.', tier: 'silver', fast: 1 },
  { id: 'fast200', name: 'Double time', goal: 'Clear a sector with Game speed at 200%.', tier: 'gold', fast: 1 },
  { id: 'fastend', name: 'Over in a blur', goal: 'Destroy the Matriarch with Game speed at 200%.', tier: 'gold', fast: 1 },
  { id: 'cameo', name: 'Was that a TIE fighter!?', goal: 'Shoot down a fighter that looks a little familiar.', tier: 'silver', secret: 1, note: 'Yes. Ripped off from Star Wars, with love and apologies.' },
  { id: 'all', name: 'Vector master', goal: 'Earn every other trophy. The secret one and the four for game speed are optional.', tier: 'platinum' },
] as Def[]).filter((t) => !(t.id === 'prime' && END <= BORDER.length) && !(t.id === 'omega' && END <= BORDER.length * 2));

/* ---------- saved progress ---------- */
const KEY = 'vector-run-trophies';
interface Saved {
  got: Record<string, number>;
  stats: Record<Stat, number>;
}
const blank = (): Saved => ({ got: {}, stats: { kills: 0, crystals: 0, poles: 0, soaks: 0 } });
let S: Saved = blank();
/** read them again (an account has just added some from another device) */
export function readTrophies() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v) S = { got: v.got || {}, stats: { ...blank().stats, ...v.stats } };
  } catch {
    /* storage blocked or corrupt: start fresh */
  }
}
readTrophies();
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch {
    /* storage blocked */
  }
};

export const progress = () => ({ got: { ...S.got }, stats: { ...S.stats } });
export const earned = () => TROPHIES.filter((t) => S.got[t.id]).length;

/* ---------- the per-run record (reset by makeRun) ---------- */
export const newTrack = (): RunTrack => ({ hit: false, cp: false, whole: false, fly: true, cheat: false, pace: 9, used: [] });
/** called every step of play: how slow this sector has been played at its slowest */
export const keepPace = () => {
  if (G.tr) G.tr.pace = Math.min(G.tr.pace, +SET.speed || 1);
};

/** only real play counts, and only in Story mode (from Chris): not Level select, Endless or Dogfight mode */
const counts = () => G && G.live && mode === 'play' && !G.tr?.cheat && !G.solo && !G.endless && !G.dfOnly;

function unlock(id: string) {
  if (S.got[id] || !counts()) return;
  S.got[id] = Date.now();
  save();
  const d = TROPHIES.find((t) => t.id === id);
  /* (nothing to show for one that isn't in the list: a boss without a trophy used to stop the game here) */
  if (!d) return;
  toast(d);
  /* the platinum: everything else */
  if (id !== 'all' && TROPHIES.every((t) => t.id === 'all' || t.secret || t.fast || S.got[t.id])) unlock('all');
}
function bump(stat: Stat, id: string, by = 1) {
  if (!counts()) return;
  S.stats[stat] += by;
  save();
  const d = TROPHIES.find((t) => t.id === id)!;
  if (S.stats[stat] >= d.need!) unlock(id);
}

/* ---------- game events ---------- */
export const T = {
  kill(e: Enemy) {
    unlock('first');
    if (e.old) unlock('cameo');
    bump('kills', 'kills');
    if (e.sq && --e.sq.left <= 0) unlock('squad');
  },
  crystal: () => bump('crystals', 'crystals'),
  pole: () => bump('poles', 'poles'),
  soak: () => bump('soaks', 'soaks'),
  train: () => unlock('train'),
  worm: () => unlock('worm'),
  dragon: () => unlock('dragon'),
  eel: () => unlock('eel'),
  secret: () => unlock('secret'),
  nova: () => unlock('nova'),
  bonus: () => unlock('bonus'),
  combo: (n: number) => n >= 4 && unlock('combo'),
  score: () => G.score >= 100000 && unlock('score'),
  tier(n: number) {
    if (n >= 2) unlock('mk2');
    if (n >= 4) unlock('mk4');
  },
  special(k: SpecialKind) {
    unlock('special');
    const u = G.tr!.used;
    if (!u.includes(k)) u.push(k);
    if (u.length >= 4) unlock('arsenal');
  },
  /** a shield lost (not soaked by the Deflector) */
  hit: () => G.tr && ((G.tr.hit = true), (G.tr.fly = false)),
  /** a great asteroid shot apart */
  rock: () => unlock('rock'),
  /** the far end of a flight between worlds */
  flown() {
    const P = G.L.pas;
    if (!P || P.to === 'ark') return;
    if (G.tr?.fly) unlock('flight');
    if (P.to === 'home' && G.L.gates.length && counted('gate') >= G.L.gates.length) unlock('rings');
  },
  /** a gun in the trench, of this many */
  trench: (of: number) => counted('trench') >= of && unlock('trench'),
  egg: () => counted('egg') >= 50 && unlock('eggs'),
  /** the War Machine's signal cut off, with this many seconds to go */
  signal: (left: number) => left >= 5 && unlock('signal'),
  boss(kind: BossKind, loop: number) {
    unlock(kind);
    if (kind === 'matriarch' && G.tr!.whole) unlock('whole');
    if (kind === 'matriarch' && G.tr!.pace >= 2) unlock('fastend');
    if (loop >= 1) unlock('prime');
    if (loop >= 2) unlock('omega');
  },
  /** the boss is down and the sector is clear */
  cleared() {
    if (!G.tr) return;
    if (endTally()) unlock('sweep');
    /* (after the percentage, which some of them ask for) */
    const g = endGoals();
    if (g.mains) unlock('mains');
    if (g.all) unlock('stars');
    if (!G.tr.hit) unlock('clean');
    for (const k of [125, 150, 200]) if (G.tr.pace * 100 >= k && G.tr.pace < 9) unlock(`fast${k}`);
    if (G.sector >= 4 && !G.tr.cp && !G.endless) unlock('iron');
  },
};

/* ---------- the unlock card ---------- */
const queue: Def[] = [];
let showing = false;
const CUP =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v4a5 5 0 0 1-10 0zM7 5H4v1a3 3 0 0 0 3 3M17 5h3v1a3 3 0 0 1-3 3M12 12v4M8 20h8M9 16h6l1 4H8z"/></svg>';

function toast(d: Def) {
  announceTrophy(`Trophy unlocked: ${d.name}, ${TIER_NAME[d.tier]}.`);
  queue.push(d);
  if (!showing) next();
}
function next() {
  const d = queue.shift(),
    el = $('#h-trophy');
  if (!d) {
    showing = false;
    el.hidden = true;
    return;
  }
  showing = true;
  el.className = `tier-${d.tier}`;
  el.innerHTML = `${CUP}<span><small>${TIER_NAME[d.tier]} trophy unlocked</small><b></b></span>`;
  el.querySelector('b')!.textContent = d.name;
  el.hidden = false;
  /* a rising chime, brighter for the better tiers */
  const top = { bronze: 880, silver: 1100, gold: 1320, platinum: 1760 }[d.tier];
  tone(top / 2, top / 2, 0.12, 'triangle', 0.08);
  tone(top * 0.75, top * 0.75, 0.12, 'triangle', 0.08, 0.1);
  tone(top, top, 0.35, 'triangle', 0.09, 0.2);
  /* (a little longer in the headset, where you may be looking the other way) */
  setTimeout(next, vr.on ? 5000 : 3400);
}

/* ---------- the trophy room (a list inside the menu card) ---------- */
export function trophyList(): HTMLElement {
  const ul = document.createElement('ul');
  ul.className = 'trophies tile-list';
  const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  /* (testing: ?earned=cameo shows one as earned, without saving it) */
  const show = import.meta.env.DEV ? new URLSearchParams(location.search).get('earned') : null;
  for (const t of TROPHIES) {
    const at = S.got[t.id] ?? (show === t.id ? Date.now() : undefined),
      li = document.createElement('li');
    li.className = `tile tier-${t.tier}${at ? ' got' : ''}`;
    const status = at
      ? `${TIER_NAME[t.tier]} · earned ${fmt.format(at)}`
      : `${TIER_NAME[t.tier]} · locked${t.stat ? ` · ${Math.min(S.stats[t.stat], t.need!).toLocaleString()} of ${t.need!.toLocaleString()}` : ''}`;
    li.innerHTML = `<span class="tile__lead">${CUP}</span><span class="tile__body"><b class="tile__title"></b><span class="goal tile__text"></span><small class="tile__text"></small></span>`;
    li.querySelector('b')!.textContent = t.secret && !at ? 'Secret trophy' : t.name;
    li.querySelector('.goal')!.textContent = !at ? (t.secret ? 'Keep your eyes open.' : t.goal) : t.note ? `${t.goal} ${t.note}` : t.goal;
    li.querySelector('small')!.textContent = status;
    ul.append(li);
  }
  return ul;
}
