/* The voices on your headset: the announcer, and the people who call you on the radio (at the bottom).
   The announcer is your craft's own voice, warning you. It listens to what the game puts on screen and tells
   screen readers, and says the line that goes with it, if there's a recording (audio/clips.ts, made by scripts/voices.mjs).
   The recordings are clean. The headset is made here, as they play: the lows and highs cut away, a little grit, static under
   the words, a click as the channel opens and a breath of noise as it shuts. (A few lines have nothing on screen to go by, and are said with speak() where they happen.) The people on the radio come
   first, the copilot above all: the announcer keeps quiet while anyone's talking, and gives way when they start, except for your last shield,
   your shields going, and a satellite about to fire. Among its own lines, something more urgent cuts in, anything else is dropped, never queued, since a late warning is worse than none. The music dips while it speaks. */
import { S } from '../settings';
import { G, mode } from '../state';
import { CLIPS } from './clips';
import { LINES } from './lines';
import { ac, speakers } from './sfx';

type Id = `ann-${string}`;
/** what's shown or announced, the line for it, how urgent (3 cuts in on the announcer's own lesser lines; only 4 is ever said over the people on the radio), and how many seconds before it may be said again */
const HEAR: [RegExp, Id, 1 | 2 | 3 | 4, number?][] = [
  [/\bRoll(ing)? left\b/, 'ann-01', 3, 2.5],
  [/\bRoll(ing)? right\b/, 'ann-02', 3, 2.5],
  [/^Last shield!|^Hit\. Last shield/, 'ann-18', 4, 5],
  [/^Hit\. Shield 2 /, 'ann-17', 2, 8],
  /* (at three the windscreen starts to crack) */
  [/^Hit\. Shield 3 /, 'ann-19', 2, 9],
  [/^Hit\. Shield /, 'ann-16', 1, 9],
  [/strikes? in (5|five)\b.*[^!]$/, 'ann-51', 3, 9],
  [/^(Satellite strike!|Nightfall is firing!)/, 'ann-52', 4],
  [/calling Nightfall|is guiding a satellite strike/, 'ann-50', 2, 20],
  [/^Out of ammo/, 'ann-26', 2],
  [/^Low ammo/, 'ann-25', 2],
  [/^Cannons overheated/, 'ann-23', 2],
  [/big missile|^Big missile/i, 'ann-06', 2, 10],
  [/heat seekers/i, 'ann-05', 2, 12],
  [/torpedoes/i, 'ann-07', 2, 12],
  [/turbines are (coming|flying) at you/, 'ann-08', 2],
  [/(is about to|going to) charge|throw itself at you/i, 'ann-10', 2, 8],
  [/reaching (for you|out to grab)/, 'ann-11', 2, 8],
  [/railguns? charging|^Laser|^Belly laser|laser cannon|raising its laser|gathering its beam|charging the (laser|beam)/i, 'ann-12', 2, 9],
  [/aim up to climb over it/i, 'ann-13', 2, 8],
  [/^Falling bridge|collapsing into|Cave-in/, 'ann-14', 2, 10],
  [/^Jumper on/, 'ann-15', 2, 10],
  [/^(Join the dog ?fight)|The game is paused\. Join the dog/, 'ann-43', 2],
  [/^Large ship approaching/, 'ann-42', 2],
  [/^Warning: |^Warning\. .* is ahead/, 'ann-40', 2],
  [/^It's back: /, 'ann-41', 2],
  [/^Core exposed/, 'ann-45', 2, 14],
  [/The core is open for good|^Its core is open/, 'ann-46', 2],
  [/^Shoot the armour blocks/, 'ann-44', 1, 25],
  [/is enraged/, 'ann-47', 1],
  [/launch(ing|ed)( \w+)? drones|^Screamers!/, 'ann-48', 1, 15],
  [/^Flares away/, 'ann-39', 1],
  [/^Checkpoint: boss ahead/, 'ann-58', 1],
  [/^Checkpoint \d/, 'ann-57', 1],
  [/^Asteroid belt$/, 'ann-59', 1],
  [/^Fork ahead/, 'ann-53', 1],
  [/^Bonus path/, 'ann-54', 1],
  [/^Secret tunnel/, 'ann-55', 1],
  [/^Going underground/, 'ann-56', 1],
  [/^Nova (ready|recharged)/, 'ann-30', 1],
  [/^Deflector on/, 'ann-31', 1, 12],
  [/^Deflector drained/, 'ann-32', 1, 12],
  [/^Airstrike earned/, 'ann-33', 1],
  [/ammo crate.*ahead|ammo crate (inbound|coming)/i, 'ann-34', 1, 12],
  [/first-aid kit.*(ahead|inbound|coming)/i, 'ann-35', 1, 12],
  [/^Rapid fire picked up/, 'ann-36', 1, 15],
  [/^Invincibility for/, 'ann-37', 1, 15],
  [/ running out\.$/, 'ann-38', 1, 10],
  [/^Cannons upgraded/, 'ann-27', 1],
  [/shield (cell|restored)|\+1 shield/i, 'ann-20', 1, 10],
  [/ empty\.$/, 'ann-29', 1, 10],
  [/ picked up: \d+/, 'ann-28', 1, 15],
];

const ready = new Map<string, AudioBuffer | null>(),
  last = new Map<string, number>();
type Call = { src: AudioBufferSourceNode; g: GainNode; hiss: AudioParam; to: number; who: string; id: string };
let now: { src: AudioBufferSourceNode; pri: number; to: number } | null = null,
  /** the radio call being spoken, and the volume it comes in at (down while the announcer talks over it) */
  call: Call | null = null,
  /** and whoever they broke in on */
  under: Call | null = null,
  asked = 0,
  /** when a recording that's still on its way was asked for */
  coming: number | null = null;

/* ---- not saying it twice (from Chris) ----
   No one ever says the same thing twice running, and most things only need saying once. (What's on screen always shows.) */
/** how to do something, or what comes up all the time (bandits): heard once, ever, and remembered in this browser (from
    Chris). Lines with the same name teach the same thing, so hearing one is enough. Reset announcements, in Options, starts
    the lessons over */
const LESSON = new Map<string, string>();
for (const [what, ids] of Object.entries({
  crate: 'cop-136 cop-137 cop-138 cop-139 cop-140 cop-141 cop-142 cop-143 base-15 base-16 base-17 base-18 base-19 base-20',
  train: 'base-03-left base-03-right base-04-left base-04-right cop-72-left cop-72-right',
  fortress: 'base-06-left base-06-right',
  '': 'ann-13 ann-44 cop-01 cop-02 cop-03 cop-04 cop-05 cop-06 cop-07 cop-08 cop-09 cop-10 cop-18 cop-24 cop-27 cop-28 cop-29 cop-30 cop-31 cop-32 cop-33 guard-09 guard-14 base-07 cop-171 cop-172 cop-189 cop-190 cop-191 cop-192',
}))
  for (const id of ids.split(' ')) LESSON.set(id, what || id);
const TAUGHT = 'vector-run-taught';
let taught = new Set<string>();
try {
  taught = new Set(JSON.parse(localStorage.getItem(TAUGHT) || '[]') as string[]);
} catch {
  /* storage blocked: remembered until the page closes */
}
const keepTaught = () => {
  try {
    localStorage.setItem(TAUGHT, JSON.stringify([...taught]));
  } catch {
    /* storage blocked */
  }
};
/** Reset announcements: everything's worth saying again, the lessons too */
export function teachAgain() {
  taught = new Set();
  keepTaught();
  voicesAfresh();
}
/** a call to get out of the way of something: worth hearing each time it comes, but not over and over */
const DODGE = /\broll\b|slip (through|between)|barbs|torpedoes|break off your course|get moving/i;
/** seconds before a dodge call may be said again */
const DODGE_AGAIN = 20;
const inSector = new Set<string>(),
  /** the last thing each of them said */
  latest = new Map<string, string>(),
  when = new Map<string, number>();
let sector = '';
const whose = (id: string) => id.slice(0, id.indexOf('-'));
/** whether it's worth saying now. often: it may be said more than once in a sector */
function fresh(id: string, often: boolean) {
  const at = `${G.sector} ${G.L?.pas?.to ?? ''}`;
  if (at !== sector) {
    sector = at;
    inSector.clear();
    latest.clear();
  }
  if (latest.get(whose(id)) === id || taught.has(LESSON.get(id) ?? '')) return false;
  return often || !inSector.has(id);
}
function told(id: string) {
  latest.set(whose(id), id);
  const l = LESSON.get(id);
  if (l) {
    taught.add(l);
    keepTaught();
  }
  inSector.add(id);
  when.set(id, AC_now());
}
/** a new game: everything but the lessons is worth saying again */
export function voicesAfresh() {
  sector = '';
}

const AC_now = () => ac()?.currentTime ?? 0;

/** how each of them comes over: everyone's on the same kind of headset, but no two are as near, or as well off.
    low/high: what's left of the voice (Hz). grit: how rough. hiss: static under the words, at: its pitch (Hz).
    waver: how much the signal comes and goes, and how many times a second. vol: evens them out, as rougher is louder */
type Radio = { low: number; high: number; grit: number; hiss: number; at: number; waver?: [number, number]; vol: number; /** how much faster (and higher) they talk */ rate?: number; /** going down with it: words cut out, wind roars and an alarm sounds */ failing?: true };
const HEADSET: Radio = { low: 420, high: 3200, grit: 3.4, hiss: 0.13, at: 2300, vol: 0.58 },
  RADIO: Record<string, Radio> = {
    /* (your own craft, and the seat behind you) */
    ann: HEADSET,
    cop: HEADSET,
    /* flying beside you: loud, close and driven hard */
    guard: { low: 480, high: 2900, grit: 5, hiss: 0.35, at: 1700, vol: 0.42 },
    /* hit, and on whatever's left of the radio */
    two: { low: 580, high: 2500, grit: 8, hiss: 0.75, at: 1200, waver: [0.3, 7], vol: 0.42 },
    /* an old airliner set, breaking up as the plane falls */
    air: { low: 700, high: 2200, grit: 11, hiss: 1.1, at: 2600, waver: [0.4, 9], vol: 0.44, rate: 1.05, failing: true },
    /* a proper transmitter, but a long way off */
    base: { low: 360, high: 3000, grit: 2.4, hiss: 0.09, at: 2800, waver: [0.12, 0.6], vol: 0.62 },
  };
/** one radio: talk into .in, and turn .hiss up while the channel's open */
export function makeRadio(a: BaseAudioContext, r: Radio, to: AudioNode) {
  const inn = a.createGain(),
    hiss = a.createGain(),
    out = a.createGain(),
    pass = (type: BiquadFilterType, f: number, q = 0.7, g = 0) => {
      const b = a.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      b.gain.value = g;
      return b;
    },
    grit = a.createWaveShaper(),
    even = a.createDynamicsCompressor();
  grit.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * r.grit) / Math.tanh(r.grit));
  grit.oversample = '2x';
  even.threshold.value = -22;
  even.ratio.value = 6;
  even.attack.value = 0.003;
  even.release.value = 0.12;
  /* (a small speaker by your ear: the lows and highs gone, and a bump where words are clearest) */
  const way = [pass('highpass', r.low), pass('highpass', r.low - 40), even, grit, pass('peaking', 1900, 1.1, 5), pass('lowpass', r.high), pass('lowpass', r.high + 200)];
  let at: AudioNode = inn;
  for (const n of way) at = at.connect(n);
  if (r.waver) {
    const [deep, fast] = r.waver,
      sig = a.createGain();
    sig.gain.value = 1 - deep / 2;
    /* (two waves that never line up, so it doesn't sound like a machine) */
    for (const [f, k] of [[fast, 0.32], [fast * 1.73, 0.18]]) {
      const o = a.createOscillator(),
        g = a.createGain();
      o.frequency.value = f;
      g.gain.value = deep * k;
      o.connect(g).connect(sig.gain);
      o.start();
    }
    at = at.connect(sig);
  }
  if (r.failing) {
    /* (the signal drops out for an instant, over and over, never quite regularly) */
    const gate = a.createGain(),
      n = a.sampleRate * 3,
      buf = a.createBuffer(1, n, a.sampleRate),
      d = buf.getChannelData(0).fill(1),
      s = a.createBufferSource();
    for (let i = a.sampleRate * 0.15; i < n; i += a.sampleRate * (0.22 + Math.random() * 0.3)) d.fill(0.12, Math.floor(i), Math.floor(i + a.sampleRate * (0.03 + Math.random() * 0.045)));
    s.buffer = buf;
    s.loop = true;
    gate.gain.value = 0;
    s.connect(gate.gain);
    s.start();
    at = at.connect(gate);
  }
  at.connect(out);
  /* static, only while the channel is open */
  const n = a.sampleRate * 2,
    buf = a.createBuffer(1, n, a.sampleRate),
    d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.0006 ? 1 : 0.35);
  const s = a.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  hiss.gain.value = 0;
  s.connect(pass('bandpass', r.at, 0.6)).connect(hiss).connect(out);
  s.start();
  if (r.failing) {
    /* the wind through the cockpit, and its alarm, both heard down the same radio */
    const wind = a.createGain(),
      o = a.createOscillator(),
      on = a.createOscillator(),
      beep = a.createGain();
    wind.gain.value = 1.1;
    s.connect(pass('bandpass', 420, 0.8)).connect(wind).connect(hiss);
    o.type = 'square';
    o.frequency.value = 1050;
    on.type = 'square';
    on.frequency.value = 2.6;
    beep.gain.value = 0.02;
    const by = a.createGain();
    by.gain.value = 0.02;
    on.connect(by).connect(beep.gain);
    o.connect(beep).connect(hiss);
    o.start();
    on.start();
  }
  out.gain.value = r.vol;
  out.connect(to);
  /* (the click as it opens and the breath as it shuts are always over the static between) */
  return { in: inn, hiss, under: r.hiss, click: Math.max(0.45, r.hiss * 1.3), tail: Math.max(0.34, r.hiss * 1.2) };
}
export const radioOf = (id: string) => RADIO[whose(id)] ?? HEADSET;
/** calls made while it's all going wrong: a touch quicker, so they sound urgent */
const HURRY = /^(guard-(44|54)|base-(65|66|67|68)|cop-193)$/;
export const rateOf = (id: string) => radioOf(id).rate ?? (HURRY.test(id) ? 1.09 : 1);
/** the radios in use, made as each is first heard */
const radios = new Map<Radio, ReturnType<typeof makeRadio>>();
function headset(a: AudioContext, id: string) {
  const r = radioOf(id);
  let c = radios.get(r);
  if (!c) radios.set(r, (c = makeRadio(a, r, speakers(a))));
  return c;
}

