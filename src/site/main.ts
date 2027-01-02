/* Vector Run landing page: the hero's flying wireframe tunnel, and the scroll reveals (big headings resolve word by
   word, then the stills and blurbs in their section follow one after another). Everything shows without this
   script; with reduced motion the tunnel is a still frame and the reveals are instant. */
import './theme.scss';
import './site.css';
import { initAnalytics } from '../analytics';
import { showFace } from '../face';
import { initInstall } from '../install';
import { menuBar } from './bar';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
document.documentElement.classList.add('js');
initAnalytics();
menuBar();
showFace();
initInstall();
/* keep the footer's copyright year current (the page says 2026 without the script) */
for (const y of document.querySelectorAll('.year')) y.textContent = String(new Date().getFullYear());

/* ---------- reveals ---------- */
for (const h of document.querySelectorAll<HTMLElement>('[data-split]')) {
  /* wrap each word, keeping the text readable as one phrase */
  const words = (h.textContent ?? '').trim().split(/\s+/);
  h.textContent = '';
  words.forEach((w, i) => {
    const s = document.createElement('span');
    s.className = 'w';
    s.style.setProperty('--i', String(i));
    s.textContent = w;
    h.append(s, i < words.length - 1 ? ' ' : '');
  });
}
/* within each section, things come in one after another after the heading */
for (const sec of document.querySelectorAll('section')) {
  const big = sec.querySelector<HTMLElement>('[data-split]'),
    after = big ? (big.querySelectorAll('.w').length * 90 + 350) / 1000 : 0;
  let n = 0;
  for (const el of sec.querySelectorAll<HTMLElement>('[data-reveal]')) {
    /* items before the heading (the section number, the banner) lead; the rest follow it */
    const lead = big ? big.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING : true;
    el.style.setProperty('--d', `${lead ? n * 0.08 : after + n * 0.12}s`);
    if (!lead) n++;
  }
}
const io = new IntersectionObserver(
  (es) => {
    for (const e of es)
      if (e.isIntersecting) {
        e.target.classList.add('in');
        io.unobserve(e.target);
      }
  },
  { rootMargin: '0px 0px -12% 0px', threshold: 0.12 },
);
for (const el of document.querySelectorAll('[data-reveal], [data-split]')) io.observe(el);
/* the title assembles straight away */
requestAnimationFrame(() => document.querySelector('.title')?.classList.add('in'));

/* ---------- the cannons, filmed in the game: each plays while you can see it. Pause one and it stays paused; with reduced motion or data saving
   on, nothing plays until you press play ---------- */
const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
  clips = [...document.querySelectorAll<HTMLVideoElement>('.marks video')],
  seen = new Set<HTMLVideoElement>(),
  held = new Set<HTMLVideoElement>(),
  ours = new Set<HTMLVideoElement>();
const clipsGo = () => {
  for (const v of clips) {
    const go = seen.has(v) && !document.hidden && !held.has(v) && !calm.matches && !saver;
    if (go && v.paused) v.play().catch(() => {});
    else if (!v.paused && (!seen.has(v) || document.hidden)) {
      ours.add(v);
      v.pause();
    }
  }
};
for (const v of clips) {
  v.addEventListener('pause', () => {
    /* (paused by you, not by scrolling away) */
    if (!ours.delete(v)) held.add(v);
  });
  v.addEventListener('play', () => held.delete(v));
}
const clipIo = new IntersectionObserver(
  (es) => {
    for (const e of es) e.isIntersecting ? seen.add(e.target as HTMLVideoElement) : seen.delete(e.target as HTMLVideoElement);
    clipsGo();
  },
  { threshold: 0.6 },
);
for (const v of clips) clipIo.observe(v);
document.addEventListener('visibilitychange', clipsGo);
calm.addEventListener('change', () => {
  if (calm.matches)
    for (const v of clips)
      if (!v.paused) v.pause();
});

