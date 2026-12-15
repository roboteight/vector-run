/* The cannon pictures (public/guns/mkN.webp), hand-finished from the promo art at the same angle. Each is the
   left cannon; the right one is drawn mirrored. Coordinates are pixels in the 1344×756 promo picture: crop is
   where the finished picture sits in it (its width and height there, so a picture exported a little bigger or
   smaller still lands in place), base the point the arm swivels on (at the screen's bottom-left corner), muzzle
   where the barrel ends (bolts start here), back how far behind the barrel's end the muzzle flash shows, and
   close is only used by `npm run guns`. That script re-cuts the pictures from the promo art: don't run it now,
   it would overwrite the finished ones. */
export interface Cut {
  crop: [number, number, number, number];
  base: [number, number];
  muzzle: [number, number];
  back: number;
  close: number;
}
export const CUT: Record<string, Cut> = {
  mk1: { crop: [-1, 542, 388, 215], base: [120, 756], muzzle: [382, 552], back: -6, close: 9 },
  mk2: { crop: [-2, 534, 426, 222], base: [120, 756], muzzle: [413, 565], back: -6, close: 9 },
  mk3: { crop: [-6, 519, 442, 241], base: [120, 756], muzzle: [421, 551], back: -6, close: 9 },
  mk4: { crop: [0, 493, 492, 263], base: [120, 756], muzzle: [478, 535], back: -6, close: 9 },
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