const loading = new Map<string, Promise<void>>();
/** fetch one (or wait for it, if it's already on its way) */
function load(id: string): Promise<void> {
  let p = loading.get(id);
  if (!p) loading.set(id, (p = fetchOne(id).finally(() => loading.delete(id))));
  return p;
}
async function fetchOne(id: string) {
  const a = ac();
  if (!a || ready.get(id)) return;
  ready.set(id, null);
  try {
    const r = await fetch(`/voice/${id}.m4a`);
    if (!r.ok) throw new Error(String(r.status));
    ready.set(id, await a.decodeAudioData(await r.arrayBuffer()));
  } catch {
    /* (offline before it was ever heard: tried again next time) */
    ready.delete(id);
  }
}
/** fetch them all quietly, once sound may play, so the first warning is on time */
export function voicesInit() {
  if (S.announcer !== 'off' && S.sound) for (const id of CLIPS) if (id.startsWith('ann')) void load(id);
}

/** whether anyone on the radio is talking, about to, or has only just stopped */
const othersTalking = (t: number) => [call, under, over].some((c) => c && t < c.to + 0.4) || (coming != null && t - coming < 1.5);
/** the announcer gives way, unless it's saying something that could end your run, or is all but done */
function giveWay(t: number, atOnce: boolean) {
  if (!now || t >= now.to || now.pri >= 4 || (!atOnce && now.to - t < 1.2)) return;
  now.src.stop();
  now = null;
  const h = radios.get(HEADSET)?.hiss.gain;
  h?.cancelScheduledValues(0);
  h?.setTargetAtTime(0, t, 0.02);
}
export function speak(id: string, pri = 1, again = 6) {
  if (S.announcer === 'off' || !S.sound || !CLIPS.has(id)) return;
  /* (polite: only what matters, and each thing once a level) */
  if (S.announcer === 'polite' && pri < 2) return;
  const a = ac(),
    b = ready.get(id);
  if (!a) return;
  if (!b) return void load(id);
  const t = a.currentTime;
  if (t - (last.get(id) ?? -99) < again || !fresh(id, pri >= 2 && S.announcer !== 'polite')) return;
  /* (they come first: only what could end your run is said over them) */
  if (pri < 4 && othersTalking(t)) return;
  if (now && t < now.to) {
    if (pri <= now.pri) return;
    now.src.stop();
  }
  last.set(id, t);
  told(id);
  const c = headset(a, id),
    s = a.createBufferSource(),
    go = t + (pri >= 3 ? 0.02 : 0.09),
    end = go + b.duration;
  s.buffer = b;
  s.connect(c.in);
  s.start(go);
  /* the channel opens with a click, and shuts with a breath of noise */
  const g = c.hiss.gain;
  g.cancelScheduledValues(t);
  g.setValueAtTime(c.click, t);
  g.setTargetAtTime(c.under, t + 0.03, 0.02);
  g.setValueAtTime(c.under, end);
  g.linearRampToValueAtTime(c.tail, end + 0.02);
  g.setTargetAtTime(0, end + 0.09, 0.02);
  now = { src: s, pri, to: end + 0.12 };
  if (call && t < call.to) {
    call.g.gain.setTargetAtTime(0.3, t, 0.03);
    call.g.gain.setTargetAtTime(1, end, 0.08);
  }
  if (import.meta.env?.DEV) ((window as unknown as { __said?: string[] }).__said ??= []).push(id);
}

