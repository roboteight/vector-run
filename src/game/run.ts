/* Starting runs and sectors, and checkpoints (three to six gold gates a sector, and the start of the next sector once
   its boss is beaten; the latest survives a reload). */
import { $ } from '../dom';
import { artAt } from './artillery';
import { spdOf } from '../level/rules';
import { airOff } from './airfight';
import { BORDER } from './bossShape';
import type { BossKind } from '../types';
import { FLARES } from './flares';
import { clearHint } from '../ui/hints';
import { newTrack } from './trophies';
import { hideRevolver } from '../ui/revolver';
import { AMMO, ECOL, END, H, W, SPECIALS } from '../config';
import { level } from '../level/generate';
import { popText } from '../render/fx';
import { G, setG } from '../state';
import type { Checkpoint, Level } from '../types';
import { toastsOff } from '../ui/toasts';
import { radioOff } from '../ui/radio';
import { noSpecials } from './special';
import { maxShield } from './upgrades';
import { tourSector, tourSeed, waveIs } from './tour';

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
    const c: Checkpoint | null = JSON.parse(localStorage.getItem(CP_KEY) || localStorage.getItem('rail-shooter-checkpoint') || 'null');
    /* (one from past the end, before the game had one) */
    return c && c.sector > END ? null : c;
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

/** a dev link's setting (?boss=leviathan&cheat=unstoppable,armed), forgiving a second ? in place of & */
export const devParam = (k: string) => new URLSearchParams(location.search.replace(/\?/g, '&')).get(k);
/** dev only: the sector each of these links starts in, unless it names one */
const DEV_AT = { art: 5, convoy: 10, road: 5, valley: 11, slide: 2, orb: 8, krak: 11, crash: 5, bridge: 9, ocean: 12 };
/** dev only: the first wave of an enemy that no carrier's dogfight, nor the boss, nor the train would cut short */
const meetAt = (L: Level, k: string, any = false) =>
  L.waves.findIndex((w) => waveIs(w, k) && w.z > 150 && !(L.train && w.z > L.train.z - 350 && w.z < L.train.end + 200) && (any || (w.z < L.len - 500 && !L.carriers.some((c) => c > w.z - 500 && c < w.z + 350))));