/* ---------- boss versions: one switch swaps every boss picture between Base, Prime and Omega, core shut or open ---------- */
const vers = document.querySelector<HTMLFieldSetElement>('.vers');
if (vers) {
  vers.hidden = false;
  const VER: Record<string, string> = { base: 'base', prime: 'Prime', omega: 'Omega' };
  vers.addEventListener('change', () => {
    const v = vers.querySelector<HTMLInputElement>('input[name=ver]:checked')!.value,
      open = vers.querySelector<HTMLInputElement>('input[name=open]')!.checked;
    for (const li of document.querySelectorAll<HTMLElement>('.bossgrid > li')) {
      const img = li.querySelector('img')!;
      img.src = `/enemies/${li.dataset.boss}-${v}${open ? '-open' : ''}-3d.webp`;
      img.alt = `${li.dataset.name}, ${VER[v]} version${open ? ', core open' : ''}: ${li.dataset.desc}.`;
      if (!calm.matches) {
        img.classList.remove('swap');
        void img.offsetWidth;
        img.classList.add('swap');
      }
    }
  });
}

/* ---------- the hero tunnel: octagon rings rushing past, with wireframe crystals tumbling through ---------- */
const cv = document.querySelector<HTMLCanvasElement>('.tunnel')!,
  g = cv.getContext('2d')!,
  SIDES = 8,
  GAP = 1.4,
  RINGS = 26,
  FOV = 1.1;
let W = 0,
  H = 0,
  dpr = 1,
  t0 = performance.now(),
  running = false,
  raf = 0;

function size() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = cv.clientWidth;
  H = cv.clientHeight;
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
}
/** a world point to the screen: the camera rides down the middle and the tunnel bends gently */
function proj(x: number, y: number, z: number): [number, number, number] | null {
  if (z < 0.15) return null;
  const s = (Math.min(W, H) * FOV) / z;
  return [W / 2 + x * s, H / 2 + y * s, s];
}
/** the tunnel's centre line drifts, so it seems to curve ahead */
const bend = (z: number, t: number): [number, number] => [
  Math.sin(t * 0.35 + z * 0.09) * z * 0.05,
  Math.cos(t * 0.27 + z * 0.07) * z * 0.035,
];
/* a few crystals: random positions along the tunnel, each with its own spin */
const ICO = (() => {
  const p = (1 + Math.sqrt(5)) / 2,
    v = [
      [-1, p, 0],
      [1, p, 0],
      [-1, -p, 0],
      [1, -p, 0],
      [0, -1, p],
      [0, 1, p],
      [0, -1, -p],
      [0, 1, -p],
      [p, 0, -1],
      [p, 0, 1],
      [-p, 0, -1],
      [-p, 0, 1],
    ].map((q) => q.map((c) => c / 1.9));
  const e: [number, number][] = [];
  for (let i = 0; i < 12; i++)
    for (let j = i + 1; j < 12; j++) if (Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]) < 1.1) e.push([i, j]);
  return { v, e };
})();
const crystals = Array.from({ length: 7 }, (_, i) => ({
  a: (i / 7) * Math.PI * 2 + 0.4,
  r: 0.45 + ((i * 37) % 10) / 40,
  z: 3 + i * 5,
  s: 0.12 + ((i * 13) % 5) / 50,
  spin: 0.4 + (i % 3) * 0.3,
  col: i % 3 === 0 ? '#ff52ea' : '#ff2e2e',
}));