/** something has just been shown on screen or announced */
export function hear(text: string) {
  if (mode !== 'play' || S.announcer === 'off') return;
  const l = HEAR.find((h) => h[0].test(text) && CLIPS.has(h[1]));
  /* (with the radio on, someone there names every boss) */
  if (S.voices && (l?.[1] === 'ann-40' || l?.[1] === 'ann-41')) return;
  if (l) speak(l[1], l[2], l[3]);
}
/** stop mid-word (paused, or the run is over) */
export function hushVoice() {
  asked++;
  call?.src.stop();
  now?.src.stop();
  over?.src.stop();
  under?.src.stop();
  overN++;
  call = now = over = under = null;
  for (const c of radios.values()) {
    c.hiss.gain.cancelScheduledValues(0);
    c.hiss.gain.setValueAtTime(0, AC_now());
  }
}
/** whether it's speaking now (the music dips) */
export const speaking = () => (!!now && AC_now() < now.to) || (!!call && AC_now() < call.to) || (!!over && AC_now() < over.to);

/* ---- radio calls ---- */
const words = (t: string) => t.toLowerCase().replace(/[’']/g, '').match(/[a-z0-9]+/g) ?? [],
  found = new Map<string, string | null>();
/** calls with something in them that a recording can't say (a number, a name, a place): the words that give them away. SIDE is
    whichever side the call names */
const KNOWN: [RegExp, string][] = [
  [/^\d+ of \d+ vehicles made it across/, 'base-10'],
  [/hidden path has been found.*\bpipe\b/i, 'base-14-SIDE'],
  [/hidden path has been found/i, 'base-13-SIDE'],
  [/^We.ve refitted your guns/, 'base-21'],
  [/^It.s tearing the city apart/, 'base-30'],
];
/** the recording for a call: the one whose words are nearly all the same (a call can name what was hit, or how many, which a
    recording can't), and never the wrong side */
export function clipFor(who: string, text: string): string | null {
  const key = who + text;
  let id = found.get(key);
  if (id !== undefined) return id;
  const k0 = KNOWN.find((k) => k[1].startsWith(who) && k[0].test(text))?.[1].replace('SIDE', /\bAim left\b|\bon the left\b/i.test(text) ? 'left' : 'right');
  if (k0) {
    found.set(key, (id = CLIPS.has(k0) ? k0 : null));
    return id;
  }
  const w = new Set(words(text));
  /* (the boss alerts are all alike but for the name, and that has to be right) */
  let best = /They call it/.test(text) ? 0.96 : 0.78;
  id = null;
  for (const [k, t] of Object.entries(LINES)) {
    if (!k.startsWith(who) || !CLIPS.has(k)) continue;
    const v = new Set(words(t));
    if (['left', 'right'].some((s) => k.endsWith('-' + s) && !w.has(s))) continue;
    let same = 0;
    for (const x of v) if (w.has(x)) same++;
    const like = (2 * same) / (v.size + w.size);
    if (like > best) ((best = like), (id = k));
  }
  found.set(key, id);
  return id;
}
/** whoever's calling stops (someone else has come on) */
export function hushCall() {
  asked++;
  coming = null;
  if (call) {
    call.src.stop();
    /* (their static goes with them, unless the announcer's on the same radio) */
    if (!now || AC_now() > now.to || call.hiss !== radios.get(HEADSET)?.hiss.gain) {
      call.hiss.cancelScheduledValues(0);
      call.hiss.setTargetAtTime(0, AC_now(), 0.02);
    }
  }
  call = null;
}
/** seconds until the radio call being said is over */
export const callLeft = () => (call ? Math.max(0, call.to - AC_now()) : coming != null && AC_now() - coming < 1.5 ? 4 : 0);
/** for someone who cuts in on a call: whether it's being said with no more than this many seconds to go. Null when it isn't being said at all */
export const nearlySaid = (id: string, left: number): boolean | null => (call?.id === id && callLeft() > 0 ? callLeft() <= left : coming != null && callLeft() > 0 ? false : null);
/** fetch one ahead of time */
export const voiceReady = (id: string) => void (S.voices && S.sound && load(id));
/** a voice that's part of what's happening, not advice: heard every time, straight away, over whoever else is talking, and nothing cuts it short.
    then: how many seconds it lasts, once it starts */
let over: { src: AudioBufferSourceNode; to: number } | null = null,
  overN = 0;
export function sayOver(id: string, then: (secs: number) => void, _how = '') {
  const a = S.voices && S.sound ? ac() : null;
  if (!a || !CLIPS.has(id)) return;
  const n = ++overN,
    t0 = a.currentTime,
    go = (tries: number) => {
      const b = ready.get(id);
      if (n !== overN) return;
      if (!b) {
        /* (still on its way) */
        if (tries) void load(id).then(() => window.setTimeout(() => go(tries - 1), 100));
        return;
      }
      const t = a.currentTime;
      if (t - t0 > 4) return;
      giveWay(t, true);
      const c = headset(a, id),
        s = a.createBufferSource(),
        fast = rateOf(id),
        end = t + 0.1 + b.duration / fast,
        h = c.hiss.gain;
      s.buffer = b;
      s.playbackRate.value = fast;
      s.connect(c.in);
      s.start(t + 0.1);
      h.cancelScheduledValues(t);
      h.setValueAtTime(c.click, t);
      h.setTargetAtTime(c.under, t + 0.05, 0.02);
      h.setValueAtTime(c.under, end);
      h.linearRampToValueAtTime(c.tail, end + 0.02);
      h.setTargetAtTime(0, end + 0.09, 0.02);
      over = { src: s, to: end + 0.12 };
      then(end - t);
      if (import.meta.env?.DEV) ((window as unknown as { __said?: string[] }).__said ??= []).push(id);
    };
  go(30);
}
/** say a radio call, if there's a recording of it. Each is fetched as it's needed (there are far too many to keep), and
    dropped if it takes too long to come. then: how many seconds it lasts, once it starts */
export function sayCall(id: string, then: (secs: number) => void, how: 'now' | 'scene' | '' = '') {
  const atOnce = !!how;
  const a = S.voices && S.sound ? ac() : null;
  if (!a) return;
  const often = DODGE.test(LINES[id]) && AC_now() - (when.get(id) ?? -99) > DODGE_AGAIN;
  if (how !== 'scene' && !fresh(id, often)) return;
  /* (broken in on, someone else carries on underneath, further down; but nobody talks over themselves) */
  if (atOnce && call && call.who !== whose(id) && call.to - a.currentTime > 0.3) {
    under?.src.stop();
    under = call;
    under.g.gain.cancelScheduledValues(0);
    under.g.gain.setTargetAtTime(0.3, a.currentTime, 0.05);
    call = null;
  }
  hushCall();
  const n = asked,
    t0 = a.currentTime;
  coming = t0;
  void load(id).then(() => {
    const b = ready.get(id),
      t = a.currentTime;
    ready.delete(id);
    if (n === asked) coming = null;
    /* (another call came in since, or the moment has gone) */
    if (!b || n !== asked || t - t0 > 1.5 || mode === 'pause') return;
    giveWay(t, atOnce);
    const go = Math.max(t + (atOnce ? 0.05 : 0.12), now?.to ?? 0);
    if (go - t > 4) return;
    const c = headset(a, id),
      g = a.createGain(),
      s = a.createBufferSource(),
      fast = rateOf(id),
      end = go + b.duration / fast;
    s.buffer = b;
    s.playbackRate.value = fast;
    s.connect(g).connect(c.in);
    s.start(go);
    const h = c.hiss.gain;
    h.cancelScheduledValues(0);
    h.setValueAtTime(c.click, Math.max(0, go - 0.1));
    h.setTargetAtTime(c.under, Math.max(0, go - 0.05), 0.02);
    h.setValueAtTime(c.under, end);
    h.linearRampToValueAtTime(c.tail, end + 0.02);
    h.setTargetAtTime(0, end + 0.09, 0.02);
    call = { src: s, g, hiss: h, to: end + 0.12, who: whose(id), id };
    told(id);
    then(end - t);
    if (import.meta.env?.DEV) ((window as unknown as { __said?: string[] }).__said ??= []).push(id);
  });
}
