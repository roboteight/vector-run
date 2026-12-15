/* The cannon pictures cut from the promo art (public/guns/mkN.webp, made by `npm run guns`).
   Each is the left cannon; the right one is drawn mirrored. Coordinates are pixels in the 1344×756 promo
   picture: crop is the box cut out, base the point the arm swivels on (at the screen's bottom-left corner),
   muzzle where the barrel ends (bolts start here), back how far behind the barrel's end the cut runs (negative
   keeps a sliver of the flash beyond it, so the whole barrel always shows), and
   close how big a gap in the linework still counts as inside the gun. */
export interface Cut {
  crop: [number, number, number, number];
  base: [number, number];
  muzzle: [number, number];
  back: number;
  close: number;
}
export const CUT: Record<string, Cut> = {
  mk1: { crop: [0, 470, 470, 286], base: [120, 756], muzzle: [382, 552], back: -6, close: 9 },
  mk2: { crop: [0, 430, 520, 326], base: [120, 756], muzzle: [413, 565], back: -6, close: 9 },
  mk3: { crop: [0, 430, 540, 326], base: [120, 756], muzzle: [421, 551], back: -6, close: 9 },
  mk4: { crop: [0, 400, 560, 356], base: [120, 756], muzzle: [478, 535], back: -6, close: 9 },
};

/** the cannon pictures, loaded once; until one has loaded (or if it can't, as when the game is opened from a
    file) the line-drawn cannons stand in */
const IMG: (HTMLImageElement | null)[] = [null];
let ok = [false, false, false, false, false];
if (typeof Image !== 'undefined')
  for (let n = 1; n <= 4; n++) {
    const im = new Image();
    im.decoding = 'async';
    im.src = `/guns/mk${n}.webp`;
    im.onload = () => (ok = ok.map((v, i) => (i === n ? true : v)));
    IMG.push(im);
  }
export const gunImg = (tier: number) => (ok[tier] ? IMG[tier] : null);