/** dev only: the first seed from this one whose layout has everything the link asks for */
function devSeed(seed: number, n: number, sky: boolean) {
  const asks: [string, (L: Level) => unknown][] = [
    ['convoy', (L) => L.convoy && !L.convoy.br],
    ['bridge', (L) => L.convoy?.br],
    ['art', (L) => artAt(L, n, spdOf(n)) != null],
    ['road', (L) => L.city?.roads[0]],
    ['valley', (L) => L.hops?.some((h) => h.valley)],
    ['slide', (L) => L.slides?.[0]],
    ['train', (L) => L.train],
    ['meet', (L) => meetAt(L, devParam('meet')!) >= 0],
    ['crash', (L) => L.crash],
    ['krak', (L) => (L.kraks?.length ?? 0) > 1],
    ['orb', (L) => L.orbs?.some((o) => o.kind === 'chase')],
  ];
  const on = asks.filter(([k]) => devParam(k));
  if (!on.length) return seed;
  for (let i = 0; i < 150; i++) {
    const L = level(seed + i, n, sky);
    if (on.every(([, has]) => has(L))) return seed + i;
  }
  /* (some only ever turn up near the end) */
  const k = devParam('meet');
  if (k) for (let i = 0; i < 150; i++) if (meetAt(level(seed + i, n, sky), k, true) >= 0) return seed + i;
  popText(W / 2, H * 0.3, `Sector ${n} never has that: try another`, '#ffd23d', 6);
  return seed;
}
export function makeRun(
  seed: number,
  sector: number,
  score: number,
  shield: number,
  live: boolean,
  bombs = 1,
  tier = 1,
  sky = false,
) {
  const first = sector === 1;
  /* dev only: ?mk=3 starts a fresh run with that Mark of cannon, for looking at the models */
  if (import.meta.env.DEV && tier === 1) {
    const mk = Number(devParam('mk'));
    if (mk >= 2 && mk <= 4) tier = mk;
  }
  /* dev only: ?boss=ironclad starts a fresh run in that boss's sector, a few seconds before the fight */
  const devBoss = import.meta.env.DEV && sector === 1 ? devParam('boss') : null,
    bi = devBoss ? BORDER.indexOf(devBoss as BossKind) : -1;
  /* (and &prime=1 for its Prime version) */
  if (bi >= 0) sector = bi + 1 + (devParam('prime') ? BORDER.length : 0);
  /* dev only: ?sector=7 starts a fresh run at the start of that sector */
  const devSector = import.meta.env.DEV && sector === 1 ? Number(devParam('sector')) : 0;
  if (devSector >= 1 && devSector <= 99) sector = Math.floor(devSector);
  else if (import.meta.env.DEV && sector === 1 && devParam('train')) sector = 2;
  else if (import.meta.env.DEV && sector === 1 && devParam('city')) sector = 5;
  else if (import.meta.env.DEV && sector === 1) sector = Number(Object.entries(DEV_AT).find(([k]) => devParam(k))?.[1] ?? 1);
  /* dev only: ?free=1 goes through whatever isn't ticked on the play-anything page yet */
  if (import.meta.env.DEV && first && live && !sky && devParam('free')) {
    sector = tourSector(0);
    seed = tourSeed(seed, sector);
  }
  /* dev only: a link that asks for something always gets a layout that has it */
  if (import.meta.env.DEV && first) seed = devSeed(seed, sector, sky || devParam('dogfight') != null);
  clearHint();
  hideRevolver();
  setG({
    /* (dev only: a ?dogfight= link always gets the open layout too) */
    sky: sky || (import.meta.env.DEV && devParam('dogfight') != null),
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
  /* dev only: ?train=1 starts a few seconds before the armoured train (in sector 2, or with &sector=) */
  if (import.meta.env.DEV && devParam('train') && G.L.train && sector === (devSector || 2)) {
    G.z = G.L.train.z - G.v * 3;
    const i = G.L.waves.findIndex((w) => w.z > G.z + 30);
    G.wi = i < 0 ? G.L.waves.length : i;
  }
  /* dev only: ?city=1 starts a city sector (5; or &sector=7 or 10) at the beginning of its streets */
  if (import.meta.env.DEV && devParam('city')) {
    /* (&hop=1: just before the rail first crosses to another street) */
    const q = G.L.zones.find((q) => q.b === 'city' && q.z0 < G.L.len),
      hop = devParam('hop') ? G.L.hops?.[0] : null;
    if (hop || (q && q.z0 > 60)) {
      G.z = hop ? hop.z - G.v * 3 : q!.z0 - 60;
      G.wi = Math.max(0, G.L.waves.findIndex((w) => w.z > G.z + 30));
    }
  }
  /* dev only: ?convoy=1 starts just before the supply convoy; ?road=1 (&city sector) just before the first roadblock */
  /* dev only: ?meet=dragon starts just before the first of that enemy (warden, grub, wisp, orb, worm, dragon, eel...) */
  const meet = import.meta.env.DEV ? devParam('meet') : null;
  if (meet && live && first) {
    const near = meetAt(G.L, meet),
      i = near < 0 ? meetAt(G.L, meet, true) : near;
    if (i >= 0) {
      G.z = Math.max(0, G.L.waves[i].z - 130);
      /* (what you came for is the first to come) */
      G.wi = i;
    }
  }
  /* dev only: ?ocean=1 starts just short of the sea */
  if (import.meta.env.DEV && devParam('ocean') && G.L.sea) {
    G.z = G.L.sea.z0 - G.v * 3;
    G.wi = Math.max(0, G.L.waves.findIndex((w) => w.z > G.z + 30));
  }
  /* dev only: ?bridge=1 starts just before the suspension bridge and its convoy */
  if (import.meta.env.DEV && devParam('bridge') && G.L.convoy?.br) {
    G.z = G.L.convoy.br.z0 - G.v * 3;
    G.wi = Math.max(0, G.L.waves.findIndex((w) => w.z > G.z + 30));
  }
  if (import.meta.env.DEV && ((devParam('convoy') && G.L.convoy) || (devParam('road') && G.L.city?.roads[0]))) {
    G.z = devParam('convoy') ? G.L.convoy!.z - G.v * 2 : G.L.city!.roads[0].z - G.v * 6;
    G.wi = Math.max(0, G.L.waves.findIndex((w) => w.z > G.z + 30));
  }
  /* dev only: ?art=1 starts just before the friendly artillery joins you */
  if (import.meta.env.DEV && devParam('art')) {
    const z = artAt(G.L, G.sector, G.v);
    if (z != null) {
      G.z = z - G.v * 2;
      G.wi = Math.max(0, G.L.waves.findIndex((w) => w.z > G.z + 30));
    }
  }
  /* dev only: ?orb=1 starts just before the first time the Gyre rolls past close to you (?orb=far: far off) */
  if (import.meta.env.DEV && devParam('orb')) {
    const o = G.L.orbs?.find((q) => q.kind === (devParam('orb') === 'far' ? 'far' : 'chase'));
    if (o) {
      for (const q of G.L.orbs!) if (q.z < o.z) q.done = 1;
      G.z = o.z - G.v * 2;
      G.wi = Math.max(0, G.L.waves.findIndex((w) => w.z > G.z + 30));
    }
  }
  /* dev only: ?krak=1 starts just before the Kraken's shadow first goes by (?krak=smash: before it comes up) */
  if (import.meta.env.DEV && devParam('krak')) {
    const o = devParam('krak') === 'smash' ? G.L.kraks?.at(-1) : G.L.kraks?.[0];
    if (o) {
      for (const q of G.L.kraks!) if (q.z < o.z) q.done = 1;
      G.z = o.z - G.v * 2;
      G.wi = Math.max(0, G.L.waves.findIndex((w) => w.z > G.z + 30));
    }
  }
  /* dev only: ?widow=1 starts just before the Widow comes into sight (with ?sector=3; ?march=1, the Bastion; ?rise=1, the Leviathan) */
  if (import.meta.env.DEV && (devParam('widow') || devParam('iron') || devParam('march') || devParam('rise'))) {
    G.z = Math.max(G.z, G.L.len - G.v * 22);
    G.wi = Math.max(0, G.L.waves.findIndex((w) => w.z > G.z + 30));
  }
  /* dev only: ?crash=1 starts a few seconds before the airliner comes over */
  if (import.meta.env.DEV && devParam('crash') && G.L.crash) {
    G.z = G.L.crash.z - G.v * 4;
    G.wi = Math.max(0, G.L.waves.findIndex((w) => w.z > G.z + 30));
  }
  /* dev only: ?slide=1 starts just before the first rockslide */
  if (import.meta.env.DEV && devParam('slide') && G.L.slides?.[0]) {
    G.z = G.L.slides[0].z - G.v * 6;
    G.wi = Math.max(0, G.L.waves.findIndex((w) => w.z > G.z + 30));
  }
  /* dev only: ?valley=1 starts just before the first crossing between valleys (try &sector=2) */
  if (import.meta.env.DEV && devParam('valley')) {
    const h = G.L.hops?.find((q) => q.valley);
    if (h) {
      G.z = h.z - G.v * 4;
      G.wi = Math.max(0, G.L.waves.findIndex((w) => w.z > G.z + 30));
    }
  }
  if (bi >= 0) {
    /* (&mid=1: just before a mid-sector attack instead) */
    const m = G.L.mid && devParam('mid') ? G.L.mid.z - G.v * 4 : 0;
    G.z = m || G.L.len - G.v * 4;
    G.wi = m ? G.L.waves.findIndex((w) => w.z > m + 30) : G.L.waves.length;
    if (G.wi < 0) G.wi = G.L.waves.length;
  }
}

/** build the current sector's level; each sector is 10% faster, up to 2.2×, and starts with at least 2 novas */
export function enter(L: Level = level(G.seed, G.sector, G.sky)) {
  Object.assign(G, {
    L,
    fin: null,
    z: 0,
    wi: 0,
    packs: [],
    pi: 0,
    sideZ: 260 + Math.random() * 200,
    midDone: 0,
    train: null,
    trainDone: 0,
    art: null,
    siege: null,
    artDone: 0,
    sideT: 5,
    en: [],
    bul: [],
    fx: [],
    bo: [],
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
  G.traf = null;
  G.duck = null;
  G.cueB = false;
  G.lift = 0;
  G.dy = 0;
  G.flo = [0, 0];
  if (G.tr) G.tr.hit = false;
  G.ms = [];
  G.lz = 0;
  G.jet = null;
  G.heat = G.lock = G.rest = 0;
  G.cave = null;
  G.sat = null;
  G.rise = null;
  G.enter = null;
  G.dive = null;
  G.lean = 0;
  G.brl = null;
  G.brlCool = 0;
  G.wing = null;
  G.dog = null;
  G.con = null;
  G.esc = null;
  G.orb = null;
  G.kr = null;
  G.wid = null;
  G.wrk = null;
  G.flee = null;
  $('#hud').style.opacity = '';
  G.lost = 0;
  G.ease = 1;
  G.fit = 0;
  G.dkz = 0;
  G.dkt = 1.2;
  G.dkSaid = 0;
  G.slip = 0;
  G.stay = null;
  G.orbSide = undefined;
  G.crash = null;
  /* (cannons, ammo, specials, running power-ups and spare strikes all come with you) */
  G.sats = Math.max(1, G.sats);
  radioOff();
  toastsOff();
  airOff();
  G.df = 0;
  G.de = 1;
}

/** everything a checkpoint banks besides its place: score, cannons, every kind of ammo, and the lasting cheats */
export const gear = () => ({
  score: G.score,
  bombs: G.bombs,
  sp: { ...G.sp },
  up: { ...G.up },
  tier: G.tier,
  ammo: G.ammo,
  air: G.air,
  airK: G.airK,
  sats: G.sats,
  unstop: !!G.unstop,
  loaded: !!G.loaded,
  helped: !!G.helped,
  cheat: !!G.tr?.cheat,
});

/** the boss is down: the start of the next sector becomes the checkpoint, so dying there never means
    fighting that boss again */
export function sectorCp() {
  G.cp = {
    seed: G.seed,
    sector: G.sector + 1,
    ...gear(),
    z: 0,
    n: 0,
    of: 0,
    boss: false,
    start: true,
  };
  saveCp(G.cp);
}

/** what to call a checkpoint in menus and messages */
export const cpName = (c: Checkpoint) =>
  c.start ? `the start of sector ${c.sector}` : c.boss ? 'the checkpoint before the boss' : `checkpoint ${c.n}`;

/** a checkpoint without the cheats it was saved with. Unlimited ammo takes its guns and specials with it */
export const uncheated = (c: Checkpoint): Checkpoint => ({
  ...c,
  unstop: false,
  loaded: false,
  helped: false,
  ...(c.loaded ? { tier: 1, ammo: 0, sp: noSpecials(), sats: 1, bombs: Math.min(1, c.bombs ?? 1) } : {}),
});
/** restart at a checkpoint with the score, cannons, ammo and novas from when it was passed, with every shield */
export function fromCp(c: Checkpoint) {
  makeRun(c.seed, c.sector, c.score, 5, true, c.bombs ?? 1, c.tier || 1);
  G.up = { ...c.up };
  G.ammo = c.ammo ?? G.ammo;
  G.air = c.air ?? 0;
  G.airK = c.airK ?? 0;
  G.sats = c.sats ?? 1;
  G.unstop = c.unstop;
  G.loaded = c.loaded;
  G.helped = c.helped;
  G.shield = maxShield();
  if (c.sp) {
    G.sp = { ...noSpecials(), ...c.sp };
    G.ssel = SPECIALS.find((k) => G.sp[k] > 0) ?? null;
  }
  G.cp = c;
  /* a retry doesn't count toward Iron run, and the sector so far doesn't count toward Untouchable */
  G.tr = { ...G.tr!, cp: true, hit: true, cheat: !!c.cheat };
  G.z = c.z;
  /* (a checkpoint saved when this sector was laid out differently: the nearest one there is now) */
  if (!c.start && !G.L.flags.some((f) => f.z === c.z)) {
    const near = c.boss ? G.L.flags[G.L.flags.length - 1] : [...G.L.flags].sort((a, b) => Math.abs(a.z - c.z) - Math.abs(b.z - c.z))[0];
    c = { ...c, z: near.z, n: near.n, of: G.L.nflags, boss: near.boss };
    G.cp = c;
    G.z = c.z;
  }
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
