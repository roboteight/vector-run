/* The soundtrack: recorded tracks (made in Suno), streamed from /music rather than built into the page.
   Each group of three sectors has its own level track and a faster boss-rush track; dogfights have their own.
   Two players crossfade, so a track never stops before the next one starts. In a tunnel, hall or cave the music
   sounds as if it's playing down a long metal tube (clear, ringing and echoing) until you come out. If a track can't be played
   (offline before it was ever heard, say), the synthesised score in music.ts plays instead. */
import { biomeAt } from '../level/track';
import { S } from '../settings';
import { G, mode } from '../state';
import type { Biome } from '../types';
import { ac } from './sfx';

export interface Track {
  /** the file in /music */
  file: string;
  title: string;
  /** where it plays */
  use: string;
}
/** each sector group's level track and boss-rush track (sectors 1-3, 4-6, ... 22-24, then round again) */
export const SECTOR_TRACKS: [Track, Track][] = [
  ['01-terminal-velocity-breach', 'Terminal Velocity Breach', '01-locked-on-target-boss', 'Locked On Target'],
  ['02-overdrive-afterburner', 'Overdrive Afterburner', '02-velocity-breach-boss', 'Velocity Breach'],
  ['03-thunder-over-the-trench', 'Thunder Over the Trench', '03-skybound-siege-boss', 'Skybound Siege'],
  ['04-afterburner-ignition', 'Afterburner Ignition', '04-iron-heartbeat-boss', 'Iron Heartbeat'],
  ['05-juggernaut-at-zenith', 'Juggernaut at Zenith', '05-terminal-velocity-run-boss', 'Terminal Velocity Run'],
  ['06-iron-wing-ascent', 'Iron Wing Ascent', '06-against-the-iron-wall-boss', 'Against the Iron Wall'],
  ['07-last-coin-standing', 'Last Coin Standing', '07-hard-lock-on-boss', 'Hard Lock On'],
  ['08-beyond-the-final-level', 'Beyond the Final Level', '08-overclocked-steel-boss', 'Overclocked Steel'],
].map(([lf, lt, bf, bt], g) => {
  const s = `sectors ${g * 3 + 1} to ${g * 3 + 3}`;
  return [
    { file: lf, title: lt, use: `Level, ${s}` },
    { file: bf, title: bt, use: `Boss rush, ${s}` },
  ];
});
export const DOGFIGHT_TRACK: Track = { file: 'dogfight-banking-toward-the-sun', title: 'Banking Toward the Sun', use: 'Dogfights' };

/** where the music sounds closed in */
const INSIDE: Biome[] = ['tube', 'hall', 'cave', 'under', 'bldg'];
const FADE = 1.4;

interface Deck {
  el: HTMLAudioElement;
  g: GainNode;
  file: string;
}
let T: {
  decks: [Deck, Deck];
  cur: 0 | 1;
  out: GainNode;
  /** the tube: how loud its ring is, and the low end taken out as a tube does */
  tone: BiquadFilterNode;
  hp: BiquadFilterNode;
  dry: GainNode;
  wet: GainNode;
  ok: boolean;
  failed: Set<string>;
} | null = null;

/** what should be playing now, or null for silence */
export function wantTrack(): Track | null {
  if (!S.music || !G?.live) return null;
  /* (the music carries on over a dogfight offer, and over the Sector clear screen into the next sector) */
  if (mode !== 'play' && mode !== 'clear') return null;
  const pair = SECTOR_TRACKS[Math.floor((Math.max(1, G.sector) - 1) / 3) % SECTOR_TRACKS.length];
  if (G.af && G.af.ph !== 'offer') return DOGFIGHT_TRACK;
  if ((G.boss && G.boss.phase !== 'flee') || (G.train && G.train.ph !== 'out')) return pair[1];
  return pair[0];
}

