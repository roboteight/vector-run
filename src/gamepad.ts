/* A game controller (Bluetooth or USB, on a phone or a computer), with the buttons where the headset's controllers have them: the sticks aim, the
   right trigger fires and the left one fires your special; A nova, X satellite (or follow), Y airstrike, B or Menu pauses; up on the D-pad switches
   special, down raises the deflector, left and right dodge; the bumpers barrel roll; click the left stick to boost (hold it to brake), the right to
   dodge. In the menus the D-pad or a stick moves, A picks and B goes back. */
import { listKey } from './ui/picker';
import { voicesInit } from './audio/voice';
import { H, W } from './config';
import { $, announce } from './dom';
import { muInit } from './audio/music';
import { thrust, youFly } from './game/airfight';
import { barrelRoll, dodge, nova, target } from './game/combat';
import { endFinale } from './game/finale';
import { pressFollow } from './game/follow';
import { cycleSpecial, fireSpecial, toggleDeflector } from './game/special';
import { endCut } from './game/strikeCut';
import { callAirstrike, callSatellite } from './game/support';
import { G, inp, mode } from './state';
import { act, pause } from './ui/menu';
import { playedOn, byPad } from './ui/hints';
import { vr } from './vr/flag';

const [A, B, X, Y, LB, RB, LT, RT, , MENU, LS, RS, UP, DOWN, LEFT, RIGHT] = [...Array(16).keys()],
  DEAD = 0.16,
  /** how fast a stick pushed right over moves your aim, in virtual units a second */
  SPEED = 820;
let was: boolean[] = [],
  /* (a stick in a menu steps once a push, then again if it's held) */
  step = 0,
  held = '',
  last = 0,
  drift = false;
const dead = (x: number, y: number): [number, number] => {
  const d = Math.hypot(x, y);
  if (d < DEAD) return [0, 0];
  /* (gentle near the middle, for small corrections) */
  const k = Math.min(1, (d - DEAD) / (1 - DEAD)) ** 1.8 / d;
  return [x * k, y * k];
};

