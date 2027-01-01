/* Keyboard, mouse and touch. Nothing needs dragging: tapping aims and fires where you tap, and the aiming pad's four arrows can be tapped
   (sliding a thumb on it is the quick way). */
import { initChat } from './ui/chat';
import { H, W } from './config';
import { $, announce, cv, scr } from './dom';
import { muInit } from './audio/music';
import { CODE_MAX, CODES } from './game/cheats';
import { boost, thrust } from './game/airfight';
import { pressFollow } from './game/follow';
import { barrelRoll, dodge, nova } from './game/combat';
import { cycleSpecial, fireSpecial, pickSpecial, toggleDeflector } from './game/special';
import { onPick } from './ui/revolver';
import { S, save } from './settings';
import { G, inp, mode } from './state';
import { callAirstrike, callSatellite } from './game/support';
import { openOptions, pause } from './ui/menu';
import { vr } from './vr/flag';

/** the last few letters typed, for the cheat codes (game/cheats.ts) */
let CB = '';
const MAP: Record<string, string> = {
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  a: 'a',
  d: 'd',
  w: 'w',
  s: 's',
  A: 'a',
  D: 'd',
  W: 'w',
  S: 's',
};
const isFire = (k: string) => k === ' ' || k === 'j' || k === 'J';
/** which Shift: left side-steps left, right side-steps right */
const shiftSide = (e: KeyboardEvent) => (e.code === 'ShiftLeft' ? -1 : e.code === 'ShiftRight' ? 1 : 0);

function aimAt(e: PointerEvent) {
  const r = cv.getBoundingClientRect();
  inp.rx = Math.max(0, Math.min(W, ((e.clientX - r.left) / r.width) * W));
  inp.over = false;
  inp.ry = Math.max(0, Math.min(H, ((e.clientY - r.top) / r.height) * H));
}

