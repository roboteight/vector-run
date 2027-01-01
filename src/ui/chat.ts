/* On a phone, the words on screen (radio calls, goals, pickups) would cover the picture. There they come one line at a time beside a chat button on the
   left, and the button shows the last few in full. Which screens get it is up to the stylesheet; larger ones keep the strip and the stack of messages
   (radio.ts, toasts.ts). Screen readers hear every message as it comes from the game's live region, and can read the list. */
import { $ } from '../dom';

export interface Said {
  who: string;
  text: string;
  col: string;
}
/** how many the button brings back (3 when the phone's on its side: style.css) */
const KEPT = 5,
  /** and how many wait for their turn on the line. Any more would be old news by the time they came up, so they only go in the list */
  WAITING = 3;

/** put pieces together into lines of at most this many letters */
const pack = (bits: string[], most: number) =>
  bits.reduce<string[]>((out, w) => {
    const last = out.length - 1;
    if (last >= 0 && out[last].length + 1 + w.length <= most) out[last] += ` ${w}`;
    else out.push(w);
    return out;
  }, []);
/** cut into lines of at most this many letters: between sentences if they fit, and between words if they don't */
export const lines = (text: string, most: number) =>
  pack(text.trim().split(/(?<=[.!?…])\s+/), most).flatMap((s) => (s.length <= most ? [s] : pack(s.split(/\s+/), most)));
/** long enough to read */
export const readFor = (line: string) => Math.max(1400, 500 + line.length * 45);

let said: Said[] = [],
  waiting: Said[] = [],
  /** what's left of the one on the line now */
  rest: string[] = [],
  now: Said | undefined,
  t = 0;

const list = () => $('#h-chat-list');
function write(s: Said, into: HTMLElement, text = s.text) {
  into.style.setProperty('--c', s.col);
  const who = document.createElement('small');
  who.textContent = s.who ? `${s.who}: ` : '';
  into.replaceChildren(who, text);
}
function fill() {
  list().replaceChildren(
    ...said.map((s) => {
      const li = document.createElement('li');
      write(s, li);
      return li;
    }),
  );
}
function next() {
  const el = $('#h-chat-line');
  if (!rest.length) {
    now = waiting.shift();
    if (!now) return void ((el.hidden = true), (t = 0));
    /* (the letters that fit beside the button, the speaker's name included) */
    rest = lines(now.text, Math.max(16, Math.floor((el.parentElement!.clientWidth || 300) / 8) - 6 - now.who.length));
  }
  const line = rest.shift()!;
  write(now!, el, line);
  el.hidden = false;
  t = window.setTimeout(next, readFor(line));
}
/** a message. urgent: it's about this very second, so it takes the line from whatever is on it */
export function chat(who: string, text: string, col: string, urgent = false) {
  const s = { who, text, col };
  /* (the same one again isn't news) */
  if (said.at(-1)?.text === text) return;
  said = [...said, s].slice(-KEPT);
  if (!list().hidden) fill();
  if (urgent) {
    waiting = [s, ...waiting].slice(0, WAITING);
    rest = [];
    clearTimeout(t);
    return next();
  }
  waiting = [...waiting, s].slice(-WAITING);
  if (!t) next();
}
/** open or shut the list */
function show(on: boolean) {
  if (on) fill();
  else list().replaceChildren();
  list().hidden = !on;
  $('#h-chat').setAttribute('aria-expanded', String(on));
}
/** a new run, or leaving the game */
export function chatOff() {
  clearTimeout(t);
  t = 0;
  said = [];
  waiting = [];
  rest = [];
  $('#h-chat-line').hidden = true;
  show(false);
}
export const initChat = () => $('#h-chat').addEventListener('click', () => show(!!list().hidden));
