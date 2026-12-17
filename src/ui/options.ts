/* The Options form under the game: applied straight away and remembered. */
import { $, scr } from '../dom';
import { muInit, muSetVolume } from '../audio/music';
import { S, save, type Settings } from '../settings';

export function initOptions() {
  /* the form only holds live settings; it is never submitted */
  $('#opts').addEventListener('submit', (e) => e.preventDefault());
  const os = $<HTMLSelectElement>('#o-speed');
  os.value = S.speed;
  os.addEventListener('change', () => {
    S.speed = os.value;
    save();
  });
  for (const k of [
    'assist',
    'auto',
    'autoPu',
    'calm',
    'sound',
    'music',
  ] as const satisfies readonly (keyof Settings)[]) {
    const el = $<HTMLInputElement>('#o-' + k);
    el.checked = !!S[k];
    el.addEventListener('change', () => {
      S[k] = el.checked;
      save();
      if (k === 'music' && S.music) muInit();
    });
  }
  for (const el of document.querySelectorAll<HTMLInputElement>('[name=pal]')) {
    el.checked = el.value === S.pal;
    el.addEventListener('change', () => {
      if (el.checked) {
        S.pal = el.value as Settings['pal'];
        scr.dataset.pal = S.pal;
        save();
      }
    });
  }
  scr.dataset.pal = S.pal;
  const mv = $<HTMLInputElement>('#o-mvol');
  mv.value = String(Math.round(S.mvol * 100));
  mv.addEventListener('input', () => {
    S.mvol = +mv.value / 100;
    save();
    muSetVolume();
  });
}
