/* The soundtrack: recorded tracks (made with Gemini), streamed from /music rather than built into the page.
   Each sector has its own level track and a faster one for its boss; dogfights and the ending have their own.
   Two players crossfade, so a track never stops before the next one starts. In a tunnel, hall or cave the music
   echoes and reverberates off the walls (audio/tunnel.ts) until you come out. If a track can't be played
   (offline before it was ever heard, say), the synthesised score in music.ts plays instead. */
import { biomeAt } from '../level/track';
import { S } from '../settings';
import { G, mode } from '../state';
import type { Biome } from '../types';
import { ac, soundInside } from './sfx';
import { makeTunnel, type Tunnel } from './tunnel';

export interface Track {
  /** the file in /music */
  file: string;
  title: string;
  /** where it plays */
  use: string;
}
const SONG = {
  LOT: ['01-locked-on-target-boss', 'Locked On Target'],
  TVB: ['01-terminal-velocity-breach', 'Terminal Velocity Breach'],
  OA: ['02-overdrive-afterburner', 'Overdrive Afterburner'],
  VB: ['02-velocity-breach-boss', 'Velocity Breach'],
  SS: ['03-skybound-siege-boss', 'Skybound Siege'],
  TOT: ['03-thunder-over-the-trench', 'Thunder Over the Trench'],
  AI: ['04-afterburner-ignition', 'Afterburner Ignition'],
  IH: ['04-iron-heartbeat-boss', 'Iron Heartbeat'],
  JZ: ['05-juggernaut-at-zenith', 'Juggernaut at Zenith'],
  TVR: ['05-terminal-velocity-run-boss', 'Terminal Velocity Run'],
  AIW: ['06-against-the-iron-wall-boss', 'Against the Iron Wall'],
  IWA: ['06-iron-wing-ascent', 'Iron Wing Ascent'],
  HLO: ['07-hard-lock-on-boss', 'Hard Lock On'],
  LCS: ['07-last-coin-standing', 'Last Coin Standing'],
  BFL: ['08-beyond-the-final-level', 'Beyond the Final Level'],
  OS: ['08-overclocked-steel-boss', 'Overclocked Steel'],
} as const;
const song = (k: keyof typeof SONG, use: string): Track => ({ file: SONG[k][0], title: SONG[k][1], use });
/** each sector's own level track, and the one for its boss and its armoured train: no two sectors share a level track, and nothing is heard
    again within a sector of where it last played (after sector 13, round again) */
export const SECTOR_TRACKS: [Track, Track][] = (
  [
    ['TVB', 'LOT'], // 1: Bastion
    ['OA', 'VB'], // 2: Maw
    ['TOT', 'SS'], // 3: Widow
    ['AI', 'IH'], // 4: Reaper
    ['SS', 'HLO'], // 5: Hydra
    ['JZ', 'TVR'], // 6: Juggernaut
    ['IWA', 'AIW'], // 7: Vesper
    ['LOT', 'VB'], // 8: Gyre
    ['AIW', 'SS'], // 9: Ironclad
    ['HLO', 'LOT'], // 10: Storm Crow
    ['IH', 'VB'], // 11: Kraken
    ['TVR', 'AIW'], // 12: Leviathan
    ['LCS', 'OS'], // 13: War Machine
  ] as [keyof typeof SONG, keyof typeof SONG][]
).map(([l, b], i) => [song(l, `Level, sector ${i + 1}`), song(b, `Boss, sector ${i + 1}`)]);
export const ENDING_TRACK = song('BFL', 'The ending');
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
  /** the music straight, and by way of the tunnel's walls */
  dry: GainNode;
  tun: Tunnel;
  ok: boolean;
  failed: Set<string>;
} | null = null;

/** paused, with the music set to play on (but not once you've left the tab or taken the headset off) */
export const throughPause = () => mode === 'pause' && !S.musPause && !document.hidden;
/** what should be playing now, or null for silence */
export function wantTrack(): Track | null {
  /* (the ending has its own, which plays on behind your results) */
  if (S.music && G?.fin) return ENDING_TRACK;
  if (!S.music || !G?.live) return null;
  /* (the music carries on over a dogfight offer, and over the Sector clear screen into the next sector) */
  if (mode !== 'play' && mode !== 'clear' && !throughPause()) return null;
  const pair = SECTOR_TRACKS[(Math.max(1, G.sector) - 1) % SECTOR_TRACKS.length];
  if (G.af && !G.af.bs && G.af.ph !== 'offer') return DOGFIGHT_TRACK;
  if ((G.boss && G.boss.phase !== 'flee') || (G.train && G.train.ph !== 'out')) return pair[1];
  return pair[0];
}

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
  if (T && a) T.out.gain.setTargetAtTime(T.ok ? S.mvol * 0.8 : 0, a.currentTime, 0.1);
}

let retry = 0;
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
}
