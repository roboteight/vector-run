/* Whether the browser can show the game in a VR headset, and whether it is doing so now. Kept apart from the VR
   renderer (vr/vr.ts), which pulls in Three.js and is only built into the VR edition. */
import type { Part } from '../render/record';

export const vr = {
  /** the browser offers immersive VR (a headset's own browser, or a desktop browser with a headset attached) */
  ok: false,
  /** a VR session is running: the headset draws the game and the page's own frame loop stands aside */
  on: false,
  /** this frame's enemies, bosses and fighters, recorded in camera space by the renderer for the VR scene */
  parts: [] as Part[],
  /** both cannons follow one hand, as on a flat screen, instead of each hand firing its own (saved) */
  linked: (() => {
    try {
      return localStorage.getItem('vector-run-linked') === '1';
    } catch {
      return false;
    }
  })(),
};

/** link or unlink the cannons, and remember the choice */
export function setLinked(on: boolean) {
  vr.linked = on;
  try {
    localStorage.setItem('vector-run-linked', on ? '1' : '0');
  } catch {
    /* storage blocked: it lasts this visit */
  }
}

/** ask the browser whether it can run immersive VR; found runs once if it can */
export function detectVR(found: () => void) {
  navigator.xr
    ?.isSessionSupported('immersive-vr')
    .then((ok) => {
      if (!ok) return;
      vr.ok = true;
      found();
    })
    .catch(() => {});
}
