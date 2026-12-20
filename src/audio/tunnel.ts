/* The sound of being inside a tunnel: hard walls all round, so nothing fades away into the open air. It comes back as a
   close flutter between the walls, then echoes running down the length of it, then a long dense tail. The music and
   the game's own sounds each go through one of these. How much is sent in changes as you go in and out, so on the
   way out the last of it rings away behind you. */

/** how long the tail takes to die away (to a thousandth), in seconds */
const TAIL = 3.2;
let IR: AudioBuffer | null = null;
/** the tail: different in each ear, bright at first and darker as it goes, with the first reflections close together */
function impulse(a: BaseAudioContext) {
  if (IR && IR.sampleRate === a.sampleRate) return IR;
  const sr = a.sampleRate,
    n = Math.floor(sr * TAIL),
    ir = a.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0,
      pow = 0;
    for (let i = Math.floor(sr * 0.012); i < n; i++) {
      const t = i / sr,
        /* (the walls soak up the top end bit by bit) */
        k = 0.75 * Math.exp(-t * 1.1) + 0.12;
      lp += (Math.random() * 2 - 1 - lp) * k;
      d[i] = lp * Math.exp((-6.9 * t) / TAIL);
    }
    /* the first bounces off the walls, one after another */
    for (let j = 1; j < 14; j++) {
      const i = Math.floor(sr * (0.011 * j + (c ? 0.004 : 0) + 0.002 * ((j * 7) % 3)));
      d[i] += (j % 2 ? 1 : -1) * 5 * 0.82 ** j;
    }
    /* as loud out as in (the browser's own scaling leaves it far too quiet to notice under a full mix) */
    for (let i = 0; i < n; i++) pow += d[i] * d[i];
    const g = 1 / Math.sqrt(pow);
    for (let i = 0; i < n; i++) d[i] *= g;
  }
  return (IR = ir);
}

export interface Tunnel {
  /** what goes in comes back out of `out` as reverberation only */
  send: GainNode;
  out: GainNode;
}
export function makeTunnel(a: BaseAudioContext): Tunnel {
  const send = a.createGain(),
    out = a.createGain(),
    low = a.createBiquadFilter(),
    room = a.createConvolver(),
    tail = a.createGain();
  send.gain.value = 0;
  /* (no deep bass in: it would only boom) */
  low.type = 'highpass';
  low.frequency.value = 140;
  low.Q.value = 0.5;
  room.normalize = false;
  room.buffer = impulse(a);
  tail.gain.value = 0.8;
  send.connect(low);
  low.connect(room);
  room.connect(tail);
  tail.connect(out);
  /* echoes funnelled down its length: far end, near end and back again, side to side */
  for (const [time, fb, level, pan] of [
    [0.17, 0.5, 0.42, -0.7],
    [0.29, 0.5, 0.36, 0.7],
  ]) {
    const d = a.createDelay(1),
      f = a.createGain(),
      l = a.createGain(),
      b = a.createBiquadFilter(),
      p = a.createStereoPanner();
    d.delayTime.value = time;
    f.gain.value = fb;
    l.gain.value = level;
    b.type = 'lowpass';
    b.frequency.value = 3200;
    p.pan.value = pan;
    low.connect(d);
    d.connect(b);
    b.connect(f);
    f.connect(d);
    b.connect(l);
    l.connect(p);
    p.connect(out);
    /* (each echo rings in the tail too) */
    l.connect(room);
  }
  return { send, out };
}
