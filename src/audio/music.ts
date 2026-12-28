/* An original retro "glory metal" soundtrack, synthesised live in the style of 1980s heroic power metal:
   galloping double-tracked rhythm guitars over heroic chord changes, twin lead guitars playing a harmonised
   melody a third apart (with vibrato and a slap of echo), bass, and drums with a big gated snare. One anthem per
   sector colour, a little faster each sector; bosses get their own faster, darker riff in the harmonic minor,
   with double-kick sixteenths, a snare on every off-beat and a screaming lead.

   Everything is written as four bars of sixteenth notes (64 steps):
   - rhythm guitar, one bar repeated: 'p' a palm-muted chug, 'o' an open power chord left to ring, '-' holds,
     '.' rests. Each bar plays on that bar's chord root.
   - lead: one character a sixteenth across all four bars: a scale step ('0' is the low E, then up the scale:
     '0'-'9', then 'a'-'e' higher still), '-' holds, '.' rests. The twin plays two scale steps higher.
   - drums, one bar repeated: k kick, s snare, h hi-hat. */
import { S } from '../settings';
import { G, mode } from '../state';
import { AC, ac, speakers } from './sfx';
import { throughPause, tracksFallback, tracksInit, tracksVolume } from './tracks';

interface Tune {
  bpm: number;
  /** each bar's chord root, in semitones from E */
  roots: [number, number, number, number];
  gtr: string;
  lead: string;
  /** the scale the lead walks: semitones from E for each step */
  scale: number[];
  k: string;
  s: string;
  h: string;
  /** a crash cymbal every n bars */
  crash: number;
}
type Style = 0 | 1 | 2 | 3 | 'boss';

/** E natural minor, and E harmonic minor (its raised seventh, D#, gives the boss its menace) */
const MINOR = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19, 20, 22, 24, 26, 27];
const HARM = [0, 2, 3, 5, 7, 8, 11, 12, 14, 15, 17, 19, 20, 23, 24, 26, 27];
/** the classic gallop: an eighth and two sixteenths, over and over */
const GALLOP = 'p-ppp-ppp-ppp-pp';

const TUNE: Record<Style, Tune> = {
  /* Crimson: "Ride to Glory", a galloping charge. E minor, C, D, E minor */
  0: {
    bpm: 168,
    roots: [0, -4, -2, 0],
    gtr: GALLOP,
    lead: '7---6-7-4---2-4-' + '5---4-5-2---0-2-' + '6---5-6-3---1-3-' + '7-6-5-4-5---4---',
    scale: MINOR,
    k: 'k-kkk-kkk-kkk-kk',
    s: '----s-------s---',
    h: 'h-h-h-h-h-h-h-h-',
    crash: 4,
  },
  /* Cobalt: "Banners in the Sky", a mid-tempo anthem. E minor, G, D, A */
  1: {
    bpm: 138,
    roots: [0, 3, -2, 5],
    gtr: 'o--p-p-po--p-p-p',
    lead: '4---4-5-6-----5-' + '4---6---7-----6-' + '5---5-4-3-----1-' + '2---3---4-------',
    scale: MINOR,
    k: 'k--k-k--k--k-k--',
    s: '----s-------s---',
    h: 'h-h-h-h-h-h-h-h-',
    crash: 2,
  },
  /* Amber: "Steel Horizon", flat-out speed metal. E minor, D, C, and the heroic B major turn */
  2: {
    bpm: 184,
    roots: [0, -2, -4, -5],
    gtr: GALLOP,
    lead: '0123432101234565' + '6543234565432123' + '5432123432101234' + '4-3-4-6-7-------',
    scale: MINOR,
    k: 'kkkkkkkkkkkkkkkk',
    s: '----s-------s---',
    h: 'h-h-h-h-h-h-h-h-',
    crash: 4,
  },
  /* Silver: "The Last Stand", slow and epic, chords left ringing. E minor, C, G, D */
  3: {
    bpm: 100,
    roots: [0, -4, 3, -2],
    gtr: 'o-------o---p-p-',
    lead: '7-------6---5---' + '4-------2---4---' + '5-------4---2---' + '3-------1---3---',
    scale: MINOR,
    k: 'k-----k-k-------',
    s: '--------s-------',
    h: 'h---h---h---h---',
    crash: 2,
  },
  /* the boss: "Throne of Ruin", fast and dark in the harmonic minor, rising a half step and falling back */
  boss: {
    bpm: 196,
    roots: [0, 1, 0, -1],
    gtr: 'pppppppoppppppp-',
    lead: '7.7.8.7.6.5.6.4.' + '7.7.8.7.9.8.7.6.' + 'a-9-8-7-6-5-4-6-' + '7-------........',
    scale: HARM,
    k: 'kkkkkkkkkkkkkkkk',
    s: '--s---s---s---s-',
    h: 'hhhhhhhhhhhhhhhh',
    crash: 1,
  },
};
/** the low E: the rhythm guitar's bottom string */
const E2 = 82.41;

