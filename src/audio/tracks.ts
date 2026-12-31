/* The soundtrack: recorded tracks (made with Gemini), streamed from /music rather than built into the page.
   Every two sectors or so have a level track and the faster boss-rush track made to go with it; dogfights have their own.
   Two players crossfade, so a track never stops before the next one starts. In a tunnel, hall or cave the music
   echoes and reverberates off the walls (audio/tunnel.ts) until you come out. If a track can't be played
   (offline before it was ever heard, say), the synthesised score in music.ts plays instead. */
import { adrift } from '../game/flee';
import { biomeAt } from '../level/track';
import { S } from '../settings';
import { G, mode } from '../state';
import type { Biome } from '../types';
import { ac, soundInside } from './sfx';
import { makeTunnel, type Tunnel } from './tunnel';
import { speaking } from './voice';

export interface Track {
  /** the file in /music */
  file: string;
  title: string;
  /** where it plays */
  use: string;
}
/** which sector each pair of tracks starts at: two sectors to a pair, one from the Kraken to the War
    Machine, and the last pair for the last two, so all nine are heard in the nineteen sectors (after that, round again) */
const STARTS = [1, 3, 5, 7, 9, 11, 13, 15, 18];
/** each group's level track and boss-rush track: always the two that were made to go together */
export const SECTOR_TRACKS: [Track, Track][] = [
  ['01-terminal-velocity-breach', 'Terminal Velocity Breach', '01-locked-on-target-boss', 'Locked On Target'],
  ['02-overdrive-afterburner', 'Overdrive Afterburner', '02-velocity-breach-boss', 'Velocity Breach'],
  ['03-thunder-over-the-trench', 'Thunder Over the Trench', '03-skybound-siege-boss', 'Skybound Siege'],
  ['04-afterburner-ignition', 'Afterburner Ignition', '04-iron-heartbeat-boss', 'Iron Heartbeat'],
  ['05-juggernaut-at-zenith', 'Juggernaut at Zenith', '05-terminal-velocity-run-boss', 'Terminal Velocity Run'],
  ['06-iron-wing-ascent', 'Iron Wing Ascent', '06-against-the-iron-wall-boss', 'Against the Iron Wall'],
  ['07-last-coin-standing', 'Last Coin Standing', '07-hard-lock-on-boss', 'Hard Lock On'],
  ['08-beyond-the-final-level', 'Beyond the Final Level', '08-overclocked-steel-boss', 'Overclocked Steel'],
  ['09-mothership-breach', 'Mothership Breach', '09-the-final-health-bar-boss', 'The Final Health Bar'],
].map(([lf, lt, bf, bt], g) => {
  const a = STARTS[g],
    z = (STARTS[g + 1] ?? 20) - 1,
    s = z === a ? `sector ${a}` : z === a + 1 ? `sectors ${a} and ${z}` : `sectors ${a} to ${z}`;
  return [
    { file: lf, title: lt, use: `Level, ${s}` },
    { file: bf, title: bt, use: `Boss rush, ${s}` },
  ];
});
/** the pair for a sector */
export function pairFor(sector: number): [Track, Track] {
  const n = ((Math.max(1, sector) - 1) % 19) + 1;
  let g = 0;
  while (g < STARTS.length - 1 && STARTS[g + 1] <= n) g++;
  return SECTOR_TRACKS[g];
}
/** the ending: the War Machine's level track comes back */
export const ENDING_TRACK: Track = { ...SECTOR_TRACKS[7][0], use: 'The ending' };
export const DOGFIGHT_TRACK: Track = { file: 'dogfight-banking-toward-the-sun', title: 'Banking Toward the Sun', use: 'Dogfights' };

/** where the music sounds closed in */
const INSIDE: Biome[] = ['tube', 'hall', 'cave', 'grot', 'under', 'bldg', 'bay', 'coil', 'works'];
const FADE = 1.4;

interface Deck {
  el: HTMLAudioElement;
  g: GainNode;
  file: string;
  /** goes up with every song put on it */
  n?: number;
}
let T: {
  decks: [Deck, Deck];
  cur: 0 | 1;
  out: GainNode;
  /** the music straight, and by way of the tunnel's walls */
  dry: GainNode;
  tun: Tunnel;
  ok: boolean;
  failed: Set<string>;
} | null = null;

/** paused, with the music set to play on (but not once you've left the tab or the window, or taken the headset off: a game left
    paused in another window never plays its song over this one) */
export const throughPause = () => mode === 'pause' && !S.musPause && !document.hidden && document.hasFocus();
/** what should be playing now, or null for silence */
export function wantTrack(): Track | null {
  /* (the ending has its own, which plays on behind your results) */
  if (S.music && G?.fin) return ENDING_TRACK;
  if (!S.music || !G?.live) return null;
  /* (the music carries on over a dogfight offer, the film of the satellite, and over the Sector clear screen into the next sector) */
  if (mode !== 'play' && mode !== 'clear' && !G.cut && !throughPause()) return null;
  const pair = pairFor(G.sector);
  /* (only while it's on: not over its offer, nor on the way back with every bandit down. A story film may borrow its open space: that's no dogfight either) */
  if (G.af && !G.af.bs && !G.cut && (G.af.ph === 'in' || G.af.ph === 'fight')) return DOGFIGHT_TRACK;
  /* (clear of the Ark: the ending's song comes in, and carries straight on through the flight home) */
  if (adrift() > 0.8) return ENDING_TRACK;
  if (G.flee || (G.boss && G.boss.phase !== 'flee') || (G.train && G.train.ph !== 'out')) return pair[1];
  return pair[0];
}

