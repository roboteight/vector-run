/* A buzz in your hand, on a phone or a game controller: a hit, a shield soaking one up, cannons overheating, a nova, a boss going down. */
import { S } from '../settings';
import { vr } from '../vr/flag';

const KINDS = { hit: [90, 1], glance: [25, 0.35], hot: [140, 0.5], nova: [160, 0.8], boss: [420, 1] } as const;
export function buzz(k: keyof typeof KINDS) {
  if (!S.buzz || vr.on) return;
  const [ms, hard] = KINDS[k];
  if (document.querySelector('.touch')) navigator.vibrate?.(ms);
  for (const p of navigator.getGamepads?.() ?? [])
    p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: hard, weakMagnitude: hard * 0.7 }).catch(() => {});
}
