/* The buttons over the picture: an icon, a name and how many you have left. A computer shows the name, a phone or tablet the icon, in a
   small round button (style.css). What each one is called doesn't change (its aria-label), and How to play shows every icon with its name. */
import { ICON } from './revolver';

/* line icons, 24 across, drawn as the special weapons' are */
export const LINE = {
  dodge: 'M9 6l-6 6 6 6M15 6l6 6-6 6',
  defl: 'M12 3c2.6 2 5.2 2.7 8 2.8 0 7-2.6 12-8 15.2C6.6 17.8 4 12.8 4 5.8 6.8 5.7 9.4 5 12 3z',
  boost: 'M5 12l7-7 7 7M5 19l7-7 7 7',
  sat: 'M9.5 3.5h5v5h-5zM9.5 6H3M14.5 6H21M3 3.8v4.4M21 3.8v4.4M12 8.5V20M7.5 20.5h9',
  air: 'M12 2.5l2 6.5 7 5v2l-7-2-.5 4.5 2.5 2v1L12 20.5 8 21.5v-1l2.5-2L10 14l-7 2v-2l7-5z',
  spsw: 'M4 8.5h15l-4-4M20 15.5H5l4 4',
  spec: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z',
  bomb: 'M16 14.5a6.2 6.2 0 1 1-12.4 0a6.2 6.2 0 1 1 12.4 0zM14.3 10.2l2.4-2.4M16.7 7.8c1-1.6 2.4-1.2 3 .4M18 3.5l.4 1.5M22 5.5l-1.4.9',
};
export type Icon = keyof typeof LINE;
export function icon(d: string) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('focusable', 'false');
  s.classList.add('ic');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}
/** what a button says: "Nova ×2" is the name and how many. kind: the special weapon ready to fire, for its own icon */
export function face(b: HTMLElement, text: string, kind?: keyof typeof ICON | null) {
  const [name, n] = text.split(' ×'),
    t = document.createElement('span'),
    c = document.createElement('b');
  t.className = 'nm';
  t.textContent = name + (n ? ' ' : '');
  c.className = 'ct';
  c.textContent = n ? '×' + n : '';
  b.replaceChildren(icon(kind ? ICON[kind] : LINE[b.id as Icon]), t, ...(n ? [c] : []));
}
/** every button as the page has it, once at the start */
export function initFaces() {
  for (const id of Object.keys(LINE)) {
    const b = document.getElementById(id);
    if (b) face(b, b.textContent!.trim());
  }
}
