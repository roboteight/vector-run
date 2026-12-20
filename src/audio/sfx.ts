/* Synthesised sound effects. Browsers only allow audio after a user gesture, so the context is made lazily. */
import { S } from '../settings';
import { makeTunnel, type Tunnel } from './tunnel';

export let AC: AudioContext | null = null;
type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext };

/** The shared audio context (created and resumed on demand), or null if audio is unavailable. */
export function ac(): AudioContext | null {
  try {
    if (!AC) AC = new (window.AudioContext || (window as WebkitWindow).webkitAudioContext!)();
    if (AC.state === 'suspended') void AC.resume();
  } catch {
    return null;
  }
  return AC;
}
/** The audio context only when sound effects are switched on. */
export const au = () => (S.sound ? ac() : null);

let bus: GainNode | null = null,
  tun: Tunnel | null = null;
/** where every sound goes: straight out, and in a tunnel round its walls as well */
export function speakers(a: AudioContext) {
  if (!bus) {
    bus = a.createGain();
    bus.connect(a.destination);
    tun = makeTunnel(a);
    bus.connect(tun.send);
    tun.out.connect(a.destination);
  }
  return bus;
}
/** into or out of a tunnel */
export function soundInside(a: AudioContext, inside: boolean) {
  speakers(a);
  tun!.send.gain.setTargetAtTime(inside ? 0.6 : 0, a.currentTime, 0.12);
}

/** A pitch sweep from f1 to f2 Hz over d seconds. */
export function tone(f1: number, f2: number, d: number, type: OscillatorType, vol: number, delay = 0) {
  const a = au();
  if (!a) return;
  const t = a.currentTime + delay,
    o = a.createOscillator(),
    g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f1, t);
  o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g).connect(speakers(a));
  o.start(t);
  o.stop(t + d);
}

/** A filtered noise burst: explosions, impacts. */
export function crunch(vol: number, len = 0.35, cut = 1400) {
  const a = au();
  if (!a) return;
  const n = (a.sampleRate * len) | 0,
    b = a.createBuffer(1, n, a.sampleRate),
    d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = a.createBufferSource(),
    g = a.createGain(),
    f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(cut, a.currentTime);
  f.frequency.exponentialRampToValueAtTime(120, a.currentTime + len);
  g.gain.value = vol;
  s.buffer = b;
  s.connect(f).connect(g).connect(speakers(a));
  s.start();
}

let howled = 0;
/** a Screamer's howl: a falling, slightly detuned wail as it dives (no more than about one a second) */
export function howl() {
  const now = performance.now();
  if (now - howled < 1100) return;
  howled = now;
  tone(1500, 420, 0.85, 'sawtooth', 0.025);
  tone(1580, 450, 0.85, 'sawtooth', 0.02);
}