/** a touch screen: the aiming pad for your left thumb and Fire for your right, with the picture clear of both (style.css, html.touch) */
function initTouch() {
  const mq = matchMedia('(hover: none) and (pointer: coarse)'),
    set = () => document.documentElement.classList.toggle('touch', mq.matches);
  set();
  mq.addEventListener('change', set);
  /* (simar-ui's D-pad by looks; the script is ours, because its own lets the first few pixels of a slide go, and those matter for aiming) */
  const pad = $('#pad'),
    fireB = $('#fire');
  pad.classList.add('is-enhanced');
  let id = -1,
    /* the thumb: where it last was, when, how far it has slid since it landed, and which arrow it landed on */
    lx = 0,
    ly = 0,
    at = 0,
    t0 = 0,
    slid = 0,
    on: Element | null = null;
  const aimTo = (x: number, y: number) => {
      inp.over = false;
      inp.rx = Math.max(0, Math.min(W, x));
      inp.ry = Math.max(0, Math.min(H, y));
    },
    /* (the knob sits under your thumb, as far as the pad's rim) */
    nub = (e?: PointerEvent) => {
      const r = pad.getBoundingClientRect(),
        x = e ? ((e.clientX - r.left) / r.width - 0.5) * 2 : 0,
        y = e ? ((e.clientY - r.top) / r.height - 0.5) * 2 : 0,
        d = Math.max(1, Math.hypot(x, y));
      pad.style.setProperty('--x', String(x / d));
      pad.style.setProperty('--y', String(y / d));
      pad.classList.toggle('is-sliding', !!e);
    },
    /* like a laptop's trackpad: your aim goes exactly as your thumb slides, a little less than it for a slow, careful slide and further for a
       quick one, and stops when it stops */
    slide = (e: PointerEvent) => {
      const dx = e.clientX - lx,
        dy = e.clientY - ly,
        d = Math.hypot(dx, dy);
      if (!d) return;
      const v = d / Math.max(4, e.timeStamp - at),
        gain = (0.85 + 1.75 * Math.max(0, Math.min(1, (v - 0.1) / 0.8))) * (W / cv.getBoundingClientRect().width);
      lx = e.clientX;
      ly = e.clientY;
      at = e.timeStamp;
      slid += d;
      aimTo(inp.rx + dx * gain, inp.ry + dy * gain);
      nub(e);
    },
    step = (b: Element | null, k = 1) => {
      const [x, y] = STEPS[(b as HTMLElement | null)?.dataset.direction ?? ''] ?? [0, 0];
      aimTo(inp.rx + x * 90 * k, inp.ry + y * 70 * k);
    },
    STEPS: Record<string, [number, number]> = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
  /* (without this a phone's browser holds back the first few millimetres of every slide, in case it's a tap) */
  pad.addEventListener('touchstart', (e) => mode === 'play' && e.cancelable && e.preventDefault(), { passive: false });
  pad.addEventListener('pointerdown', (e) => {
    if (mode !== 'play' || id >= 0) return;
    e.preventDefault();
    id = e.pointerId;
    on = (e.target as Element).closest('button');
    lx = e.clientX;
    ly = e.clientY;
    at = t0 = e.timeStamp;
    slid = 0;
    pad.setPointerCapture(id);
    nub(e);
  });
  pad.addEventListener('pointermove', (e) => e.pointerId === id && mode === 'play' && slide(e));
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    pad.addEventListener(t, (e) => {
      if (e.pointerId !== id) return;
      id = -1;
      nub();
      /* a quick tap, no sliding: an arrow moves your aim a small step, and the middle brings it back to the centre */
      if (t !== 'pointerup' || mode !== 'play' || slid > 5 || e.timeStamp - t0 > 260) return;
      if (on) step(on, 0.4);
      else aimTo(W / 2, H / 2);
    });
  /* (a screen reader's or a switch's press: each one moves your aim a bigger step) */
  for (const b of pad.querySelectorAll('button')) b.addEventListener('click', (e) => e.detail || step(b));
  let held = -1;
  fireB.addEventListener('pointerdown', (e) => {
    if (mode !== 'play') return;
    e.preventDefault();
    held = e.pointerId;
    fireB.setPointerCapture(held);
    inp.kFire = true;
    inp.cool = Math.min(inp.cool, 0);
    fireB.classList.add('on');
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    fireB.addEventListener(t, (e) => {
      if (e.pointerId !== held) return;
      held = -1;
      inp.kFire = false;
      fireB.classList.remove('on');
    });
  fireB.addEventListener('click', (e) => {
    if (e.detail) return;
    inp.kFire = true;
    setTimeout(() => (inp.kFire = held >= 0), 260);
  });
  for (const el of [pad, fireB]) el.addEventListener('contextmenu', (e) => e.preventDefault());
}

let codeT = 0;
/** whether what's been typed ends part-way into code c (at least three letters in) */
function midCode(c: string) {
  for (let n = Math.min(c.length - 1, CB.length); n >= 3; n--) if (CB.endsWith(c.slice(0, n))) return true;
  return false;
}
export function initInput() {
  initTouch();
  addEventListener('keydown', (e) => {
    if (mode !== 'play' || (e.target as Element).closest?.('#opts') || e.metaKey || e.ctrlKey || e.altKey) return;
    /* (Letter shortcuts off: every one of these has a button) */
    if (!S.letters && e.key.length === 1 && e.key !== ' ') return;
    if (e.key.length === 1) {
      CB = (CB + e.key.toLowerCase()).slice(-CODE_MAX);
      const code = Object.keys(CODES).find((c) => CB.endsWith(c));
      if (code) {
        e.preventDefault();
        /* a code that starts a longer one (ARMED, in ARMEDTOTHECORE) waits a moment in case you're still typing */
        if (Object.keys(CODES).some((c) => c.length > code.length && c.startsWith(code))) {
          clearTimeout(codeT);
          const at = CB;
          codeT = window.setTimeout(() => {
            if (CB === at) {
              CB = '';
              CODES[code]();
            }
          }, 1100);
          return;
        }
        clearTimeout(codeT);
        CB = '';
        CODES[code]();
        return;
      }
      /* part-way through typing a code (three letters or more in): its letters don't set off their controls */
      if (!MAP[e.key] && Object.keys(CODES).some((c) => midCode(c))) {
        e.preventDefault();
        return;
      }
    }
    if (MAP[e.key]) {
      inp.keys[MAP[e.key]] = true;
      inp.over = false;
      e.preventDefault();
    } else if (isFire(e.key)) {
      /* Space presses whichever button has the focus, as anywhere else. (Not one you were already holding to fire, nor in
         the first moment of the dogfight offer, whose button takes the focus while you may still be tapping Space) */
      const btn = e.key === ' ' && (e.target as Element).closest?.('button');
      if (btn && !e.repeat && !(G.af?.ph === 'offer' && G.af.t < 0.7)) return;
      inp.kFire = true;
      e.preventDefault();
    } else if ((e.key === 'm' || e.key === 'M') && !CB.endsWith('im') && !CB.endsWith('arm')) {
      /* (the m in "imboring" and "armed" doesn't toggle the music) */
      e.preventDefault();
      if (!e.repeat) {
        S.music = !S.music;
        $<HTMLInputElement>('#o-music').checked = S.music;
        save();
        if (S.music) muInit();
        announce(S.music ? 'Music on.' : 'Music off.');
      }
    } else if (e.key === 'e' || e.key === 'E') {
      /* the e in "armed" doesn't raise the deflector */
      e.preventDefault();
      if (!e.repeat && !CB.endsWith('arme')) toggleDeflector();
    } else if (e.key === 'q' || e.key === 'Q') {
      e.preventDefault();
      if (!e.repeat) cycleSpecial();
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      if (!e.repeat) fireSpecial();
    } else if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      if (!e.repeat) thrust(true);
    } else if (e.key === 'h' || e.key === 'H') {
      e.preventDefault();
      if (!e.repeat) pressFollow();
    } else if (e.key === 'v' || e.key === 'V') {
      e.preventDefault();
      if (!e.repeat) callSatellite();
    } else if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      if (!e.repeat) callAirstrike();
    } else if (e.key === 'b' || e.key === 'B') {
      /* the b in "imboring" and "unstoppable" doesn't fire a nova */
      e.preventDefault();
      if (!e.repeat && !CB.endsWith('imb') && !CB.endsWith('unstoppab') && !CB.endsWith('unstopab')) nova();
    } else if (e.key === 'Shift' || e.key === 'k' || e.key === 'K') {
      e.preventDefault();
      if (!e.repeat) {
        const sd = shiftSide(e);
        if (sd) {
          G.dhold = sd;
          G.sh[sd] = 1;
        }
        dodge(sd);
      }
    } else if (/^[zxZX]$/.test(e.key)) {
      /* a barrel roll: Z rolls left, X rolls right */
      e.preventDefault();
      if (!e.repeat) barrelRoll(e.key === 'z' || e.key === 'Z' ? -1 : 1);
    } else if ((e.key === 'r' || e.key === 'R') && !CB.endsWith('ar') && !CB.endsWith('bor')) {
      /* R rolls the way you're steering (the r in "armed" and "imboring" doesn't roll) */
      e.preventDefault();
      if (!e.repeat) barrelRoll();
    } else if (e.key === 'Escape' || ((e.key === 'p' || e.key === 'P') && !CB.endsWith('unstop') && !CB.endsWith('unstopp'))) {
      /* (the p's in "unstoppable" don't pause) */
      e.preventDefault();
      pause();
    }
  });
  addEventListener('keyup', (e) => {
    if (G && e.key === 'Shift') {
      /* with both Shifts down the last one pressed wins; letting go falls back to the other */
      const sd = shiftSide(e),
        h = G.sh;
      if (sd) h[sd] = 0;
      else h[-1] = h[1] = 0;
      G.dhold = h[G.dhold] ? G.dhold : h[-1] ? -1 : h[1] ? 1 : 0;
    }
    if (MAP[e.key]) inp.keys[MAP[e.key]] = false;
    if (isFire(e.key)) inp.kFire = false;
    if (e.key === 't' || e.key === 'T') thrust(false);
  });
  /* onto one of the buttons over the view: your aim was on its way there, not steering (off any other edge it still counts) */
  cv.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && (e.relatedTarget as Element | null)?.closest?.('#hud button')) inp.over = true;
  });
  $('#gear').addEventListener('click', openOptions);
  initChat();
  cv.addEventListener('pointermove', (e) => {
    if (mode === 'play' && (e.pointerType === 'mouse' || inp.pFire)) aimAt(e);
  });
  cv.addEventListener('pointerdown', (e) => {
    if (mode !== 'play') return;
    aimAt(e);
    inp.pFire = true;
    inp.cool = Math.min(inp.cool, 0);
    try {
      cv.setPointerCapture(e.pointerId);
    } catch {
      /* capture is optional */
    }
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    cv.addEventListener(t, () => (inp.pFire = false));
  /* pause when the window loses focus or the tab is hidden */
  addEventListener('blur', () => {
    /* in VR the page loses focus to the headset; the VR session pauses the game itself when it's interrupted */
    if (vr.on) return;
    inp.keys = {};
    if (G) {
      G.dhold = 0;
      G.sh = {};
    }
    inp.kFire = inp.pFire = false;
    pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !vr.on) pause();
  });
  $('#bomb').addEventListener('click', () => {
    nova();
    scr.focus({ preventScroll: true });
  });
  {
    /* tap to boost, press and hold to brake; a screen reader's click, which can't be held, boosts */
    const b = $('#boost');
    b.addEventListener('pointerdown', (e) => {
      b.setPointerCapture(e.pointerId);
      thrust(true);
    });
    for (const t of ['pointerup', 'pointercancel'] as const) b.addEventListener(t, () => thrust(false));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    /* (Space and Enter can be tapped or held on it too) */
    const isPress = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
    b.addEventListener('keydown', (e) => {
      if (!isPress(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) thrust(true);
    });
    b.addEventListener('keyup', (e) => {
      if (!isPress(e)) return;
      e.preventDefault();
      thrust(false);
    });
    b.addEventListener('click', (e) => {
      if (!e.detail) boost();
      scr.focus({ preventScroll: true });
    });
  }
  $('#sat').addEventListener('click', () => {
    callSatellite();
    scr.focus({ preventScroll: true });
  });
  $('#air').addEventListener('click', () => {
    callAirstrike();
    scr.focus({ preventScroll: true });
  });
  $('#defl').addEventListener('click', () => {
    toggleDeflector();
    scr.focus({ preventScroll: true });
  });
  $('#spec').addEventListener('click', () => {
    fireSpecial();
    scr.focus({ preventScroll: true });
  });
  $('#spsw').addEventListener('click', () => {
    cycleSpecial();
    scr.focus({ preventScroll: true });
  });
  onPick((k) => {
    pickSpecial(k);
    scr.focus({ preventScroll: true });
  });
  $('#dodge').addEventListener('click', () => {
    dodge();
    scr.focus({ preventScroll: true });
  });
  for (const [id, dir] of [['#roll-l', -1], ['#roll-r', 1]] as const)
    $(id).addEventListener('click', () => {
      barrelRoll(dir);
      scr.focus({ preventScroll: true });
    });
}
