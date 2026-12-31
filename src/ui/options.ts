/* The Options form under the game: applied straight away and remembered. */
import { $, scr } from '../dom';
import { muInit, muSetVolume } from '../audio/music';
import { tester } from '../game/help';
import { S, save, type Settings } from '../settings';

const onOff = (v: boolean) => (v ? 'on' : 'off'),
  cycle = <T,>(all: readonly T[], now: T) => all[(all.indexOf(now) + 1) % all.length],
  tick = (k: Ticks, name: string) => ({ label: () => `${name}: ${onOff(S[k])}`, next: () => void (S[k] = !S[k]) });
type Ticks = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
export type OptKey = keyof Settings;
/** every option as a button that steps to its next choice, for the headset, which can't show the page's own form */
const HELPS = { full: "can't die, every weapon", life: "can't die", off: 'off', none: 'off' };
export const OPTS: Record<OptKey, { label: () => string; next: () => void }> = {
  help: { label: () => `Test help: ${HELPS[S.help]}`, next: () => (S.help = cycle(['full', 'life', 'off'] as const, S.help as 'full')) },
  rolls: {
    label: () => `Barrel rolls: ${S.rolls === 'true' ? 'True' : 'Simulated'}`,
    next: () => (S.rolls = S.rolls === 'true' ? 'sim' : 'true'),
  },
  calm: tick('calm', 'Reduce motion'),
  pilot: {
    label: () => `Dogfights: ${S.pilot === 'free' ? 'Free flight' : 'Auto-follow'}`,
    next: () => (S.pilot = S.pilot === 'free' ? 'auto' : 'free'),
  },
  fly: {
    label: () => `Desktop flying: ${S.fly === 'mouse' ? 'Mouse or W A S D' : 'W A S D, mouse aims'}`,
    next: () => (S.fly = S.fly === 'mouse' ? 'keys' : 'mouse'),
  },
  vig: tick('vig', 'Darken edges in turns'),
  dogfight: tick('dogfight', 'Offer dogfights'),
  speed: { label: () => `Game speed: ${Math.round(+S.speed * 100)}%`, next: () => (S.speed = cycle(['1', '1.25', '1.5', '2', '0.55', '0.7', '0.85'], S.speed)) },
  assist: tick('assist', 'Aim assist'),
  auto: tick('auto', 'Auto-fire at enemies'),
  autoPu: tick('autoPu', 'Auto-fire at power-ups'),
  letters: tick('letters', 'Letter shortcuts'),
  heat: tick('heat', 'Cannons overheat'),
  radar: tick('radar', 'Radar'),
  meters: tick('meters', 'Power meters'),
  range: tick('range', 'Distance to target'),
  marks: tick('marks', 'Bright target markers'),
  rollFlash: tick('rollFlash', 'Flash roll button'),
  edgeGlow: tick('edgeGlow', 'Glow edge for shots'),
  sound: tick('sound', 'Sound effects'),
  music: tick('music', 'Music'),
  musPause: tick('musPause', 'Pause music in menu'),
  mvol: { label: () => `Music volume: ${Math.round(S.mvol * 100)}%`, next: () => (S.mvol = S.mvol >= 0.995 ? 0 : Math.min(1, (Math.floor(S.mvol * 5 + 0.001) + 1) / 5)) },
  pal: { label: () => `Track: ${S.pal === 'red' ? 'Sector colours' : 'Bone white'}`, next: () => (S.pal = S.pal === 'red' ? 'bone' : 'red') },
};
/** step an option to its next choice, remember it, and have the form say the same */
export function stepOption(k: OptKey) {
  OPTS[k].next();
  save();
  if (k === 'music' && S.music) muInit();
  if (k === 'mvol') muSetVolume();
  if (k === 'pal') {
    scr.dataset.pal = S.pal;
    for (const el of document.querySelectorAll<HTMLInputElement>('[name=pal]')) el.checked = el.value === S.pal;
    return;
  }
  const el = $<HTMLInputElement | HTMLSelectElement>({ pilot: '#o-fly', fly: '#o-steer' }[k as string] ?? `#o-${k}`),
    v = S[k];
  if (typeof v === 'boolean') (el as HTMLInputElement).checked = v;
  else el.value = String(k === 'mvol' ? Math.round(S.mvol * 100) : v);
}

/* The form's own controls move into the game's menu while its Options screen is open, then go back under the game: one
   set of controls, so the two can never disagree. */
let away: HTMLElement[] = [];
/** take the controls out of the page, for the menu to show */
export function takeOptions() {
  homeOptions();
  const form = $('#opts'),
    note = document.createElement('p');
  /* (the page keeps its height, so nothing jumps) */
  form.style.minHeight = `${form.offsetHeight}px`;
  away = [...form.querySelectorAll<HTMLElement>(':scope > fieldset:not(.disp), :scope > .note')];
  note.className = 'note';
  note.id = 'o-away';
  note.textContent = 'These are open in the game menu above.';
  form.querySelector('h2')!.after(note);
  return away;
}
/** and put them back */
export function homeOptions() {
  if (!away.length) return;
  $('#o-away').replaceWith(...away);
  $('#opts').style.minHeight = '';
  away = [];
}

export function initOptions() {
  /* the form only holds live settings; it is never submitted */
  $('#opts').addEventListener('submit', (e) => e.preventDefault());
  const os = $<HTMLSelectElement>('#o-speed');
  os.value = S.speed;
  os.addEventListener('change', () => {
    S.speed = os.value;
    save();
  });
  const he = $<HTMLSelectElement>('#o-help');
  he.value = S.help;
  he.addEventListener('change', () => {
    S.help = he.value as Settings['help'];
    save();
    /* (the title screen's button says the same) */
    const b = document.querySelector('[data-a="opt-help"]');
    if (b) b.textContent = OPTS.help.label();
  });
  for (const el of document.querySelectorAll<HTMLElement>('.o-beta')) el.hidden = !tester();
  const fl = $<HTMLSelectElement>('#o-fly');
  fl.value = S.pilot;
  fl.addEventListener('change', () => {
    S.pilot = fl.value as Settings['pilot'];
    save();
  });
  const st = $<HTMLSelectElement>('#o-steer');
  st.value = S.fly;
  st.addEventListener('change', () => {
    S.fly = st.value as Settings['fly'];
    save();
  });
  const ro = $<HTMLSelectElement>('#o-rolls');
  ro.value = S.rolls;
  ro.addEventListener('change', () => {
    S.rolls = ro.value as Settings['rolls'];
    save();
  });
  for (const k of [
    'assist',
    'auto',
    'autoPu',
    'calm',
    'letters',
    'heat',
    'rollFlash',
    'edgeGlow',
    'radar',
    'meters',
    'range',
    'marks',
    'dogfight',
    'vig',
    'sound',
    'music',
    'musPause',
  ] as const satisfies readonly (keyof Settings)[]) {
    const el = $<HTMLInputElement>('#o-' + k);
    el.checked = !!S[k];
    el.addEventListener('change', () => {
      S[k] = el.checked;
      save();
      if (k === 'music') {
        if (S.music) muInit();
        /* (the menu's Music button says the same) */
        const b = document.querySelector('[data-a="mus"]');
        if (b) b.textContent = `Music: ${S.music ? 'on' : 'off'}`;
      }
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
