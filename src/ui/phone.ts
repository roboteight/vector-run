/* What a phone can do for the game: fill the screen, sideways, when you play; stay awake while you do; and buzz when you're hit. */
import { S } from '../settings';
import { isFs, fsAble } from './fullscreen';
import { mode } from '../state';
import { vr } from '../vr/flag';

const touch = () => !!document.querySelector('.touch');
type Turn = ScreenOrientation & { lock?: (o: string) => Promise<void> };
let went = false,
  left = false;
const turn = () => (screen.orientation as Turn | undefined)?.lock?.('landscape').catch(() => {});

/** as you start to play (it has to be from your tap): full screen and sideways. Leave full screen and it stays off till your next visit */
export function goWide() {
  if (!touch() || !S.wide || vr.on || left) return;
  if (isFs() || !fsAble()) return void turn();
  const v = document.querySelector<HTMLElement>('.visor')!;
  v.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
}
document.addEventListener('fullscreenchange', () => {
  /* (however you got there: the Full screen button turns it sideways too) */
  if (isFs()) {
    left = false;
    went = true;
    if (touch() && S.wide) turn();
  } else if (went) {
    went = false;
    left = true;
    screen.orientation?.unlock?.();
  }
});

let lock: WakeLockSentinel | null = null,
  asking = false;
/** once a frame: the screen doesn't dim while you play or watch a scene (menus let it) */
export function stayAwake() {
  const want = (mode === 'play' || mode === 'end') && !document.hidden && !vr.on;
  if (!want && lock) {
    lock.release().catch(() => {});
    lock = null;
  }
  if (!want || lock || asking || !navigator.wakeLock) return;
  asking = true;
  navigator.wakeLock.request('screen').then(
    (l) => {
      lock = l;
      asking = false;
      l.addEventListener('release', () => lock === l && (lock = null));
    },
    /* (a low battery can refuse: ask again in a while) */
    () => setTimeout(() => (asking = false), 20000),
  );
}