/** the name of the song that's on (or held, while you're paused) */
export const songNow = () => {
  const f = S.music && T?.ok ? T.decks[T.cur].file : '';
  return [...SECTOR_TRACKS.flat(), DOGFIGHT_TRACK].find((t) => t.file === f)?.title ?? '';
};

/** set up the two players and the tunnel effect (on the first click or key, when audio may start) */
export function tracksInit() {
  const a = ac();
  if (!a || T || typeof Audio === 'undefined') return;
  const out = a.createGain(),
    mix = a.createGain(),
    dry = a.createGain(),
    tun = makeTunnel(a);
  out.gain.value = 0;
  mix.connect(dry);
  dry.connect(out);
  mix.connect(tun.send);
  tun.out.connect(out);
  out.connect(a.destination);
  const deck = (): Deck => {
    const el = new Audio();
    el.crossOrigin = 'anonymous';
    el.loop = true;
    el.preload = 'auto';
    const g = a.createGain();
    g.gain.value = 0;
    a.createMediaElementSource(el).connect(g);
    g.connect(mix);
    el.addEventListener('error', () => {
      if (T && el.getAttribute('data-file')) T.failed.add(el.getAttribute('data-file')!);
    });
    return { el, g, file: '' };
  };
  T = { decks: [deck(), deck()], cur: 0, out, dry, tun, ok: false, failed: new Set() };
  if (import.meta.env.DEV)
    (window as unknown as { __tracks: () => object }).__tracks = () => ({
      cur: T!.cur,
      ok: T!.ok,
      failed: [...T!.failed],
      decks: T!.decks.map((d) => ({ file: d.file, paused: d.el.paused, t: Math.round(d.el.currentTime), g: +d.g.gain.value.toFixed(2) })),
      dry: +T!.dry.gain.value.toFixed(2),
      wet: +T!.tun.send.gain.value.toFixed(2),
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
  if (T && a) T.out.gain.setTargetAtTime(T.ok ? S.mvol * 0.8 * (dipped ? 0.45 : 1) : 0, a.currentTime, 0.1);
}

let retry = 0,
  dipped = false;
function tracksTick() {
  const a = ac();
  if (!T || !a) return;
  const want = wantTrack(),
    now = a.currentTime,
    cur = T.decks[T.cur];
  /* in a tunnel, hall or cave the music comes at you mostly off the walls (not in a dogfight's open sky); so do the
     guns and explosions, whether or not the music is on */
  const inside = !!G?.L && !G.af && (mode === 'play' || throughPause()) && (!!G.cave || INSIDE.includes(biomeAt(G.z)));
  T.dry.gain.setTargetAtTime(inside ? 0.5 : 1, now, 0.15);
  T.tun.send.gain.setTargetAtTime(inside ? 0.5 : 0, now, 0.15);
  soundInside(a, inside);
  /* (the music dips while the announcer speaks) */
  if (speaking() !== dipped) {
    dipped = !dipped;
    tracksVolume();
  }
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
    /* the next track starts on the other deck and fades in as this one fades out */
    const nx = T.decks[T.cur ? 0 : 1];
    T.cur = T.cur ? 0 : 1;
    fading = 0;
    start(nx, want.file, a);
  }
  settle(a);
}

/** when the song that's wanted was asked for (null once it's playing), and when the other one began to fade */
let asked: number | null = null,
  fading = 0;
/** how long a song has to start: after this the old one fades anyway, and the new one is asked for again (seconds) */
const LATE = 4;
/** put a song on a deck. Whatever that deck was loading before no longer matters */
function start(d: Deck, file: string, a: AudioContext) {
  const n = (d.n = (d.n ?? 0) + 1);
  asked = performance.now();
  d.file = file;
  d.el.setAttribute('data-file', file);
  d.el.src = `/music/${file}.mp3`;
  d.g.gain.cancelScheduledValues(a.currentTime);
  d.g.gain.setValueAtTime(0, a.currentTime);
  d.el.play().then(
    () => {
      /* (it loaded too late, and something else is wanted by now) */
      if (d.n !== n || !T || T.decks[T.cur] !== d) return;
      asked = null;
      T.ok = true;
      tracksVolume();
    },
    () => {
      /* (not allowed to start yet: try again in a moment; a file that can't load is marked failed) */
      if (d.n !== n || !T || T.decks[T.cur] !== d) return;
      d.file = '';
      asked = null;
      retry = performance.now() + 1000;
    },
  );
}
/** every tick: the song that's wanted is the one you hear, and the other fades and stops, whatever order they loaded in */
function settle(a: AudioContext) {
  if (!T) return;
  const now = performance.now(),
    cur = T.decks[T.cur],
    old = T.decks[T.cur ? 0 : 1],
    late = asked != null && now - asked > LATE * 1000;
  if (asked == null && !cur.el.paused && cur.g.gain.value < 0.98) cur.g.gain.setTargetAtTime(1, a.currentTime, FADE / 3);
  /* (the old song plays on until the new one starts, but never for long: silence is better than the wrong song) */
  if (old.file && (fading || (asked == null ? !cur.el.paused : late))) {
    fading ||= now;
    old.g.gain.setTargetAtTime(0, a.currentTime, FADE / 3);
    /* (let go of its file as well: a browser only keeps a few open at once, and the next song needs one) */
    if (now - fading > FADE * 1000 + 400) drop(old);
  }
  if (late) start(cur, cur.file, a);
}
function drop(d: Deck) {
  d.n = (d.n ?? 0) + 1;
  d.file = '';
  d.el.pause();
  d.el.removeAttribute('data-file');
  d.el.removeAttribute('src');
  d.el.load();
}
