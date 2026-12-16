/* The VR keyboard, for typing a cheat code from the pause menu (the headset's own keyboard doesn't show inside
   VR). It is drawn on the menu panel in place of the menu: point at a key and pull the trigger, or move between
   keys with a thumbstick and press A. B goes back to the menu. */
import { GUN } from '../config';
import { CODE_MAX, CODES } from '../game/cheats';

export interface Key {
  /** a letter, or back, cancel or enter */
  k: string;
  label: string;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const kb = {
  open: false,
  text: '',
  /** what the last Enter said, when the code was wrong */
  note: '',
};

/** the keys on a 1024-pixel-wide canvas */
export const KEYS: Key[] = (() => {
  const out: Key[] = [],
    kw = 84,
    gap = 10,
    top = 340,
    kh = 92,
    row = (r: number, items: [string, string, number][]) => {
      const w = items.reduce((s, it) => s + it[2] * kw + (it[2] - 1) * gap, 0) + (items.length - 1) * gap;
      let x = (1024 - w) / 2;
      for (const [k, label, n] of items) {
        const kw2 = n * kw + (n - 1) * gap;
        out.push({ k, label, row: r, x, y: top + r * (kh + gap), w: kw2, h: kh });
        x += kw2 + gap;
      }
    },
    letters = (s: string): [string, string, number][] => [...s].map((c) => [c.toLowerCase(), c, 1]);
  row(0, letters('QWERTYUIOP'));
  row(1, letters('ASDFGHJKL'));
  row(2, [...letters('ZXCVBNM'), ['back', 'Delete', 2]]);
  row(3, [
    ['cancel', 'Cancel', 4],
    ['enter', 'Enter', 4],
  ]);
  return out;
})();

export function openKeyboard() {
  kb.open = true;
  kb.text = '';
  kb.note = '';
}

/** the key a thumbstick move lands on: along the row, or to the nearest key in the row above or below */
export function moveKey(from: number, dx: number, dy: number): number {
  const a = KEYS[from] ?? KEYS[0];
  if (dx) {
    const j = from + dx;
    return KEYS[j]?.row === a.row ? j : from;
  }
  const row = a.row + dy,
    cx = a.x + a.w / 2;
  let best = from,
    bd = Infinity;
  KEYS.forEach((k, i) => {
    if (k.row !== row) return;
    const d = Math.abs(k.x + k.w / 2 - cx);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** press a key: gives the code's action when Enter finds one, 'close' when the keyboard should close */
export function pressKey(k: string): (() => void) | 'close' | null {
  if (k === 'cancel') return 'close';
  if (k === 'back') kb.text = kb.text.slice(0, -1);
  else if (k === 'enter') {
    const run = CODES[kb.text];
    if (run) return run;
    kb.note = kb.text ? `“${kb.text.toUpperCase()}” isn't a code.` : 'Type a code first.';
    kb.text = '';
  } else if (kb.text.length < CODE_MAX + 4) {
    kb.text += k;
    kb.note = '';
  }
  return null;
}

/** draw the keyboard on the menu panel's canvas, with key hover picked */
export function drawKeyboard(x: CanvasRenderingContext2D, cv: HTMLCanvasElement, hover: number, font: string) {
  const pad = 64;
  x.textBaseline = 'alphabetic';
  x.fillStyle = '#ffffff';
  x.font = `700 68px ${font}`;
  x.fillText('Cheat code', pad, 120);
  /* the text so far, in a field with a caret */
  x.beginPath();
  x.roundRect(pad, 160, cv.width - pad * 2, 96, 14);
  x.fillStyle = '#000000';
  x.fill();
  x.lineWidth = 4;
  x.strokeStyle = '#7f98a3';
  x.stroke();
  x.fillStyle = '#ffffff';
  x.font = `600 52px ${font}`;
  const t = kb.text.toUpperCase();
  x.fillText(t, pad + 28, 226);
  x.fillStyle = GUN;
  x.fillRect(pad + 32 + x.measureText(t).width, 184, 5, 52);
  x.font = `400 32px ${font}`;
  x.fillStyle = kb.note ? '#ffd23d' : '#b4c8d2';
  x.fillText(kb.note || 'Type a code and press Enter.', pad, 310);
  KEYS.forEach((k, i) => {
    x.beginPath();
    x.roundRect(k.x, k.y, k.w, k.h, 12);
    if (i === hover) {
      x.fillStyle = GUN;
      x.fill();
      x.fillStyle = '#00141c';
    } else {
      x.lineWidth = 4;
      x.strokeStyle = GUN;
      x.stroke();
      x.fillStyle = '#ffffff';
    }
    x.font = `600 ${k.label.length > 1 ? 36 : 44}px ${font}`;
    const w = x.measureText(k.label).width;
    x.fillText(k.label, k.x + (k.w - w) / 2, k.y + k.h / 2 + 15);
  });
  x.font = `400 30px ${font}`;
  x.fillStyle = '#b4c8d2';
  x.fillText('Point at a key and pull the trigger, or move with a', pad, 790);
  x.fillText('thumbstick and press A. B goes back.', pad, 830);
}
