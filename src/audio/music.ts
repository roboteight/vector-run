/* An original metal soundtrack synthesised live: distorted double-tracked guitar, bass and drums.
   One riff per sector colour, a little faster each sector; bosses get their own blast-beat riff. */
import { S } from '../settings';
import { G, mode } from '../state';
import { AC, ac } from './sfx';

interface Riff {
  bpm: number;
  /** 32 steps: a–h ring out as power chords, digits are palm-muted chugs, '-' holds */
  g: string;
  k: string;
  s: string;
  h: string;
}
type Style = 0 | 1 | 2 | 3 | 'boss';
const RIFF: Record<Style, Riff> = {
  0: {
    bpm: 150,
    g: '0-000-000-00c-b-0-000-00e--d--c-',
    k: 'k-k-k-k-k-k-k-k-',
    s: '----s-------s---',
    h: 'h-h-h-h-h-h-h-h-',
  },
  1: {
    bpm: 132,
    g: 'a--0-0a--0-0a-0-f--0-0e--0-0d-c-',
    k: 'k--k-kk--k-kk-k-',
    s: '----s-------s---',
    h: 'h---h---h---h---',
  },
  2: {
    bpm: 172,
    g: '0000c0000b0000e00000c000d000e0f0',
    k: 'k-k-k-k-k-k-k-k-',
    s: '--s---s---s---s-',
    h: 'h-h-h-h-h-h-h-h-',
  },
  3: {
    bpm: 96,
    g: 'a-------b---a---e-------d---c-b-',
    k: 'k-----k-k-------',
    s: '--------s-------',
    h: 'h---h---h---h---',
  },
  boss: {
    bpm: 188,
    g: '01010101060606060303030305050e-h',
    k: 'kkkkkkkkkkkkkkkk',
    s: '-s-s-s-s-s-s-s-s',
    h: 'h-h-h-h-h-h-h-h-',
  },
};
const NOTE: Record<string, number> = {
  a: 0,
  b: 1,
  c: 3,
  d: 5,
  e: 6,
  f: 7,
  g: 10,
  h: 12,
  '0': 0,
  '1': 1,
  '3': 3,
  '5': 5,
  '6': 6,
  '7': 7,
};

interface Mu {
  bus: GainNode;
  gIn: GainNode;
  lp: BiquadFilterNode;
  bIn: GainNode;
  dOut: GainNode;
  nb: AudioBuffer;
  next: number;
  step: number;
  bar: number;
  style: Style | null;
  dt: number;
  on: boolean;
}
export let MU: Mu | null = null;

const musicOn = () => S.music && mode === 'play' && G && G.live;
export const muVol = () => S.mvol * 0.55;

/** Build the guitar, bass and drum chains once, then start the scheduler. */
export function muInit() {
  const a = ac();
  if (!a || MU) return MU;
  const bus = a.createGain(),
    comp = a.createDynamicsCompressor();
  bus.gain.value = 0;
  bus.connect(comp);
  comp.connect(a.destination);
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) curve[i] = Math.tanh((i / 511.5 - 1) * 9) * 0.9;
  /* guitar: drive into a waveshaper, then a cabinet-style filter stack, double-tracked left and right */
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
  gOut.gain.value = 0.22;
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
  MU = { bus, gIn, lp, bIn, dOut, nb, next: a.currentTime + 0.1, step: 0, bar: 0, style: null, dt: 0.1, on: false };
  setInterval(muTick, 25);
  return MU;
}

/** Apply the volume slider straight away while music is playing. */
export function muSetVolume() {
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
function kick(mu: Mu, t: number) {
  const a = AC!,
    o = a.createOscillator(),
    g = a.createGain();
  o.frequency.setValueAtTime(170, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.09);
  o.connect(g);
  g.connect(mu.dOut);
  env(g, t, 1, 0.002, 0.24);
  o.start(t);
  o.stop(t + 0.3);
  noiseHit(mu, t, 'highpass', 3000, 0.7, 0.18, 0.012);
}
function snare(mu: Mu, t: number) {
  const a = AC!,
    o = a.createOscillator(),
    g = a.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(210, t);
  o.frequency.exponentialRampToValueAtTime(160, t + 0.06);
  o.connect(g);
  g.connect(mu.dOut);
  env(g, t, 0.35, 0.002, 0.08);
  o.start(t);
  o.stop(t + 0.12);
  noiseHit(mu, t, 'bandpass', 1900, 0.7, 0.75, 0.17);
}
/** One guitar hit (root, fifth and octave saws) plus the bass an octave down. */
function guitar(mu: Mu, t: number, semi: number, open: boolean, dur: number) {
  const a = AC!,
    f = 82.41 * Math.pow(2, semi / 12),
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
      mu.bar = 0;
      mu.style = null;
    }
  }
  if (!want) return;
  while (mu.next < a.currentTime + 0.16) {
    const t = mu.next,
      st = mu.step;
    if (st % 16 === 0) {
      const w = muStyle();
      if (w !== mu.style) {
        mu.style = w;
        mu.bar = 0;
        if (st !== 0) mu.step = 0;
      }
      const R = RIFF[mu.style];
      mu.dt = 60 / (R.bpm * Math.min(1.3, 1 + (G.sector - 1) * 0.025)) / 4;
      if (mu.bar % 4 === 0 || (mu.style === 'boss' && mu.bar % 2 === 0))
        noiseHit(mu, t, 'highpass', 4500, 0.5, 0.32, 1.1);
    }
    const R = RIFF[mu.style!],
      i: number = mu.step,
      ch = R.g[i],
      j = i % 16;
    if (ch !== '-') {
      let n = 1;
      while (i + n < 32 && R.g[i + n] === '-' && n < 8) n++;
      const open = /[a-h]/.test(ch);
      guitar(mu, t, NOTE[ch], open, open ? mu.dt * n * 0.95 : 0.1);
    }
    if (R.k[j] === 'k') kick(mu, t);
    if (R.s[j] === 's') snare(mu, t);
    if (R.h[j] === 'h') noiseHit(mu, t, 'highpass', 7800, 0.7, 0.14, j % 4 ? 0.03 : 0.06);
    mu.next += mu.dt;
    mu.step = (mu.step + 1) % 32;
    if (mu.step % 16 === 0) mu.bar++;
  }
}
