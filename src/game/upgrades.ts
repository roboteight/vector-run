/* Upgrades between sectors: clear a sector and pick one of three to take with you. They last the whole run, stack a few
   times each, and are banked with every checkpoint. */
import { AMMO } from '../config';
import { S } from '../settings';
import { G } from '../state';
import type { UpKind } from '../types';

export const UPS: Record<UpKind, { name: string; does: string; max: number }> = {
  plate: { name: 'Armour plate', does: 'one more shield cell', max: 3 },
  cool: { name: 'Coolant', does: 'cannons overheat more slowly', max: 3 },
  aim: { name: 'Targeting', does: 'bigger hit zones', max: 2 },
  racks: { name: 'Bigger racks', does: 'more special ammo from each pickup', max: 2 },
  mags: { name: 'Deeper magazines', does: 'a quarter more shots for upgraded cannons', max: 2 },
  cap: { name: 'Capacitor', does: 'novas and the Deflector recharge faster', max: 3 },
};
export const has = (k: UpKind) => G.up?.[k] ?? 0;

/** the most shield you can carry */
export const maxShield = () => 5 + has('plate');
/** how many shots a Mark of cannon holds */
export const magazine = (tier: number) => Math.round((AMMO[tier] || 0) * (1 + 0.25 * has('mags')));
/** the special ammo a pickup gives */
export const rackful = (per: number) => Math.ceil(per * (1 + 0.5 * has('racks')));
/** how much faster novas and the Deflector recharge */
export const recharge = () => 1 + 0.35 * has('cap');

/** three to choose from, out of those not yet at their limit (no coolant for cannons that never overheat) */
export function offerUps(): UpKind[] {
  const left = (Object.keys(UPS) as UpKind[]).filter((k) => has(k) < UPS[k].max && (k !== 'cool' || S.heat));
  for (let i = left.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [left[i], left[j]] = [left[j], left[i]];
  }
  return left.slice(0, 3);
}
export function takeUp(k: UpKind) {
  (G.up ??= {})[k] = has(k) + 1;
  if (k === 'plate') G.shield = Math.min(maxShield(), G.shield + 1);
}
