/* Cuts the left cannon out of each Mark's promo picture (public/promo/mkN.webp) as a transparent sprite.
   Run through `npm run guns` (scripts/guns.mjs), which loads this page in headless Chrome and saves what it
   prints. Inside the gun's outline the cyan linework is kept and everything else (the red tunnel behind) is
   darkened; outside it is transparent. The muzzle flash and beam are cut off along a line across the barrel. */
import { CUT } from '../src/render/gunArt';

const out: Record<string, string> = {};
const img = (src: string) =>
  new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = src;
  });

for (const [name, c] of Object.entries(CUT)) {
  const im = await img(`/promo/${name}.webp`),
    [x0, y0, w, h] = c.crop,
    cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d')!;
  g.drawImage(im, -x0, -y0);
  const d = g.getImageData(0, 0, w, h),
    px = d.data,
    /* the barrel's direction, from the arm's base toward the muzzle */
    [mx, my] = [c.muzzle[0] - x0, c.muzzle[1] - y0],
    [bx, by] = [c.base[0] - x0, c.base[1] - y0],
    L = Math.hypot(mx - bx, my - by),
    ux = (mx - bx) / L,
    uy = (my - by) / L,
    keep = (x: number, y: number) => (x - mx) * ux + (y - my) * uy < -c.back;
  /* cyan pixels on the gun's side of the cut line */
  const cy = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        r = px[i],
        gg = px[i + 1],
        b = px[i + 2];
      if (keep(x, y) && b > 60 && b > r + 25 && gg > r + 10) cy[y * w + x] = 1;
    }
  /* close the linework into a solid outline: grow, fill the enclosed holes, shrink */
  const R = c.close;
  const grow = (m: Uint8Array, v: number) => {
    /* square dilation (v = 1) or erosion (v = 0), done as two 1D passes */
    const t = new Uint8Array(w * h),
      o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let hit = v ? 0 : 1;
        for (let k = -R; k <= R && (v ? !hit : hit); k++) {
          const xx = x + k;
          const s = xx < 0 || xx >= w ? (v ? 0 : 1) : m[y * w + xx];
          if (v ? s : !s) hit = v ? 1 : 0;
        }
        t[y * w + x] = hit;
      }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let hit = v ? 0 : 1;
        for (let k = -R; k <= R && (v ? !hit : hit); k++) {
          const yy = y + k;
          const s = yy < 0 || yy >= h ? (v ? 0 : 1) : t[yy * w + x];
          if (v ? s : !s) hit = v ? 1 : 0;
        }
        o[y * w + x] = hit;
      }
    return o;
  };
  let m = grow(cy, 1);
  /* holes: anything not reachable from the top or right edge (the gun runs off the left and bottom edges) */
  const out0 = new Uint8Array(w * h),
    st: number[] = [];
  for (let x = 0; x < w; x++) if (!m[x]) st.push(x);
  for (let y = 0; y < h; y++) if (!m[y * w + w - 1]) st.push(y * w + w - 1);
  for (const s of st) out0[s] = 1;
  while (st.length) {
    const p = st.pop()!,
      x = p % w,
      y = (p - x) / w;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1])
      if (q >= 0 && !m[q] && !out0[q]) {
        out0[q] = 1;
        st.push(q);
      }
  }
  for (let i = 0; i < w * h; i++) m[i] = out0[i] ? 0 : 1;
  m = grow(m, 0);
  for (let i = 0; i < w * h; i++) if (!keep(i % w, (i - (i % w)) / w)) m[i] = 0;
  /* paint: inside, keep cyan light and turn the red tunnel lines dark; outside, transparent */
  for (let i = 0; i < w * h; i++) {
    const j = i * 4,
      r = px[j],
      gg = px[j + 1],
      b = px[j + 2];
    if (!m[i]) {
      px[j + 3] = 0;
      continue;
    }
    if (r > gg + 20 && r > b + 20) {
      px[j] = 0;
      px[j + 1] = 6;
      px[j + 2] = 12;
    } else {
      /* a deep blue-black under the lines, like the vector cannons' fill */
      px[j] = Math.max(r * 0.9, 0);
      px[j + 1] = Math.max(gg, 6);
      px[j + 2] = Math.max(b, 12);
    }
    px[j + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  out[name] = cv.toDataURL('image/webp', 0.92);
}
document.querySelector('#guns-out')!.textContent = JSON.stringify(out);