interface Mu {
  bus: GainNode;
  gIn: GainNode;
  lp: BiquadFilterNode;
  bIn: GainNode;
  dOut: GainNode;
  /** the twin leads: left and right, each through its own drive, sharing an echo */
  lIn: [GainNode, GainNode];
  nb: AudioBuffer;
  next: number;
  step: number;
  style: Style | null;
  dt: number;
  on: boolean;
}
export let MU: Mu | null = null;

/* (the synthesised score only plays when the recorded soundtrack can't: offline before a track was heard) */
const musicOn = () => S.music && (mode === 'play' || !!G?.cut || throughPause()) && G && G.live && tracksFallback();
export const muVol = () => S.mvol * 0.55;

const driveCurve = (k: number) => {
  const c = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) c[i] = Math.tanh((i / 511.5 - 1) * k) * 0.9;
  return c;
};

/** Build the guitar, lead, bass and drum chains once, then start the scheduler. */
export function muInit() {
  const a = ac();
  tracksInit();
  if (!a || MU) return MU;
  const bus = a.createGain(),
    comp = a.createDynamicsCompressor();
  bus.gain.value = 0;
  bus.connect(comp);
  comp.connect(speakers(a));
  const curve = driveCurve(9);
  /* rhythm guitar: drive into a waveshaper, then a cabinet-style filter stack, double-tracked left and right */
  const gIn = a.createGain(),
    ws = a.createWaveShaper(),
    hp = a.createBiquadFilter(),
    lp = a.createBiquadFilter(),
    mid = a.createBiquadFilter(),
    cab = a.createBiquadFilter(),
    gOut = a.createGain();
  ws.curve = curve;
  ws.oversample = '4x';
  hp.type = 'highpass';
  hp.frequency.value = 90;
  lp.type = 'lowpass';
  lp.frequency.value = 900;
  mid.type = 'peaking';
  mid.frequency.value = 650;
  mid.gain.value = -7;
  mid.Q.value = 0.9;
  cab.type = 'lowpass';
  cab.frequency.value = 5200;
  gOut.gain.value = 0.2;
  gIn.connect(ws);
  ws.connect(hp);
  hp.connect(lp);
  lp.connect(mid);
  mid.connect(cab);
  cab.connect(gOut);
  const pl = a.createStereoPanner(),
    pr = a.createStereoPanner(),
    dl = a.createDelay();
  pl.pan.value = -0.65;
  pr.pan.value = 0.65;
  dl.delayTime.value = 0.014;
  gOut.connect(pl);
  gOut.connect(dl);
  dl.connect(pr);
  pl.connect(bus);
  pr.connect(bus);
  /* the twin leads: a singing, less fuzzy drive with a mid boost, panned apart, and an echo behind them */
  const echo = a.createDelay(1),
    fb = a.createGain(),
    eOut = a.createGain();
  echo.delayTime.value = 0.27;
  fb.gain.value = 0.28;
  eOut.gain.value = 0.22;
  echo.connect(fb);
  fb.connect(echo);
  echo.connect(eOut);
  eOut.connect(bus);
  const lIn = ([-0.45, 0.45] as const).map((pan) => {
    const i = a.createGain(),
      w = a.createWaveShaper(),
      boost = a.createBiquadFilter(),
      top = a.createBiquadFilter(),
      o = a.createGain(),
      p = a.createStereoPanner();
    w.curve = driveCurve(4);
    w.oversample = '4x';
    boost.type = 'peaking';
    boost.frequency.value = 1400;
    boost.gain.value = 6;
    top.type = 'lowpass';
    top.frequency.value = 4200;
    o.gain.value = 0.085;
    p.pan.value = pan;
    i.connect(w);
    w.connect(boost);
    boost.connect(top);
    top.connect(o);
    o.connect(p);
    p.connect(bus);
    o.connect(echo);
    return i;
  }) as [GainNode, GainNode];
  /* bass */
  const bIn = a.createGain(),
    bws = a.createWaveShaper(),
    blp = a.createBiquadFilter();
  bws.curve = curve.map((v) => v * 0.6);
  blp.type = 'lowpass';
  blp.frequency.value = 420;
  bIn.gain.value = 0.3;
  bIn.connect(bws);
  bws.connect(blp);
  blp.connect(bus);
  /* drums */
  const dOut = a.createGain();
  dOut.gain.value = 0.55;
  dOut.connect(bus);
  const nb = a.createBuffer(1, a.sampleRate, a.sampleRate),
    nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  MU = { bus, gIn, lp, bIn, dOut, lIn, nb, next: a.currentTime + 0.1, step: 0, style: null, dt: 0.1, on: false };
  setInterval(muTick, 25);
  return MU;
}