/** set up the two players and the tunnel effect (on the first click or key, when audio may start) */
export function tracksInit() {
  const a = ac();
  if (!a || T || typeof Audio === 'undefined') return;
  const out = a.createGain(),
    hp = a.createBiquadFilter(),
    tone = a.createBiquadFilter(),
    dry = a.createGain(),
    wet = a.createGain(),
    room = a.createConvolver();
  out.gain.value = 0;
  /* inside a tube the deep bass thins out and the middle rings (both flat outside) */
  hp.type = 'highpass';
  hp.frequency.value = 10;
  hp.Q.value = 0.5;
  tone.type = 'peaking';
  tone.frequency.value = 950;
  tone.Q.value = 1.1;
  tone.gain.value = 0;
  /* the tail: a bright second and a half of reflections, different in each ear, the first ones close and regular
     like sound bouncing between the walls */
  const n = Math.floor(a.sampleRate * 1.6),
    ir = a.createBuffer(2, n, a.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3 * (0.35 + 0.65 * Math.max(0, Math.cos((i / a.sampleRate / (c ? 0.031 : 0.027)) * 6.283)) ** 6);
  }
  room.buffer = ir;
  wet.gain.value = 0;
  hp.connect(tone);
  tone.connect(dry);
  dry.connect(out);
  const tail = a.createGain();
  tail.gain.value = 0.8;
  hp.connect(room);
  room.connect(tail);
  tail.connect(wet);
  /* the tube's own ring: a very short echo feeding back on itself. Then the clear echoes you can count, crossing from
     ear to ear down the tunnel, each a little thinner than the last */
  const echo = (time: number, fb: number, level: number, pan: number, cut: number) => {
    const d = a.createDelay(1),
      f = a.createGain(),
      l = a.createGain(),
      b = a.createBiquadFilter(),
      p = a.createStereoPanner();
    d.delayTime.value = time;
    f.gain.value = fb;
    l.gain.value = level;
    b.type = 'bandpass';
    b.frequency.value = cut;
    b.Q.value = 0.4;
    p.pan.value = pan;
    hp.connect(d);
    d.connect(b);
    b.connect(f);
    f.connect(d);
    b.connect(l);
    l.connect(p);
    p.connect(wet);
  };
  echo(0.013, 0.55, 0.3, 0, 1100);
  echo(0.19, 0.42, 0.5, -0.6, 1700);
  echo(0.31, 0.42, 0.42, 0.6, 1500);
  wet.connect(out);
  out.connect(a.destination);
  const deck = (): Deck => {
    const el = new Audio();
    el.crossOrigin = 'anonymous';
    el.loop = true;
    el.preload = 'auto';
    const g = a.createGain();
    g.gain.value = 0;
    a.createMediaElementSource(el).connect(g);
    g.connect(hp);
    el.addEventListener('error', () => {
      if (T && el.getAttribute('data-file')) T.failed.add(el.getAttribute('data-file')!);
    });
    return { el, g, file: '' };
  };
  T = { decks: [deck(), deck()], cur: 0, out, tone, hp, dry, wet, ok: false, failed: new Set() };
  if (import.meta.env.DEV)
    (window as unknown as { __tracks: () => object }).__tracks = () => ({
      cur: T!.cur,
      ok: T!.ok,
      failed: [...T!.failed],
      decks: T!.decks.map((d) => ({ file: d.file, paused: d.el.paused, t: Math.round(d.el.currentTime), g: +d.g.gain.value.toFixed(2) })),
      hp: Math.round(T!.hp.frequency.value),
      ring: +T!.tone.gain.value.toFixed(1),
      dry: +T!.dry.gain.value.toFixed(2),
      wet: +T!.wet.gain.value.toFixed(2),
      out: +T!.out.gain.value.toFixed(2),
    });
  setInterval(tracksTick, 120);
}

/** should the synthesised score play instead? Only when a recorded track can't (it failed to load, or audio
    files can't be played here at all) */
export function tracksFallback() {
  if (!T) return typeof Audio === 'undefined';
  const w = wantTrack();
  return !!w && T.failed.has(w.file);
}

/** the volume slider, straight away */
export function tracksVolume() {
  const a = ac();
  if (T && a) T.out.gain.setTargetAtTime(T.ok ? S.mvol * 0.8 : 0, a.currentTime, 0.1);
}

let retry = 0;
function tracksTick() {
  const a = ac();
  if (!T || !a) return;
  const want = wantTrack(),
    now = a.currentTime,
    cur = T.decks[T.cur];
  if (!want || T.failed.has(want.file)) {
    /* silence (paused, between runs) or the synthesised score if this track won't play: fade out and pause,
       keeping its place to carry on from */
    if (T.ok || T.decks.some((d) => !d.el.paused)) {
      T.ok = false;
      T.out.gain.cancelScheduledValues(now);
      T.out.gain.setTargetAtTime(0, now, 0.03);
      /* (a short fade so it doesn't click, then both players stop) */
      window.setTimeout(() => {
        if (T && !T.ok) for (const d of T.decks) d.el.pause();
      }, 150);
    }
    return;
  }
  if (cur.file === want.file) {
    /* (back from a pause: carry on where it was) */
    if ((cur.el.paused || !T.ok) && performance.now() > retry)
      cur.el.play().then(
        () => {
          cur.g.gain.setTargetAtTime(1, a.currentTime, 0.3);
          T!.ok = true;
          tracksVolume();
        },
        () => (retry = performance.now() + 1000),
      );
  } else if (performance.now() > retry) {
    /* the next track starts on the other deck and fades in as this one fades out: the old one never stops
       before the new one is playing */
    const old = cur,
      nx = T.decks[T.cur ? 0 : 1];
    T.cur = T.cur ? 0 : 1;
    nx.file = want.file;
    nx.el.setAttribute('data-file', want.file);
    nx.el.src = `/music/${want.file}.mp3`;
    nx.g.gain.cancelScheduledValues(now);
    nx.g.gain.setValueAtTime(0, now);
    nx.el.play().then(
      () => {
        if (nx.file !== want.file || !T) return;
        const t = a.currentTime;
        nx.g.gain.setTargetAtTime(1, t, FADE / 3);
        old.g.gain.setTargetAtTime(0, t, FADE / 3);
        window.setTimeout(() => {
          if (T && T.decks[T.cur] !== old) old.el.pause();
        }, FADE * 1000 + 400);
        T.ok = true;
        tracksVolume();
      },
      () => {
        /* (not allowed to start yet: try again in a moment; a file that can't load is marked failed) */
        nx.file = '';
        if (T) T.cur = T.cur ? 0 : 1;
        retry = performance.now() + 1000;
      },
    );
  }
  /* in a tunnel, hall or cave: ringing and echoing down the tube (not in a dogfight's open sky) */
  const inside = !G.af && (!!G.cave || INSIDE.includes(biomeAt(G.z)));
  T.hp.frequency.setTargetAtTime(inside ? 170 : 10, now, 0.15);
  T.tone.gain.setTargetAtTime(inside ? 5 : 0, now, 0.15);
  T.dry.gain.setTargetAtTime(inside ? 0.62 : 1, now, 0.15);
  T.wet.gain.setTargetAtTime(inside ? 0.75 : 0, now, 0.15);
}
