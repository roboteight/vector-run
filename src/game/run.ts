/* Starting runs and sectors, and checkpoints (three gold gates per sector, and the start of the next sector once
   its boss is beaten; the latest survives a reload). */
import { FLARES } from './flares';
import { clearHint } from '../ui/hints';
import { newTrack } from './trophies';
import { hideRevolver } from '../ui/revolver';
import { AMMO, ECOL, H, W, SPECIALS } from '../config';
import { level } from '../level/generate';
import { popText } from '../render/fx';
import { G, setG } from '../state';
import type { Checkpoint } from '../types';
import { radioOff } from '../ui/radio';
import { noSpecials } from './special';

const CP_KEY = 'vector-run-checkpoint';
export const saveCp = (c: Checkpoint) => {
  try {
    localStorage.setItem(CP_KEY, JSON.stringify(c));
  } catch {
    /* storage blocked */
  }
};
export const loadCp = (): Checkpoint | null => {
  try {
    return JSON.parse(localStorage.getItem(CP_KEY) || localStorage.getItem('rail-shooter-checkpoint') || 'null');
  } catch {
    return null;
  }
};
export const clearCp = () => {
  try {
    localStorage.removeItem(CP_KEY);
    localStorage.removeItem('rail-shooter-checkpoint');
  } catch {
    /* storage blocked */
  }
};

export function makeRun(
  seed: number,
  sector: number,
  score: number,
  shield: number,
  live: boolean,
  bombs = 1,
  tier = 1,
) {
  /* dev only: ?mk=3 starts a fresh run with that Mark of cannon, for looking at the models */
  if (import.meta.env.DEV && tier === 1) {
    const mk = Number(new URLSearchParams(location.search).get('mk'));
    if (mk >= 2 && mk <= 4) tier = mk;
  }
  /* dev only: ?sector=7 starts a fresh run at the start of that sector */
  const devSector = import.meta.env.DEV && sector === 1 ? Number(new URLSearchParams(location.search).get('sector')) : 0;
  if (devSector >= 1 && devSector <= 99) sector = Math.floor(devSector);
  clearHint();
  hideRevolver();
  setG({
    seed,
    sector,
    score,
    shield,
    live,
    bombs,
    nc: 0,
    sp: noSpecials(),
    ssel: null,
    ms: [],
    lz: 0,
    df: 0,
    de: 1,
    dhit: 0,
    tier,
    ammo: AMMO[tier] || 0,
    chg: 0,
    roll: 0,
    shx: 0,
    shy: 0,
    rec: [0, 0],
    side: 0,
    dust: Array.from({ length: 70 }, () => ({
      x: (Math.random() - 0.5) * 30,
      y: (Math.random() - 0.5) * 18,
      z: 5 + Math.random() * 120,
    })),
    mz: [[[W / 2 - 110, H - 70]], [[W / 2 + 110, H - 70]]],
    dodge: 0,
    tdir: 0,
    dhold: 0,
    sh: {},
    off: 0,
    dx: 0,
    droll: 0,
    /* replaced by enter() */
    L: null!,
    z: 0,
    packs: [],
    wi: 0,
    en: [],
    bul: [],
    fx: [],
    bo: [],
    pw: { spread: 0, rapid: 0, inv: 0, mag: 0 },
    inv: 0,
    hurt: 0,
    shake: 0,
    combo: 0,
    ct: 0,
    boss: null,
    arena: 0,
    zb: null,
    sats: 1,
    air: 0,
    airK: 0,
    v: 0,
    tr: newTrack(),
  });
  enter();
}

/** build the current sector's level; each sector is 10% faster, up to 2.2×, and starts with at least 2 novas */
export function enter() {
  Object.assign(G, {
    L: level(G.seed, G.sector),
    z: 0,
    wi: 0,
    packs: [],
    pi: 0,
    sideZ: 260 + Math.random() * 200,
    sideT: 5,
    en: [],
    bul: [],
    fx: [],
    bo: [],
    pw: { spread: 0, rapid: 0, inv: 0, mag: 0 },
    inv: 0,
    hurt: 0,
    shake: 0,
    combo: 0,
    ct: 0,
    boss: null,
    arena: 0,
    zb: null,
    v: 30 * Math.min(2.2, 1 + (G.sector - 1) * 0.1),
  });
  G.bombs = Math.max(G.bombs, 2);
  /* a fresh load of decoy flares each sector */
  G.flares = FLARES;
  G.fl = [];
  G.flCool = 0;
  G.fk = 0;
  G.fkHeld = 0;
  G.clFor = null;
  G.lift = 0;
  G.dy = 0;
  if (G.tr) G.tr.hit = false;
  G.ms = [];
  G.lz = 0;
  G.cave = null;
  G.sat = null;
  G.chest = null;
  G.rise = null;
  G.enter = null;
  G.lean = 0;
  G.brl = null;
  G.brlCool = 0;
  G.wing = null;
  G.dog = null;
  G.sats = 1;
  radioOff();
  G.df = 0;
  G.de = 1;
}

/** the boss is down: the start of the next sector becomes the checkpoint, so dying there never means
    fighting that boss again */
export function sectorCp() {
  G.cp = {
    seed: G.seed,
    sector: G.sector + 1,
    score: G.score,
    bombs: G.bombs,
    sp: { ...G.sp },
    tier: G.tier,
    ammo: G.ammo,
    z: 0,
    n: 0,
    of: 0,
    boss: false,
    start: true,
    air: G.air,
    airK: G.airK,
  };
  saveCp(G.cp);
}

/** what to call a checkpoint in menus and messages */
export const cpName = (c: Checkpoint) =>
  c.start ? `the start of sector ${c.sector}` : c.boss ? 'the checkpoint before the boss' : `checkpoint ${c.n}`;

/** restart at a checkpoint with the score, cannons, ammo and novas from when it was passed, plus 3 shields */
export function fromCp(c: Checkpoint) {
  makeRun(c.seed, c.sector, c.score, 3, true, c.bombs ?? 1, c.tier || 1);
  G.ammo = c.ammo ?? G.ammo;
  G.air = c.air ?? 0;
  G.airK = c.airK ?? 0;
  if (c.sp) {
    G.sp = { ...noSpecials(), ...c.sp };
    G.ssel = SPECIALS.find((k) => G.sp[k] > 0) ?? null;
  }
  G.cp = c;
  /* a retry doesn't count toward Iron run, and the sector so far doesn't count toward Untouchable */
  G.tr = { ...G.tr!, cp: true, hit: true };
  G.z = c.z;
  /* a sector start replays the whole sector from its first wave */
  if (!c.start) {
    for (const f of G.L.flags) if (f.z <= c.z) f.hit = 1;
    for (const s of G.L.secrets) if (s.z <= c.z + 10) s.done = 1;
    const wi = G.L.waves.findIndex((w) => w.z > c.z + 50);
    G.wi = wi < 0 ? G.L.waves.length : wi;
    /* (care packages before here have been and gone) */
    const pi = G.L.drops.findIndex((z) => z > c.z);
    G.pi = pi < 0 ? G.L.drops.length : pi;
  }
  popText(
    W / 2,
    H * 0.2,
    c.start ? `Sector ${c.sector}` : c.boss ? 'Back at the boss' : `Checkpoint ${c.n} of ${c.of || 3}`,
    ECOL.pu,
    1.6,
  );
}