/** Apply the volume slider straight away while music is playing. */
export function muSetVolume() {
  tracksVolume();
  if (MU && MU.on && AC) MU.bus.gain.setTargetAtTime(muVol(), AC.currentTime, 0.05);
}

function env(g: GainNode, t: number, peak: number, att: number, dec: number) {
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + att);
  g.gain.exponentialRampToValueAtTime(0.0008, t + att + dec);
}
function noiseHit(mu: Mu, t: number, type: BiquadFilterType, freq: number, q: number, peak: number, dec: number) {
  const a = AC!,
    src = a.createBufferSource(),
    f = a.createBiquadFilter(),
    g = a.createGain();
  src.buffer = mu.nb;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  src.connect(f);
  f.connect(g);
  g.connect(mu.dOut);
  env(g, t, peak, 0.002, dec);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dec + 0.05);
}
function kick(mu: Mu, t: number, soft: boolean) {
  const a = AC!,
    o = a.createOscillator(),
    g = a.createGain();
  o.frequency.setValueAtTime(170, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.08);
  o.connect(g);
  g.connect(mu.dOut);
  /* (a run of double-kick sixteenths is tighter and quieter than a single kick) */
  env(g, t, soft ? 0.7 : 1, 0.002, soft ? 0.12 : 0.24);
  o.start(t);
  o.stop(t + 0.3);
  noiseHit(mu, t, 'highpass', 3000, 0.7, 0.18, 0.012);
}
/** the big 1980s snare: a crack, then a burst of noise cut off short, like a gated room */
function snare(mu: Mu, t: number) {
  const a = AC!,
    o = a.createOscillator(),
    g = a.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(220, t);
  o.frequency.exponentialRampToValueAtTime(165, t + 0.06);
  o.connect(g);
  g.connect(mu.dOut);
  env(g, t, 0.35, 0.002, 0.08);
  o.start(t);
  o.stop(t + 0.12);
  noiseHit(mu, t, 'bandpass', 1900, 0.7, 0.75, 0.12);
  /* the gated tail: held level, then shut */
  const src = a.createBufferSource(),
    f = a.createBiquadFilter(),
    tg = a.createGain();
  src.buffer = mu.nb;
  f.type = 'bandpass';
  f.frequency.value = 2600;
  f.Q.value = 0.5;
  src.connect(f);
  f.connect(tg);
  tg.connect(mu.dOut);
  tg.gain.setValueAtTime(0, t);
  tg.gain.linearRampToValueAtTime(0.22, t + 0.01);
  tg.gain.setValueAtTime(0.2, t + 0.16);
  tg.gain.linearRampToValueAtTime(0, t + 0.19);
  src.start(t, Math.random() * 0.5);
  src.stop(t + 0.22);
}
/** One rhythm guitar hit (root, fifth and octave saws) plus the bass an octave down. */
function guitar(mu: Mu, t: number, semi: number, open: boolean, dur: number) {
  const a = AC!,
    f = E2 * Math.pow(2, semi / 12),
    g = a.createGain();
  g.connect(mu.gIn);
  for (const [m, d] of [
    [1, -8],
    [1, 7],
    [1.4983, 0],
    [2, 4],
  ]) {
    const o = a.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f * m;
    o.detune.value = d;
    o.connect(g);
    o.start(t);
    o.stop(t + (open ? dur : 0.13) + 0.05);
  }
  env(g, t, 0.32, 0.003, open ? dur : 0.1);
  mu.lp.frequency.setValueAtTime(open ? 3300 : 720, t);
  const b = a.createOscillator(),
    bg = a.createGain();
  b.type = 'sawtooth';
  b.frequency.value = f / 2;
  b.connect(bg);
  bg.connect(mu.bIn);
  env(bg, t, 0.9, 0.004, open ? dur : 0.12);
  b.start(t);
  b.stop(t + (open ? dur : 0.14) + 0.05);
}
/** One lead note, held for dur: a pair of slightly detuned saws, with vibrato swelling in on long notes */
function lead(mu: Mu, side: 0 | 1, t: number, semi: number, dur: number) {
  const a = AC!,
    f = E2 * 4 * Math.pow(2, semi / 12),
    g = a.createGain(),
    vib = a.createOscillator(),
    vd = a.createGain();
  g.connect(mu.lIn[side]);
  vib.frequency.value = 5.6;
  vd.gain.setValueAtTime(0, t);
  if (dur > 0.25) vd.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(dur, 0.5));
  vib.connect(vd);
  for (const d of side ? [6, -4] : [-6, 4]) {
    const o = a.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    o.detune.value = d;
    vd.connect(o.frequency);
    o.connect(g);
    o.start(t);
    o.stop(t + dur + 0.08);
  }
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.5, t + 0.008);
  g.gain.setValueAtTime(0.42, t + Math.max(0.01, dur - 0.04));
  g.gain.linearRampToValueAtTime(0, t + dur + 0.04);
  vib.start(t);
  vib.stop(t + dur + 0.08);
}
/** a lead character's scale step, or -1 for none */
const stepOf = (c: string) => (c >= '0' && c <= '9' ? +c : c >= 'a' && c <= 'e' ? c.charCodeAt(0) - 87 : -1);

