/* Check the game's own layouts (src/level/locked.ts): every one keeps to the level standards, and every event on the play-anything page is
   in the sector that page says. Run it after changing the generator or the order of the sectors: `npm run check:locked`. */
import { createServer } from 'vite';

/* (the checklist lives with the game, which expects a browser round it) */
const any = () =>
  new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : k === Symbol.iterator ? function* () {} : any()), set: () => true, apply: () => any(), construct: () => any() });
class Watch {
  observe() {}
  unobserve() {}
  disconnect() {}
}
const store = { getItem: () => null, setItem() {}, removeItem() {} };
Object.assign(globalThis, {
  window: globalThis, document: any(), localStorage: store, sessionStorage: store, location: { search: '', pathname: '/', href: 'http://localhost/', hash: '' },
  addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), requestAnimationFrame() {}, ResizeObserver: Watch, IntersectionObserver: Watch, MutationObserver: Watch,
  Image: any(), Audio: any(), Path2D: any(), HTMLElement: class {}, devicePixelRatio: 1, innerWidth: 1200, innerHeight: 700,
});
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const load = (f) => server.ssrLoadModule(f);
const { level } = await load('/src/level/generate.ts'),
  { broken, spdOf, lulls } = await load('/src/level/rules.ts'),
  { lockedSeed } = await load('/src/level/locked.ts'),
  { SCENES } = await load('/src/game/tour.ts'),
  { END } = await load('/src/config.ts');
let bad = 0;
const say = (m) => (bad++, console.log(`  ✗ ${m}`)),
  made = {};
for (let n = 1; n <= END; n++) {
  const s = lockedSeed(n);
  if (s == null) {
    say(`sector ${n} has no layout of its own`);
    continue;
  }
  const L = (made[n] = level(s, n)),
    v = spdOf(n),
    foes = L.waves.filter((w) => w.type !== 'pu' && w.z < L.len).reduce((a, w) => a + w.offs.length, 0),
    q = lulls(L, v)[0];
  console.log(`${String(n).padStart(2)}  seed ${String(s).padStart(5)}  ${Math.round(L.len / v)} s  ${foes} enemies  longest lull ${(q ? (q.b - q.a) / v : 0).toFixed(1)} s  ${[...new Set(L.zones.filter((z) => z.z0 < L.len).map((z) => z.b))].join(', ')}`);
  for (const o of broken(L, n)) say(`sector ${n}: ${o}`);
}
/* (a few only come about in play, so no layout holds them) */
const inPlay = ['war-shape', 'dogfight'];
const holds = (s, n) => !!made[n] && !!s.has(made[n], n);
for (const s of SCENES) if (s.at <= END && !inPlay.includes(s.id) && !holds(s, s.at)) say(`${s.name} (${s.id}) isn't in sector ${s.at}; it's in ${Object.keys(made).filter((n) => holds(s, Number(n))).join(', ') || 'none'}`);
console.log(bad ? `${bad} problems.` : 'Every sector keeps to the rules, and every event is where the checklist says.');
await server.close();
process.exit(bad ? 1 : 0);
