/* How long each civilian vehicle is from its middle, for keeping its distance in traffic (drawn in render/civ.ts). */
import type { CarKind2, CivKind } from '../types';

const HALF: Partial<Record<CarKind2, number>> = { camper: 3.3, farmtruck: 3.5, wagon: 3.2, bigsuv: 3.4, pickup: 3.3, ambulance: 3.6, firetruck: 4.9 };
export const civLen = (k: CarKind2) => HALF[k] ?? 3;
/** how much bigger than drawn each aircraft is, to be the right size beside the traffic. A fire engine is 11 long: the helicopter
    is about 16, the private jet 21 and the airliner 47 */
const AIR: Partial<Record<CivKind, number>> = { airliner: 3.4, privatejet: 2.2, newsheli: 1.25 };
export const airSize = (k: CivKind) => AIR[k] ?? 1;
/** a registration for a civilian aircraft, a new one each time: N, three figures and two letters (never I or O, which look like 1
    and 0) */
export function tailNumber() {
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ',
    any = () => L[Math.floor(Math.random() * L.length)];
  return `N${100 + Math.floor(Math.random() * 900)}${any()}${any()}`;
}