/** what a menu, a question or a scene has that can be picked, in view */
const picks = () => {
  const news = document.querySelector<HTMLDialogElement>('dialog[open]'),
    box = news ?? (!$('#menu').hidden ? $('#menu') : !$('#h-dfo').hidden ? $('#h-dfo') : null);
  return box ? [...box.querySelectorAll<HTMLElement>('button, select, input, a[href], [tabindex="0"]')].filter((e) => e.offsetParent && !(e as HTMLButtonElement).disabled) : [];
};
/** to the nearest one that way */
function move(dx: number, dy: number) {
  const all = picks(),
    now = document.activeElement as HTMLElement;
  if (!all.length) return;
  /* (an open dropdown has the stick until you pick or go back) */
  if (listKey(dy < 0 || dx < 0 ? 'ArrowUp' : 'ArrowDown')) return;
  if (now instanceof HTMLInputElement && now.type === 'range' && dx) {
    now.value = String(+now.value + dx * (+now.step || 1));
    now.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  if (!all.includes(now)) return all[0].focus();
  const mid = (e: Element) => {
      const r = e.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    },
    [cx, cy] = mid(now);
  let best: HTMLElement | null = null,
    least = Infinity;
  for (const e of all) {
    if (e === now) continue;
    const [x, y] = mid(e),
      on = (x - cx) * dx + (y - cy) * dy,
      off = Math.abs((x - cx) * dy) + Math.abs((y - cy) * dx);
    if (on > 4 && on + off * 2 < least) {
      least = on + off * 2;
      best = e;
    }
  }
  if (best) return best.focus();
  /* (nothing further that way: scroll what's being read) */
  if (dy) now.closest('#ml, .news-in, #menu')?.scrollBy({ top: dy * 120 });
}
function pick() {
  const e = document.activeElement as HTMLElement;
  if (!picks().includes(e)) return move(0, 1);
  if (!listKey('Enter')) e.click();
}
function back() {
  if (listKey('Escape')) return;
  const news = document.querySelector<HTMLDialogElement>('dialog[open]');
  if (news) return news.close();
  if (!$('#menu').hidden) {
    const b = $('#menu').querySelector<HTMLElement>('[data-a="back"], [data-a="less"], [data-a="resume"]');
    if (b) act(b.dataset.a as Parameters<typeof act>[0]);
  }
}

addEventListener('gamepadconnected', () => announce('Game controller connected.'));
addEventListener('gamepaddisconnected', () => {
  if (!byPad()) return;
  was = [];
  inp.kFire = false;
  thrust(false);
  pause();
});

/** once a frame */
export function stepPad(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (vr.on || !navigator.getGamepads) return;
  const p = [...navigator.getGamepads()].find((g) => g?.connected && g.mapping === 'standard');
  if (!p) return;
  const down = p.buttons.map((b) => b.pressed || b.value > 0.4),
    hit = (i: number) => !!down[i] && !was[i],
    let0 = (i: number) => !down[i] && !!was[i],
    l = dead(p.axes[0] ?? 0, p.axes[1] ?? 0),
    r = dead(p.axes[2] ?? 0, p.axes[3] ?? 0),
    x = Math.max(-1, Math.min(1, l[0] + r[0])),
    y = Math.max(-1, Math.min(1, l[1] + r[1]));
  if (x || y || down.some((d, i) => d && !was[i])) playedOn('pad');
  const asking = !$('#h-dfo').hidden,
    menus = mode !== 'play' && mode !== 'end';
  if (G?.cut || mode === 'end') {
    /* (the ending can be paused too) */
    if (!G.cut && (hit(B) || hit(MENU))) pause();
    else if (hit(A) || hit(B)) G.cut ? endCut() : endFinale();
  } else if (menus || asking || document.querySelector('dialog[open]')) {
    const way = down[UP] || y < -0.45 ? 'u' : down[DOWN] || y > 0.45 ? 'd' : down[LEFT] || x < -0.45 ? 'l' : down[RIGHT] || x > 0.45 ? 'r' : '';
    if (way !== held) {
      held = way;
      step = 0.42;
      if (way) move(way === 'r' ? 1 : way === 'l' ? -1 : 0, way === 'd' ? 1 : way === 'u' ? -1 : 0);
    } else if (way && (step -= dt) < 0) {
      step = 0.13;
      move(way === 'r' ? 1 : way === 'l' ? -1 : 0, way === 'd' ? 1 : way === 'u' ? -1 : 0);
    }
    if (hit(A)) {
      voicesInit();
      muInit();
      pick();
    } else if (hit(B)) asking ? $('#dfo-stay').click() : back();
    else if (hit(MENU)) mode === 'pause' ? act('resume') : asking && pause();
  } else {
    held = '';
    if (x || y) {
      /* (slower over a target, so it's easier to stay on it) */
      const v = SPEED * (target() ? 0.5 : 1) * dt;
      inp.over = false;
      inp.rx = Math.max(10, Math.min(W - 10, inp.rx + x * v));
      inp.ry = Math.max(10, Math.min(H - 10, inp.ry + y * v));
      drift = true;
    } else if (drift && youFly()) {
      /* (flying free, letting go levels you out: your aim eases back to the middle) */
      const dx = W / 2 - inp.rx,
        dy = H / 2 - inp.ry,
        d = Math.hypot(dx, dy),
        go = Math.min(1, (700 * dt) / (d || 1));
      inp.rx += dx * go;
      inp.ry += dy * go;
      if (d < 4) drift = false;
    } else drift = false;
    if (hit(RT)) {
      inp.kFire = true;
      inp.cool = Math.min(inp.cool, 0);
    }
    if (hit(LT)) fireSpecial();
    if (hit(LB)) barrelRoll(-1);
    if (hit(RB)) barrelRoll(1);
    if (hit(A)) nova();
    if (hit(X) && !pressFollow()) callSatellite();
    if (hit(Y)) callAirstrike();
    if (hit(UP)) cycleSpecial();
    if (hit(DOWN)) toggleDeflector();
    if (hit(LEFT)) dodge(-1);
    if (hit(RIGHT)) dodge(1);
    if (hit(RS)) dodge();
    if (hit(LS)) youFly() ? thrust(true) : dodge();
    if (hit(B) || hit(MENU)) pause();
  }
  if (let0(RT)) inp.kFire = false;
  if (let0(LS)) thrust(false);
  was = down;
}