const muStyle = (): Style => (G.boss && G.boss.phase !== 'die' ? 'boss' : (((G.sector - 1) % 4) as Style));

/** Lookahead scheduler: queue every step due in the next 0.16 s. Style changes wait for the next bar. */
function muTick() {
  const a = AC,
    mu = MU;
  if (!mu || !a) return;
  const want = musicOn();
  if (want !== mu.on) {
    mu.on = want;
    const t = a.currentTime;
    mu.bus.gain.cancelScheduledValues(t);
    mu.bus.gain.setTargetAtTime(want ? muVol() : 0, t, want ? 0.15 : 0.08);
    if (want) {
      mu.next = t + 0.08;
      mu.step = 0;
      mu.style = null;
    }
  }
  if (!want) return;
  while (mu.next < a.currentTime + 0.16) {
    const t = mu.next;
    if (mu.step % 16 === 0) {
      /* a new bar: a boss arriving (or beaten) switches the tune here, from its first bar */
      const w = muStyle();
      if (w !== mu.style) {
        mu.style = w;
        mu.step = 0;
      }
      const R = TUNE[mu.style];
      mu.dt = 60 / (R.bpm * Math.min(1.25, 1 + (G.sector - 1) * 0.02)) / 4;
      if ((mu.step / 16) % R.crash === 0) noiseHit(mu, t, 'highpass', 4500, 0.5, 0.32, 1.1);
    }
    const R = TUNE[mu.style!],
      i: number = mu.step,
      bar = Math.floor(i / 16),
      j = i % 16,
      ch = R.gtr[j];
    /* rhythm guitar, on this bar's root */
    if (ch === 'p' || ch === 'o') {
      let n = 1;
      while (j + n < 16 && R.gtr[j + n] === '-') n++;
      guitar(mu, t, R.roots[bar], ch === 'o', ch === 'o' ? mu.dt * n * 0.95 : 0.1);
    }
    /* the twin leads: the melody, and the harmony two scale steps above it */
    const s = stepOf(R.lead[i]);
    if (s >= 0) {
      let n = 1;
      while (i + n < 64 && R.lead[i + n] === '-') n++;
      const dur = mu.dt * n * 0.92,
        sc = R.scale;
      lead(mu, 0, t, sc[Math.min(sc.length - 1, s)], dur);
      lead(mu, 1, t, sc[Math.min(sc.length - 1, s + 2)], dur);
    }
    if (R.k[j] === 'k') kick(mu, t, R.k === 'kkkkkkkkkkkkkkkk');
    if (R.s[j] === 's') snare(mu, t);
    if (R.h[j] === 'h') noiseHit(mu, t, 'highpass', 7800, 0.7, 0.12, j % 4 ? 0.03 : 0.06);
    mu.next += mu.dt;
    mu.step = (mu.step + 1) % 64;
  }
}