function frame(now: number) {
  const t = (now - t0) / 1000,
    speed = calm.matches ? 0 : 3.2,
    travel = t * speed;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.lineJoin = 'round';
  g.globalCompositeOperation = 'lighter';
  const off = travel % GAP,
    rings: [number, number][][] = [];
  for (let i = RINGS; i >= 0; i--) {
    const z = i * GAP - off + 0.2,
      [bx, by] = bend(z, t),
      R: [number, number][] = [];
    for (let k = 0; k <= SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2 + Math.PI / SIDES,
        p = proj(bx + Math.cos(a), by + Math.sin(a) * 0.82, z);
      if (p) R.push([p[0], p[1]]);
    }
    rings[i] = R;
    if (R.length <= SIDES) continue;
    const f = Math.max(0, 1 - z / (RINGS * GAP)),
      a = f * f;
    /* the ring: a soft wide glow, then a crisp line */
    g.strokeStyle = '#ff2e2e';
    g.globalAlpha = a * 0.22;
    g.lineWidth = 6;
    g.beginPath();
    R.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.globalAlpha = a * 0.9;
    g.lineWidth = 1.2;
    g.stroke();
  }
  /* the long edges between rings, and every few rings a cross-brace */
  g.strokeStyle = '#ff2e2e';
  for (let i = 0; i < RINGS; i++) {
    const A = rings[i],
      B = rings[i + 1];
    if (!A || !B || A.length <= SIDES || B.length <= SIDES) continue;
    const z = i * GAP,
      f = Math.max(0, 1 - z / (RINGS * GAP));
    g.globalAlpha = f * f * 0.7;
    g.lineWidth = 1;
    g.beginPath();
    for (let k = 0; k < SIDES; k++) {
      g.moveTo(A[k][0], A[k][1]);
      g.lineTo(B[k][0], B[k][1]);
    }
    g.stroke();
  }
  /* crystals tumbling toward you */
  for (const c of crystals) {
    let z = (c.z - travel) % (RINGS * GAP);
    if (z < 0) z += RINGS * GAP;
    const [bx, by] = bend(z, t),
      cx = bx + Math.cos(c.a) * c.r,
      cy = by + Math.sin(c.a) * c.r * 0.82,
      r1 = t * c.spin,
      r2 = t * c.spin * 0.7,
      P = ICO.v.map(([x, y, w]) => {
        const x1 = x * Math.cos(r1) - w * Math.sin(r1),
          z1 = x * Math.sin(r1) + w * Math.cos(r1),
          y1 = y * Math.cos(r2) - z1 * Math.sin(r2),
          z2 = y * Math.sin(r2) + z1 * Math.cos(r2);
        return proj(cx + x1 * c.s, cy + y1 * c.s, z + z2 * c.s);
      }),
      f = Math.max(0, 1 - z / (RINGS * GAP));
    g.strokeStyle = c.col;
    for (const [w, al] of [
      [5, 0.18],
      [1.2, 0.95],
    ]) {
      g.globalAlpha = f * al;
      g.lineWidth = w;
      g.beginPath();
      for (const [i, j] of ICO.e) {
        const a = P[i],
          b = P[j];
        if (!a || !b) continue;
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0], b[1]);
      }
      g.stroke();
    }
  }
  /* a cyan reticle glinting at the vanishing point */
  const [vx, vy] = bend(RINGS * GAP * 0.5, t),
    vp = proj(vx, vy, RINGS * GAP * 0.5);
  if (vp) {
    g.globalAlpha = 0.5;
    g.strokeStyle = '#2ee8ff';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(vp[0], vp[1], 14, 0, Math.PI * 2);
    g.moveTo(vp[0] - 22, vp[1]);
    g.lineTo(vp[0] - 6, vp[1]);
    g.moveTo(vp[0] + 6, vp[1]);
    g.lineTo(vp[0] + 22, vp[1]);
    g.moveTo(vp[0], vp[1] - 22);
    g.lineTo(vp[0], vp[1] - 6);
    g.moveTo(vp[0], vp[1] + 6);
    g.lineTo(vp[0], vp[1] + 22);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  /* darken the middle a touch so the title reads */
  const v = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.6);
  v.addColorStop(0, '#000000b0');
  v.addColorStop(0.5, '#00000060');
  v.addColorStop(1, '#00000000');
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  if (running && !calm.matches) raf = requestAnimationFrame(frame);
}
function start() {
  if (running) return;
  running = true;
  raf = requestAnimationFrame(frame);
}
function stop() {
  running = false;
  cancelAnimationFrame(raf);
}
size();
/* only animate while the hero is on screen and the tab is visible; with reduced motion, draw one still frame */
new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? start() : stop())).observe(cv);
addEventListener('resize', () => {
  size();
  if (!running || calm.matches) requestAnimationFrame(frame);
});
calm.addEventListener('change', () => {
  stop();
  start();
});
if (calm.matches) requestAnimationFrame(frame);

/* the header shows which part of the page you're in */
{
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.nav ul a[href^="#"]')],
    parts = links.map((a) => document.querySelector<HTMLElement>(a.hash));
  let queued = false;
  const where = () => {
    queued = false;
    const line = innerHeight * 0.35;
    let on = -1;
    parts.forEach((p, i) => {
      const r = p?.getBoundingClientRect();
      if (r && r.top <= line && r.bottom > line) on = i;
    });
    /* (each part is linked twice: across the header, and under About on a smaller screen) */
    links.forEach((a, i) => (on >= 0 && parts[i] === parts[on] ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  };
  const soon = () => {
    if (!queued) requestAnimationFrame(where);
    queued = true;
  };
  addEventListener('scroll', soon, { passive: true });
  addEventListener('resize', soon);
  where();
}
